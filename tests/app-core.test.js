const assert = require("node:assert/strict");
const test = require("node:test");

const core = require("../app-core.js");

test("season statistics use the numeric part of Pkt", () => {
  const stats = core.seasonStats([
    { season: "2026", points: "7" },
    { season: "2026", points: "14+2" },
    { season: "2026", points: "d" },
    { season: "2025", points: "10,5" },
  ]);

  assert.equal(stats[0].season, "2026");
  assert.equal(stats[0].starts, 3);
  assert.equal(stats[0].numeric, 2);
  assert.equal(stats[0].total, 21);
  assert.equal(stats[0].bonus, 2);
  assert.equal(stats[0].avg, 10.5);
  assert.equal(stats[0].best, 14);
  assert.equal(stats[1].total, 10.5);
});

test("points parser recognizes only reliable numeric bonus notation", () => {
  assert.deepEqual(core.parsePointsBreakdown("14"), {
    points: 14,
    bonus: 0,
    totalWithBonus: 14,
    reliable: true,
    pointsReliable: true,
  });
  assert.deepEqual(core.parsePointsBreakdown("14+2"), {
    points: 14,
    bonus: 2,
    totalWithBonus: 16,
    reliable: true,
    pointsReliable: true,
  });
  assert.deepEqual(core.parsePointsBreakdown("3 + 1 miejsce w finale"), {
    points: 3,
    bonus: null,
    totalWithBonus: null,
    reliable: false,
    pointsReliable: true,
  });
  assert.equal(core.parsePointsBreakdown("d").reliable, false);
});

test("heat parser handles formats sampled from WZDB and excludes non-starts", () => {
  assert.deepEqual(core.parseHeats("3,2*,d,w,u,t,-,ns"), {
    rides: 5,
    points: 5,
    bonus: 1,
    tokens: 8,
    unknown: 0,
  });
  assert.equal(core.parseHeats("0").rides, 1);
  assert.equal(core.parseHeats("1*,0,0").rides, 3);
  assert.equal(core.parseHeats("w/2min,-,ns").rides, 0);
  assert.equal(core.parseHeats("").rides, 0);
});

const trackRecordsA = [
  { id: "a-k-26", season: "2026", league: "Polska", competition: "Ekstraliga", track: "Krosno", points: "10+1", heats: "3,2*,3,2", key: "k-26" },
  { id: "a-k-25", season: "2025", league: "Polska", competition: "Ekstraliga", track: "Krosno", points: "8", heats: "2,2,2,2", key: "k-25" },
  { id: "a-l-26", season: "2026", league: "Polska", competition: "Ekstraliga", track: "Lublin", points: "12", heats: "3,3,3,3", key: "l-26" },
  { id: "a-k-other", season: "2026", league: "Sparing", competition: "Memoriał", track: "Krosno", points: "6", heats: "3,3", key: "k-other" },
];

const trackRecordsB = [
  { id: "b-k-26", season: "2026", league: "Polska", competition: "Ekstraliga", track: "Krosno", points: "8+1", heats: "2*,2,2,2", key: "k-26" },
  { id: "b-t-25", season: "2025", league: "Polska", competition: "Ekstraliga", track: "Toruń", points: "9", heats: "3,2,2,2", key: "t-25" },
];

test("track filter drives starts, heat average and seasonal chart from one dataset", () => {
  const filtered = core.filterRecords(trackRecordsA, { track: "Krosno" });
  const metric = core.playerMetric(filtered);
  assert.equal(filtered.length, 3);
  assert.equal(metric.starts, filtered.length);
  assert.equal(metric.heats, 10);
  assert.equal(metric.total, 24);
  assert.equal(metric.bonus, 1);
  assert.equal(metric.heatAvg, 2.5);
  assert.deepEqual(metric.seasonStats.map(({ season, starts }) => [season, starts]), [
    ["2026", 2],
    ["2025", 1],
  ]);
  assert.ok(metric.seasonStats.every((season) => season.heatAvg !== null));
});

test("track combines with season, league and competition as logical AND", () => {
  assert.deepEqual(
    core.filterRecords(trackRecordsA, { track: "Krosno", season: "2025" }).map((record) => record.id),
    ["a-k-25"]
  );
  assert.deepEqual(
    core.filterRecords(trackRecordsA, { track: "Krosno", league: "Polska" }).map((record) => record.id),
    ["a-k-26", "a-k-25"]
  );
  assert.deepEqual(
    core.filterRecords(trackRecordsA, { track: "Krosno", competition: "Memoriał" }).map((record) => record.id),
    ["a-k-other"]
  );
  assert.deepEqual(
    core.filterRecords(trackRecordsA, { track: "Krosno", search: "memorial" }).map((record) => record.id),
    ["a-k-other"]
  );
});

test("comparison keeps a rider with no starts on selected track", () => {
  const left = core.playerMetric(core.filterRecords(trackRecordsA, { track: "Lublin" }));
  const right = core.playerMetric(core.filterRecords(trackRecordsB, { track: "Lublin" }));
  assert.equal(left.starts, 1);
  assert.equal(left.heatAvg, 3);
  assert.equal(right.starts, 0);
  assert.equal(right.heats, 0);
  assert.equal(right.heatAvg, null);

  const onlyRightLeft = core.playerMetric(core.filterRecords(trackRecordsA, { track: "Toruń" }));
  const onlyRightRight = core.playerMetric(core.filterRecords(trackRecordsB, { track: "Toruń" }));
  assert.equal(onlyRightLeft.starts, 0);
  assert.equal(onlyRightLeft.heatAvg, null);
  assert.equal(onlyRightRight.starts, 1);
});

test("common events and their result use the same track-filtered records", () => {
  const left = core.filterRecords(trackRecordsA, { track: "Krosno", league: "Polska" });
  const right = core.filterRecords(trackRecordsB, { track: "Krosno", league: "Polska" });
  const common = core.commonEvents(left, right);
  assert.equal(common.events.length, 1);
  assert.equal(common.events[0].key, "k-26");
  assert.equal(common.leftWins, 1);
});

test("best season is selected by average without inventing zeroes", () => {
  const metric = core.playerMetric([
    { season: "2024", points: "8" },
    { season: "2025", points: "9" },
    { season: "2025", points: "11+1" },
    { season: "2026", points: "u" },
  ]);

  assert.equal(metric.bestSeason.season, "2025");
  assert.equal(metric.bestSeason.avg, 10);
  assert.equal(metric.seasons, 3);
});

test("fuzzy search ranks Zmarzlik for the Zmarzilk typo", () => {
  const entries = [
    { id: 1, key: "bartosz zmarzlik", tokens: ["bartosz", "zmarzlik"] },
    { id: 2, key: "dominika zmarz", tokens: ["dominika", "zmarz"] },
    { id: 3, key: "dominik kubera", tokens: ["dominik", "kubera"] },
  ];

  assert.equal(core.rankPlayers(entries, "Zmarzilk")[0].id, 1);
  assert.equal(core.rankPlayers(entries, "Kubera")[0].id, 3);
  assert.equal(core.rankPlayers(entries, "Dominik Kubera")[0].tier, 0);
});

