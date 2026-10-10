const { test } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { accounts, seedUsers } = require("../scripts/seedUsers");

function fakeConnection(existing = [], failAtEmail) {
  const rows = new Map(existing.map((email) => [email, { email }]));
  let snapshot;
  return {
    rows, committed: false, rolledBack: false,
    async beginTransaction() { snapshot = new Map(rows); },
    async commit() { this.committed = true; },
    async rollback() {
      this.rolledBack = true;
      rows.clear();
      for (const [key, value] of snapshot) rows.set(key, value);
    },
    async execute(sql, params) {
      if (sql.startsWith("SELECT")) return [rows.has(params[0]) ? [{ id: 1 }] : []];
      const [firstName, lastName, email, passwordHash, role] = params;
      if (email === failAtEmail) throw new Error("Simulated database failure");
      rows.set(email, { firstName, lastName, email, passwordHash, role });
      return [{ insertId: rows.size }];
    },
  };
}

test("creates six accounts with login-compatible hashes and skips them on repeat", async () => {
  const connection = fakeConnection();
  const results = await seedUsers(connection);
  assert.equal(results.length, 6);
  assert.equal(connection.committed, true);
  assert.equal(accounts.filter((account) => account.role === "student").length, 3);
  for (const account of accounts) {
    const row = connection.rows.get(account.email);
    assert.equal(row.role, account.role);
    assert.equal(bcrypt.getRounds(row.passwordHash), 12);
    assert.equal(await bcrypt.compare("Jonard@18", row.passwordHash), true);
  }
  const before = [...connection.rows.values()];
  const repeated = await seedUsers(connection, () => { throw new Error("Must not rehash existing users"); });
  assert.ok(repeated.every((result) => result.status.startsWith("skipped")));
  assert.deepEqual([...connection.rows.values()], before);
});

test("preserves an existing account and rolls back new users on database failure", async () => {
  const connection = fakeConnection(["student@evsu.edu.ph"], "head@evsu.edu.ph");
  await assert.rejects(seedUsers(connection, async () => "test-hash"), /Simulated database failure/);
  assert.equal(connection.rolledBack, true);
  assert.equal(connection.committed, false);
  assert.deepEqual([...connection.rows.values()], [{ email: "student@evsu.edu.ph" }]);
});
