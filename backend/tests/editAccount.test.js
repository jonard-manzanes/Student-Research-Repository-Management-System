const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../src/db/database");
const routes = require("../src/routes/authRoutes");

test("account edits validate names, restrict identity fields and update only the active caller", async () => {
  const original = db.execute, secret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "edit-account-test";
  const app = express();
  app.use(express.json()); app.use("/api/auth", routes);
  app.use((error, req, res, next) => res.status(500).json({ success: false }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  let mode = "ok", writes = 0;
  db.execute = async (sql, args) => {
    if (mode === "error") throw new Error("database unavailable");
    if (sql.startsWith("UPDATE")) {
      writes++;
      if (args.length === 4) {
        assert.equal(sql, "UPDATE users SET first_name = ?, last_name = ?, student_number = ? WHERE id = ? AND is_active = 1 AND role = 'student'");
        assert.deepEqual(args, ["New", "Name", "2026-00123", 7]);
      } else {
        assert.equal(sql, "UPDATE users SET first_name = ?, last_name = ? WHERE id = ? AND is_active = 1");
        assert.deepEqual(args, ["New", "Name", 7]);
      }
      return [{ affectedRows: mode === "inactive" ? 0 : 1 }];
    }
    assert.deepEqual(args, [7]);
    return [[{ id: 7, first_name: "New", last_name: "Name", student_number: "2026-00123", email: "original@evsu.edu.ph", role: "student", is_active: 1 }]];
  };
  const valid = { first_name: " New ", last_name: " Name ", id: 999, role: "administrator", email: "other@evsu.edu.ph" };
  async function request(body, role) {
    const headers = { "Content-Type": "application/json" };
    if (role) headers.Authorization = "Bearer " + jwt.sign({ id: 7, email: "original@evsu.edu.ph", role }, process.env.JWT_SECRET);
    return fetch(`http://127.0.0.1:${server.address().port}/api/auth/me`, { method: "PATCH", headers, body: JSON.stringify(body) });
  }
  try {
    assert.equal((await request(valid)).status, 401);
    for (const body of [{}, { first_name: " ", last_name: "Name" }, { first_name: 7, last_name: "Name" }, { first_name: "x".repeat(101), last_name: "Name" }]) {
      assert.equal((await request(body, "student")).status, 400);
    }
    assert.equal(writes, 0);
    for (const role of ["student", "adviser", "department_head", "administrator"]) {
      const response = await request(valid, role);
      assert.equal(response.status, 200);
      const { data } = await response.json();
      assert.equal(data.first_name, "New"); assert.equal(data.email, "original@evsu.edu.ph");
      assert.equal(data.password_hash, undefined);
    }
    const studentResponse = await request({ ...valid, student_number: " 2026-00123 " }, "student");
    assert.equal(studentResponse.status, 200);
    assert.equal((await studentResponse.json()).data.student_number, "2026-00123");
    for (const student_number of [7, "x".repeat(51), "<invalid>"]) {
      assert.equal((await request({ ...valid, student_number }, "student")).status, 400);
    }
    assert.equal((await request({ ...valid, student_number: "2026-00123" }, "adviser")).status, 400);
    mode = "inactive"; assert.equal((await request(valid, "student")).status, 403);
    mode = "error"; assert.equal((await request(valid, "student")).status, 500);
  } finally {
    db.execute = original;
    if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret;
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  }
});

test("student number migration adds the column once without touching account IDs", async () => {
  const migrate = require("../scripts/migrateStudentNumber");
  let exists = false, alters = 0;
  const connection = { query: async sql => {
    if (sql.startsWith("SHOW")) return [exists ? [{ Field: "student_number" }] : []];
    assert.equal(sql, "ALTER TABLE users ADD COLUMN student_number VARCHAR(50) NULL");
    exists = true; alters++; return [{}];
  } };
  await migrate(connection); await migrate(connection);
  assert.equal(alters, 1);
});
