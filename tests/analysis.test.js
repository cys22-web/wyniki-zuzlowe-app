const test = require("node:test"),
  assert = require("node:assert/strict");
const stats = require("../analytics");
const row = (points, heats = "", order = 0) => ({
  points,
  heats,
  season: "2026",
  order,
});
test("distribution distinguishes codes from 0, nonstandard points and missing", () => {
  const a = stats.summary([
    row("14+1", "3,3,3,3,2*"),
    row("0", "0,u,d,w"),
    row("6", "6"),
    row("", "t,ns,-"),
    row("2", "2,xx"),
  ]);
  assert.equal(a.plainAvg, (14 + 6) / (5 + 4 + 1)); // raw 6 counts in the points mean, never as a standard win
  assert.equal(a.numeric, 4);
  assert.equal(a.winPct, 400 / 9);
  assert.equal(a.counts.get("0"), 1);
  assert.equal(a.counts.get("6"), 1);
  assert.equal(a.unresolved.get("xx"), 1);
  assert.equal(stats.summary([row("")]).bonus, null);
  assert.equal(stats.summary([]).plainAvg, null);
});
test("quartiles use linear interpolation and population variance", () => {
  const a = stats.summary([0, 2, 4, 6].map((x) => row(String(x))));
  assert.deepEqual([a.q1, a.median, a.q3, a.sd], [1.5, 3, 4.5, Math.sqrt(5)]);
});
test("form periods are disjoint, underfilled prior stays null", () => {
  const r = [1, 2, 3, 4, 5, 6].map((x, i) => row(String(x), "", i));
  assert.equal(stats.form(r, 3).delta, 3);
  assert.equal(stats.form(r, 5).delta, null);
});
test("track identity and competition country are conservative", () => {
  const r = { track: "Test", league: "Miniżużel" };
  assert.notEqual(
    stats.trackKey(r),
    stats.trackKey({ ...r, league: "Polska" }),
  );
  assert.equal(stats.country("Ekstraliga"), "");
  assert.equal(stats.country("NIemcy"), "Niemcy");
  assert.equal(stats.compare(null, 4, "asc"), 1);
});
test("age requires a real date and accounts for birthdays", () => {
  assert.equal(stats.age("2004-09-10", "2026-09-09"), 21);
  assert.equal(stats.age("2004-09-10", "2026-09-10"), 22);
  for (const d of ["", "2026", "2026-02-29"])
    assert.equal(stats.age("2004-09-10", d), null);
});
test("ties use display precision, unknown values cannot win", () => {
  const items = [null, 1, 1.001, 0].map((avg, pid) => ({ pid, avg }));
  assert.deepEqual(
    stats.ranking(items, "avg").map((r) => r.place),
    [1, 1, 3],
  );
  assert.equal(items[1].place, undefined);
});
test("two team result respects direction, missing and multi-team stay unclassified", () => {
  const e = { type: "team", home: "A", away: "B" };
  assert.deepEqual(stats.matchResult(e, "B", "41:49"), {
    home: false,
    for: 49,
    against: 41,
  });
  assert.equal(
    stats.matchResult({ ...e, multiTeam: true }, "A", "41:49"),
    null,
  );
  assert.equal(stats.matchResult(e, "A", "41:49*"), null);
  assert.equal(stats.matchResult(e, "C", "41:49"), null);
  assert.equal(stats.matchResult(e, "A", ""), null);
});
