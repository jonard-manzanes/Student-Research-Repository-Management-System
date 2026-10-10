const student = require('../models/studentManuscriptModel');
const repository = require('../models/studentRepositoryModel');
function read(studentId,operation) {
  return student.readSnapshot(async connection => {
    await student.assertActiveStudent(studentId,connection);
    return operation(connection);
  });
}
exports.list = (studentId,query) => read(studentId,connection => repository.list(query,connection));
exports.detail = (studentId,id) => read(studentId,connection => repository.detail(id,connection));
exports.file = (studentId,id) => read(studentId,connection => repository.file(id,connection));
