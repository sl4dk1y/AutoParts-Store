const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { createPool } = require('../db');

const TEST_DATABASE = 'details_store_test';
const API_URL = 'http://127.0.0.1:4001';
const SERVER_DIRECTORY = path.resolve(__dirname, '..');
const TABLES = {
  provider: { id: 'p_user_ID' },
  items: { id: 'i_item_ID' },
  deliveries: { id: 'd_delivery_ID' },
  price_history: { id: 'ph_record' }
};
const TABLE_NAMES = Object.keys(TABLES);
const WRITE_METHODS = new Set(['POST', 'PUT', 'DELETE']);
const created = Object.fromEntries(TABLE_NAMES.map((name) => [name, new Set()]));

if (process.env.DB_NAME !== TEST_DATABASE) {
  throw new Error('Интеграционные тесты остановлены: DB_NAME должен быть details_store_test.');
}

const pool = createPool();
let serverProcess;
let mainSnapshotBefore;
let testSnapshotBefore;
let testCountsBefore;
let testDatabaseVerified = false;

async function assertTestDatabase() {
  const [[row]] = await pool.query('SELECT DATABASE() AS selectedDatabase');
  assert.equal(row.selectedDatabase, TEST_DATABASE, 'Запись разрешена только в details_store_test.');
  testDatabaseVerified = true;
}

async function schemaSnapshot(schemaName) {
  const params = [schemaName, ...TABLE_NAMES];
  const [encoding] = await pool.execute(
    `SELECT SCHEMA_NAME, DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME
     FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?`, [schemaName]
  );
  const [tables] = await pool.execute(
    `SELECT TABLE_NAME, ENGINE, TABLE_COLLATION, CREATE_OPTIONS FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME IN (?, ?, ?, ?)
     ORDER BY TABLE_NAME`, params
  );
  const [columns] = await pool.execute(
    `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, ORDINAL_POSITION
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?)
     ORDER BY TABLE_NAME, ORDINAL_POSITION`, params
  );
  const [keys] = await pool.execute(
    `SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME,
       REFERENCED_COLUMN_NAME, ORDINAL_POSITION
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?)
     ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`, params
  );
  const [indexes] = await pool.execute(
    `SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME,
       COLLATION, SUB_PART, INDEX_TYPE
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?)
     ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`, params
  );
  const [foreignKeyRules] = await pool.execute(
    `SELECT TABLE_NAME, CONSTRAINT_NAME, UPDATE_RULE, DELETE_RULE
     FROM information_schema.REFERENTIAL_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?, ?)
     ORDER BY TABLE_NAME, CONSTRAINT_NAME`, params
  );
  return { encoding: encoding[0], tables, columns, keys, indexes, foreignKeyRules };
}

async function rowCounts(schemaName) {
  const rows = [];
  for (const tableName of TABLE_NAMES) {
    const [[row]] = await pool.query(`SELECT COUNT(*) AS total FROM \`${schemaName}\`.\`${tableName}\``);
    rows.push(Number(row.total));
  }
  return rows;
}

async function readDatabaseSnapshot(schemaName) {
  const hash = createHash('sha256');
  for (const [tableName, definition] of Object.entries(TABLES)) {
    const [rows] = await pool.query(
      `SELECT * FROM \`${schemaName}\`.\`${tableName}\` ORDER BY \`${definition.id}\``
    );
    hash.update(JSON.stringify(rows));
  }
  return hash.digest('hex');
}

function schemaStructure(snapshot) {
  return {
    tables: snapshot.tables.map(({ TABLE_COLLATION, ...table }) => table),
    columns: snapshot.columns,
    keys: snapshot.keys,
    indexes: snapshot.indexes,
    foreignKeyRules: snapshot.foreignKeyRules
  };
}

function schemaCharacterSets(snapshot) {
  return {
    defaultCharacterSet: snapshot.encoding.DEFAULT_CHARACTER_SET_NAME,
    tables: snapshot.tables.map(({ TABLE_NAME, TABLE_COLLATION }) => ({
      table: TABLE_NAME,
      characterSet: TABLE_COLLATION?.split('_')[0]
    }))
  };
}

