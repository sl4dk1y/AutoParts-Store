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
    const allowed = ['q', 'manufacturer', 'category', 'brand', 'model'];
    if (Object.keys(req.query).some((key) => !allowed.includes(key))) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Параметр фильтра автозапчастей не поддерживается.');
    }
    const query = parseSearchQuery(req.query.q);
    const filters = Object.fromEntries(['manufacturer', 'category', 'brand', 'model']
      .map((key) => [key, parseSearchQuery(req.query[key])]));
    const conditions = [];
    const values = [];
    if (query) {
      conditions.push('(i.i_name_ID LIKE ? OR i.i_number LIKE ?)');
      values.push(`%${query}%`, `%${query}%`);
    }
    for (const key of ['manufacturer', 'category']) {
      if (filters[key]) {
        conditions.push(`i.${key} = ?`);
        values.push(filters[key]);
      }
    }
    for (const key of ['brand', 'model']) {
      if (filters[key]) {
        conditions.push(`c.${key} = ?`);
        values.push(filters[key]);
      }
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.execute(
      `SELECT DISTINCT i.i_item_ID, i.i_name_ID, i.i_number, i.manufacturer, i.category, i.description
       FROM items i
       LEFT JOIN item_compatibility ic ON ic.item_id = i.i_item_ID
       LEFT JOIN cars c ON c.car_id = ic.car_id
       ${where}
       ORDER BY i.i_item_ID`,
      values
    );
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    if (Object.keys(req.query).some((key) => key !== 'view')
      || (req.query.view !== undefined && req.query.view !== 'storefront')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Параметр view не поддерживается.');
    }
    const [items] = await pool.execute(
      `SELECT i_item_ID, i_name_ID, i_number, manufacturer, category, description
       FROM items WHERE i_item_ID = ?`, [id]
    );
    if (items.length === 0) throw notFound('Автозапчасть не найдена.');
    const [compatibleCars] = await pool.execute(
      `SELECT c.car_id, c.brand, c.model, c.year_from, c.year_to
       FROM item_compatibility ic JOIN cars c ON c.car_id = ic.car_id
       WHERE ic.item_id = ? ORDER BY c.brand, c.model`, [id]
    );
    if (req.query.view === 'storefront') {
      res.json({ ...items[0], compatible_cars: compatibleCars });
      return;
    }
    const [deliveries] = await pool.execute(
      `SELECT d_delivery_ID, d_provider_ID, d_item_ID, d_date, d_quantity, d_price
       FROM deliveries WHERE d_item_ID = ? ORDER BY d_date, d_delivery_ID`, [id]
    );
    const [priceHistory] = await pool.execute(
      `SELECT ph_record, ph_item_ID, ph_date, ph_old_price, ph_new_price
       FROM price_history WHERE ph_item_ID = ? ORDER BY ph_date, ph_record`, [id]
    );
    res.json({
      ...items[0],
      compatible_car_ids: compatibleCars.map((car) => car.car_id),
      compatible_cars: compatibleCars,
      deliveries,
      price_history: priceHistory
    });
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const item = validateItem(req.body);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        `INSERT INTO items (i_name_ID, i_number, manufacturer, category, description)
         VALUES (?, ?, ?, ?, ?)`,
        [item.i_name_ID, item.i_number, item.manufacturer, item.category, item.description]
      );
      await saveCompatibility(connection, result.insertId, item.compatible_car_ids);
      await connection.commit();
      res.status(201).json({ i_item_ID: result.insertId, ...item });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const item = validateItem(req.body);
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        `UPDATE items SET i_name_ID = ?, i_number = ?, manufacturer = ?, category = ?, description = ?
         WHERE i_item_ID = ?`,
        [item.i_name_ID, item.i_number, item.manufacturer, item.category, item.description, id]
      );
      if (result.affectedRows === 0) {
        const [rows] = await connection.execute('SELECT i_item_ID FROM items WHERE i_item_ID = ?', [id]);
        if (rows.length === 0) throw notFound('Автозапчасть не найдена.');
      }
      await saveCompatibility(connection, id, item.compatible_car_ids);
      await connection.commit();
      res.json({ i_item_ID: id, ...item });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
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
        { name: 'price_history', sql: 'SELECT COUNT(*) AS total FROM price_history WHERE ph_item_ID = ?' },
        { name: 'item_compatibility', sql: 'SELECT COUNT(*) AS total FROM item_compatibility WHERE item_id = ?' }
      ],
      deleteSql: 'DELETE FROM items WHERE i_item_ID = ?',
      message: 'Удаление автозапчасти также удалит связанные поставки, историю цен и связи с автомобилями.'
    });
    res.status(204).end();
  }));

  return router;
}

async function saveCompatibility(connection, itemId, carIds) {
  if (carIds.length > 0) {
    const placeholders = carIds.map(() => '?').join(', ');
    const [cars] = await connection.execute(
      `SELECT car_id FROM cars WHERE car_id IN (${placeholders})`, carIds
    );
    if (cars.length !== carIds.length) {
      throw new HttpError(409, 'DATA_CONFLICT', 'Один из выбранных автомобилей не найден.');
    }
  }
  await connection.execute('DELETE FROM item_compatibility WHERE item_id = ?', [itemId]);
  for (const carId of carIds) {
    await connection.execute(
      'INSERT INTO item_compatibility (item_id, car_id) VALUES (?, ?)', [itemId, carId]
    );
  }
}

module.exports = createItemsRouter;
