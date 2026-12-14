const express = require('express');
const {
  HttpError,
  parsePositiveInteger,
  validatePriceChange,
  validatePriceHistory
} = require('../lib/validation');
const { asyncRoute, notFound, databaseConflict } = require('../lib/http');

async function ensureItem(pool, itemId) {
  const [items] = await pool.execute('SELECT i_item_ID FROM items WHERE i_item_ID = ?', [itemId]);
  if (items.length === 0) throw databaseConflict();
}

function createPriceHistoryRouter(pool) {
  const router = express.Router();

  router.get('/', asyncRoute(async (req, res) => {
    const allowed = Object.keys(req.query);
    if (allowed.some((key) => key !== 'itemId')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Поддерживается только параметр itemId.');
    }
    let sql = 'SELECT ph_record, ph_item_ID, ph_date, ph_old_price, ph_new_price FROM price_history';
    const values = [];
    if (req.query.itemId !== undefined) {
      values.push(parsePositiveInteger(req.query.itemId, 'itemId'));
      sql += ' WHERE ph_item_ID = ?';
    }
    sql += ' ORDER BY ph_date, ph_record';
    const [rows] = await pool.execute(sql, values);
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [rows] = await pool.execute(
      'SELECT ph_record, ph_item_ID, ph_date, ph_old_price, ph_new_price FROM price_history WHERE ph_record = ?', [id]
    );
    if (rows.length === 0) throw notFound('Запись истории цен не найдена.');
    res.json(rows[0]);
  }));

  router.post('/change', asyncRoute(async (req, res) => {
    const change = validatePriceChange(req.body);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [items] = await connection.execute(
        'SELECT i_item_ID FROM items WHERE i_item_ID = ? FOR UPDATE', [change.ph_item_ID]
      );
      if (items.length === 0) throw databaseConflict();
      const [rows] = await connection.execute(
        `SELECT ph_record, ph_date, ph_new_price FROM price_history
         WHERE ph_item_ID = ? ORDER BY ph_date DESC, ph_record DESC LIMIT 1`,
        [change.ph_item_ID]
      );
      const latest = rows[0];
      if (latest && change.ph_date < latest.ph_date) {
        throw new HttpError(409, 'DATA_CONFLICT', 'Дата нового изменения не может быть раньше последней записи истории.');
      }
      const previousPrice = latest ? latest.ph_new_price : null;
      const [result] = await connection.execute(
        `INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price)
         VALUES (?, ?, ?, ?)`,
        [change.ph_item_ID, change.ph_date, previousPrice, change.ph_new_price]
      );
      await connection.commit();
      res.status(201).json({
        ph_record: result.insertId,
        ph_item_ID: change.ph_item_ID,
        ph_date: change.ph_date,
        ph_old_price: previousPrice,
        ph_new_price: change.ph_new_price
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const record = validatePriceHistory(req.body);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [items] = await connection.execute(
        'SELECT i_item_ID FROM items WHERE i_item_ID = ? FOR UPDATE', [record.ph_item_ID]
      );
      if (items.length === 0) throw databaseConflict();
      const [latestRows] = await connection.execute(
        `SELECT ph_date FROM price_history WHERE ph_item_ID = ?
         ORDER BY ph_date DESC, ph_record DESC LIMIT 1`, [record.ph_item_ID]
      );
      if (latestRows[0] && record.ph_date < latestRows[0].ph_date) {
        throw new HttpError(409, 'DATA_CONFLICT', 'Нельзя добавить запись раньше последнего изменения цены.');
      }
      const [result] = await connection.execute(
        'INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price) VALUES (?, ?, ?, ?)',
        [record.ph_item_ID, record.ph_date, record.ph_old_price, record.ph_new_price]
      );
      await connection.commit();
      res.status(201).json({ ph_record: result.insertId, ...record });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const record = validatePriceHistory(req.body);
    await ensureItem(pool, record.ph_item_ID);
    const [result] = await pool.execute(
      `UPDATE price_history SET ph_item_ID = ?, ph_date = ?, ph_old_price = ?, ph_new_price = ?
       WHERE ph_record = ?`,
      [record.ph_item_ID, record.ph_date, record.ph_old_price, record.ph_new_price, id]
    );
    if (result.affectedRows === 0) {
      const [rows] = await pool.execute('SELECT ph_record FROM price_history WHERE ph_record = ?', [id]);
      if (rows.length === 0) throw notFound('Запись истории цен не найдена.');
    }
    res.json({ ph_record: id, ...record });
  }));

  router.delete('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [result] = await pool.execute('DELETE FROM price_history WHERE ph_record = ?', [id]);
    if (result.affectedRows === 0) throw notFound('Запись истории цен не найдена.');
    res.status(204).end();
  }));

  return router;
}

module.exports = createPriceHistoryRouter;
