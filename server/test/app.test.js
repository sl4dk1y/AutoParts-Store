const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { hashPassword } = require('../lib/auth');
let testCookie = '';
const fetch = (url, options = {}) => globalThis.fetch(url, {
  ...options,
  headers: { ...options.headers, 'X-Requested-With': 'XMLHttpRequest', ...(testCookie ? { Cookie: testCookie } : {}) }
});

let createApp;
try {
  ({ createApp } = require('../app'));
} catch {
  createApp = null;
}

function method(name) {
  assert.equal(typeof createApp, 'function', 'app module has not been implemented yet');
  return createApp;
}

async function withServer(pool, run) {
  const password_hash = await hashPassword('test-password-123');
  const wrappedPool = Object.create(pool);
  wrappedPool.execute = async (sql, values) => /FROM users WHERE username/i.test(sql)
    ? [[{ user_id: 1, username: 'test_admin', name: 'Тест', role: 'admin', password_hash }], []]
    : pool.execute(sql, values);
  const app = method('createApp')({ pool: wrappedPool });
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  try {
    const base = 'http://127.0.0.1:' + address.port;
    const login = await fetch(base + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test_admin', password: 'test-password-123' })
    });
    testCookie = login.headers.get('set-cookie').split(';')[0];
    await run(base);
  } finally {
    testCookie = '';
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function emptyPool(overrides = {}) {
  return {
    async query() { return [[{ ready: 1 }], []]; },
    async execute() { return [[], []]; },
    async getConnection() { throw new Error('Unexpected transaction'); },
    ...overrides
  };
}

test('health reports whether the database can be reached without exposing connection details', async () => {
  await withServer(emptyPool(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok', database: 'available' });
  });

  const unavailablePool = emptyPool({
    async query() { throw Object.assign(new Error('private database details'), { code: 'ECONNREFUSED' }); }
  });
  await withServer(unavailablePool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    assert.equal(response.status, 503);
    const body = await response.text();
    assert.deepEqual(JSON.parse(body), { status: 'error', database: 'unavailable' });
    assert.doesNotMatch(body, /private database details|ECONNREFUSED/);
  });
});

test('CORS allows only the local client origin on port 3001', async () => {
  await withServer(emptyPool(), async (baseUrl) => {
    const allowed = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:3001' }
    });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:3001');

    const denied = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://example.com' }
    });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);

    const oldPort = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:3000' }
    });
    assert.equal(oldPort.headers.get('access-control-allow-origin'), null);
  });
});

test('invalid JSON and unknown routes return safe Russian errors', async () => {
  await withServer(emptyPool(), async (baseUrl) => {
    const malformed = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{'
    });
    assert.equal(malformed.status, 400);
    assert.deepEqual(await malformed.json(), {
      error: { code: 'INVALID_JSON', message: 'Тело запроса содержит некорректный JSON.' }
    });

    const missing = await fetch(`${baseUrl}/api/missing`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'NOT_FOUND');
  });
});

test('oversized JSON body returns a safe 413 error', async () => {
  await withServer(emptyPool(), async (baseUrl) => {
    const body = JSON.stringify({ value: 'x'.repeat(101 * 1024) });
    const response = await fetch(`${baseUrl}/api/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body
    });

    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), {
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Тело запроса превышает допустимый размер 100 КБ.'
      }
    });
  });
});

test('unknown errors with statusCode never expose internal details', async () => {
  const internalError = Object.assign(new Error('Internal marker: SELECT private_value'), {
    code: 'ER_ACCESS_DENIED_ERROR',
    statusCode: 422,
    sql: 'SELECT private_value FROM credentials',
    stack: 'Internal stack marker'
  });
  const pool = emptyPool({
    async execute() { throw internalError; }
  });

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/items`);
    const body = await response.text();
    assert.equal(response.status, 500);
    assert.deepEqual(JSON.parse(body), {
      error: { code: 'INTERNAL_ERROR', message: 'Внутренняя ошибка сервера.' }
    });
    assert.doesNotMatch(body, /ER_ACCESS_DENIED_ERROR|private_value|credentials|Internal stack marker/);
  });
});