test("player deep-link key is stable and independent from array position", () => {
  const player = ["Bartosz Zmarzlik", 12, "1995-04-12", "bartosz zmarzlik"];
  const movedPlayer = ["Bartosz Zmarzlik", 21, "1995-04-12", "bartosz zmarzlik"];

  assert.equal(core.playerDeepLinkKey(player), core.playerDeepLinkKey(movedPlayer));
  const url = core.formatPlayerUrl("https://wyniki-zuzlowe.vercel.app/", player[3]);
  assert.equal(core.routeFromUrl(url).playerKey, "bartosz zmarzlik");
});

test("event key is deterministic, canonical and distinguishes identical occurrences", () => {
  const event = {
    season: "2026",
    home: "Sparta Wrocław",
    away: "Motor Lublin",
    score: "48:42",
    league: "Ekstraliga",
    track: "Wrocław",
    competition: "Mecz",
    round: "Finał",
    capacity: "13000",
  };

  assert.equal(core.stableEventKey(event, 0), core.stableEventKey({ ...event }, 0));
  assert.notEqual(core.stableEventKey(event, 0), core.stableEventKey(event, 1));
  assert.notEqual(
    core.stableEventKey(event, 0),
    core.stableEventKey({ ...event, track: "Lublin" }, 0)
  );
});

function twoTeamCapacityFragments(leftCapacity, rightCapacity) {
  const base = {
    season: "2026",
    league: "Test league",
    track: "Test track",
    competition: "Team competition",
    round: "1 runda",
    eventDate: "2026-05-01",
  };
  return [
    { ...base, start: 0, count: 4, home: "Team A", away: "", score: "30", capacity: leftCapacity },
    { ...base, start: 4, count: 4, home: "Team B", away: "", score: "20", capacity: rightCapacity },
  ];
}

test("multi-team fragments with different nonblank capacity stay separate", () => {
  assert.equal(core.mergeAdjacentEvents(
    twoTeamCapacityFragments("125 ccm", "250 ccm")
  ).length, 2);
});

test("multi-team fragments with identical nonblank capacity still merge", () => {
  const logical = core.mergeAdjacentEvents(twoTeamCapacityFragments("500R", "500R"));
  assert.equal(logical.length, 1);
  assert.equal(logical[0].multiTeam, true);
  assert.equal(logical[0].teams.length, 2);
});

test("multi-team fragments with both capacities blank still merge", () => {
  const logical = core.mergeAdjacentEvents(twoTeamCapacityFragments("", ""));
  assert.equal(logical.length, 1);
  assert.equal(logical[0].multiTeam, true);
  assert.equal(logical[0].teams.length, 2);
});

test("multi-team fragments with blank and nonblank capacity stay separate", () => {
  assert.equal(core.mergeAdjacentEvents(
    twoTeamCapacityFragments("", "500R")
  ).length, 2);
});

test("adjacent multi-team fragments become one logical event", () => {
  const base = { season: "2026", league: "Szwecja", track: "Hallstavik", competition: "Division 1", round: "13 runda" };
  const merged = core.mergeAdjacentEvents([
    { ...base, start: 12690, count: 4, home: "Team Campus Roslagen", away: "", score: "37", eventDate: "2026-08-13" },
    { ...base, start: 12694, count: 3, home: "", away: "Smederna B", score: "29", eventDate: "2026-08-13" },
    { ...base, start: 12697, count: 3, home: "", away: "Gnistorna Malmoe", score: "26", eventDate: "2026-08-13" },
    { ...base, start: 12700, count: 3, home: "", away: "Piraterna B", score: "14", eventDate: "2026-08-13" },
  ]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].count, 13);
  assert.equal(merged[0].fragmentCount, 4);
  assert.equal(merged[0].multiTeam, true);
  assert.equal(merged[0].eventDate, "2026-08-13");
  assert.equal(merged[0].eventDateConflict, false);
  assert.deepEqual(merged[0].teams.map((team) => team.name), [
    "Team Campus Roslagen", "Smederna B", "Gnistorna Malmoe", "Piraterna B",
  ]);
});

test("logical event merge stays conservative for groups, rounds and individual categories", () => {
  const base = { season: "2026", league: "Polska", track: "Krosno", competition: "Turniej" };
  const separate = core.mergeAdjacentEvents([
    { ...base, round: "Grupa A", start: 0, count: 4, home: "A", away: "", score: "12" },
    { ...base, round: "Grupa B", start: 4, count: 4, home: "", away: "B", score: "11" },
    { ...base, round: "Finał", start: 8, count: 4, home: "", away: "", score: "" },
    { ...base, round: "Finał", start: 12, count: 4, home: "", away: "", score: "" },
  ]);
  assert.equal(separate.length, 4);

  const matches = core.mergeAdjacentEvents([
    { ...base, round: "1 runda", start: 0, count: 14, home: "Krosno", away: "Lublin", score: "45:45" },
    { ...base, round: "1 runda", start: 14, count: 14, home: "Toruń", away: "Wrocław", score: "44:46" },
  ]);
  assert.equal(matches.length, 2);
});

test("dated Albury individual fragments become one card per round", () => {
  const base = {
    season: "2026",
    league: "Australia",
    track: "Albury-Wodonga",
    competition: "IM Australii",
    capacity: "",
  };
  const roundOne = [
    { ...base, round: "1 runda", eventDate: "2026-01-03", start: 0, count: 4, home: "", away: "", score: "" },
    { ...base, round: "1 runda", eventDate: "2026-01-03", start: 4, count: 4, home: "2", away: "miejsce w finale", score: "" },
    { ...base, round: "1 runda", eventDate: "2026-01-03", start: 8, count: 4, home: "3", away: "miejsce w finale", score: "" },
    { ...base, round: "1 runda", eventDate: "2026-01-03", start: 12, count: 5, home: "", away: "", score: "" },
  ];
  const roundTwo = [
    { ...base, round: "2 runda", eventDate: "2026-01-04", start: 17, count: 1, home: "", away: "", score: "" },
    { ...base, round: "2 runda", eventDate: "2026-01-04", start: 18, count: 1, home: "2", away: "miejsce w finale", score: "" },
    { ...base, round: "2 runda", eventDate: "2026-01-04", start: 19, count: 1, home: "3", away: "miejsce w finale", score: "" },
    { ...base, round: "2 runda", eventDate: "2026-01-04", start: 20, count: 14, home: "", away: "", score: "" },
  ];

  const logicalCards = core.mergeAdjacentEvents([...roundOne, ...roundTwo]);

  assert.equal(logicalCards.length, 2);
  assert.deepEqual(logicalCards.map((event) => ({
    round: event.round,
    date: event.eventDate,
    participants: event.count,
    fragments: event.fragmentCount,
  })), [
    { round: "1 runda", date: "2026-01-03", participants: 17, fragments: 4 },
    { round: "2 runda", date: "2026-01-04", participants: 17, fragments: 4 },
  ]);
});

