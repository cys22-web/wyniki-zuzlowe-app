const test = require("node:test");
const assert = require("node:assert/strict");
const A = require("../activity"),
  L = require("../locations"),
  core = require("../app-core");
function make() {
  const db = {
    events: {},
    years: {},
    strings: ["", "Australia", "Polska"],
    players: [
      ["A Test", 1, "2007-03-01", "same"],
      ["A Test", 2, "", "same"],
      ["C Inny", 1, "2000-01-01", "third"],
    ],
  };
  const index = [];
  function add(
    track,
    pids = [0],
    season = "2026",
    eventDate = "2026-04-04",
    league = "Liga zagraniczna",
    points = "0",
  ) {
    const rows = (db.years[season] ??= []),
      events = (db.events[season] ??= []);
    const ev = {
      track,
      eventDate,
      season,
      league,
      competition: "Puchar",
      type: "individual",
      eventIndex: events.length,
    };
    events.push([rows.length, pids.length, 1, [], eventDate]);
    index.push(ev);
    for (const pid of pids) rows.push([pid, points, ""]);
  }
  return { db, index, add };
}
const places = L.resolver(
  [
    ["Krosno", "Polska"],
    ["Toruń", "Polska"],
    ["Pardubice", "Czechy"],
  ].map(([track, country]) => ({ track, country, from: 2025, to: 2026 })),
);
function series() {
  const x = make();
  for (const [i, t] of [
    "Krosno",
    "Krosno",
    "Krosno",
    "Toruń",
    "Pardubice",
  ].entries())
    x.add(
      t,
      [0],
      "2026",
      i ? "2026-04-04" : "",
      "Liga zagraniczna",
      ["", "0", "d", "w", "?"][i],
    );
  for (const t of ["Krosno", "Pardubice"]) x.add(t, [0], "2025", "2025-03-01");
  return x;
}
const totals = (r) => [r.events, r.tracks, r.countries];
for (const [label, f, expected] of [
  ["rok", { from: "2026", to: "2026" }, [5, 3, 2]],
  ["poprzedni rok", { from: "2025", to: "2025" }, [2, 2, 2]],
  ["przedział", { from: "2025", to: "2026" }, [7, 3, 2]],
  ["kariera", {}, [7, 3, 2]],
])
  test("unikalne w okresie · " + label, () => {
    const { db, index } = series(),
      before = structuredClone([db, index]);
    const a = A.aggregate(db, index, f, places);
    assert.deepEqual(totals(a.rows[0]), expected);
    for (const [m] of A.metrics) assert.equal(A.order(a.rows, m)[0].place, 1);
    assert.deepEqual([db, index], before);
  });
