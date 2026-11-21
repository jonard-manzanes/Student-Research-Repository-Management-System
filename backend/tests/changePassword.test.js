const { test } = require("node:test");
require('./helpers/approvedAdviserSession')(test);
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const db = require("../src/db/database");
const routes = require("../src/routes/authRoutes");

test("password endpoint authenticates, validates, hashes and scopes updates to the active caller", async () => {
  const originalExecute = db.execute;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "password-test-secret";
  const app = express();
  app.use(express.json());
  app.use("/api/auth", routes);
  app.use((error, req, res, next) => res.status(500).json({ success: false }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  let mode = "ok", calls = 0;
  db.execute = async (sql, args) => {
    calls++;
    assert.match(sql, /WHERE id = \? AND is_active = 1/);
    assert.equal(args[1], 7);
    assert.notEqual(args[0], "NewPassword123!");
    assert.equal(await bcrypt.compare("NewPassword123!", args[0]), true);
    if (mode === "error") throw new Error("database unavailable");
    return [{ affectedRows: mode === "inactive" ? 0 : 1 }];
  };
  async function request(body, role) {
    const headers = { "Content-Type": "application/json" };
    if (role) headers.Authorization = "Bearer " + jwt.sign({ id: 7, email: "test@evsu.edu.ph", role }, process.env.JWT_SECRET);
    return fetch(`http://127.0.0.1:${server.address().port}/api/auth/me/password`, { method: "PATCH", headers, body: JSON.stringify(body) });
  }
  try {
    assert.equal((await request({ password: "NewPassword123" })).status, 401);
    for (const password of [undefined, 123, "short", "x".repeat(73), "😀".repeat(19)]) {
      assert.equal((await request({ password }, "student")).status, 400);
    }
    assert.equal(calls, 0);
    for (const role of ["student", "adviser", "department_head", "administrator"]) {
      const response = await request({ password: "NewPassword123!", id: 999 }, role);
      assert.equal(response.status, 200);
      assert.equal((await response.json()).success, true);
    }
    mode = "inactive";
    assert.equal((await request({ password: "NewPassword123!" }, "student")).status, 403);
    mode = "error";
    assert.equal((await request({ password: "NewPassword123!" }, "student")).status, 500);
  } finally {
    db.execute = originalExecute;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