test("Zlata Prilba rider-specific G:I fragments become one individual logical event", () => {
  const base = {
    season: "2026",
    league: "Słowacja",
    track: "Żarnowica",
    competition: "Zlata Prilba",
    round: "",
    capacity: "",
    eventDate: "2026-08-30",
  };
  const fragments = [
    [16470, 1, "1", "miejsce w finale", ""],
    [16471, 1, "2", "miejsce w finale", ""],
    [16472, 1, "3", "miejsce w finale", ""],
    [16473, 1, "2", "miejsce w barażu", "4m w finale"],
    [16474, 1, "1", "miejsce w barażu", "5, w finale"],
    [16475, 1, "6", "miejsce w finale", ""],
    [16476, 1, "3", "miejsce w barażu", ""],
    [16477, 1, "4", "miejsce w barażu", ""],
    [16478, 1, "5", "miejsce w barażu", ""],
    [16479, 11, "", "", ""],
  ].map(([start, count, home, away, score]) => ({ ...base, start, count, home, away, score, teams: [] }));
  const physicalKeys = fragments.map((fragment) => core.stableEventKey(fragment, 0));

  const logical = core.mergeAdjacentEvents(fragments);

  assert.deepEqual(physicalKeys, [
    "e2026-ey2jnjpulf-0", "e2026-sp16prb73z-0", "e2026-26ya50daaax-0",
    "e2026-1zq5l864xlh-0", "e2026-5zhpl77y07-0", "e2026-22p6i5ppcer-0",
    "e2026-1q5rf8868y8-0", "e2026-da2g1114fc-0", "e2026-2e8ptix094g-0",
    "e2026-1pfzt0os6by-0",
  ]);
  assert.equal(logical.length, 1);
  assert.equal(logical[0].start, 16470);
  assert.equal(logical[0].count, 20);
  assert.equal(logical[0].fragmentCount, 10);
  assert.equal(logical[0].multiTeam, false);
  assert.deepEqual(logical[0].teams, []);
  assert.equal(core.stableEventKey(logical[0], 0), physicalKeys[0]);
});

test("event.teams alone is not sufficient team-shape evidence", () => {
  const base = {
    season: "2026", league: "Test", track: "Test track", competition: "Individual cup",
    round: "Finał", capacity: "", eventDate: "2026-08-30",
  };
  const logical = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 1, teams: [{ name: "miejsce w finale", score: "" }] },
    { ...base, start: 1, count: 7, teams: [] },
  ]);
  assert.equal(logical.length, 1);
  assert.equal(logical[0].multiTeam, false);
});

test("multi-team fragments never merge across different dates", () => {
  const fragments = twoTeamCapacityFragments("", "");
  fragments[1].eventDate = "2026-05-02";
  assert.equal(core.mergeAdjacentEvents(fragments).length, 2);
});

test("dated individual merge respects category, date and team-match boundaries", () => {
  const base = {
    season: "2026",
    league: "Miniżużel",
    track: "Glasgow",
    competition: "British Youth Championship",
    round: "1 runda",
  };
  const categories = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 8, capacity: "125 ccm", eventDate: "2026-04-12" },
    { ...base, start: 8, count: 7, capacity: "250 ccm", eventDate: "2026-04-12" },
  ]);
  assert.equal(categories.length, 2);

  const dates = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 8, capacity: "125 ccm", eventDate: "2026-04-12" },
    { ...base, start: 8, count: 7, capacity: "125 ccm", eventDate: "2026-04-13" },
  ]);
  assert.equal(dates.length, 2);

  const matches = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 14, capacity: "", eventDate: "2026-04-12", home: "Glasgow", away: "Oxford", score: "48-42" },
    { ...base, start: 14, count: 14, capacity: "", eventDate: "2026-04-12", home: "Leicester", away: "Ipswich", score: "46-44" },
  ]);
  assert.equal(matches.length, 2);
});

test("comparison track selector is the annotated union of both riders", () => {
  assert.deepEqual(core.comparisonTrackOptions(
    ["Krosno", "Lublin"],
    ["Krosno", "Toruń"]
  ), [
    { value: "Krosno", scope: "both" },
    { value: "Lublin", scope: "left" },
    { value: "Toruń", scope: "right" },
  ]);
});

test("comparison filters each rider independently before finding common events", () => {
  const filters = { track: "Krosno", season: "2026" };
  const left = core.filterRecords(trackRecordsA, filters);
  const right = core.filterRecords(trackRecordsB, filters);
  const common = core.commonEvents(left, right);
  assert.deepEqual(left.map((record) => record.id), ["a-k-26", "a-k-other"]);
  assert.deepEqual(right.map((record) => record.id), ["b-k-26"]);
  assert.equal(core.playerMetric(left).starts, 2);
  assert.equal(core.playerMetric(right).starts, 1);
  assert.equal(common.events.length, 1);
});

test("common events are joined only by the stable event key", () => {
  const result = core.commonEvents(
    [
      { key: "event-a", points: "12+1" },
      { key: "same-name-but-different-event", points: "15" },
      { key: "event-b", points: "8" },
    ],
    [
      { key: "event-a", points: "10" },
      { key: "event-b", points: "8+2" },
      { key: "another-event", points: "15" },
    ]
  );

  assert.equal(result.events.length, 2);
  assert.equal(result.leftWins, 1);
  assert.equal(result.rightWins, 0);
  assert.equal(result.ties, 1);
  assert.equal(result.compared, 2);
  assert.equal(result.leftAverage, 10);
  assert.equal(result.rightAverage, 9);
});

test("common event balance stays empty when riders have no shared event key", () => {
  const result = core.commonEvents(
    [{ key: "left-event", points: "12" }],
    [{ key: "right-event", points: "14" }]
  );

  assert.equal(result.events.length, 0);
  assert.equal(result.compared, 0);
  assert.equal(result.leftAverage, null);
  assert.equal(result.rightAverage, null);
});