function collationDifferences(mainSchema, testSchema) {
  const differences = [];
  if (mainSchema.encoding.DEFAULT_COLLATION_NAME !== testSchema.encoding.DEFAULT_COLLATION_NAME) {
    differences.push(`схема: ${mainSchema.encoding.DEFAULT_COLLATION_NAME} / ${testSchema.encoding.DEFAULT_COLLATION_NAME}`);
  }
  for (let index = 0; index < mainSchema.tables.length; index += 1) {
    const mainTable = mainSchema.tables[index];
    const testTable = testSchema.tables[index];
    if (mainTable.TABLE_COLLATION !== testTable.TABLE_COLLATION) {
      differences.push(`${mainTable.TABLE_NAME}: ${mainTable.TABLE_COLLATION} / ${testTable.TABLE_COLLATION}`);
    }
  }
  return differences;
}

function startTestServer() {
  return new Promise((resolve, reject) => {
    const allowedEnvironment = {
      PATH: process.env.PATH || '/usr/bin:/bin',
      PORT: '4001',
      DB_HOST: process.env.DB_HOST,
      DB_PORT: process.env.DB_PORT,
      DB_USER: process.env.DB_USER,
      DB_PASSWORD: process.env.DB_PASSWORD,
      DB_NAME: TEST_DATABASE,
      INTEGRATION_TEST: '1'
    };
    serverProcess = spawn(process.execPath, ['index.js'], {
      cwd: SERVER_DIRECTORY,
      env: allowedEnvironment,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let started = false;
    let settled = false;
    let failureCode = 'SERVER_START_FAILED';
    const timeout = setTimeout(() => finish(new Error('Тестовый сервер не запустился на порту 4001.')), 10000);
    function finish(error) {
      if (settled) return;
      if (!error && !started) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    }

    serverProcess.stdout.setEncoding('utf8');
    serverProcess.stdout.on('data', (text) => {
      if (text.includes('Сервер запущен: http://127.0.0.1:4001')) {
        started = true;
        finish();
      }
    });
    serverProcess.stderr.setEncoding('utf8');
    serverProcess.stderr.on('data', (text) => {
      const match = text.match(/(ER_[A-Z_]+|EADDRINUSE)/);
      if (match) failureCode = match[1];
    });
    serverProcess.once('error', () => finish(new Error(failureCode)));
    serverProcess.once('exit', (code) => {
      if (!started) finish(new Error(`${failureCode}; код завершения ${code}`));
    });
  });
}

async function request(method, route, body) {
  if (WRITE_METHODS.has(method)) await assertTestDatabase();
  const response = await fetch(`${API_URL}${route}`, {
    method,
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  });
  const text = await response.text();
  let responseBody = null;
  if (text) {
    try { responseBody = JSON.parse(text); }
    catch { throw new Error(`${method} ${route}: сервер вернул не JSON.`); }
  }
  return { status: response.status, body: responseBody };
}

async function createRecord(resource, route, payload, idField) {
  const result = await request('POST', route, payload);
  assert.equal(result.status, 201, `POST ${route}`);
  assert.ok(Number.isInteger(result.body[idField]), `POST ${route} вернул идентификатор`);
  created[resource].add(result.body[idField]);
  return result.body;
}

async function unusedId(tableName) {
  const idField = TABLES[tableName].id;
  for (let candidate = 2147483647; candidate > 2147483500; candidate -= 1) {
    const [rows] = await pool.execute(
      `SELECT \`${idField}\` FROM \`${tableName}\` WHERE \`${idField}\` = ?`, [candidate]
    );
    if (rows.length === 0) return candidate;
  }
  throw new Error(`Не удалось подобрать свободный ID для ${tableName}.`);
}

async function cleanupCreatedRecords() {
  const routes = [
    ['deliveries', '/api/deliveries'],
    ['price_history', '/api/price-history'],
    ['provider', '/api/providers'],
    ['items', '/api/items']
  ];
  let routeCleanupFailed = false;

  for (const [resource, route] of routes) {
    for (const id of created[resource]) {
      try {
        const result = await request('DELETE', `${route}/${id}`);
        if (result.status !== 204 && result.status !== 404) routeCleanupFailed = true;
      } catch {
        routeCleanupFailed = true;
      }
    }
  }

  if (routeCleanupFailed) {
    await assertTestDatabase();
    for (const [tableName, idField] of [
      ['deliveries', 'd_delivery_ID'],
      ['price_history', 'ph_record'],
      ['provider', 'p_user_ID'],
      ['items', 'i_item_ID']
    ]) {
      for (const id of created[tableName]) {
        await pool.execute(`DELETE FROM \`${tableName}\` WHERE \`${idField}\` = ?`, [id]);
      }
    }
  }

  await assertTestDatabase();
  for (const [tableName, definition] of Object.entries(TABLES)) {
    for (const id of created[tableName]) {
      const [rows] = await pool.execute(
        `SELECT \`${definition.id}\` FROM \`${tableName}\` WHERE \`${definition.id}\` = ?`, [id]
      );
      assert.equal(rows.length, 0, `Созданная тестом запись ${tableName}:${id} удалена`);
    }
  }
}

before(async (context) => {
  await assertTestDatabase();

  const mainSchema = await schemaSnapshot('details_store');
  const testSchema = await schemaSnapshot(TEST_DATABASE);
  assert.deepEqual(schemaStructure(testSchema), schemaStructure(mainSchema), 'Структура таблиц, ключи, индексы и внешние ключи должны совпадать.');
  assert.deepEqual(schemaCharacterSets(testSchema), schemaCharacterSets(mainSchema), 'Кодировка схем и таблиц должна совпадать.');
  const collations = collationDifferences(mainSchema, testSchema);
  if (collations.length > 0) {
    context.diagnostic(`Различаются правила сортировки (сначала основная, затем тестовая): ${collations.join('; ')}`);
  }
  assert.deepEqual(await rowCounts('details_store'), [4, 5, 5, 5], 'Основная база содержит 19 исходных записей.');
  testCountsBefore = await rowCounts(TEST_DATABASE);
  testSnapshotBefore = await readDatabaseSnapshot(TEST_DATABASE);
  mainSnapshotBefore = await readDatabaseSnapshot('details_store');

  await startTestServer();
  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { status: 'ok', database: 'available' });
});

after(async () => {
  try {
    if (testDatabaseVerified && TABLE_NAMES.some((name) => created[name].size > 0)) {
      await cleanupCreatedRecords();
    }
    if (mainSnapshotBefore) {
      assert.deepEqual(await rowCounts('details_store'), [4, 5, 5, 5]);
      assert.equal(await readDatabaseSnapshot('details_store'), mainSnapshotBefore, 'Содержимое основной базы не изменилось.');
    }
    if (testSnapshotBefore && testCountsBefore) {
      assert.deepEqual(await rowCounts(TEST_DATABASE), testCountsBefore, 'Исходное число записей тестовой базы восстановлено.');
      assert.equal(await readDatabaseSnapshot(TEST_DATABASE), testSnapshotBefore, 'Исходное содержимое тестовой базы восстановлено после очистки.');
    }
  } finally {
    if (serverProcess && serverProcess.exitCode === null) {
      serverProcess.kill('SIGTERM');
      await new Promise((resolve) => serverProcess.once('exit', resolve));
    }
    await pool.end();
  }
});

test('проверяет health, отсутствующие записи и некорректные запросы', async () => {
  const missing = {};
  for (const tableName of TABLE_NAMES) missing[tableName] = await unusedId(tableName);

  const detailRoutes = [
    `/api/items/${missing.items}`,
    `/api/providers/${missing.provider}`,
    `/api/deliveries/${missing.deliveries}`,
    `/api/price-history/${missing.price_history}`
  ];
  for (const route of detailRoutes) assert.equal((await request('GET', route)).status, 404);

  assert.equal((await request('GET', '/api/items/not-an-id')).status, 400);
  assert.equal((await request('GET', `/api/items?q=${'x'.repeat(256)}`)).status, 400);
  assert.equal((await request('GET', '/api/price-history?itemId=bad')).status, 400);
  assert.equal((await request('GET', '/api/not-a-route')).status, 404);

  const invalidBodies = [
    ['/api/items', { i_name_ID: ' ', i_number: 'A-1' }],
    ['/api/providers', { p_name: 'Поставщик', p_adress: 'Москва', p_phone: '1'.repeat(21) }],
    ['/api/deliveries', { d_provider_ID: 1, d_item_ID: 1, d_date: '2023-02-29', d_quantity: 0, d_price: '1.00' }],
    ['/api/price-history', { ph_item_ID: 1, ph_date: '2025-01-01', ph_old_price: '-1.00', ph_new_price: '1.00' }]
  ];
  for (const [route, body] of invalidBodies) assert.equal((await request('POST', route, body)).status, 400, route);
});

test('выполняет CRUD деталей и параметризует поиск', async () => {
  const tag = randomUUID();
  const item = await createRecord('items', '/api/items', {
    i_name_ID: `Тестовая деталь ${tag}`,
    i_number: `TEST-${tag}`
  }, 'i_item_ID');

  const list = await request('GET', '/api/items');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((row) => row.i_item_ID === item.i_item_ID));
  assert.equal((await request('GET', `/api/items/${item.i_item_ID}`)).status, 200);
  assert.ok((await request('GET', `/api/items?q=${encodeURIComponent(item.i_name_ID)}`)).body.some((row) => row.i_item_ID === item.i_item_ID));
  assert.ok((await request('GET', `/api/items?q=${encodeURIComponent(item.i_number)}`)).body.some((row) => row.i_item_ID === item.i_item_ID));

  const injection = await request('GET', `/api/items?q=${encodeURIComponent("%' OR 1=1 -- ")}`);
  assert.equal(injection.status, 200);
  assert.equal(injection.body.length, 0, 'параметр поиска не должен превратиться в SQL-условие');

  const updated = { i_name_ID: `Изменённая деталь ${tag}`, i_number: `TEST-EDIT-${tag}` };
  const put = await request('PUT', `/api/items/${item.i_item_ID}`, updated);
  assert.equal(put.status, 200);
  assert.equal(put.body.i_number, updated.i_number);
  assert.equal((await request('DELETE', `/api/items/${item.i_item_ID}`)).status, 204);
  assert.equal((await request('GET', `/api/items/${item.i_item_ID}`)).status, 404);
});

