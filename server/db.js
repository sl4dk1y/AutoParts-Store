const mysql = require('mysql2/promise');

function createPool(config = process.env) {
  const required = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];
  const missing = required.filter((name) => config[name] === undefined || config[name] === '');
  if (missing.length > 0) {
    throw new Error(`Не заполнены параметры подключения: ${missing.join(', ')}`);
  }
  if (config.DB_USER.toLowerCase() === 'root') {
    throw new Error('Для приложения используйте отдельную учётную запись MySQL, а не root.');
  }
  const port = Number(config.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Параметр DB_PORT должен быть целым числом от 1 до 65535.');
  }

  return mysql.createPool({
    host: config.DB_HOST,
    port,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    dateStrings: true,
    decimalNumbers: false,
    supportBigNumbers: true,
    bigNumberStrings: true
  });
}

module.exports = { createPool };