test("drugi wpis tego samego pid oraz powtórzenie indeksu", () => {
  const { db, index } = series();
  db.years["2026"].push([0, "3"]);
  db.events["2026"].at(-1)[1]++;
  const a = A.aggregate(db, index.concat(index), { from: "2026" }, places);
  assert.deepEqual(totals(a.rows[0]), [5, 3, 2]);
});
test("dwa oddzielne zdarzenia o identycznym opisie i dniu", () => {
  const { db, index, add } = make();
  add("Krosno");
  add("Krosno");
  assert.deepEqual(totals(A.aggregate(db, index).rows[0]), [2, 1, 1]);
});
test("rzeczywiste scalenie fragmentów, powtórzone osoby, pid zero i kolizja profili", () => {
  const { db, index, add } = make();
  add("Krosno", [0, 1, 0, 1]);
  const merged = core.mergeAdjacentEvents(
    ["A", "B"].map((home, i) => ({
      ...index[0],
      start: i * 2,
      count: 2,
      home,
      away: "",
      score: "5",
    })),
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].fragmentCount, 2);
  db.events["2026"] = [
    [0, merged[0].count, merged[0].fragmentCount, merged[0].teams],
  ];
  const run = () =>
    A.order(A.aggregate(db, index).rows, "events").map((r) => [
      r.pid,
      r.events,
    ]);
  assert.deepEqual(run(), [
    [0, 1],
    [1, 1],
  ]);
  db.years["2026"].reverse();
  assert.deepEqual(run(), [
    [0, 1],
    [1, 1],
  ]);
});
test("jeden udział bez toru, kraju i biegów pozostaje widoczny", () => {
  const { db, index, add } = make();
  add("", [0], "2026", "", "Polska", "");
  const a = A.aggregate(db, index);
  assert.deepEqual(totals(a.rows[0]), [1, 0, 0]);
  assert.equal(A.order(a.rows, "countries").length, 1);
  assert.equal(a.unknownTrack, 1);
  assert.equal(a.unknownCountry, 1);
});
test("lokalizacje zamiast ligi i narodowości, braki i konflikty", () => {
  const { db, index, add } = make();
  add("Pardubice", [0], "2026", "", "Polska");
  add("Obiekt testowy");
  add("?");
  const a = A.aggregate(db, index);
  assert.deepEqual(totals(a.rows[0]), [3, 2, 1]);
  assert.equal(
    A.groups(a.rows[0], "countries").find((g) => g.key).label,
    "Czechy",
  );
  assert.equal(a.unknownCountry, 2);
  const resolve = L.resolver([
    { track: "X", country: "A", from: 1950, to: 1989 },
    { track: "X", country: "B", from: 1989, to: 2020 },
  ]);
  assert.deepEqual(
    [1949, 1970, 1989, 2005, 2026].map(
      (season) => resolve({ track: "X", season }).country,
    ),
    ["", "A", "", "B", ""],
  );
  assert.deepEqual(L.resolve({ season: 2026, track: "Ipswich" }), {
    track: "",
    label: "",
    country: "",
  });
});
test("alias i dyscyplina nie mnożą torów, minitor i odrębne obiekty zachowane", () => {
  const { db, index, add } = make();
  add("Toruń");
  add("Torun", [0], "2026", "", "Longtrack");
  add("Toruń", [0], "2026", "", "Miniżużel");
  add("Toruń · minitor");
  add("Toruń Północ");
  add("Toruń Południe");
  add("Praha");
  add("Praga");
  assert.deepEqual(totals(A.aggregate(db, index).rows[0]), [8, 5, 2]);
});
test("filtry zawodów, osoby, ostatni start i kryteria zależne od dat", () => {
  const { db, index, add } = series();
  add("Krosno", [1, 2], "2026", "");
  const run = (f) => A.aggregate(db, index, f);
  assert.equal(run({ since: "2026-04-01" }).rows[0].events, 7);
  assert.equal(run({ since: "2026-04-01" }).missing.since, 2);
  assert.equal(run({ age: "u21" }).missing.age, 3);
  assert.equal(run({ age: "u21" }).rows[0].events, 6);
  assert.equal(run({ age: "senior" }).rows.length, 0);
  assert.equal(run({ nation: "Polska" }).rows[0].pid, 1);
  assert.equal(
    run({ track: "Krosno", competition: "PUCHAR", type: "individual" }).total,
    6,
  );
  for (const f of [
    { minimum: "10" },
    { track: "X" },
    { competition: "X" },
    { type: "multi" },
    { league: "X" },
    { country: "Polska" },
  ])
    assert.equal(run(f).rows.length, 0);
});
test("remisy i stała kolejność według nazwiska i pid", () => {
  const { db, index, add } = make();
  add("Toruń", [0, 1, 2]);
  add("Pardubice", [1, 0]);
  for (const [m] of A.metrics) {
    const rows = A.order(A.aggregate(db, index).rows.reverse(), m);
    assert.deepEqual(
      rows.map((r) => [r.pid, r.place]),
      [
        [0, 1],
        [1, 1],
        [2, 3],
      ],
    );
  }
});
test("podsumowania i listy braków w każdym profilu", () => {
  const { db, index, add } = series();
  add("Brak danych", [0, 1, 2]);
  add("Nieopisany obiekt", [0, 2]);
  for (const row of A.aggregate(db, index).rows)
    for (const m of ["tracks", "countries"]) {
      const g = A.groups(row, m);
      assert.equal(g.filter((x) => x.key).length, row[m]);
      assert.equal(
        g.reduce((n, r) => n + r.items.length, 0),
        row.events,
      );
      assert.equal(
        g.find((x) => !x.key)?.items.length,
        row[m === "tracks" ? "unknownTrack" : "unknownCountry"],
      );
    }
});
test("pamięć podręczna uwzględnia zakres, kryteria, generację i bazę", async () => {
  const { db, index } = series();
  const cached = A.createCache(db, index);
  let valid = true;
  const run = (f) =>
    cached(
      f,
      () => valid,
      async () => {},
    );
  const a = await run({ metric: "events" });
  assert.equal(await run({ metric: "countries" }), a);
  assert.equal((await run({ from: "2026" })).total, 5);
  assert.equal((await run({ track: "Toruń" })).total, 1);
  assert.notEqual(await run({ metric: "events" }), a);
  const old = run({ from: "2025" });
  valid = false;
  assert.equal(await old, undefined);
  const next = make();
  next.add("Krosno");
  assert.equal(
    (
      await A.createCache(next.db, next.index)(
        {},
        () => true,
        async () => {},
      )
    ).total,
    1,
  );
});
test("anulowanie po pierwszej porcji przerywa przeliczanie", async () => {
  const x = make();
  for (let i = 0; i < 1700; i++) x.add("Toruń");
  let yields = 0;
  const r = await A.createCache(x.db, x.index)(
    {},
    () => yields < 2,
    async () => yields++,
  );
  assert.equal(yields, 2);
  assert.equal(r, undefined);
});
test("Berwick i Gillman uzupełniają kraje w rankingu wybranego sezonu", () => {
  const { db, index, add } = make();
  add("Berwick", [0], "2026", "", "Championship");
  add("Berwick-upon-Tweed", [0], "2026", "", "International");
  add("Gillman", [0], "2026", "", "Miniżużel");
  add("Gillman", [0], "2009", "", "Australia");

  const { rows, unknownCountry } = A.aggregate(db, index, {
    from: "2026",
    to: "2026",
  });
  assert.deepEqual(totals(rows[0]), [3, 2, 2]);
  assert.equal(unknownCountry, 0);
  assert.deepEqual(
    A.groups(rows[0], "countries").map((g) => [g.label, g.items.length]),
    [
      ["Wielka Brytania", 2],
      ["Australia", 1],
    ],
  );
  assert.equal(L.resolve(index.at(-1)).country, "");
});

