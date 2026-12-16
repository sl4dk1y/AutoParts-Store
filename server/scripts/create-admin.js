const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');
const { Writable } = require('node:stream');
const { createPool } = require('../db');
const { hashPassword, credentials } = require('../lib/auth');

async function readPassword() {
  if (!stdin.isTTY) throw new Error('Для ввода пароля нужен интерактивный терминал.');
  stdout.write('Пароль (8–128 символов): ');
  const silent = new Writable({ write(chunk, encoding, callback) { callback(); } });
  const reader = readline.createInterface({ input: stdin, output: silent, terminal: true });
  try {
    return await reader.question('');
  } finally {
    reader.close();
    stdout.write('\n');
  }
}

async function main() {
  const reader = readline.createInterface({ input: stdin, output: stdout });
  let username, name;
  try {
    username = await reader.question('Логин администратора: ');
    name = await reader.question('Имя: ');
  } finally { reader.close(); }
  const password = await readPassword();
  const data = credentials({ username, name, password }, true);
  const pool = createPool();
  try {
    const hash = await hashPassword(data.password);
    await pool.execute(
      'INSERT INTO users (username, name, password_hash, role) VALUES (?, ?, ?, ?)',
      [data.username, data.name, hash, 'admin']
    );
    console.log('Администратор создан.');
  } finally { await pool.end(); }
}

main().catch((error) => {
  console.error(error.code === 'ER_DUP_ENTRY' ? 'Логин уже занят.' : 'Не удалось создать администратора. Проверьте ввод и подключение.');
  process.exitCode = 1;
});
