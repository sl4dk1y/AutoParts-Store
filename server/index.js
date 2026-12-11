const { createApp } = require('./app');
const { createPool } = require('./db');

async function start() {
  const port = Number(process.env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Параметр PORT должен быть целым числом от 1 до 65535.');
  }

  const pool = createPool();
  try {
    await pool.query('SELECT 1');
    if (process.env.INTEGRATION_TEST === '1') {
      const [[row]] = await pool.query('SELECT DATABASE() AS selectedDatabase');
      if (row.selectedDatabase !== 'details_store_test') {
        throw new Error('Для интеграционного теста выбрана не details_store_test.');
      }
    }
    console.log('Подключение к MySQL установлено.');
  } catch (error) {
    console.error('Не удалось подключиться к MySQL:', error.code || 'ошибка подключения');
    await pool.end();
    process.exitCode = 1;
    return;
  }

  const server = createApp({ pool }).listen(port, '127.0.0.1', () => {
    console.log(`Сервер запущен: http://127.0.0.1:${port}`);
  });

  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  }
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}

start().catch((error) => {
  const message = error.message || '';
  const safeConfigurationError = /^(Не заполнены параметры подключения:|Для приложения используйте отдельную учётную запись MySQL|Параметр (?:DB_PORT|PORT) должен быть)/.test(message);
  console.error('Не удалось запустить сервер:', safeConfigurationError ? message : (error.code || error.name || 'ошибка конфигурации'));
  process.exitCode = 1;
});
