const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const CORE = require("../app-core");
const Stats = require("../analytics");
const { cleanProfile, profileRange } = require("../profile");
const read = (f) => fs.readFileSync(require.resolve("../" + f), "utf8");

function result(fields, mode = "dense", date = "2026-10-03") {
  const row = Array(15).fill("");
  Object.assign(row, fields);
  const scope = {
    CORE,
    Stats,
    val: (v) => v || "",
    esc: (v) =>
      String(v)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll('"', "&quot;"),
    fmtDate: (v) => v.split("-").reverse().join("."),
    fmtNum: (v) => v.toFixed(3).replace(".", ","),
    $: () => ({ value: mode }),
    eventFromRow: () => 0,
    eventData: () => ({ eventDate: date }),
  };
  vm.runInNewContext(
    read("app.js").match(/function formChartValue[^\n]+/)[0] +
      "\n" +
      read("ui.js"),
    scope,
  );
  const html = scope.resultDetails("2026", row, 0);
  return {
    html,
    text: html
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim(),
  };
}
const team = {
  1: "14",
  2: "3,3,d,3,2,3",
  5: "Motor Lublin",
  6: "Unia Leszno",
  7: "56-34",
  8: "Ekstraliga",
  9: "Lublin",
  10: "EKSTRALIGA",
  11: "Mecz o 3. miejsce",
  14: "13",
};