test("dense form chart resolves every 2D point to its matching stable event key", () => {
  const records = Array.from({ length: 879 }, (_, order) => ({
    season: "2010",
    order,
    points: String(4 + order % 16),
    heats: "3,1,2,2",
    eventKey: `event-${order}`,
    track: `Track ${order}`,
    competition: `Competition ${order}`,
    round: `${order} runda`,
  }));
  Object.assign(records[0], {
    eventKey: "e2010-23na22wanhs-0",
    track: "Ostrów Wlkp.",
    competition: "MDMW",
    round: "5 runda",
    heats: "3,3,t,2",
  });
  Object.assign(records[8], {
    eventKey: "e2010-2dz2cgcc0o0-0",
    track: "Częstochowa",
    competition: "Liga Juniorów",
    round: "6 runda",
  });
  Object.assign(records[659], {
    eventKey: "e2022-3qj8vlvrwy-0",
    track: "Malilla",
    competition: "",
    round: "Półfinał",
    points: "10+1",
  });
  Object.assign(records[660], {
    eventKey: "e2022-28c0twhvjiy-0",
    track: "Malilla",
    competition: "GP",
    round: "9 runda",
    points: "19",
  });
  Object.assign(records[877], {
    eventKey: "e2026-2575id47rjf-0",
    track: "Grudziądz",
    competition: "Ekstraliga",
    points: "9+2",
  });
  Object.assign(records[878], {
    eventKey: "e2026-1dif7acvmry-0",
    track: "Vastervik",
    competition: "",
    round: "Ćwierćfinał",
    points: "13",
  });

  const source = core.formSeries(records, "all", "points");
  const width = 720;
  const left = 38;
  const plotWidth = 664;
  const top = 20;
  const plotHeight = 195;
  const max = Math.max(1, ...source.map((item) => item.value));
  const min = Math.min(0, ...source.map((item) => item.value));
  const range = Math.max(1, max - min);
  const series = source.map((item, index) => ({
    ...item,
    index,
    x: left + index * plotWidth / (source.length - 1),
    y: top + (max - item.value) * plotHeight / range,
  }));
  const collisions = series.filter((item, index) => series.some((other, otherIndex) => (
    otherIndex > index && item.x === other.x && item.y === other.y
  )));

  assert.equal(series[0].eventKey, "e2010-23na22wanhs-0");
  assert.equal(series[0].track, "Ostrów Wlkp.");
  assert.equal(series[0].competition, "MDMW");
  assert.equal(series[0].round, "5 runda");
  assert.equal(series[8].eventKey, "e2010-2dz2cgcc0o0-0");
  assert.equal(series[659].eventKey, "e2022-3qj8vlvrwy-0");
  assert.equal(series[878].eventKey, "e2026-1dif7acvmry-0");
  assert.equal(collisions.length, 0);
  for (const point of series) {
    assert.equal(core.formChartPointAtPosition(series, point.x, point.y), point);
  }
});

test("2D form chart hit testing refuses an exact geometric tie", () => {
  const points = [
    { eventKey: "left", x: 10, y: 20 },
    { eventKey: "right", x: 12, y: 20 },
  ];
  assert.equal(core.formChartPointAtPosition(points, 10, 20), points[0]);
  assert.equal(core.formChartPointAtPosition(points, 12, 20), points[1]);
  assert.equal(core.formChartPointAtPosition(points, 11, 20), null);
});

test("routing state round-trips player and event URLs", () => {
  const base = "https://wyniki-zuzlowe.vercel.app/?legacy=1#old";
  const playerUrl = core.urlForRoute(base, {
    view: "player",
    playerKey: "Bartosz Zmarzlik",
  });
  const eventUrl = core.urlForRoute(playerUrl, {
    view: "event",
    eventKey: "e2026-example-0",
  });

  assert.deepEqual(core.routeFromUrl(playerUrl), {
    view: "player",
    playerKey: "bartosz zmarzlik",
  });
  assert.deepEqual(core.routeFromUrl(eventUrl), {
    view: "event",
    eventKey: "e2026-example-0",
  });
  assert.equal(new URL(eventUrl).searchParams.has("player"), false);
  assert.equal(new URL(eventUrl).hash, "");
});

test("latest events reverse sheet order inside the newest season", () => {
  const latest = core.latestEventRefs([
    { season: "2025", order: 99, key: "old" },
    { season: "2026", order: 1, key: "first" },
    { season: "2026", order: 3, key: "last" },
    { season: "2026", order: 2, key: "middle" },
  ], 3);

  assert.deepEqual(latest.map((event) => event.key), ["last", "middle", "first"]);
});

test("player results use event date and reverse source order for equal dates", () => {
  const sorted = core.sortPlayerResults([
    { id: "same-date-upper", season: "2026", date: "2026-08-16", order: 40 },
    { id: "older", season: "2026", date: "2026-08-15", order: 200 },
    { id: "same-date-lower", season: "2026", date: "2026-08-16", order: 80 },
    { id: "newest", season: "2026", date: "2026-08-17", order: 10 },
  ]);

  assert.deepEqual(sorted.map((record) => record.id), [
    "newest",
    "same-date-lower",
    "same-date-upper",
    "older",
  ]);
});

test("player results without dates fall back to season and lower Excel rows first", () => {
  const records = [
    { id: "2025-low", season: "2025", order: 500 },
    { id: "2026-upper", season: "2026", order: 30 },
    { id: "2026-lower", season: "2026", order: 90 },
    { id: "2024", season: "2024", order: 900 },
  ];

  assert.deepEqual(core.sortPlayerResults(records).map((record) => record.id), [
    "2026-lower",
    "2026-upper",
    "2025-low",
    "2024",
  ]);
  assert.deepEqual(core.sortPlayerResults(records, "old").map((record) => record.id), [
    "2024",
    "2025-low",
    "2026-upper",
    "2026-lower",
  ]);
});

test("comparison context keeps 20 and 8 track starts while reporting 3 shared events", () => {
  const left = Array.from({ length: 20 }, (_, index) => ({
    eventKey: `event-${index}`,
    season: "2026",
    track: "Gorzów",
    points: String(12 - index % 4),
    heats: "3,3,2,2",
  }));
  const right = Array.from({ length: 8 }, (_, index) => ({
    eventKey: index < 3 ? `event-${index}` : `other-${index}`,
    season: "2026",
    track: "Gorzów",
    points: String(9 + index % 3),
    heats: "3,2,2,2",
  }));
  const context = core.comparisonContext(left, right, { track: "Gorzów" });
  assert.equal(context.leftMetric.starts, 20);
  assert.equal(context.rightMetric.starts, 8);
  assert.equal(context.common.events.length, 3);
});

test("head-to-head balance counts a left win, right win and tie", () => {
  const result = core.commonEvents(
    [
      { eventKey: "left", points: "12" },
      { eventKey: "right", points: "8" },
      { eventKey: "tie", points: "10" },
    ],
    [
      { eventKey: "left", points: "9" },
      { eventKey: "right", points: "11" },
      { eventKey: "tie", points: "10" },
    ]
  );
  assert.deepEqual(
    { leftWins: result.leftWins, rightWins: result.rightWins, ties: result.ties },
    { leftWins: 1, rightWins: 1, ties: 1 }
  );
});

test("common event balance can compare reliable points plus bonus", () => {
  const result = core.commonEvents(
    [{ eventKey: "bonus", points: "10+2" }],
    [{ eventKey: "bonus", points: "11" }],
    { pointsMode: "pointsBonus" }
  );
  assert.equal(result.leftWins, 1);
  assert.equal(result.pointsMode, "pointsBonus");
});

test("dynamic league family round-trips in a player URL", () => {
  const url = core.urlForRoute("https://wyniki-zuzlowe.vercel.app/", {
    view: "player",
    playerKey: "Example Rider",
    leagueFamily: "elitserien",
  });
  assert.deepEqual(core.routeFromUrl(url), {
    view: "player",
    playerKey: "example rider",
    leagueFamily: "elitserien",
  });
});