test("zweryfikowane nazwy miejsc i aliasy korzystają z lokalizacji niezależnie od ligi", () => {
  const countries = {
    Gorzów: "Polska",
    Middlesbrough: "Wielka Brytania",
    Highbridge: "Wielka Brytania",
    Holstebro: "Dania",
    Norrkoeping: "Szwecja",
    Żarnowica: "Słowacja",
    Guestrow: "Niemcy",
    Pilzno: "Czechy",
    Heusden: "",
    "Heusden Zolder": "Belgia",
    Neerabup: "Australia",
    Undera: "Australia",
    Uithuizen: "Holandia",
    Ipswich: "",
    Newcastle: "",
  };
  for (const [track, country] of Object.entries(countries)) {
    assert.equal(
      L.resolve({ track, season: 2010, league: "International" }).country,
      country,
      track,
    );
    assert.equal(
      L.resolve({ track, season: 2027, league: "International" }).country,
      country,
      track,
    );
  }
  for (const [a, b] of [
    ["Gorzów", "Gorzów Wielkopolski"],
    ["Norrkoeping", "Norrköping"],
    ["Żarnowica", "Žarnovica"],
    ["Veenord", "Veenoord"],
  ]) {
    assert.equal(
      L.resolve({ track: a, season: 2026 }).track,
      L.resolve({ track: b, season: 2026 }).track,
    );
  }
});

