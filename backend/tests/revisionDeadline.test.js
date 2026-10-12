const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isExpired, validDate, todayInManila } = require("../src/utils/revisionDeadline");

test("deadlines stay valid through the last instant of their Philippine calendar day", () => {
  assert.equal(todayInManila(new Date("2026-10-12T16:00:00Z")), "2026-10-13");
  assert.equal(isExpired("2026-10-12", new Date("2026-10-12T15:59:59.999Z")), false);
  assert.equal(isExpired("2026-10-12", new Date("2026-10-12T16:00:00Z")), true);
  assert.equal(isExpired(null), false);
  assert.equal(isExpired("invalid"), true);
  assert.equal(validDate("2026-02-29"), false);
  assert.equal(validDate("2028-02-29"), true);
});
