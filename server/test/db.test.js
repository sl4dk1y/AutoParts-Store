const assert = require('node:assert/strict');
const test = require('node:test');
const { createPool } = require('../db');

const config = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'details_app',
  DB_PASSWORD: 'local-example-only',
  DB_NAME: 'details_store'
};

test('requires a configured password and rejects the root account', () => {
  assert.throws(() => createPool({ ...config, DB_PASSWORD: '' }), /DB_PASSWORD/);
  assert.throws(() => createPool({ ...config, DB_USER: 'root' }), /отдельную учётную запись/);
  assert.throws(() => createPool({ ...config, DB_PORT: '70000' }), /DB_PORT/);
});

test('keeps date and decimal values suitable for JSON responses', async () => {
  const pool = createPool(config);
  try {
    assert.equal(pool.pool.config.connectionConfig.dateStrings, true);
    assert.equal(pool.pool.config.connectionConfig.decimalNumbers, false);
    assert.equal(pool.pool.config.connectionConfig.user, 'details_app');
  } finally {
    await pool.end();
  }
});
