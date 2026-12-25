const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { gzipSync } = require("node:zlib");
const q = require("../data-quality");
const warning = "Niejednoznaczne wydarzenia · weryfikacja";
function fixture() {
  const players = ["A", "B"].map((key) => ({ key, name: key }));
  return {
    players,
    events: ["2026-04-01", "2026-04-02"].map((eventDate) => ({
      season: "2026",
      eventDate,
      track: "Test",
      competition: "Liga",
      type: "team",
      home: "X",
      away: "Y",
      score: "3-2",
      teams: [
        { name: "X", score: "3" },
        { name: "Y", score: "2" },
      ],
      classification: { sides: ["HOME", "AWAY"] },
      participants: players.map(({ key }, i) => ({
        playerKey: key,
        points: String(3 - i),
        heats: String(3 - i),
        startNumber: String(i + 1),
      })),
    })),
  };
}
function verify(a, b, expected = [warning]) {
  const before = structuredClone([a, b]);
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    assert.deepEqual(
      q.compareInputs(x, y).map((r) => r.kind),
      expected,
    );
  assert.deepEqual([a, b], before);
}
for (const [label, edit] of Object.entries({
  "tylko wynik drużyny": (e) => (e.teams[0].score = "4"),
  "tylko zamiana HOME/AWAY": (e) => e.classification.sides.reverse(),
  nazwa: (e) => (e.teams[1].name = "Z"),
  "dodatkowy zespół": (e) => e.teams.push({ name: "Z", score: "0" }),
  "bez listy": (e) => delete e.teams,
  UNKNOWN: (e) => (e.classification.sides[0] = "UNKNOWN"),
  "bez klasyfikacji": (e) => delete e.classification,
  null: (e) => (e.classification = null),
  "bez sides": (e) => (e.classification = {}),
  "puste sides": (e) => (e.classification.sides = []),
  data: (e) => (e.eventDate = ""),
  "wynik główny": (e) => (e.score = "2-3"),
  ...Object.fromEntries(
    ["playerKey", "points", "heats", "startNumber"].map((k) => [
      k,
      (e) => (e.participants[0][k] = "9"),
    ]),
  ),
}))
  test("grupa w obu kierunkach · " + label, () => {
    const a = fixture(),
      b = fixture();
    edit(b.events[1]);
    verify(a, b);
  });
test("identyczne dane i dwie różne liczebności", () => {
  const a = fixture(),
    b = fixture();
  verify(a, b, []);
  b.events.pop();
  verify(a, b);
});
test("powtarzające się indywidualne bez opcjonalnych pól", () => {
  const a = fixture();
  for (const e of a.events) {
    e.type = "individual";
    for (const k of ["classification", "teams", "home", "away", "score"])
      delete e[k];
  }
  for (const x of [null, {}, { sides: [] }]) {
    const b = structuredClone(a);
    b.events[0].classification = x;
    verify(a, b, []);
  }
});
test("szczegóły pojedynczego spotkania", () => {
  const a = fixture();
  a.events.pop();
  const b = structuredClone(a);
  b.events[0].classification.sides[1] = "UNKNOWN";
  b.events[0].teams[1].score = "4";
  verify(a, b, ["Zespoły i wyniki", "Przypisanie"]);
});
function db(score) {
  return {
    version: 4,
    strings: ["", "Test", "Pary", "3"],
    stats: { players: 1, rows: 2 },
    players: [["A", 0, "", "a"]],
    years: { 2026: [0, 1].map(() => [0, 3, 3, 0, 0, 0, 0, 0, 0, 1, 2]) },
    events: {
      2026: [0, 1].map((i) => [
        i,
        1,
        2,
        [
          { name: "X", score: i ? score : "3" },
          { name: "Y", score: "2" },
        ],
        "2026-04-0" + (i + 1),
      ]),
    },
  };
}
test("WZDB v4 · powtarzające się wielodrużynowe", () => {
  const a = q.buildAuditInput(db("3")),
    b = q.buildAuditInput(db("4"));
  assert.deepEqual(
    a.events.map((e) => e.type),
    ["multi", "multi"],
  );
  verify(a, b);
  verify(a, q.buildAuditInput(db("3")), []);
});
test("diff-worker gzip · podsumowanie, podgląd i CSV", async () => {
  const file = (score) => new Blob([gzipSync(JSON.stringify(db(score)))]);
  const self = { postMessage: (r) => (self.result = r) };
  vm.runInNewContext(
    fs.readFileSync(require.resolve("../diff-worker.js"), "utf8"),
    {
      self,
      importScripts() {},
      WZDataQuality: q,
      DecompressionStream,
      Blob,
    },
  );
  for (const [a, b, n] of [
    ["3", "3", 0],
    ["3", "4", 1],
    ["4", "3", 1],
  ]) {
    await self.onmessage({ data: [file(a), file(b)] });
    const r = self.result;
    assert.equal(r.error, undefined);
    assert.equal(r.count, n);
    assert.deepEqual(structuredClone(r.summary), n ? [[warning, 1]] : []);
    assert.deepEqual(
      r.preview.map((x) => x.kind),
      n ? [warning] : [],
    );
    const csv = await r.csv.text();
    assert.equal(
      csv,
      "kind,key,player,before,after,loss" +
        (n
          ? "\r\n" +
            q
              .issuesToCSV(r.preview, [
                "kind",
                "key",
                "player",
                "before",
                "after",
                "loss",
              ])
              .split("\r\n")[1]
          : ""),
    );
  }
});