test("quick league filters expose only families present in rider records", () => {
  const all = core.leagueQuickFilters([
    { league: "Premiership", competition: "" },
    { league: "Dania", competition: "DM Danii" },
    { league: "Elitserien", competition: "" },
  ]);
  assert.deepEqual(all.map((item) => item.label), ["Premiership", "Dania", "Elitserien"]);

  assert.deepEqual(core.leagueQuickFilters([
    { league: "Premiership", competition: "" },
  ]).map((item) => item.label), ["Premiership"]);
});

test("quick league filters reject adjacent competitions", () => {
  assert.deepEqual(core.leagueQuickFilters([
    { league: "Championship", competition: "" },
    { league: "Allsvenskan", competition: "" },
    { league: "Dania", competition: "IM Danii" },
    { league: "Dania", competition: "Division 1" },
  ]), []);
});

test("quick league family filtering uses the same conservative matchers", () => {
  const records = [
    { id: "top", league: "Dania", competition: "DM Danii" },
    { id: "division", league: "Dania", competition: "Division 1" },
    { id: "individual", league: "Dania", competition: "IM Danii" },
  ];
  assert.deepEqual(
    core.filterRecords(records, { leagueFamily: "denmark" }).map((record) => record.id),
    ["top"]
  );
});

test("track history returns one-track records and metrics", () => {
  const records = [
    ...Array.from({ length: 10 }, (_, order) => ({
      id: `a-${order}`, season: "2026", order, track: "Tor A", points: "8", heats: "2,2,2,2",
    })),
    ...Array.from({ length: 5 }, (_, order) => ({
      id: `b-${order}`, season: "2026", order: order + 20, track: "Tor B", points: "6", heats: "3,3",
    })),
  ];
  const history = core.trackHistory(records, "Tor A");
  assert.equal(history.records.length, 10);
  assert.equal(history.metric.starts, 10);
  assert.equal(history.metric.heats, 40);
  assert.equal(history.last5.length, 5);
});

test("form series selects newest results and renders them chronologically", () => {
  const records = Array.from({ length: 20 }, (_, order) => ({
    id: `result-${order + 1}`,
    eventKey: `event-${order + 1}`,
    season: "2026",
    order,
    eventDate: `2026-01-${String(order + 1).padStart(2, "0")}`,
    track: order % 2 ? "Tor B" : "Tor A",
    points: String(order + 1),
    heats: "3,2,1",
  }));
  assert.deepEqual(core.formSeries(records, 5).map((item) => item.eventKey), [
    "event-16", "event-17", "event-18", "event-19", "event-20",
  ]);
  assert.equal(core.formSeries(records, 10).length, 10);
  assert.equal(core.formSeries(core.filterRecords(records, { track: "Tor A" }), "all").length, 10);
  assert.equal(core.formSeries(records, 5, "heat").at(-1).heatAverage, 20 / 3);
});

test("conflicting fragment dates are a hard logical-event boundary", () => {
  const base = { season: "2026", league: "Szwecja", track: "Hallstavik", competition: "Division 1", round: "13 runda" };
  const events = core.mergeAdjacentEvents([
    { ...base, start: 10, count: 3, home: "Team A", away: "", score: "30", eventDate: "2026-08-12" },
    { ...base, start: 13, count: 3, home: "", away: "Team B", score: "20", eventDate: "2026-08-13" },
  ]);
  assert.equal(events.length, 2);
  assert.deepEqual(events.map((event) => event.eventDate), ["2026-08-12", "2026-08-13"]);
});

test("source event dates support text, Excel serials, blanks and conflicts", () => {
  assert.equal(core.eventDateValue("23.08.2026"), "2026-08-23");
  assert.equal(core.eventDateValue("23/08/2026"), "2026-08-23");
  assert.equal(core.eventDateValue("2026-08-23"), "2026-08-23");
  assert.equal(core.eventDateValue(46257), "2026-08-23");
  assert.equal(core.resolveEventDate(Array(10).fill("23.08.2026")).eventDate, "2026-08-23");
  assert.equal(core.resolveEventDate(Array(10).fill("")).eventDate, null);
  assert.equal(core.resolveEventDate([...Array(8).fill("23.08.2026"), "", null]).eventDate, "2026-08-23");
  assert.deepEqual(
    core.resolveEventDate(["23.08.2026", "24.08.2026"]),
    {
      eventDate: null,
      eventDateConflict: true,
      eventDateCandidates: ["2026-08-23", "2026-08-24"],
      invalidValues: [],
    }
  );
});

test("one dated and one blank fragment preserve the unambiguous date", () => {
  const base = { season: "2026", league: "Szwecja", track: "Vetlanda", competition: "Division 1", round: "1 runda" };
  const [event] = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 2, home: "Team A", away: "", score: "12", eventDate: "2026-08-23" },
    { ...base, start: 2, count: 2, home: "", away: "Team B", score: "10", eventDate: null },
  ]);
  assert.equal(event.eventDate, "2026-08-23");
  assert.equal(event.eventDateConflict, false);
});

test("legacy physical events without optional fields still merge", () => {
  const base = { season: "2026", league: "Szwecja", track: "Vetlanda", competition: "Division 1", round: "1 runda" };
  const [event] = core.mergeAdjacentEvents([
    { ...base, start: 0, count: 2, home: "Team A", away: "", score: "12" },
    { ...base, start: 2, count: 2, home: "", away: "Team B", score: "10", fragmentCount: 1, teams: [] },
  ]);
  assert.equal(event.count, 4);
  assert.equal(event.fragmentCount, 2);
  assert.equal(event.eventDate, null);
  assert.equal(event.eventDateConflict, false);
});

test("one undated result does not disable event-date ordering for dated results", () => {
  const records = [
    { id: "dated-older", season: "2026", eventDate: "2026-08-10", order: 200 },
    { id: "undated", season: "2026", order: 999 },
    { id: "dated-newer", season: "2026", eventDate: "2026-08-12", order: 1 },
  ];
  assert.deepEqual(core.sortPlayerResults(records, "new").map((record) => record.id), [
    "dated-newer", "dated-older", "undated",
  ]);
  assert.deepEqual(core.lastRecords(records, 2).map((record) => record.id), [
    "dated-older", "dated-newer",
  ]);
});

test("current form selects the newest 5 and 10 starts chronologically", () => {
  const records = Array.from({ length: 12 }, (_, index) => ({
    season: index < 2 ? "2025" : "2026",
    order: index,
    points: String(index + 1),
    heats: index === 9 ? "" : "3,2,1,0",
  }));
  const form = core.currentForm(records);

  assert.deepEqual(form.last5.results, ["12", "11", "10", "9", "8"]);
  assert.deepEqual(form.last10.results, ["12", "11", "10", "9", "8", "7", "6", "5", "4", "3"]);
  assert.equal(form.last5.average, 10);
  assert.equal(form.last10.average, 7.5);
  assert.equal(form.last5.available, 5);
});

