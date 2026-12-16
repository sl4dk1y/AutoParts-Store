const express = require('express');
const { HttpError } = require('../lib/validation');
const { asyncRoute } = require('../lib/http');
const { hashPassword, verifyPassword, credentials, publicUser, requireUser } = require('../lib/auth');

function createAuthRouter(pool, auth) {
  const router = express.Router();
  router.post('/register', auth.limit, asyncRoute(async (req, res) => {
    const { username, name, password } = credentials(req.body, true);
    const hash = await hashPassword(password);
    try {
      const [result] = await pool.execute(
        'INSERT INTO users (username, name, password_hash, role) VALUES (?, ?, ?, ?)',
        [username, name, hash, 'client']
      );
      const user = publicUser({ user_id: result.insertId, username, name, role: 'client' });
      auth.start(req, res, user);
      res.status(201).json(user);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'USERNAME_TAKEN', 'Этот логин уже занят.');
      throw error;
    }
  }));
  router.post('/login', auth.limit, asyncRoute(async (req, res) => {
    const { username, password } = credentials(req.body);
    const [rows] = await pool.execute(
      'SELECT user_id, username, name, password_hash, role FROM users WHERE username = ?', [username]
    );
    // Выполняем scrypt и для неизвестного логина, чтобы сократить различия во времени ответа.
    const dummy = '0'.repeat(32) + ':' + '0'.repeat(128);
    const valid = await verifyPassword(password, rows[0]?.password_hash || dummy);
    if (!rows.length || !valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Неверный логин или пароль.');
    const user = publicUser(rows[0]);
    auth.start(req, res, user);
    res.json(user);
  }));
  router.post('/logout', (req, res) => {
    auth.logout(req, res);
    res.status(204).end();
  });
  router.get('/me', requireUser, (req, res) => res.json(req.user));
  return router;
}

module.exports = createAuthRouter;
