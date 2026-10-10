const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const db = require("../src/db/database");

const departments = [
  ["Engineering Department", [
    ["BS Electrical Engineering", "BSEE"],
    ["BS Civil Engineering", "BSCE"],
    ["BS Mechanical Engineering", "BSME"],
  ]],
  ["Education Department", [
    ["BSEd Major in Mathematics", "BSEd-Math"],
    ["BSEd Major in Science", "BSEd-Science"],
    ["Bachelor of Technical-Vocational Teacher Education", "BTVTEd"],
  ]],
  ["Computer Studies Department", [["BS Information Technology", "BSIT"]]],
  ["Industrial Technology Department", [
    ["BS Hospitality Management", "BSHM"],
    ["BS Industrial Technology", "BSITech"],
    ["BS Culinary Arts", "BSArts"],
  ]],
];
const emails = ["student@evsu.edu.ph", "student2@evsu.edu.ph", "student3@evsu.edu.ph", "adviser@evsu.edu.ph", "head@evsu.edu.ph"];

async function main() {
  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    // Require the expected demo accounts before making any academic changes.
    const placeholders = emails.map(() => "?").join(", ");
    const [users] = await connection.execute(
      `SELECT email, role FROM users WHERE email IN (${placeholders}) FOR UPDATE`, emails,
    );
    for (const email of emails) {
      const role = email.startsWith("student") ? "student" : email.startsWith("head") ? "department_head" : "adviser";
      if (!users.some((user) => user.email === email && user.role === role)) {
        throw new Error(`Expected ${role} account ${email}. Run seed:users first.`);
      }
    }
    let engineeringId, engineeringProgramId;
    for (const [name, programs] of departments) {
      await connection.execute("INSERT INTO departments (name) VALUES (?) ON DUPLICATE KEY UPDATE name = VALUES(name)", [name]);
      const [rows] = await connection.execute("SELECT id FROM departments WHERE name = ?", [name]);
      const departmentId = rows[0].id;
      for (const [programName, code] of programs) {
        const [existing] = await connection.execute(
          "SELECT id FROM programs WHERE department_id = ? AND code = ? LIMIT 1", [departmentId, code],
        );
        let programId = existing[0]?.id;
        if (!programId) {
          const [result] = await connection.execute(
            "INSERT INTO programs (department_id, name, code) VALUES (?, ?, ?)", [departmentId, programName, code],
          );
          programId = result.insertId;
        }
        if (name === "Engineering Department" && code === "BSEE") {
          engineeringId = departmentId;
          engineeringProgramId = programId;
        }
      }
    }
    await connection.execute(
      `UPDATE users SET department_id = ?, program_id = ? WHERE email IN (${placeholders})`,
      [engineeringId, engineeringProgramId, ...emails],
    );
    const [assigned] = await connection.execute(
      `SELECT u.email, u.role, u.department_id, d.name AS department, p.code AS program
       FROM users u JOIN departments d ON d.id = u.department_id
       JOIN programs p ON p.id = u.program_id WHERE u.email IN (${placeholders})`, emails,
    );
    if (assigned.length !== emails.length || assigned.some((user) => user.department_id !== engineeringId)) {
      throw new Error("Department assignment verification failed");
    }
    await connection.commit();
    console.table(assigned);
    console.log("Academic records seeded; all five accounts share Engineering Department and BSEE.");
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Academic seeding failed:", error.code || error.message);
    process.exitCode = 1;
  } finally {
    if (connection) connection.release();
    await db.end();
  }
}

main();