test("current form reports an incomplete sample and excludes missing heats only from heat average", () => {
  const form = core.currentForm([
    { season: "2026", order: 1, points: "5", heats: "" },
    { season: "2026", order: 2, points: "7", heats: "2,2,2,1" },
    { season: "2026", order: 3, points: "9", heats: "3,2,2,2" },
  ]).last5;

  assert.equal(form.available, 3);
  assert.equal(form.requested, 5);
  assert.deepEqual(form.results, ["9", "7", "5"]);
  assert.equal(form.average, 7);
  assert.equal(form.heatAverage, 2);
});

const thresholdRecords = [
  { id: "old", season: "2024", order: 1, league: "Polska", track: "Wrocław", competition: "Liga", homeAway: "AWAY", points: "7", heats: "2,2,2,1" },
  { id: "middle", season: "2025", order: 2, league: "Polska", track: "Lublin", competition: "Liga", homeAway: "HOME", points: "8", heats: "2,2,2,2" },
  { id: "new", season: "2026", order: 3, league: "Polska", track: "Wrocław", competition: "Liga", homeAway: "AWAY", points: "10+2", heats: "3,3,2*,2" },
  { id: "dnf", season: "2026", order: 4, league: "Szwecja", track: "Malilla", competition: "Liga", homeAway: "UNKNOWN", points: "d", heats: "d" },
];

test("threshold analysis counts over and under 8.5", () => {
  const result = core.analyzeThreshold(thresholdRecords, 8.5);
  assert.equal(result.sample, 3);
  assert.equal(result.over, 1);
  assert.equal(result.under, 2);
  assert.ok(Math.abs(result.overPct - 100 / 3) < 1e-12);
});

test("integer threshold reports push separately", () => {
  const result = core.analyzeThreshold(thresholdRecords, 8);
  assert.deepEqual([result.over, result.under, result.push], [1, 1, 1]);
});

test("points and points plus bonus use the requested settlement", () => {
  assert.equal(core.analyzeThreshold([thresholdRecords[2]], 11, { pointsMode: "points" }).under, 1);
  assert.equal(core.analyzeThreshold([thresholdRecords[2]], 11, { pointsMode: "pointsBonus" }).over, 1);
  assert.equal(core.analyzeThreshold([{ points: "3 + 1 miejsce w finale" }], 2, { pointsMode: "pointsBonus" }).sample, 0);
});

test("threshold median and population standard deviation are deterministic", () => {
  const result = core.analyzeThreshold(thresholdRecords, 8.5);
  assert.equal(result.median, 8);
  assert.ok(Math.abs(result.standardDeviation - Math.sqrt(14 / 9)) < 1e-12);
});