test("single header, number, league and stage with real match scoring", () => {
  const { html, text } = result(team);
  for (const field of [
    "03.10.2026",
    "· Lublin",
    "Ekstraliga",
    "Mecz o 3. miejsce",
    "#13",
    "14 pkt",
    "Motor Lublin – Unia Leszno",
    "56-34",
    "3,3,d,3,2,3",
    "6 bieg. · Śr. z bonusami 2,333",
  ])
    assert.equal(
      text.toLowerCase().split(field.toLowerCase()).length,
      2,
      field,
    );
  assert.doesNotMatch(text, /Numer startowy:|Biegi:/);
  assert.match(html, /data-profile-event-y="2026" data-profile-event-i="0"/);
});
test("final immediately follows five heats and source bonus", () => {
  const { text } = result(
    {
      1: "15+2",
      2: "3,3,3,3,3",
      3: "2",
      4: "miejsce w finale",
      8: "Argentyna",
      9: "Bahia Blanca",
      10: "IM Argentyny (zimowe)",
      11: "4 runda",
      14: "#2",
    },
    "dense",
    "2026-10-31",
  );
  assert.match(
    text,
    /Bahia Blanca #2 15\+2 pkt IM Argentyny \(zimowe\) · 4 runda 3,3,3,3,3 · 2\. miejsce w finale 5 bieg\. · Śr\. z bonusami 3,400/,
  );
});
test("missing date and starting number use season only, no false average", () => {
  const { text } = result({ 9: "Tor", 10: "Finał" }, "dense", "");
  assert.match(text, /2026 · Tor/);
  assert.doesNotMatch(text, /#|0,000|undefined|null/);
  assert.match(text, /Śr. z bonusami —/);
});
test("case-sensitive heat symbols and additional classes survive", () => {
  const heats = "3,2*,NS,W,U,D,-,?,6";
  const { html, text } = result({
    1: "11+1",
    2: heats,
    8: "Miniżużel",
    10: "Zawody par",
    11: "Półfinał",
    12: "85–140 ccm",
    13: "Klasa młodzieżowa",
  });
  assert.ok(text.includes(heats));
  assert.match(text, /Miniżużel · Zawody par · Półfinał · 85–140 ccm/);
  assert.match(text, /Klasa młodzieżowa/);
  assert.match(html, /class="ride p2">2\*/);
});
test("multi-team score, long names and markup remain text", () => {
  const name = "Klub żużlowy ".repeat(20) + "<A>";
  const { html, text } = result({
    5: name,
    7: "42",
    8: "Polska",
    10: "DMPJ",
    11: "Ćwierćfinał",
    13: "<script>",
  });
  assert.ok(text.includes(name.replace("<", "&lt;") + " 42"));
  assert.doesNotMatch(html, /<script>|<A>/);
});
test("all modes keep one set of heats and direct navigation", () => {
  for (const mode of ["dense", "compact", "full"]) {
    const { html } = result(team, mode);
    assert.equal(html.split("raceHeats").length, 2);
    assert.equal(
      html.split("</summary>")[0].includes("raceHeats"),
      mode !== "compact",
    );
    assert.equal(/<details[^>]+ open>/.test(html), mode === "full");
    assert.equal(html.split("data-profile-event-y").length, 2);
  }
  assert.match(read("index.html"), /value="dense" selected>Szczegółowy zwarty/);
});
test("profile preferences omit player identifiers, deduplicate tracks and preserve bonus form", () => {
  const state = cleanProfile({
    playerKey: "a",
    pid: 1,
    tracks: ["Tor A", "Tor A", "Tor B"],
    trackMode: "exclude",
    track: "Tor C",
    threshold: "10,5",
    pointsMode: "pointsBonus",
    formMetric: "heat",
    formLimit: "15",
    profileView: "threshold",
    lastN: 10,
    sort: "old",
  });
  assert.deepEqual(state.tracks, ["Tor A", "Tor B"]);
  assert.equal(state.track, "");
  assert.ok(!("pid" in state || "playerKey" in state));
  assert.deepEqual(cleanProfile(JSON.parse(JSON.stringify(state))), state);
  assert.equal(state.threshold, "10,5");
  assert.equal(state.formMetric, "heat");
  assert.equal(state.pointsMode, "pointsBonus");
});
test("untrusted persisted values cannot inject controls or select unsupported modes", () => {
  const state = cleanProfile({
    season: "200",
    fromDate: "2026-02-29",
    tracks: [null, {}],
    lastN: -5,
    profileView: "bad",
    leagueFamily: "unknown",
    threshold: "Infinity",
    trackPreferences: { min: "-1", rides: "evil", sort: "__proto__" },
  });
  assert.deepEqual(state, cleanProfile(null));
});
test("season ranges, class and real dates are inclusive, unknown dates stay unknown", () => {
  const rows = ["2026-05-01", "", "2026-05-02", "2026-05-03"].map(
    (eventDate) => ({
      season: "2026",
      capacity: "50 ccm",
      eventDate,
      type: "individual",
    }),
  );
  assert.deepEqual(
    profileRange(rows, { fromDate: "2026-05-01", toDate: "2026-05-02" }),
    [rows[0], rows[2]],
  );
  for (const f of [
    { fromSeason: "2027" },
    { toSeason: "2025" },
    { capacity: "125 ccm" },
    { raceType: "team" },
  ])
    assert.deepEqual(profileRange(rows, f), []);
  assert.equal(profileRange(rows, {}), rows);
});
test("extended link round-trips text, dates, classes, form, comma in a track and sort", () => {
  const route = {
    view: "player",
    playerKey: "a",
    profileView: "form",
    tracks: ["X, Y", "Z"],
    trackMode: "include",
    threshold: "9,5",
    fromSeason: "2025",
    toSeason: "2026",
    fromDate: "2026-01-01",
    toDate: "2026-12-01",
    raceType: "multi",
    capacity: "50 ccm",
    within: "Łódź & Toruń",
    formLimit: "15",
    formMetric: "heat",
    profileSort: "old",
  };
  const url = CORE.urlForRoute("https://example.org/", route);
  assert.deepEqual(CORE.routeFromUrl(url), route);
  assert.equal(new URL(CORE.urlForRoute(url, { view: "home" })).search, "");
});
test("explicit link replaces local constraints, plain player retains them, disabled mode resets", () => {
  const scope = {
    formChartLimit: "10",
    formChartMetric: "points",
    sortMode: "new",
    $: () => ({ checked: scope.keep, value: "points" }),
  };
  vm.runInNewContext(
    read("profile.js") +
      ';profileMemory=cleanProfile({season:"2024",league:"Polska",track:"Tor"})',
    scope,
  );
  scope.keep = true;
  const rider = { view: "player", playerKey: "a" };
  assert.equal(scope.profileSettings(rider).track, "Tor");
  const explicit = scope.profileSettings({ ...rider, season: "2026" });
  assert.equal(explicit.track, "");
  assert.equal(explicit.league, "");
  assert.equal(explicit.season, "2026");
  scope.keep = false;
  assert.equal(scope.profileSettings().season, "");
});
test("track name does not erase the home team or repeat an explicit country", () => {
  const { text } = result({
    5: "Toruń",
    6: "Leszno",
    9: "Toruń",
    8: "Wielka Brytania",
    10: "Mistrzostwa Wielkiej Brytanii",
  });
  assert.match(text, /Toruń – Leszno/);
  assert.match(text, /Mistrzostwa Wielkiej Brytanii/);
  assert.doesNotMatch(text, /Wielka Brytania/);
});
test("unreadable bonus is never labeled as included", () => {
  const { text } = result({ 1: "8+?", 2: "2,2,2,2" });
  assert.match(text, /8\+\? pkt/);
  assert.match(text, /Śr. bez bonusów 2,000/);
});

test("filtry profilu zachowują późniejsze sezony i oddzielne kraje",()=>{
  const scope={venueCountry:"Szwecja",country:"Polska",venueTrack:"avesta",age:"senior",
    fromSeason:"2027",toSeason:"2175",toDate:"2175-02-01",rawTrack:"Masarna"};
  const saved=cleanProfile(scope);
  for (const [k,v] of Object.entries(scope)) assert.equal(saved[k],v);
});
