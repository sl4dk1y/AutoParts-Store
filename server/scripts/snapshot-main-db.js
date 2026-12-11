const mysql = require('mysql2/promise')
const { createHash } = require('node:crypto')

const TABLES = ['provider', 'items', 'deliveries', 'price_history']

async function snapshotMainDatabase() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
    dateStrings: true
  })

  try {
    const [[databaseRow]] = await connection.query('SELECT DATABASE() AS selectedDatabase')
    if (databaseRow.selectedDatabase !== 'details_store') {
      throw new Error('В .env выбрана не основная база details_store.')
    }

    const snapshot = {}
    const counts = {}

    for (const table of TABLES) {
      const [primaryKeys] = await connection.execute(
        `SELECT COLUMN_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_KEY = 'PRI'
         ORDER BY ORDINAL_POSITION`,
        [table]
      )
      if (primaryKeys.length === 0) {
        throw new Error(`В таблице ${table} не найден первичный ключ.`)
      }

      const quoteIdentifier = (value) => `\`${String(value).replaceAll('`', '``')}\``
      const orderBy = primaryKeys
        .map(({ COLUMN_NAME }) => quoteIdentifier(COLUMN_NAME))
        .join(', ')
      const [rows] = await connection.query(
        `SELECT * FROM ${quoteIdentifier(table)} ORDER BY ${orderBy}`
      )
      snapshot[table] = rows
      counts[table] = rows.length
    }

    const sha256 = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex')
    console.log(JSON.stringify({
      database: databaseRow.selectedDatabase,
      counts,
      total: Object.values(counts).reduce((sum, count) => sum + count, 0),
      sha256
    }))
  } finally {
    await connection.end()
  }
}

snapshotMainDatabase().catch((error) => {
  const message = error.message?.startsWith('В .env выбрана не основная база')
    || error.message?.startsWith('В таблице ')
    ? error.message
    : 'Не удалось создать контрольный снимок основной базы. Проверьте локальное подключение.'
  console.error(message)
  process.exitCode = 1
})
