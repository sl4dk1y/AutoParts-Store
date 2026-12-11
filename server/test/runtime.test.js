const assert = require('node:assert/strict')
const test = require('node:test')
const { assertTestDatabase } = require('../lib/runtime')

const testConfig = {
  APP_MODE: 'test',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_NAME: 'details_store_test',
}

test('test mode accepts only the confirmed local test database', () => {
  assert.doesNotThrow(() => assertTestDatabase(testConfig, 'details_store_test'))
  assert.throws(() => assertTestDatabase({ ...testConfig, DB_NAME: 'details_store' }), /details_store_test/)
  assert.throws(() => assertTestDatabase(testConfig, 'details_store'), /другую базу/)
  assert.throws(() => assertTestDatabase({ ...testConfig, DB_HOST: 'db.example.com' }, 'details_store_test'), /локальному MySQL/)
  assert.throws(() => assertTestDatabase({ ...testConfig, DB_PORT: '3307' }, 'details_store_test'), /локальному MySQL/)
})

test('ordinary server mode does not apply the test database restriction', () => {
  assert.doesNotThrow(() => assertTestDatabase({ ...testConfig, APP_MODE: 'production' }, 'details_store'))
})
