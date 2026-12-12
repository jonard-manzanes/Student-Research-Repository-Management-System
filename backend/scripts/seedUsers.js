const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const bcrypt = require("bcryptjs");
const db = require("../src/db/database");

const accounts = [
  { email: "leyven.delima@evsu.edu.ph", firstName: "Leyven", lastName: "Delima", password: "Leyven@18", role: "admin" },
  { email: "angelica.butad@evsu.edu.ph", firstName: "Angelica", lastName: "Butad", password: "Angelica@18", role: "department_head" },
  { email: "aira.cabase@evsu.edu.ph", firstName: "Aira", lastName: "Cabase", password: "AiraCabase@18", role: "adviser" },
  { email: "library.staff@evsu.edu.ph", firstName: "Library", lastName: "Staff", password: "LibraryStaff@18", role: "library_staff" },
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
      const passwordHash = await hashPassword(account.password);
      await connection.execute(
        "INSERT INTO users (first_name, last_name, email, password_hash, role, is_active, email_verified_at, account_status) VALUES (?, ?, ?, ?, ?, 1, NOW(), 'approved')",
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
    console.log("New accounts use their configured passwords. Existing accounts are unchanged.");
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