test('выполняет CRUD поставщиков', async () => {
  const tag = randomUUID();
  const provider = await createRecord('provider', '/api/providers', {
    p_name: `Тестовый поставщик ${tag}`,
    p_adress: `Тестовый адрес ${tag}`,
    p_phone: '+70000000000'
  }, 'p_user_ID');
  const list = await request('GET', '/api/providers');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((row) => row.p_user_ID === provider.p_user_ID));
  assert.equal((await request('GET', `/api/providers/${provider.p_user_ID}`)).status, 200);

  const updated = { p_name: `Обновлённый поставщик ${tag}`, p_adress: `Новый адрес ${tag}`, p_phone: '+70000000001' };
  const put = await request('PUT', `/api/providers/${provider.p_user_ID}`, updated);
  assert.equal(put.status, 200);
  assert.equal(put.body.p_name, updated.p_name);
  assert.equal((await request('DELETE', `/api/providers/${provider.p_user_ID}`)).status, 204);
  assert.equal((await request('GET', `/api/providers/${provider.p_user_ID}`)).status, 404);
});

test('выполняет CRUD поставок, JOIN, проверку дат, цены и внешнего ключа', async () => {
  const tag = randomUUID();
  const provider = await createRecord('provider', '/api/providers', {
    p_name: `Поставщик поставки ${tag}`, p_adress: `Адрес ${tag}`, p_phone: '+70000000002'
  }, 'p_user_ID');
  const item = await createRecord('items', '/api/items', {
    i_name_ID: `Деталь поставки ${tag}`, i_number: `DEL-${tag}`
  }, 'i_item_ID');
  const delivery = await createRecord('deliveries', '/api/deliveries', {
    d_provider_ID: provider.p_user_ID, d_item_ID: item.i_item_ID,
    d_date: '2024-02-29', d_quantity: 2, d_price: '0.10'
  }, 'd_delivery_ID');
  assert.equal(delivery.d_date, '2024-02-29');
  assert.equal(delivery.d_price, '0.10');

  const list = await request('GET', '/api/deliveries');
  assert.equal(list.status, 200);
  const joined = list.body.find((row) => row.d_delivery_ID === delivery.d_delivery_ID);
  assert.ok(joined);
  assert.equal(joined.provider_name, provider.p_name);
  assert.equal(joined.item_name, item.i_name_ID);
  const detail = await request('GET', `/api/deliveries/${delivery.d_delivery_ID}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.d_price, '0.10');

  const updated = {
    d_provider_ID: provider.p_user_ID, d_item_ID: item.i_item_ID,
    d_date: '2025-01-31', d_quantity: 3, d_price: '99999999.99'
  };
  const put = await request('PUT', `/api/deliveries/${delivery.d_delivery_ID}`, updated);
  assert.equal(put.status, 200);
  assert.equal(put.body.d_date, updated.d_date);
  assert.equal(put.body.d_price, updated.d_price);

  const missingProvider = await unusedId('provider');
  assert.equal((await request('POST', '/api/deliveries', { ...updated, d_provider_ID: missingProvider })).status, 409);
  await assertTestDatabase();
  await assert.rejects(
    pool.execute(
      'INSERT INTO deliveries (d_provider_ID, d_item_ID, d_date, d_quantity, d_price) VALUES (?, ?, ?, ?, ?)',
      [missingProvider, item.i_item_ID, '2025-01-31', 1, '1.00']
    ),
    (error) => error.code === 'ER_NO_REFERENCED_ROW_2'
  );

  assert.equal((await request('DELETE', `/api/deliveries/${delivery.d_delivery_ID}`)).status, 204);
  assert.equal((await request('GET', `/api/deliveries/${delivery.d_delivery_ID}`)).status, 404);
});

test('выполняет CRUD истории цен, фильтр, формат DECIMAL и внешний ключ', async () => {
  const tag = randomUUID();
  const item = await createRecord('items', '/api/items', {
    i_name_ID: `Деталь истории ${tag}`, i_number: `PH-${tag}`
  }, 'i_item_ID');
  const record = await createRecord('price_history', '/api/price-history', {
    ph_item_ID: item.i_item_ID, ph_date: '2024-02-29',
    ph_old_price: '0.10', ph_new_price: '99999999.99'
  }, 'ph_record');
  assert.equal(record.ph_old_price, '0.10');
  assert.equal(record.ph_new_price, '99999999.99');

  const list = await request('GET', '/api/price-history');
  assert.equal(list.status, 200);
  assert.ok(list.body.some((row) => row.ph_record === record.ph_record));
  const filtered = await request('GET', `/api/price-history?itemId=${item.i_item_ID}`);
  assert.equal(filtered.status, 200);
  assert.ok(filtered.body.length > 0);
  assert.ok(filtered.body.every((row) => row.ph_item_ID === item.i_item_ID));
  const detail = await request('GET', `/api/price-history/${record.ph_record}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.ph_date, '2024-02-29');
  assert.equal(detail.body.ph_new_price, '99999999.99');

  const put = await request('PUT', `/api/price-history/${record.ph_record}`, {
    ph_item_ID: item.i_item_ID, ph_date: '2025-01-31', ph_old_price: '1.00', ph_new_price: '1.01'
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.ph_date, '2025-01-31');
  assert.equal(put.body.ph_old_price, '1.00');

  const missingItem = await unusedId('items');
  assert.equal((await request('POST', '/api/price-history', {
    ph_item_ID: missingItem, ph_date: '2025-01-31', ph_old_price: '1.00', ph_new_price: '1.01'
  })).status, 409);
  await assertTestDatabase();
  await assert.rejects(
    pool.execute(
      'INSERT INTO price_history (ph_item_ID, ph_date, ph_old_price, ph_new_price) VALUES (?, ?, ?, ?)',
      [missingItem, '2025-01-31', '1.00', '1.01']
    ),
    (error) => error.code === 'ER_NO_REFERENCED_ROW_2'
  );

  assert.equal((await request('DELETE', `/api/price-history/${record.ph_record}`)).status, 204);
  assert.equal((await request('GET', `/api/price-history/${record.ph_record}`)).status, 404);
});

test('требует подтверждение перед каскадом и затем удаляет зависимые записи', async () => {
  const itemTag = randomUUID();
  const provider = await createRecord('provider', '/api/providers', {
    p_name: `Каскадный поставщик ${itemTag}`, p_adress: `Адрес ${itemTag}`, p_phone: '+70000000003'
  }, 'p_user_ID');
  const item = await createRecord('items', '/api/items', {
    i_name_ID: `Каскадная деталь ${itemTag}`, i_number: `CAS-I-${itemTag}`
  }, 'i_item_ID');
  const delivery = await createRecord('deliveries', '/api/deliveries', {
    d_provider_ID: provider.p_user_ID, d_item_ID: item.i_item_ID,
    d_date: '2025-01-01', d_quantity: 1, d_price: '10.00'
  }, 'd_delivery_ID');
  const history = await createRecord('price_history', '/api/price-history', {
    ph_item_ID: item.i_item_ID, ph_date: '2025-01-01', ph_old_price: '10.00', ph_new_price: '11.00'
  }, 'ph_record');

  const itemDetail = await request('GET', `/api/items/${item.i_item_ID}`);
  assert.ok(itemDetail.body.deliveries.some((row) => row.d_delivery_ID === delivery.d_delivery_ID));
  assert.ok(itemDetail.body.price_history.some((row) => row.ph_record === history.ph_record));
  const unconfirmedItemDelete = await request('DELETE', `/api/items/${item.i_item_ID}`);
  assert.equal(unconfirmedItemDelete.status, 409);
  assert.deepEqual(unconfirmedItemDelete.body.error.details, { deliveries: 1, price_history: 1 });
  assert.equal((await request('GET', `/api/items/${item.i_item_ID}`)).status, 200);
  assert.equal((await request('DELETE', `/api/items/${item.i_item_ID}?confirmCascade=true`)).status, 204);
  assert.equal((await request('GET', `/api/deliveries/${delivery.d_delivery_ID}`)).status, 404);
  assert.equal((await request('GET', `/api/price-history/${history.ph_record}`)).status, 404);

  const providerTag = randomUUID();
  const cascadeProvider = await createRecord('provider', '/api/providers', {
    p_name: `Каскадный поставщик ${providerTag}`, p_adress: `Адрес ${providerTag}`, p_phone: '+70000000004'
  }, 'p_user_ID');
  const providerItem = await createRecord('items', '/api/items', {
    i_name_ID: `Деталь поставщика ${providerTag}`, i_number: `CAS-P-${providerTag}`
  }, 'i_item_ID');
  const providerDelivery = await createRecord('deliveries', '/api/deliveries', {
    d_provider_ID: cascadeProvider.p_user_ID, d_item_ID: providerItem.i_item_ID,
    d_date: '2025-01-02', d_quantity: 1, d_price: '12.00'
  }, 'd_delivery_ID');

  const unconfirmedProviderDelete = await request('DELETE', `/api/providers/${cascadeProvider.p_user_ID}`);
  assert.equal(unconfirmedProviderDelete.status, 409);
  assert.deepEqual(unconfirmedProviderDelete.body.error.details, { deliveries: 1 });
  assert.equal((await request('GET', `/api/deliveries/${providerDelivery.d_delivery_ID}`)).status, 200);
  assert.equal((await request('DELETE', `/api/providers/${cascadeProvider.p_user_ID}?confirmCascade=true`)).status, 204);
  assert.equal((await request('GET', `/api/deliveries/${providerDelivery.d_delivery_ID}`)).status, 404);
});
