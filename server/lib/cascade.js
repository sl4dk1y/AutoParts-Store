const { HttpError } = require('./validation');
const { parseCascadeConfirmation } = require('./validation');

async function deleteWithCascade(pool, options) {
  const confirmed = parseCascadeConfirmation(options.confirmation);
  const connection = await pool.getConnection();
  let transactionOpen = false;

  try {
    await connection.beginTransaction();
    transactionOpen = true;

    const [parents] = await connection.execute(options.lockSql, [options.id]);
    if (parents.length === 0) {
      await connection.rollback();
      transactionOpen = false;
      throw new HttpError(404, 'NOT_FOUND', 'Запись не найдена.');
    }

    const counts = {};
    for (const dependency of options.dependencies) {
      const [rows] = await connection.execute(dependency.sql, [options.id]);
      counts[dependency.name] = Number(rows[0].total);
    }

    const hasDependencies = Object.values(counts).some((count) => count > 0);
    if (hasDependencies && !confirmed) {
      await connection.rollback();
      transactionOpen = false;
      throw new HttpError(409, 'CASCADE_CONFIRMATION_REQUIRED', options.message, counts);
    }

    await connection.execute(options.deleteSql, [options.id]);
    await connection.commit();
    transactionOpen = false;
    return true;
  } catch (error) {
    if (transactionOpen) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { deleteWithCascade };
