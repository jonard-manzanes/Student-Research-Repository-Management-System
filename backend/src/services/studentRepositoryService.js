const student = require('../models/studentManuscriptModel');
const repository = require('../models/studentRepositoryModel');
function read(studentId,operation) {
  return student.readSnapshot(async connection => {
    const [accounts] = await connection.execute("SELECT id FROM users WHERE id = ? AND role IN ('student', 'adviser') AND is_active = 1 LIMIT 1", [studentId]);
    if (!accounts.length) {
      const error = new Error('An active student or adviser account is required.');
      error.statusCode = 403;
      throw error;
    }
    return operation(connection);
  });
}
exports.list = (studentId,query) => read(studentId,connection => repository.list(query,connection));
exports.detail = (studentId,id) => read(studentId,connection => repository.detail(id,connection));
exports.file = (studentId,id) => read(studentId,connection => repository.file(id,connection));