test("Ipswich i Newcastle · kraj z oznaczenia toru lub rozgrywek", () => {
  for (const track of ["Ipswich", "Newcastle"]) {
    const venue = (league, suffix = "", season = 2026) =>
      L.resolve({ track: track + suffix, league, season });
    for (const league of ["Premiership", " Championship ", "National League", "Wielka Brytania"])
      assert.equal(venue(league).country, "Wielka Brytania");
    assert.equal(venue("Australia").country, "Australia");
    assert.deepEqual(venue("Australia"), venue("International", " (aus)"));
    assert.deepEqual(venue("Premiership"), venue("", " (GBR)"));
    for (const missing of [
      venue("International"), venue("Sparing"), venue("Miniżużel"),
      venue("Australia", " (GBR)"), venue("Championship", " (AUS)"),
      venue("Championship", "", 2009), venue("Australia", " (AUS)", 2009),
    ]) assert.deepEqual(missing, { track: "", label: "", country: "" });
  }
  assert.equal(L.resolve({ track: "Inny", season: 2026, league: "Championship" }).country, "");
});

test("dwa kraje i osobne tory mimo tych samych nazw w rankingu", () => {
  const { db, index, add } = make();
  for (const track of ["Ipswich", "Newcastle"]) {
    add(track, [0], "2026", "", "Championship");
    add(track, [0], "2026", "", "Australia");
    add(track + " (AUS)");
  }
  add("Newcastle upon Tyne");
  const { rows } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [7, 4, 2]);
  assert.deepEqual(A.groups(rows[0], "tracks").map(g => g.label).sort(),
    ["Ipswich (AUS)", "Ipswich (GBR)", "Newcastle (AUS)", "Newcastle (GBR)"]);
});

test("dokładna identyfikacja sparingów i miniżużla w Wielkiej Brytanii", () => {
  const country = (track, league, home, competition) =>
    L.resolve({ track, league, home, competition, season: 2017 }).country;
  assert.equal(country("Ipswich", "Sparing", "Ipswich Witches"), "Wielka Brytania");
  assert.equal(country("Newcastle", "Sparing", "Newcastle Diamonds"), "Wielka Brytania");
  assert.equal(country("Ipswich", "Miniżużel", "", "British Youth Championship"), "Wielka Brytania");
  assert.equal(country("Ipswich", "Sparing", "Newcastle Diamonds"), "");
  assert.equal(country("Ipswich", "Miniżużel", "", "Youth Championship"), "");
  assert.equal(country("Ipswich", "International", "Ipswich Witches"), "");
});

test("potwierdzone kraje torów obejmują także zawody międzynarodowe i miniżużel", () => {
  const venues = {
    Fjelsted: "Dania",
    Thurrock: "Wielka Brytania",
    Terenzano: "Włochy",
    Auburn: "USA",
    "City of Industry": "USA",
    Wolfslake: "Niemcy",
    Moorwinkelsdam: "Niemcy",
    Moorwinkelsdamm: "Niemcy",
    Dohren: "Niemcy",
    Elgane: "Norwegia",
    "Lamothe Landerron": "Francja",
    "Lamothe-Landerron": "Francja",
  };
  for (const [track, country] of Object.entries(venues)) {
    for (const league of ["International", "Miniżużel", "Sparing"]) {
      for (const season of [2010, 2026, 2027, 2028, 2175])
        assert.equal(L.resolve({ track, season, league }).country, country, track);
      for (const season of [2009])
        assert.equal(L.resolve({ track, season, league }).country, "", track);
    }
  }
  assert.equal(L.resolve({ track: "Industry Hills West", season: 2026, league: "USA" }).country, "");
});

