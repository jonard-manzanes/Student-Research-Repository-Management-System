const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const db = require("../src/db/database");

const departments = [
  ["Education Department (Teacher Education)", [
    ["Bachelor of Elementary Education", "BEED"],
    ["Bachelor of Secondary Education major in Mathematics", "BSED MATH"],
    ["Bachelor of Secondary Education major in Science", "BSED SCIENCE"],
    ["Bachelor of Technical-Vocational Teacher Education major in Food and Service Management", "BTVTED-FSM"],
    ["Bachelor of Physical Education", "BPED"],
  ]],
  ["Engineering Department", [
    ["Bachelor of Science in Civil Engineering", "BSCE"],
    ["Bachelor of Science in Mechanical Engineering", "BSME"],
    ["Bachelor of Science in Electrical Engineering", "BSEE"],
  ]],
  ["Computer Studies Department", [["Bachelor of Science in Information Technology", "BSIT"]]],
  ["Technology Department (Industrial Technology & Hospitality)", [
    ["Bachelor of Science in Hospitality Management", "BSHM"],
    ["Bachelor of Science in Industrial Technology major in Culinary Arts", "BSINDTECH CA"],
    ["Bachelor of Science in Industrial Technology major in Electronics Technology", "BSINDTECH ET"],
  ]],
];
const departmentRenames = [
  ["Education Department", "Education Department (Teacher Education)"],
  ["Industrial Technology Department", "Technology Department (Industrial Technology & Hospitality)"],
];
const legacyProgramCodes = {
  "BSEd-Math": "BSED MATH",
  "BSEd-Science": "BSED SCIENCE",
  BTVTEd: "BTVTED-FSM",
  BSITech: "BSINDTECH ET",
  BSArts: "BSINDTECH CA",
};
async function main() {
  let connection;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    for (const [oldName, newName] of departmentRenames) {
      await connection.execute("UPDATE departments SET name = ? WHERE name = ?", [newName, oldName]);
    }
    for (const [name, programs] of departments) {
      await connection.execute("INSERT INTO departments (name) VALUES (?) ON DUPLICATE KEY UPDATE name = VALUES(name)", [name]);
      const [rows] = await connection.execute("SELECT id FROM departments WHERE name = ?", [name]);
      const departmentId = rows[0].id;
      for (const [programName, code] of programs) {
        const legacyCode = Object.keys(legacyProgramCodes).find((oldCode) => legacyProgramCodes[oldCode] === code);
        if (legacyCode) {
          await connection.execute(
            "UPDATE programs SET name = ?, code = ? WHERE department_id = ? AND code = ?",
            [programName, code, departmentId, legacyCode],
          );
        }
        const [existing] = await connection.execute(
          "SELECT id FROM programs WHERE department_id = ? AND code = ? LIMIT 1", [departmentId, code],
        );
        if (existing[0]) {
          await connection.execute("UPDATE programs SET name = ? WHERE id = ?", [programName, existing[0].id]);
        } else {
          await connection.execute(
            "INSERT INTO programs (department_id, name, code) VALUES (?, ?, ?)", [departmentId, programName, code],
          );
        }
      }
    }
    await connection.commit();
    console.log("Academic departments and programs seeded.");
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
