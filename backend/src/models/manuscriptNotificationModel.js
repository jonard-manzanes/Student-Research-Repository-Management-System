/** Notify the owner and recorded coauthors once each, within the caller's transaction. */
async function notifyStudents(connection, manuscriptId, leadStudentId, title, message, type) {
  const [members] = await connection.execute(
    'SELECT student_id FROM manuscript_members WHERE manuscript_id = ?', [manuscriptId],
  );
  const recipients = new Set([leadStudentId, ...members.map(member => member.student_id)]);
  for (const studentId of recipients) {
    await connection.execute(
      'INSERT INTO notifications (user_id, manuscript_id, title, message, type, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [studentId, manuscriptId, title, message, type],
    );
  }
}

module.exports = { notifyStudents };