test("dwa warianty nazwy toru dają jeden tor i zachowują wszystkie zawody", () => {
  const { db, index, add } = make();
  for (const track of [
    "Moorwinkelsdam", "Moorwinkelsdamm", "Lamothe Landerron", "Lamothe-Landerron",
    "Auburn", "City of Industry",
  ]) add(track);
  const original = structuredClone(index);
  const { rows, unknownCountry } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [6, 4, 3]);
  assert.equal(unknownCountry, 0);
  assert.deepEqual(index, original);
  assert.deepEqual(
    Object.fromEntries(A.groups(rows[0], "tracks").map(g => [g.label, g.items.length])),
    { Moorwinkelsdamm: 2, "Lamothe-Landerron": 2, Auburn: 1, "City of Industry": 1 },
  );
});

test("geo-5 · potwierdzone nazwy, zakres sezonów i brak zgadywania po lidze", () => {
  const cases = {
    Polska: ["Stanowice", "skorzęcin", "Kostrzyn", "Grudziądza"],
    Niemcy: [
      "Diedenbergen", "Neuenknick", "Bielfeld", "Osnabrucku", "Geising",
      "Hertingen", "Lubbenau", "Lübbenau", "Luedinghausen", "Freital",
    ],
    Australia: ["Albury-Wodonga"],
    Holandia: ["Balkbrug"],
    Norwegia: ["Mjosa"],
    Szwecja: ["Lejonen", "Visby"],
    Francja: ["Tayac"],
  };
  for (const [country, tracks] of Object.entries(cases)) {
    for (const track of tracks) {
      for (const season of [2009, 2010, 2026, 2027]) {
        const venue = L.resolve({ track, season, league: "International" });
        assert.equal(venue.country, season >= 2010 ? country : "", track);
      }
    }
  }
  assert.equal(L.resolve({ track: "Inny", season: 2026, league: "Niemcy" }).country, "");
  assert.notEqual(
    L.resolve({ track: "Lejonen", season: 2018 }).track,
    L.resolve({ track: "Gislaved", season: 2018 }).track,
  );
});

test("geo-5 · odmiana, literówka i warianty pisowni zachowują liczbę zawodów", () => {
  const { db, index, add } = make();
  for (const [variant, canonical] of [
    ["Grudziądza", "Grudziądz"],
    ["Bielfeld", "Bielefeld"],
    ["Osnabrucku", "Osnabrück"],
    ["Luedinghausen", "Lüdinghausen"],
    ["Lubbenau", "Lübbenau"],
  ]) {
    add(variant);
    add(canonical);
    assert.deepEqual(L.resolve(index.at(-2)), L.resolve(index.at(-1)));
  }
  const original = structuredClone(index);
  const { rows, unknownCountry } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [10, 5, 2]);
  assert.equal(unknownCountry, 0);
  assert.deepEqual(index, original);
});

test("geo-6 · potwierdzone kraje obowiązują niezależnie od dyscypliny", () => {
  const cases = {
    Austria: ["Natschbach", "St. Johann"],
    Dania: ["Fladbro"],
    Rosja: ["Ussuryjsk"],
    Finlandia: ["Kuusankoski"],
    Francja: ["Miramont", "St. Macaire"],
    Australia: ["North Brisbane", "Brandon", "Bowen", "Nepean"],
    Niemcy: ["Mulmshorn", "Pfaffenhofen", "Zweibruecken"],
    Ukraina: ["Woźniesieńsk"],
    USA: ["Santa Maria", "Greene", "Tennessee"],
    "Wielka Brytania": ["Swingfield"],
    Norwegia: ["Forus", "Riska"],
    RPA: ["Walkerville"],
  };
  for (const [country, tracks] of Object.entries(cases)) {
    for (const track of tracks) {
      for (const league of ["International", "Grasstrack", "Longtrack", "Miniżużel"]) {
        for (const season of [2009, 2010, 2026, 2027]) {
          const venue = L.resolve({ track, season, league });
          assert.equal(venue.country, season >= 2010 ? country : "", track);
        }
      }
    }
  }
  assert.equal(L.resolve({ track: "?", season: 2026, league: "Australia" }).country, "");
});

