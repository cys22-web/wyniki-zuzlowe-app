const test = require("node:test");
const assert = require("node:assert/strict");
const q = require("../data-quality.js");
const rider = {
  name: "A",
  playerKey: "a",
  points: "5",
  heats: "3,2",
  startNumber: "1",
};
const event = {
  eventKey: "e",
  season: "2026",
  eventDate: "2026-02-01",
  track: "X",
  competition: "Test",
  league: "Test",
  participants: [rider],
};
const input = (ev) => ({ players: [{ name: "A", key: "a" }], events: [ev] });
test("comparison aligns on identity even when row indexes shift", () => {
  const a = input(event);
  const b = input({
    ...event,
    eventDate: "",
    participants: [{ ...rider, rowIndex: 17, points: "4" }],
  });
  const changes = q.compareInputs(a, b);
  assert.deepEqual(
    changes.map((r) => r.kind),
    ["Data", "Punkty"],
  );
  assert.ok(changes[0].loss);
  assert.equal(
    q.compareInputs(
      a,
      input({ ...event, participants: [{ ...rider, rowIndex: 99 }] }),
    ).length,
    0,
  );
  assert.equal(q.compareInputs(a, { players: [], events: [] }).length, 3);
});
test("ambiguous matches require review", () => {
  const a = input(event),
    b = { ...a, events: [event, event] };
  assert.match(q.compareInputs(a, b)[0].kind, /Niejednoznaczne/);
  assert.equal(q.compareInputs(b, b).length, 0);
});
test("review IDs distinguish identical occurrences but ignore shifting rows", () => {
  const r = { ...rider, points: "5+1+2" };
  const run = (i) =>
    q.auditDataQuality(
      input({
        ...event,
        participants: [
          { ...r, rowIndex: i },
          { ...r, rowIndex: i + 1 },
        ],
      }),
    ).issues;
  const issues = run(0);
  assert.ok(issues.some((x) => x.category === "repeated_result"));
  assert.equal(issues.filter((x) => x.category === "scoring_format").length, 2);
  assert.equal(new Set(issues.map((x) => x.reviewId)).size, issues.length);
  assert.deepEqual(
    run(6).map((x) => x.reviewId),
    issues.map((x) => x.reviewId),
  );
});
test("protection against spreadsheet formulas and embedded quotes", () => {
  const csv = q.issuesToCSV(
    [{ a: " =1+1", b: 'u,"w"', c: "@Test" }],
    ["a", "b", "c"],
  );
  assert.equal(csv, 'a,b,c\r\n\' =1+1,"u,""w""",\'@Test');
});
test("missing rounds are a review signal only", () => {
  const items = q.extraChecks({
    events: [
      { ...event, round: "1 runda" },
      { ...event, round: "3 runda" },
    ],
  });
  assert.equal(
    items.find((i) => i.category === "round_gap").confidence,
    "REVIEW",
  );
});
test("unknown score cannot force home and away assignments", () => {
  const core = require("../app-core.js");
  const check = (v) =>
    core.classifyTeamEvent(
      [3, 2, v, 1, 1, 1].map((points) => ({ points })),
      { home: "A", away: "B", score: "5-3" },
    );
  for (const v of ["", undefined, "?", "0?"])
    assert.equal(check(v).classified, false);
  for (const v of [0, "z/z", "NS", "Zastępstwo zawodnika", "R/R"])
    assert.equal(check(v).classified, true);
});
test("changes of sides, start number and team score are reported", () => {
  const a = input({
    ...event,
    score: "4-3",
    classification: { sides: ["HOME"] },
  });
  const b = input({
    ...event,
    score: "3-4",
    classification: { sides: ["AWAY"] },
    participants: [{ ...rider, startNumber: "2" }],
  });
  assert.deepEqual(
    q.compareInputs(a, b).map((r) => r.kind),
    ["Wynik drużynowy", "Numer startowy", "Przypisanie"],
  );
});