test("last 5 and last 10 are selected only after the supplied filters", () => {
  const records = Array.from({ length: 12 }, (_, index) => ({ season: "2026", order: index, points: String(index) }));
  assert.deepEqual(core.analyzeThreshold(records, 0, { lastN: 5 }).results.map((item) => item.value), [7, 8, 9, 10, 11]);
  assert.deepEqual(core.analyzeThreshold(records, 0, { lastN: 10 }).results.map((item) => item.value), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const filtered = core.filterRecords(thresholdRecords, { league: "Polska", track: "Wrocław" });
  assert.equal(core.analyzeThreshold(filtered, 8.5, { lastN: 5 }).sample, 2);
});

test("threshold trend counts last 5, last 10 and the newest uninterrupted series", () => {
  const records = [10, 9, 7, 11, 12, 13].map((points, order) => ({
    season: "2026",
    order,
    points: String(points),
  })).reverse();
  const trend = core.thresholdTrend(records, 8.5);

  assert.deepEqual(trend.last5, { over: 4, sample: 5 });
  assert.deepEqual(trend.last10, { over: 5, sample: 6 });
  assert.deepEqual(trend.streak, { outcome: "OVER", count: 3 });
});

test("league, track and their combination filter the threshold dataset", () => {
  assert.equal(core.filterRecords(thresholdRecords, { league: "Polska" }).length, 3);
  assert.equal(core.filterRecords(thresholdRecords, { track: "Wrocław" }).length, 2);
  assert.deepEqual(core.filterRecords(thresholdRecords, { league: "Polska", track: "Wrocław" }).map((item) => item.id), ["old", "new"]);
});

test("multi-track include and exclude combine with season and league", () => {
  const records = [
    ...thresholdRecords,
    { id: "rzeszow", season: "2026", order: 5, league: "Polska", track: "Rzeszów", competition: "Liga", points: "9" },
  ];
  assert.deepEqual(core.filterRecords(records, {
    tracks: ["Wrocław", "Rzeszów"], trackMode: "include",
  }).map((item) => item.id), ["old", "new", "rzeszow"]);
  assert.deepEqual(core.filterRecords(records, {
    season: "2026", league: "Polska", tracks: ["Wrocław"], trackMode: "exclude",
  }).map((item) => item.id), ["rzeszow"]);
});

test("home, away, unknown and away plus track are explicit", () => {
  assert.deepEqual(core.filterRecords(thresholdRecords, { homeAway: "HOME" }).map((item) => item.id), ["middle"]);
  assert.deepEqual(core.filterRecords(thresholdRecords, { homeAway: "AWAY" }).map((item) => item.id), ["old", "new"]);
  assert.deepEqual(core.filterRecords(thresholdRecords, { homeAway: "UNKNOWN" }).map((item) => item.id), ["dnf"]);
  assert.deepEqual(core.filterRecords(thresholdRecords, { homeAway: "AWAY", track: "Wrocław" }).map((item) => item.id), ["old", "new"]);
});

test("team side is classified only when a unique score-confirmed split exists", () => {
  const rows = [10, 9, 8, 7, 6, 5, 11, 10, 9, 8, 7, 6].map((points) => ({ points: String(points) }));
  const classified = core.classifyTeamEvent(rows, { home: "A", away: "B", score: "45-51" });
  assert.equal(classified.classified, true);
  assert.deepEqual(classified.sides, ["HOME", "HOME", "HOME", "HOME", "HOME", "HOME", "AWAY", "AWAY", "AWAY", "AWAY", "AWAY", "AWAY"]);
  assert.equal(core.classifyTeamEvent(rows, { home: "A", away: "B", score: "40-40" }).classified, false);
});

test("cascading filter options come from the player dataset and other active filters", () => {
  const options = core.cascadingFilterOptions(thresholdRecords, { league: "Polska", season: "2026" });
  assert.deepEqual(options.track, ["Wrocław"]);
  assert.deepEqual(options.competition, ["Liga"]);
  assert.deepEqual(options.league, ["Polska", "Szwecja"]);
  assert.equal(options.track.includes("Malilla"), false);
});

test("results, statistics and threshold can consume the identical filtered array", () => {
  const filtered = core.filterRecords(thresholdRecords, { league: "Polska", track: "Wrocław" });
  assert.equal(core.playerMetric(filtered).starts, filtered.length);
  assert.equal(core.analyzeThreshold(filtered, 8.5).sample, filtered.length);
});

test("threshold deep link round-trips stable player key and core analysis filters", () => {
  const url = core.urlForRoute("https://wyniki-zuzlowe.vercel.app/", {
    view: "player", playerKey: "Bartosz Zmarzlik", profileView: "threshold",
    threshold: "8.5", league: "Polska", track: "Wrocław", homeAway: "AWAY", lastN: 10,
  });
  const route = core.routeFromUrl(url);
  assert.equal(route.playerKey, "bartosz zmarzlik");
  assert.equal(route.profileView, "threshold");
  assert.equal(route.track, "Wrocław");
  assert.equal(route.homeAway, "AWAY");
  assert.equal(route.lastN, 10);
});

test("advanced track selection round-trips through a player URL", () => {
  const url = core.urlForRoute("https://wyniki-zuzlowe.vercel.app/", {
    view: "player", playerKey: "Bartosz Zmarzlik",
    tracks: ["Krosno", "Rzeszów", "Lublin"], trackMode: "exclude",
  });
  const route = core.routeFromUrl(url);
  assert.deepEqual(route.tracks, ["Krosno", "Rzeszów", "Lublin"]);
  assert.equal(route.trackMode, "exclude");
  assert.equal(route.track, undefined);
});

test("data-quality panel has a stable refreshable route", () => {
  const route = core.normalizeRoute({ view: "data-quality", ignored: "value" });
  assert.deepEqual(route, { view: "data-quality" });
  const url = core.urlForRoute("https://wyniki-zuzlowe.vercel.app/?player=test", route);
  assert.match(url, /view=data-quality/);
  assert.doesNotMatch(url, /player=/);
  assert.deepEqual(core.routeFromUrl(url), route);
});

const discoveryEvents = [
  { key: "a", season: "2026", order: 1, eventDate: "2026-08-01", league: "Szwecja", track: "Malilla", competition: "IM", type: "individual", searchText: "Szwecja Malilla IM" },
  { key: "b", season: "2026", order: 2, eventDate: "2026-08-10", league: "Polska", track: "Gorzów", competition: "Ekstraliga", type: "team", searchText: "Polska Gorzów Ekstraliga Stal Motor", teamKeys: ["Stal Gorzów", "Motor Lublin"] },
  { key: "c", season: "2026", order: 3, eventDate: "2026-08-19", league: "Szwecja", track: "Vastervik", competition: "Elitserien", type: "team", searchText: "Szwecja Vastervik Elitserien" },
  { key: "d", season: "2026", order: 4, eventDate: "2026-08-20", league: "Szwecja", track: "Malilla", competition: "Turniej", type: "individual", searchText: "Szwecja Malilla Turniej" },
  { key: "e", season: "2026", order: 5, eventDate: "2026-08-24", league: "Niemcy", track: "Landshut", competition: "Bayern Cup", type: "multi", multiTeam: true, searchText: "Niemcy Landshut Bayern Cup" },
  { key: "f", season: "2026", order: 6, eventDate: "2026-08-25", league: "Szwecja", track: "Kumla", competition: "Elitserien", type: "team", searchText: "Szwecja Kumla Elitserien" },
];

test("event discovery filters final logical event types and combined fields", () => {
  assert.equal(core.filterEvents(discoveryEvents, {}).length, 6);
  assert.deepEqual(core.filterEvents(discoveryEvents, { type: "team" }).map(event => event.key), ["f", "c", "b"]);
  assert.deepEqual(core.filterEvents(discoveryEvents, { type: "individual" }).map(event => event.key), ["d", "a"]);
  assert.deepEqual(core.filterEvents(discoveryEvents, { type: "multi" }).map(event => event.key), ["e"]);
  assert.deepEqual(core.filterEvents(discoveryEvents, { season: "2026", league: "Szwecja", type: "individual", time: "30d" }).map(event => event.key), ["d", "a"]);
});

test("event discovery relative ranges anchor on the newest event in scope", () => {
  assert.deepEqual(core.filterEvents(discoveryEvents, { time: "7d" }).map(event => event.key), ["f", "e", "d", "c"]);
  assert.equal(core.filterEvents(discoveryEvents, { time: "30d" }).length, 6);
  assert.deepEqual(core.filterEvents(discoveryEvents, { time: "latest" }).map(event => event.key), ["f", "e", "d", "c", "b", "a"]);
});

test("event discovery supports date and alphabetical sorting", () => {
  assert.deepEqual(core.filterEvents(discoveryEvents, { sort: "oldest" }).map(event => event.key), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(core.filterEvents(discoveryEvents, { sort: "track" }).map(event => event.track), ["Gorzów", "Kumla", "Landshut", "Malilla", "Malilla", "Vastervik"]);
  assert.deepEqual(core.filterEvents(discoveryEvents, { sort: "competition" }).map(event => event.competition), ["Bayern Cup", "Ekstraliga", "Elitserien", "Elitserien", "IM", "Turniej"]);
});

test("event discovery route restores non-default filters only", () => {
  const url = core.urlForRoute("https://wyniki-zuzlowe.vercel.app/", {
    view: "events", eventSeason: "2026", eventType: "individual", eventLeague: "Szwecja",
    eventTime: "30d", eventSort: "competition",
  });
  assert.match(url, /events=1/);
  assert.doesNotMatch(url, /eventTrack=/);
  assert.deepEqual(core.routeFromUrl(url), {
    view: "events", eventSeason: "2026", eventType: "individual", eventLeague: "Szwecja",
    eventTime: "30d", eventSort: "competition",
  });
});

test("global search groups players and unique logical-event entities", () => {
  const index = core.buildGlobalSearchIndex({
    players: [
      { pid: 7, display: "Bartosz Zmarzlik", key: "bartosz zmarzlik", meta: "Polska", count: 891 },
      { pid: 8, display: "Paweł Zmarzlik", key: "pawel zmarzlik", meta: "Polska", count: 42 },
    ],
    events: [
      { key: "gorzow", season: "2026", eventDate: "2026-08-20", title: "Stal Gorzów – Motor Lublin", league: "Ekstraliga", track: "Gorzów", competition: "Ekstraliga", teamKeys: ["Stal Gorzów", "Motor Lublin"], searchText: "Stal Gorzów Motor Lublin Ekstraliga" },
      { key: "albury", season: "2026", eventDate: "2026-01-03", title: "IM Australii", league: "Australia", track: "Albury-Wodonga", competition: "IM Australii", teamKeys: [], searchText: "IM Australii Albury-Wodonga" },
      { key: "belle", season: "2025", eventDate: "2025-07-01", title: "Belle Vue – Ipswich", league: "Premiership", track: "Manchester", competition: "Premiership", teamKeys: ["Belle Vue", "Ipswich"], searchText: "Belle Vue Ipswich Premiership Manchester" },
    ],
  });
  assert.equal(index.filter(entry => entry.type === "event").length, 3);
  assert.equal(core.searchGlobal(index, "Zmarzlik").top.display, "Bartosz Zmarzlik");
  assert.equal(core.searchGlobal(index, "Zmarzilk").groups.player[0].display, "Bartosz Zmarzlik");
  const gorzow = core.searchGlobal(index, "Gorzów").groups;
  assert.equal(gorzow.track[0].display, "Gorzów");
  assert.ok(gorzow.event.some(entry => entry.eventKey === "gorzow"));
  assert.ok(gorzow.team.some(entry => entry.display === "Stal Gorzów"));
  const albury = core.searchGlobal(index, "Albury").groups;
  assert.equal(albury.track[0].display, "Albury-Wodonga");
  assert.equal(albury.event[0].eventKey, "albury");
  const premiership = core.searchGlobal(index, "Premiership").groups;
  assert.ok(premiership.competition.some(entry => entry.display === "Premiership"));
  assert.ok(premiership.event.some(entry => entry.eventKey === "belle"));
  assert.equal(core.searchGlobal(index, "Belle Vue").groups.team[0].filters.team, "Belle Vue");
});

test("real HIGH track aliases share filtering, history and comparison context", () => {
  assert.equal(core.canonicalTrackKey("Heusden Zolder"), core.canonicalTrackKey("Heusden-Zolder"));
  const records = [
    { id: "space", season: "2024", order: 1, track: "Heusden Zolder", points: "8", heats: "2,2,2,2" },
    { id: "dash", season: "2025", order: 2, track: "Heusden-Zolder", points: "10", heats: "3,3,2,2" },
  ];
  assert.equal(core.filterRecords(records, { track: "Heusden-Zolder" }).length, 2);
  assert.equal(core.trackHistory(records, "Heusden Zolder").metric.starts, 2);
  const options = core.comparisonTrackOptions(["Heusden Zolder"], ["Heusden-Zolder"]);
  assert.equal(options.length, 1);
  assert.equal(options[0].scope, "both");
});

test("real HIGH team aliases share event discovery and global search", () => {
  assert.equal(core.canonicalTeamKey("Speedway-Team Wolfslake"), core.canonicalTeamKey("Speedway Team Wolfslake"));
  const events = [
    { key: "one", season: "2021", teamKeys: ["Speedway-Team Wolfslake"], title: "Mecz 1", searchText: "Mecz 1" },
    { key: "two", season: "2022", teamKeys: ["Speedway Team Wolfslake"], title: "Mecz 2", searchText: "Mecz 2" },
  ];
  assert.equal(core.filterEvents(events, { team: "Speedway Team Wolfslake" }).length, 2);
  const index = core.buildGlobalSearchIndex({ events });
  const team = core.searchGlobal(index, "Speedway Team Wolfslake").groups.team[0];
  assert.equal(team.count, 2);
});

test("REVIEW similarities never alter canonical filtering", () => {
  assert.notEqual(core.canonicalTrackKey("Częstochowa"), core.canonicalTrackKey("Częstochwa"));
  assert.notEqual(core.canonicalTeamKey("Lahti I"), core.canonicalTeamKey("Lahti II"));
  assert.equal(core.filterRecords([{ track: "Częstochwa" }], { track: "Częstochowa" }).length, 0);
  assert.equal(core.filterEvents([{ teamKeys: ["Lahti II"] }], { team: "Lahti I" }).length, 0);
});

test("alias audit classifies typography as HIGH and spelling as REVIEW", () => {
  const candidates = core.findAliasCandidates([
    { value: "Heusden Zolder", count: 79, seasons: ["2024"] },
    { value: "Heusden-Zolder", count: 654, seasons: ["2025"] },
    { value: "Heuseden-Zolder", count: 16, seasons: ["2026"] },
  ], { type: "track" });
  assert.equal(candidates.find(item => item.variantA === "Heusden Zolder" && item.variantB === "Heusden-Zolder")?.confidence, "HIGH");
  assert.ok(candidates.some(item => item.confidence === "REVIEW" && [item.variantA, item.variantB].includes("Heuseden-Zolder")));
});

test("link do rankingu zachowuje filtry i usuwa je przy przejściu do profilu", () => {
  const route = {
    view: "rankings",
    filters: {
      metric: "tracks", span: "range", first: "2020", last: "2026",
      venueCountry: "Wielka Brytania", venueTrack: "ipswich (gbr)",
      league: "Championship", country: "Wielka Brytania",
    },
  };
  const url = core.urlForRoute("https://example.test/?player=anna&track=Avesta#old", route);
  assert.deepEqual(core.routeFromUrl(url), route);
  const player = core.formatPlayerUrl(url, "Jan Kowalski");
  assert.deepEqual(core.routeFromUrl(player), { view: "player", playerKey: "jan kowalski" });
  assert.doesNotMatch(player, /rank\./);
  assert.deepEqual(core.routeFromUrl(url + "&rank.unexpected=injected"), route);
});

test("porównanie przenosi stabilną parę i wszystkie ograniczenia, bez odziedziczonego rankingu", () => {
  const route = {view:"compare", playerA:"łukasz a", playerB:"a & b",
    fromSeason:"2024", toSeason:"2175", fromDate:"2024-02-29", toDate:"2175-01-03",
    tracks:["Łódź, Polska","A & B #2"], trackMode:"exclude", country:"Polska", venueCountry:"Australia",
    venueTrack:"ipswich (aus)", raceType:"team", capacity:"500", homeAway:"HOME", age:"u21",
    leagueFamily:"denmark", league:"Dania", competition:"Liga", within:"Żółć + ?",lastN:10};
  const link=core.urlForRoute("https://example.test/?rank.year=2024&player=x&trackItem=abc",route);
  assert.deepEqual(core.routeFromUrl(link),route);
  assert.equal(new URL(core.urlForRoute(link,{view:"home"})).search,"");
});
test("jawna kariera, niepełna para i stare listy torów", () => {
  const route={view:"player",playerKey:"a",scope:"explicit"};
  assert.deepEqual(core.routeFromUrl(core.urlForRoute("/",route)),route);
  assert.deepEqual(core.routeFromUrl("?view=compare&cmp.a=a&cmp.unknown=x"),{view:"compare",playerA:"a",playerB:""});
  assert.deepEqual(core.routeFromUrl("?player=a&tracks=A,B").tracks,["A","B"]);
});
test("niepoprawny filtr z URL zawsze pozostawia błąd zakresu", () => {
  for(const param of ["fromDate=2027-02-29","fromSeason=20","lastN=-1","age=unknown","track="+"x".repeat(513),
    "fromSeason=2028&cmp.toSeason=2027","fromDate=2026-03-01&cmp.toDate=2026-02-28"]) {
    const route=core.routeFromUrl("?view=compare&cmp."+param);
    assert.ok(core.scopeError(route),param);
    assert.ok(core.scopeError(core.routeFromUrl(core.urlForRoute("/",route))));
  }
  assert.ok(core.routeFromUrl("?view=rankings&rank.year=foo").filters.invalidScope);
});