test("geo-6 · pisownia źródłowa i poprawiona wskazują ten sam tor oraz kraj", () => {
  const { db, index, add } = make();
  for (const [source, canonical, country] of [
    ["Freitel", "Freital", "Niemcy"],
    ["Natsbach", "Natschbach", "Austria"],
    ["Częstochwa", "Częstochowa", "Polska"],
    ["Ostrów Wlpk.", "Ostrów Wielkopolski", "Polska"],
    ["Heuseden-Zolder", "Heusden-Zolder", "Belgia"],
    ["Teeneesse", "Tennessee", "USA"],
    ["Napean", "Nepean", "Australia"],
    ["St. Macaire", "Saint Macaire", "Francja"],
    ["Zweibruecken", "Zweibrücken", "Niemcy"],
  ]) {
    add(source);
    add(canonical);
    const venue = L.resolve(index.at(-2));
    assert.deepEqual(venue, L.resolve(index.at(-1)), source);
    assert.equal(venue.country, country, source);
  }
  const original = structuredClone(index);
  const { rows, unknownCountry } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [18, 9, 7]);
  assert.equal(unknownCountry, 0);
  assert.deepEqual(index, original);
});

test("Masarna i Avesta dają jeden tor, bez zmiany nazw źródłowych i liczby zawodów", () => {
  const { db, index, add } = make();
  add("Masarna", [0], "2016", "", "Szwecja");
  add("Avesta", [0], "2025", "", "Sparing");
  add("Masarna", [0], "2026", "", "Allsvenskan");
  const original = structuredClone(index);
  const { rows } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [3, 1, 1]);
  assert.equal(A.groups(rows[0], "tracks")[0].label, "Avesta");
  assert.equal(A.groups(rows[0], "countries")[0].label, "Szwecja");
  assert.deepEqual(index, original);
  assert.equal(L.resolve({ track: "Inny", home: "Masarna", season: 2026 }).country, "");
});

test("Queensland, Kent i Niska zachowują własne nazwy po przypisaniu kraju", () => {
  for (const [track, country] of [
    ["Queensland", "Australia"],
    ["Kent", "Wielka Brytania"],
    ["Niska", "Niemcy"],
  ]) {
    for (const season of [2010, 2026, 2027, 2028, 2175]) {
      const venue = L.resolve({ track: track.toLowerCase(), season, league: "International" });
      assert.equal(venue.country, country);
      assert.equal(venue.label, track);
    }
    for (const season of [2009])
      assert.equal(L.resolve({ track, season }).country, "");
  }
});

test("geo-8 · wszystkie 59 potwierdzonych nazw ma kraj w sezonach 2010–2026", () => {
  const cases = {
    Argentyna: ["Carlos Caseres", "Daireux", "Huanguelen"],
    Australia: ["Ayr", "Broadford", "Collie", "Kalgoorlie", "Maryborough", "Pinjar Park"],
    Austria: ["Eggendorf"],
    Bułgaria: ["Szumen", "Targowiszcze"],
    Czechy: ["Chabarowice", "Kostenice"],
    Dania: ["Kronjylland", "Skovby"],
    Estonia: ["Kohtla Nymme", "Kothla Nomme"],
    Finlandia: ["Happajaervi", "Heinola"],
    Francja: ["Mozires", "Saint-Colomb de Lauzun"],
    Holandia: ["Kuinre", "Lelystad", "Westeremden"],
    Kanada: ["Welland"],
    Niemcy: ["Albersdorf", "Bad Zwischenahn", "Chemnitz", "Cloppenburgu", "Haunstetten", "Jonsdorf", "Malchow", "Muhldorfie", "Nandlstad", "Neuenhasslau"],
    Norwegia: ["Grenland"],
    "Nowa Zelandia": ["Gisborne", "Ruapuna", "Waikaraka"],
    RPA: ["Johannesburg", "Rustenburg"],
    Rosja: ["Krasnokamsk", "Oktiabrskij"],
    Rumunia: ["Sybin"],
    Szwecja: ["Axvall", "Jarfalla"],
    USA: ["Bishop", "Cuddebackville", "Dacono", "Industry Hills", "Las Vegas", "Prairie City", "Ridgecrest", "Shelbyville"],
    Ukraina: ["Czerwonogród", "Szeptycki"],
    "Wielka Brytania": ["Datford", "Winchester"],
  };
  assert.equal(Object.values(cases).flat().length, 59);
  for (const [country, tracks] of Object.entries(cases)) {
    for (const track of tracks) {
      for (const season of [2009, 2010, 2026, 2027]) {
        const venue = L.resolve({ track, season, league: "International" });
        assert.equal(venue.country, season >= 2010 ? country : "", track);
      }
    }
  }
});

