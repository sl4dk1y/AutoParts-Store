const express = require('express');
const { HttpError, parsePositiveInteger, validatePriceHistory } = require('../lib/validation');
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

  router.post('/', asyncRoute(async (req, res) => {
    const record = validatePriceHistory(req.body);
    await ensureItem(pool, record.ph_item_ID);
    const [result] = await pool.execute(
      'INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price) VALUES (?, ?, ?, ?)',
      [record.ph_item_ID, record.ph_date, record.ph_old_price, record.ph_new_price]
    );
    res.status(201).json({ ph_record: result.insertId, ...record });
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