test('item search uses SQL parameters and rejects invalid search values', async () => {
  const calls = [];
  const pool = emptyPool({
    async execute(sql, values) {
      calls.push({ sql, values });
      return [[{ i_item_ID: 1, i_name_ID: 'Фильтр', i_number: 'A-1' }], []];
    }
  });

  await withServer(pool, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/items?q=${encodeURIComponent("x%' OR 1=1 --")}`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).length, 1);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].values, ["%x%' OR 1=1 --%", "%x%' OR 1=1 --%"]);
    assert.match(calls[0].sql, /\?/);

    const invalid = await fetch(`${baseUrl}/api/items?q=${'x'.repeat(256)}`);
    assert.equal(invalid.status, 400);
  });
});

test('provider cascade requires exact confirmation and does not delete before confirmation', async () => {
  const statements = [];
  const connection = {
    async beginTransaction() { statements.push('BEGIN'); },
    async execute(sql, values) {
      statements.push(sql);
      if (/FROM provider .*FOR UPDATE/i.test(sql)) return [[{ p_user_ID: 4 }], []];
      if (/COUNT\(\*\)/i.test(sql)) return [[{ total: 2 }], []];
      if (/DELETE FROM provider/i.test(sql)) return [{ affectedRows: 1 }, []];
      throw new Error('Unexpected SQL');
    },
    async commit() { statements.push('COMMIT'); },
    async rollback() { statements.push('ROLLBACK'); },
    release() { statements.push('RELEASE'); }
  };
  const pool = emptyPool({ async getConnection() { return connection; } });

  await withServer(pool, async (baseUrl) => {
    const unconfirmed = await fetch(`${baseUrl}/api/providers/4`, { method: 'DELETE' });
    assert.equal(unconfirmed.status, 409);
    assert.deepEqual((await unconfirmed.json()).error.details, { deliveries: 2 });
    assert.ok(!statements.some((sql) => /DELETE FROM provider/i.test(sql)));

    const malformed = await fetch(`${baseUrl}/api/providers/4?confirmCascade=yes`, { method: 'DELETE' });
    assert.equal(malformed.status, 400);
    assert.ok(!statements.some((sql) => /DELETE FROM provider/i.test(sql)));

    const confirmed = await fetch(`${baseUrl}/api/providers/4?confirmCascade=true`, { method: 'DELETE' });
    assert.equal(confirmed.status, 204);
    assert.ok(statements.some((sql) => /DELETE FROM provider/i.test(sql)));
  });
});

test('five resources expose CRUD routes with the documented status codes', async () => {
  const item = { i_item_ID: 1, i_name_ID: 'Фильтр', i_number: 'A-1', manufacturer: '', category: '', description: '' };
  const car = { car_id: 5, brand: 'Toyota', model: 'Corolla', year_from: 2010, year_to: 2020 };
  const provider = { p_user_ID: 2, p_name: 'Поставщик', p_adress: 'Москва', p_phone: '+7' };
  const delivery = {
    d_delivery_ID: 3, d_provider_ID: 2, d_item_ID: 1, d_date: '2025-01-02',
    d_quantity: 4, d_price: '20.50', provider_name: provider.p_name, item_name: item.i_name_ID
  };
  const history = {
    ph_record: 4, ph_item_ID: 1, ph_date: '2025-01-02', ph_old_price: '20.00', ph_new_price: '20.50'
  };
  const pool = emptyPool({
    async execute(sql) {
      if (/FROM items WHERE i_item_ID = \?/i.test(sql)) return [[item], []];
      if (/FROM cars WHERE car_id = \?/i.test(sql)) return [[car], []];
      if (/SELECT .*FROM provider WHERE p_user_ID = \?/i.test(sql)) return [[provider], []];
      if (/SELECT d\.d_delivery_ID/i.test(sql)) return [[delivery], []];
      if (/SELECT .*FROM price_history WHERE ph_record = \?/i.test(sql)) return [[history], []];
      if (/INSERT INTO/i.test(sql)) return [{ insertId: 10, affectedRows: 1 }, []];
      if (/UPDATE/i.test(sql)) return [{ affectedRows: 1 }, []];
      if (/DELETE FROM/i.test(sql)) return [{ affectedRows: 1 }, []];
      if (/SELECT p_user_ID FROM provider/i.test(sql)) return [[provider], []];
      if (/SELECT i_item_ID FROM items/i.test(sql)) return [[item], []];
      if (/SELECT car_id FROM cars/i.test(sql)) return [[car], []];
      if (/^SELECT/i.test(sql)) return [[], []];
      throw new Error('Unexpected SQL');
    },
    async getConnection() {
      return {
        async beginTransaction() {},
        async execute(sql, values) {
          if (/FOR UPDATE/i.test(sql)) {
            return /FROM provider/i.test(sql) ? [[provider], []] : [[item], []];
          }
          if (/COUNT\(\*\)/i.test(sql)) return [[{ total: 0 }], []];
          return pool.execute(sql, values);
        },
        async commit() {},
        async rollback() {},
        release() {}
      };
    }
  });
  const json = (value, method) => ({
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value)
  });

  await withServer(pool, async (baseUrl) => {
    const cases = [
      ['GET', '/api/items', undefined, 200],
      ['GET', '/api/items/1', undefined, 200],
      ['POST', '/api/items', { i_name_ID: item.i_name_ID, i_number: item.i_number }, 201],
      ['PUT', '/api/items/1', { i_name_ID: item.i_name_ID, i_number: item.i_number }, 200],
      ['DELETE', '/api/items/1', undefined, 204],
      ['GET', '/api/cars', undefined, 200],
      ['GET', '/api/cars/5', undefined, 200],
      ['POST', '/api/cars', { brand: car.brand, model: car.model, year_from: car.year_from, year_to: car.year_to }, 201],
      ['PUT', '/api/cars/5', { brand: car.brand, model: car.model, year_from: car.year_from, year_to: car.year_to }, 200],
      ['DELETE', '/api/cars/5', undefined, 204],
      ['GET', '/api/providers', undefined, 200],
      ['GET', '/api/providers/2', undefined, 200],
      ['POST', '/api/providers', { p_name: provider.p_name, p_adress: provider.p_adress, p_phone: provider.p_phone }, 201],
      ['PUT', '/api/providers/2', { p_name: provider.p_name, p_adress: provider.p_adress, p_phone: provider.p_phone }, 200],
      ['DELETE', '/api/providers/2', undefined, 204],
      ['GET', '/api/deliveries', undefined, 200],
      ['GET', '/api/deliveries/3', undefined, 200],
      ['POST', '/api/deliveries', {
        d_provider_ID: 2, d_item_ID: 1, d_date: '2025-01-02', d_quantity: 4, d_price: '20.50'
      }, 201],
      ['PUT', '/api/deliveries/3', {
        d_provider_ID: 2, d_item_ID: 1, d_date: '2025-01-02', d_quantity: 4, d_price: '20.50'
      }, 200],
      ['DELETE', '/api/deliveries/3', undefined, 204],
      ['GET', '/api/price-history', undefined, 200],
      ['GET', '/api/price-history/4', undefined, 200],
      ['POST', '/api/price-history', {
        ph_item_ID: 1, ph_date: '2025-01-02', ph_old_price: '20.00', ph_new_price: '20.50'
      }, 201],
      ['POST', '/api/price-history/change', {
        ph_item_ID: 1, ph_date: '2025-01-02', ph_new_price: '20.50'
      }, 201],
      ['PUT', '/api/price-history/4', {
        ph_item_ID: 1, ph_date: '2025-01-02', ph_old_price: '20.00', ph_new_price: '20.50'
      }, 200],
      ['DELETE', '/api/price-history/4', undefined, 204]
    ];

    for (const [method, path, body, expectedStatus] of cases) {
      const response = await fetch(`${baseUrl}${path}`, body ? json(body, method) : { method });
      assert.equal(response.status, expectedStatus, `${method} ${path}`);
      if (expectedStatus === 204) assert.equal(await response.text(), '');
    }
  });
});
