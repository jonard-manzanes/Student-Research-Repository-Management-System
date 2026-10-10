const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const bcrypt = require("bcryptjs");
const db = require("../src/db/database");

const accounts = [
  { email: "student@evsu.edu.ph", firstName: "Student", lastName: "One", role: "student" },
  { email: "student2@evsu.edu.ph", firstName: "Student", lastName: "Two", role: "student" },
  { email: "student3@evsu.edu.ph", firstName: "Student", lastName: "Three", role: "student" },
  { email: "admin@evsu.edu.ph", firstName: "Admin", lastName: "Account", role: "admin" },
  { email: "head@evsu.edu.ph", firstName: "Department", lastName: "Head", role: "department_head" },
  { email: "adviser@evsu.edu.ph", firstName: "Adviser", lastName: "Account", role: "adviser" },
];

async function seedUsers(connection, hashPassword = (password) => bcrypt.hash(password, 12)) {
  const results = [];
  await connection.beginTransaction();
  try {
    for (const account of accounts) {
      const [existing] = await connection.execute("SELECT id FROM users WHERE email = ? LIMIT 1", [account.email]);
      if (existing.length) {
        results.push({ email: account.email, status: "skipped (already exists)" });
        continue;
      }
      const passwordHash = await hashPassword("Jonard@18");
      await connection.execute(
        "INSERT INTO users (first_name, last_name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, 1)",
        [account.firstName, account.lastName, account.email, passwordHash, account.role],
      );
      results.push({ email: account.email, role: account.role, status: "created" });
    }
    await connection.commit();
    return results;
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function main() {
  let connection;
  try {
    connection = await db.getConnection();
    const results = await seedUsers(connection);
    console.table(results);
    console.log("New accounts use password Jonard@18. Existing accounts are unchanged.");
    console.log("Assign department/program details separately where required by the workspace.");
  } catch (error) {
    console.error("User seeding failed:", error.code || error.message);
    process.exitCode = 1;
  } finally {
    if (connection) connection.release();
    await db.end();
  }
}

if (require.main === module) main();

module.exports = { accounts, seedUsers };