test("geo-8 · warianty nazw istniejących torów dają wspólne pozycje", () => {
  for (const [variant, canonical] of [
    ["Carlos Caseres", "Carlos Casares"],
    ["Chabarowice", "Chabařovice"],
    ["Cloppenburgu", "Cloppenburg"],
    ["Czerwonogród", "Chervonohrad"],
    ["Daireux", "Daireaux"],
    ["Happajaervi", "Haapajärvi"],
    ["Kohtla Nymme", "Kohtla-Nõmme"],
    ["Kothla Nomme", "Kohtla-Nõmme"],
    ["Mozires", "Morizès"],
    ["Muhldorfie", "Mühldorf"],
    ["Oktiabrskij", "Oktyabrsky"],
    ["Sybin", "Sibiu"],
    ["Szeptycki", "Chervonohrad"],
    ["Szumen", "Shumen"],
    ["Targowiszcze", "Targovishte"],
  ]) {
    const resolve = track => L.resolve({ track, season: 2026 });
    assert.deepEqual(resolve(variant), resolve(canonical), variant);
  }
});

test("brak nazwy toru nie podnosi liczby torów ani krajów i zachowuje udział", () => {
  const { db, index, add } = make();
  for (const track of ["?", "#N/A", " #n/a ", "N/A"]) add(track);
  const { rows, unknownTrack, unknownCountry } = A.aggregate(db, index);
  assert.deepEqual(totals(rows[0]), [4, 0, 0]);
  assert.equal(unknownTrack, 4);
  assert.equal(unknownCountry, 4);
  assert.equal(A.groups(rows[0], "tracks")[0].items.length, 4);
});

test("filtry kraju rozegrania i rozpoznanego toru działają niezależnie od ligi i wariantu nazwy", () => {
  const { db, index, add } = make();
  add("Gillman", [0], "2026", "", "International");
  add("Ipswich", [0], "2026", "", "Championship");
  add("Ipswich (AUS)", [0], "2026", "", "Australia");
  add("Masarna");
  add("Avesta");
  const { countries, tracks } = A.venueOptions(index);
  assert.deepEqual(countries, ["Australia", "Szwecja", "Wielka Brytania"]);
  const ipswich = tracks.filter(t => [...t.names].some(name => name.includes("ipswich")));
  assert.deepEqual(ipswich.map(t => t.label), ["Ipswich (AUS)", "Ipswich (GBR)"]);
  const avesta = tracks.find(t => t.key === "avesta");
  assert.ok(avesta.names.has("masarna"));
  assert.deepEqual(totals(A.aggregate(db, index, { venueCountry: "Australia" }).rows[0]), [2, 2, 1]);
  assert.deepEqual(totals(A.aggregate(db, index, { venueTrack: avesta.key }).rows[0]), [2, 1, 1]);
  assert.deepEqual(A.aggregate(db, index, { venueCountry: "Szwecja", venueTrack: ipswich[0].key }).rows, []);
  assert.equal(A.aggregate(db, index, { league: "International", venueCountry: "Australia" }).total, 1);
});

