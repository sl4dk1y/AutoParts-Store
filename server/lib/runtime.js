const TEST_DATABASE = 'details_store_test'
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

function assertTestDatabase(config, selectedDatabase) {
  if (config.APP_MODE !== 'test' && config.INTEGRATION_TEST !== '1') return

  if (!LOCAL_HOSTS.has(config.DB_HOST) || Number(config.DB_PORT) !== 3306) {
    throw new Error('Тестовый сервер может подключаться только к локальному MySQL на порту 3306.')
  }
  if (config.DB_NAME !== TEST_DATABASE) {
    throw new Error('Тестовый сервер может использовать только базу details_store_test.')
  }
  if (selectedDatabase !== undefined && selectedDatabase !== TEST_DATABASE) {
    throw new Error('MySQL выбрал другую базу. Тестовый сервер не будет запущен.')
  }
}

module.exports = { assertTestDatabase }
