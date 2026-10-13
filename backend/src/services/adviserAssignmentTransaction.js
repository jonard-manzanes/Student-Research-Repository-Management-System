const db = require('../db/database');
const { fail } = require('../validators/adviserAssignmentValidation');
async function transaction(run) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();
      const value = await run(connection);
      await connection.commit();
      return value;
    } catch (error) {
      await connection.rollback();
      if (['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(error.code) && attempt < 2) continue;
      if (error.code === 'ER_DUP_ENTRY') fail('This assignment or request has already changed. Refresh and try again.', 409);
      throw error;
    } finally { connection.release(); }
  }
}
module.exports = transaction;