test("raport braków wskazuje poszczególne zawody bez ustalonego toru lub kraju", () => {
  const index = [
    { key: "missing", season: 2026, track: "#N/A", league: "Australia" },
    { key: "unknown", season: 2026, track: "Obiekt testowy" },
    { key: "known", season: 2026, track: "Gillman" },
  ];
  assert.deepEqual(A.missingLocations(index).map(row => [row.eventKey, row.reason]), [
    ["missing", "Tor i kraj nieustalone"], ["unknown", "Kraj nieustalony"],
  ]);
});

const records661 = [
  ["2024","Masarna","Polska","2024-05-01"], ["2026","Avesta","Polska","2026-05-02"],
  ["2026","Masarna","Szwecja",""], ["2027","Avesta","Polska","2027-06-01"],
  ["2028","Avesta","Polska","2028-05-01"], ["2175","Krosno","Polska","2175-01-01"]
].map(([season,track,league,eventDate],i)=>({season,track,league,eventDate,eventKey:"k"+i,order:i,
  competition:"Puchar",type:"individual",capacity:"500",homeAway:i%2?"HOME":"AWAY"}));
for (const metric of ["events","tracks","countries","heatAvg","plainAvg","avg","median","starts","heats",
  "total","bonus","wins","winPct","sd","form"]) {
  test("rzeczywisty zakres i klucze wydarzeń · "+metric,()=>{
    const active=A.active(metric);
    const f={metric,span:"range",year:"2175",first:active?"2024":"2028",last:active?"2026":"2175",
      from:active?"2028":"2024",to:active?"2175":"2026",period:"5",country:"Polska",
      venueCountry:"Szwecja",venueTrack:"avesta",competition:"Puchar",type:"individual",
      nation:"Australia",minimum:"20",min:"10",since:"2026-01-01",rides:"30"};
    const scope=A.rankingScope(f);
    assert.deepEqual(A.scopedRecords(records661,scope).map(r=>r.eventKey),["k0","k1"]);
    assert.ok(!("minimum" in scope || "nation" in scope || "since" in scope));
    assert.equal(scope.lastN,metric==="form"?5:undefined);
    assert.deepEqual(A.scopedRecords(records661,A.rankingScope({...f,track:"Masarna"})),[records661[0]]);
  });
}
test("otwarte granice, wiek w dniu zawodów, brak daty, dom/wyjazd i brak dopasowania",()=>{
  const keys=f=>A.scopedRecords(records661,f,"2005-05-02").map(r=>r.eventKey);
  assert.deepEqual(keys({age:"u21"}),["k0","k1"]);
  assert.deepEqual(keys({age:"senior"}),["k3","k4"]);
  assert.deepEqual(keys({toSeason:"2024"}),["k0"]);
  assert.deepEqual(keys({fromSeason:"2027",homeAway:"HOME"}),["k3","k5"]);
  assert.deepEqual(keys({venueTrack:"brak"}),[]);
  assert.deepEqual(keys({fromSeason:"2027",toSeason:"2026"}),[]);
  assert.deepEqual(keys({capacity:"250"}),[]);
  assert.deepEqual(keys({tracks:["Masarna","Krosno"],trackMode:"exclude"}),["k1","k3","k4"]);
});
test("pamięć rankingu rozróżnia sezon i karierę mimo ukrytego roku",async()=>{
  const {db}=make();
  const events=records661.map((r,i)=>({...r,eventIndex:i}));
  db.players=[["A",0,null,"a"]];
  for(const [i,r] of events.entries()){
    db.events[r.season]??=[];db.events[r.season][i]=[0,1];db.years[r.season]=[[0]];
  }
  const calculate=A.createCache(db,events);
  for(const metric of ["events","tracks","countries"]){
    for(const [span,count] of [["year",1],["career",6]]){
      const result=await calculate({span,metric,year:"2175",from:"2026",to:"2026"},()=>true,()=>{});
      assert.equal(result.rows[0].events,count);
    }
  }
});
