const assert = require('node:assert/strict');
const test = require('node:test');
const { createApp } = require('../app');
const { hashPassword, verifyPassword } = require('../lib/auth');

test('scrypt использует разные соли и проверяет пароль', async () => {
  const first = await hashPassword('test-password-123');
  const second = await hashPassword('test-password-123');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('test-password-123', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
  assert.equal(await verifyPassword('test-password-123', 'invalid'), false);
});

test('регистрация, вход, выход и защита API', async () => {
  const users = [];
  const pool = {
    async execute(sql, values) {
      if (/INSERT INTO users/.test(sql)) {
        if (users.some((user) => user.username === values[0])) {
          throw Object.assign(new Error(), { code: 'ER_DUP_ENTRY' });
        }
        const user = { user_id: users.length + 1, username: values[0], name: values[1], password_hash: values[2], role: values[3] };
        users.push(user);
        return [{ insertId: user.user_id }];
      }
      if (/FROM users WHERE username/.test(sql)) return [users.filter((user) => user.username === values[0])];
      return [[]];
    }
  };
  const server = createApp({ pool }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, cookie, origin) => fetch(base + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest',
      ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const get = (path, cookie) => fetch(base + path, { headers: cookie ? { Cookie: cookie } : {} });
  const credentials = { username: 'test_client', name: 'Тест', password: 'test-password-123' };
  try {
    assert.equal((await get('/api/providers')).status, 401);
    assert.equal((await get('/api/items')).status, 200);
    assert.equal((await get('/api/cars')).status, 200);
    assert.equal((await fetch(base + '/api/auth/register', { method: 'POST' })).status, 403);
    assert.equal((await post('/api/auth/register', credentials, null, 'https://example.com')).status, 403);
    assert.equal((await post('/api/auth/register', { ...credentials, role: 'admin' })).status, 400);
    const registered = await post('/api/auth/register', credentials);
    assert.equal(registered.status, 201);
    const cookieHeader = registered.headers.get('set-cookie');
    assert.match(cookieHeader, /HttpOnly/i);
    assert.match(cookieHeader, /SameSite=Lax/i);
    const cookie = cookieHeader.split(';')[0];
    const user = await registered.json();
    assert.equal(user.role, 'client');
    assert.equal(user.password_hash, undefined);
    assert.equal((await get('/api/auth/me', cookie)).status, 200);
    assert.equal((await get('/api/providers', cookie)).status, 403);
    assert.equal((await post('/api/items', {}, cookie)).status, 403);
    assert.equal((await post('/api/auth/register', credentials)).status, 409);
    assert.equal((await post('/api/auth/login', { username: credentials.username, password: 'wrong-password' })).status, 401);
    const login = await post('/api/auth/login', { username: credentials.username, password: credentials.password });
    assert.equal(login.status, 200);
    const loginCookie = login.headers.get('set-cookie').split(';')[0];
    assert.equal((await post('/api/auth/logout', undefined, loginCookie)).status, 204);
    assert.equal((await get('/api/auth/me', loginCookie)).status, 401);
    users.push({ ...users[0], user_id: 2, username: 'test_admin', role: 'admin' });
    const admin = await post('/api/auth/login', { username: 'test_admin', password: credentials.password });
    assert.equal(admin.status, 200);
    assert.equal((await get('/api/providers', admin.headers.get('set-cookie').split(';')[0])).status, 200);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('попытки входа ограничены', async () => {
  const server = createApp({ pool: {} }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port + '/api/auth/login';
    for (let i = 0; i < 10; i++) {
      const result = await fetch(url, { method: 'POST', headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest'
      }, body: '{}' });
      assert.equal(result.status, 400);
    }
    const blocked = await fetch(url, { method: 'POST', headers: {
      'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest'
    }, body: '{}' });
    assert.equal(blocked.status, 429);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});
