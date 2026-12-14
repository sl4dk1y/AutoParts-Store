const express = require('express');
const { HttpError, parsePositiveInteger, validateCar } = require('../lib/validation');
const { asyncRoute, notFound } = require('../lib/http');
const { deleteWithCascade } = require('../lib/cascade');

function createCarsRouter(pool) {
  const router = express.Router();
  const columns = 'car_id, brand, model, year_from, year_to';

  router.get('/', asyncRoute(async (req, res) => {
    if (Object.keys(req.query).length > 0) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Параметры запроса не поддерживаются.');
    }
    const [rows] = await pool.execute(`SELECT ${columns} FROM cars ORDER BY brand, model, car_id`);
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [rows] = await pool.execute(`SELECT ${columns} FROM cars WHERE car_id = ?`, [id]);
    if (rows.length === 0) throw notFound('Автомобиль не найден.');
    res.json(rows[0]);
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const car = validateCar(req.body);
    const [result] = await pool.execute(
      'INSERT INTO cars (brand, model, year_from, year_to) VALUES (?, ?, ?, ?)',
      [car.brand, car.model, car.year_from, car.year_to]
    );
    res.status(201).json({ car_id: result.insertId, ...car });
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const car = validateCar(req.body);
    const [result] = await pool.execute(
      'UPDATE cars SET brand = ?, model = ?, year_from = ?, year_to = ? WHERE car_id = ?',
      [car.brand, car.model, car.year_from, car.year_to, id]
    );
    if (result.affectedRows === 0) {
      const [rows] = await pool.execute('SELECT car_id FROM cars WHERE car_id = ?', [id]);
      if (rows.length === 0) throw notFound('Автомобиль не найден.');
    }
    res.json({ car_id: id, ...car });
  }));

  router.delete('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    if (Object.keys(req.query).some((key) => key !== 'confirmCascade')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Для удаления поддерживается только параметр confirmCascade.');
    }
    await deleteWithCascade(pool, {
      id,
      confirmation: req.query.confirmCascade,
      lockSql: 'SELECT car_id FROM cars WHERE car_id = ? FOR UPDATE',
      dependencies: [{ name: 'item_compatibility', sql: 'SELECT COUNT(*) AS total FROM item_compatibility WHERE car_id = ?' }],
      deleteSql: 'DELETE FROM cars WHERE car_id = ?',
      message: 'Удаление автомобиля также удалит связи с автозапчастями.'
    });
    res.status(204).end();
  }));

  return router;
}

module.exports = createCarsRouter;
