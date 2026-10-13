const model = require('../models/adviserAdviseeModel');
const dashboardModel = require('../models/adviserDashboardModel');
const assignmentModel = require('../models/adviserAssignmentModel');

async function list(adviserId) {
  return dashboardModel.readSnapshot(async connection => {
    await dashboardModel.assertActiveAdviser(adviserId, connection);
    const students = new Map();
    for (const student of await assignmentModel.assignedStudents(adviserId, connection)) {
      students.set(student.id, { ...student, is_assigned: true, manuscripts: [] });
    }
    for (const row of await model.list(adviserId, connection)) {
      if (!students.has(row.student_id)) students.set(row.student_id, {
        id: row.student_id,
        name: (row.first_name + ' ' + row.last_name).trim(),
        program_name: row.program_name,
        department_name: row.department_name,
        is_assigned: false,
        manuscripts: [],
      });
      students.get(row.student_id).manuscripts.push({
        id: row.manuscript_id, title: row.title, status: row.status,
        latest_version: row.latest_version, author_role: row.author_role,
      });
    }
    return { total: students.size, students: [...students.values()] };
  });
}

module.exports = { list };
