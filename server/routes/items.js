const express = require('express');
const {
  HttpError,
  parsePositiveInteger,
  parseSearchQuery,
  validateItem,
} = require('../lib/validation');
const { asyncRoute, notFound } = require('../lib/http');
const { deleteWithCascade } = require('../lib/cascade');

function createItemsRouter(pool) {
  const router = express.Router();

  router.get('/', asyncRoute(async (req, res) => {
    const query = parseSearchQuery(req.query.q);
    const [rows] = await pool.execute(
      'SELECT i_item_ID, i_name_ID, i_number FROM items WHERE i_name_ID LIKE ? OR i_number LIKE ? ORDER BY i_item_ID',
      [`%${query}%`, `%${query}%`]
    );
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [items] = await pool.execute(
      'SELECT i_item_ID, i_name_ID, i_number FROM items WHERE i_item_ID = ?', [id]
    );
    if (items.length === 0) throw notFound('Автозапчасть не найдена.');
    const [deliveries] = await pool.execute(
      `SELECT d_delivery_ID, d_provider_ID, d_item_ID, d_date, d_quantity, d_price
       FROM deliveries WHERE d_item_ID = ? ORDER BY d_date, d_delivery_ID`, [id]
    );
    const [priceHistory] = await pool.execute(
      `SELECT ph_record, ph_item_ID, ph_date, ph_old_price, ph_new_price
       FROM price_history WHERE ph_item_ID = ? ORDER BY ph_date, ph_record`, [id]
    );
    res.json({ ...items[0], deliveries, price_history: priceHistory });
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const item = validateItem(req.body);
    const [result] = await pool.execute(
      'INSERT INTO items (i_name_ID, i_number) VALUES (?, ?)', [item.i_name_ID, item.i_number]
    );
    res.status(201).json({ i_item_ID: result.insertId, ...item });
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const item = validateItem(req.body);
    const [result] = await pool.execute(
      'UPDATE items SET i_name_ID = ?, i_number = ? WHERE i_item_ID = ?',
      [item.i_name_ID, item.i_number, id]
    );
    if (result.affectedRows === 0) {
      const [rows] = await pool.execute('SELECT i_item_ID FROM items WHERE i_item_ID = ?', [id]);
      if (rows.length === 0) throw notFound('Автозапчасть не найдена.');
    }
    res.json({ i_item_ID: id, ...item });
  }));

  router.delete('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const queryKeys = Object.keys(req.query);
    if (queryKeys.some((key) => key !== 'confirmCascade')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Для удаления поддерживается только параметр confirmCascade.');
    }
    await deleteWithCascade(pool, {
      id,
      confirmation: req.query.confirmCascade,
      lockSql: 'SELECT i_item_ID FROM items WHERE i_item_ID = ? FOR UPDATE',
      dependencies: [
        { name: 'deliveries', sql: 'SELECT COUNT(*) AS total FROM deliveries WHERE d_item_ID = ?' },
        { name: 'price_history', sql: 'SELECT COUNT(*) AS total FROM price_history WHERE ph_item_ID = ?' }
      ],
      deleteSql: 'DELETE FROM items WHERE i_item_ID = ?',
      message: 'Удаление автозапчасти также удалит связанные поставки и историю цен.'
    });
    res.status(204).end();
  }));

  return router;
}

module.exports = createItemsRouter;
