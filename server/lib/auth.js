const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { HttpError } = require('./validation');

const derive = promisify(scrypt);
const SESSION_MS = 8 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const COOKIE = 'details_session';

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64);
  return salt.toString('hex') + ':' + key.toString('hex');
}

async function verifyPassword(password, hash) {
  if (typeof hash !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)) return false;
  const [salt, key] = hash.split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(actual, Buffer.from(key, 'hex'));
}

function authError(status, code, message) {
  return new HttpError(status, code, message);
}

function publicUser(row) {
  return { user_id: row.user_id, username: row.username, name: row.name, role: row.role };
}

function credentials(body, registration = false) {
  const fields = registration ? ['username', 'name', 'password'] : ['username', 'password'];
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !fields.includes(key))) {
    throw authError(400, 'VALIDATION_ERROR', 'Проверьте поля формы.');
  }
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[a-zA-Z0-9_]{3,40}$/.test(username)
    || password.length < (registration ? 8 : 1) || password.length > 128
    || (registration && (!name || [...name].length > 100))) {
    throw authError(400, 'VALIDATION_ERROR', registration
      ? 'Логин: 3–40 латинских букв, цифр или подчёркиваний. Пароль: 8–128 символов. Укажите имя.'
      : 'Укажите логин и пароль длиной до 128 символов.');
  }
  return { username, name, password };
}

function createAuth() {
  const sessions = new Map();
  const attempts = new Map();
  function prune(map, now) {
    for (const [key, value] of map) if (value.expires <= now) map.delete(key);
  }
  function token(req) {
    return (req.headers.cookie || '').split(';').map((part) => part.trim())
      .find((part) => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  }
  function cookie(res, value, maxAge) {
    res.cookie(COOKIE, value, {
      httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === '1',
      path: '/api', maxAge
    });
  }
  function identify(req, res, next) {
    const id = token(req);
    const session = sessions.get(id);
    if (session && session.expires > Date.now()) req.user = session.user;
    else if (id) sessions.delete(id);
    res.set('Cache-Control', 'no-store');
    next();
  }
  function start(req, res, user) {
    sessions.delete(token(req));
    const now = Date.now();
    prune(sessions, now);
    if (sessions.size >= 10000) throw authError(503, 'SERVICE_BUSY', 'Слишком много активных сессий.');
    const id = randomBytes(32).toString('hex');
    sessions.set(id, { user, expires: now + SESSION_MS });
    cookie(res, id, SESSION_MS);
  }
  function logout(req, res) {
    sessions.delete(token(req));
    cookie(res, '', 0);
  }
  function limit(req, res, next) {
    const now = Date.now();
    prune(attempts, now);
    const key = req.ip;
    let entry = attempts.get(key);
    if (!entry) {
      if (attempts.size >= 10000) return next(authError(429, 'TOO_MANY_REQUESTS', 'Повторите попытку позже.'));
      entry = { count: 0, expires: now + WINDOW_MS };
      attempts.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > 10) return next(authError(429, 'TOO_MANY_REQUESTS', 'Слишком много попыток. Повторите через 15 минут.'));
    next();
  }
  return { identify, start, logout, limit };
}

function requireUser(req, res, next) {
  if (!req.user) return next(authError(401, 'UNAUTHORIZED', 'Войдите в личный кабинет.'));
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return next(authError(401, 'UNAUTHORIZED', 'Войдите в личный кабинет.'));
  if (req.user.role !== 'admin') return next(authError(403, 'FORBIDDEN', 'Доступ разрешён только администратору.'));
  next();
}

function csrf(clientOrigin) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('Origin');
    if (req.get('X-Requested-With') !== 'XMLHttpRequest' || (origin && origin !== clientOrigin)) {
      return next(authError(403, 'CSRF_REJECTED', 'Запрос отклонён. Откройте приложение заново.'));
    }
    next();
  };
}

module.exports = { hashPassword, verifyPassword, credentials, publicUser, createAuth, requireUser, requireAdmin, csrf };
