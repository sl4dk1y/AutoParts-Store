const express = require('express');
const { HttpError, parsePositiveInteger, validateProvider } = require('../lib/validation');
const { asyncRoute, notFound } = require('../lib/http');
const { deleteWithCascade } = require('../lib/cascade');

function createProvidersRouter(pool) {
  const router = express.Router();

  router.get('/', asyncRoute(async (req, res) => {
    const [rows] = await pool.execute(
      'SELECT p_user_ID, p_name, p_adress, p_phone FROM provider ORDER BY p_user_ID'
    );
    res.json(rows);
  }));

  router.get('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const [rows] = await pool.execute(
      'SELECT p_user_ID, p_name, p_adress, p_phone FROM provider WHERE p_user_ID = ?', [id]
    );
    if (rows.length === 0) throw notFound('Поставщик не найден.');
    res.json(rows[0]);
  }));

  router.post('/', asyncRoute(async (req, res) => {
    const provider = validateProvider(req.body);
    const [result] = await pool.execute(
      'INSERT INTO provider (p_name, p_adress, p_phone) VALUES (?, ?, ?)',
      [provider.p_name, provider.p_adress, provider.p_phone]
    );
    res.status(201).json({ p_user_ID: result.insertId, ...provider });
  }));

  router.put('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    const provider = validateProvider(req.body);
    const [result] = await pool.execute(
      'UPDATE provider SET p_name = ?, p_adress = ?, p_phone = ? WHERE p_user_ID = ?',
      [provider.p_name, provider.p_adress, provider.p_phone, id]
    );
    if (result.affectedRows === 0) {
      const [rows] = await pool.execute('SELECT p_user_ID FROM provider WHERE p_user_ID = ?', [id]);
      if (rows.length === 0) throw notFound('Поставщик не найден.');
    }
    res.json({ p_user_ID: id, ...provider });
  }));

  router.delete('/:id', asyncRoute(async (req, res) => {
    const id = parsePositiveInteger(req.params.id, 'id');
    if (Object.keys(req.query).some((key) => key !== 'confirmCascade')) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Для удаления поддерживается только параметр confirmCascade.');
    }
    await deleteWithCascade(pool, {
      id,
      confirmation: req.query.confirmCascade,
      lockSql: 'SELECT p_user_ID FROM provider WHERE p_user_ID = ? FOR UPDATE',
      dependencies: [{ name: 'deliveries', sql: 'SELECT COUNT(*) AS total FROM deliveries WHERE d_provider_ID = ?' }],
      deleteSql: 'DELETE FROM provider WHERE p_user_ID = ?',
      message: 'Удаление поставщика также удалит связанные поставки.'
    });
    res.status(204).end();
  }));

  return router;
}

module.exports = createProvidersRouter;
