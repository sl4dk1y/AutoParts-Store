const { createApp } = require('./app');
const { createPool } = require('./db');
const { assertTestDatabase } = require('./lib/runtime');

async function start() {
  const port = Number(process.env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Параметр PORT должен быть целым числом от 1 до 65535.');
  }

  assertTestDatabase(process.env);
  const pool = createPool();
  try {
    const [[row]] = await pool.query('SELECT DATABASE() AS selectedDatabase');
    assertTestDatabase(process.env, row.selectedDatabase);
    console.log(process.env.APP_MODE === 'test'
      ? 'Подключение проверено: details_store_test.'
      : 'Подключение к MySQL установлено.');
  } catch (error) {
    const safeTestError = /^(Тестовый сервер|MySQL выбрал другую базу)/.test(error.message || '');
    console.error('Не удалось подключиться к MySQL:', safeTestError ? error.message : (error.code || 'ошибка подключения'));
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
  const safeConfigurationError = /^(Не заполнены параметры подключения:|Для приложения используйте отдельную учётную запись MySQL|Параметр (?:DB_PORT|PORT) должен быть|Тестовый сервер|MySQL выбрал другую базу)/.test(message);
  console.error('Не удалось запустить сервер:', safeConfigurationError ? message : (error.code || error.name || 'ошибка конфигурации'));
  process.exitCode = 1;
});
