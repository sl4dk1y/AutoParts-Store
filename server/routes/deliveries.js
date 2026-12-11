const express = require('express');
const { parsePositiveInteger, validateDelivery } = require('../lib/validation');
const { asyncRoute, notFound, databaseConflict } = require('../lib/http');

const SELECT_DELIVERY = `SELECT d.d_delivery_ID, d.d_provider_ID, d.d_item_ID, d.d_date, d.d_quantity, d.d_price,
  p.p_name AS provider_name, i.i_name_ID AS item_name
  FROM deliveries d
  JOIN provider p ON p.p_user_ID = d.d_provider_ID
  JOIN items i ON i.i_item_ID = d.d_item_ID`;

async function ensureReferences(pool, delivery) {
  const [providers] = await pool.execute('SELECT p_user_ID FROM provider WHERE p_user_ID = ?', [delivery.d_provider_ID]);
  if (providers.length === 0) throw databaseConflict();
  const [items] = await pool.execute('SELECT i_item_ID FROM items WHERE i_item_ID = ?', [delivery.d_item_ID]);
  if (items.length === 0) throw databaseConflict();
}

function createDeliveriesRouter(pool) {
  const router = express.Router();

  router.get('/', asyncRoute(async (req, res) => {
    const [rows] = await pool.execute(`${SELECT_DELIVERY} ORDER BY d.d_date, d.d_delivery_ID`);
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [rows] = await pool.execute(`${SELECT_DELIVERY} WHERE d.d_delivery_ID = ?`, [id]);
    if (rows.length === 0) throw notFound('Поставка не найдена.');
    res.json(rows[0]);
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const delivery = validateDelivery(req.body);
    await ensureReferences(pool, delivery);
    const [result] = await pool.execute(
      'INSERT INTO deliveries (d_provider_ID, d_item_ID, d_date, d_quantity, d_price) VALUES (?, ?, ?, ?, ?)',
      [delivery.d_provider_ID, delivery.d_item_ID, delivery.d_date, delivery.d_quantity, delivery.d_price]
    );
    res.status(201).json({ d_delivery_ID: result.insertId, ...delivery });
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const delivery = validateDelivery(req.body);
    await ensureReferences(pool, delivery);
    const [result] = await pool.execute(
      `UPDATE deliveries SET d_provider_ID = ?, d_item_ID = ?, d_date = ?, d_quantity = ?, d_price = ?
       WHERE d_delivery_ID = ?`,
      [delivery.d_provider_ID, delivery.d_item_ID, delivery.d_date, delivery.d_quantity, delivery.d_price, id]
    );
    if (result.affectedRows === 0) {
      const [rows] = await pool.execute('SELECT d_delivery_ID FROM deliveries WHERE d_delivery_ID = ?', [id]);
      if (rows.length === 0) throw notFound('Поставка не найдена.');
    }
    res.json({ d_delivery_ID: id, ...delivery });
  }));

  router.delete('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [result] = await pool.execute('DELETE FROM deliveries WHERE d_delivery_ID = ?', [id]);
    if (result.affectedRows === 0) throw notFound('Поставка не найдена.');
    res.status(204).end();
  }));

  return router;
}

module.exports = createDeliveriesRouter;
