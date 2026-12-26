// Wspólne kryteria analizy. PID, klucz zawodnika, scroll i rozwinięte wiersze
// pozostają w historii konkretnego widoku, poza preferencjami.
const profileKey = "wz2:profile:v1";
const keepKey = "wz2:keepProfile";
const scopeFields = [
  "fromSeason",
  "toSeason",
  "fromDate",
  "toDate",
  "raceType",
  "capacity", "country", "venueTrack", "venueCountry", "age", "rawTrack",
];
const raceTypes = {
  team: "Mecze",
  multi: "Wielodrużynowe",
  individual: "Indywidualne",
};
let profileMemory = null, profileInvalid = "", temporaryProfile = false;
let trackPreferences = {};
let profileRows = [];
let missingTracks = new Set();

function cleanProfile(value) {
  const x = value && typeof value === "object" ? value : {};
  const string = (s) =>
    typeof s === "string" &&
    s.length <= 512 &&
    !/[\u0000-\u001f]|^(?:undefined|null|\[object Object\])$/i.test(s)
      ? s.trim()
      : "";
  const choice = (v, list, fallback = "") => (list.includes(v) ? v : fallback);
  const season = (s) => (/^[1-9]\d{3}$/.test(string(s)) ? s : "");
  const date = (s) =>
    /^[1-9]\d{3}-\d\d-\d\d$/.test(string(s)) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
      ? s
      : "";
  const line = (s) =>
    /^(?:\d{1,5}(?:[.,]\d{1,6})?|[.,]\d{1,6})$/.test(string(s)) ? s : "8,5";
  const tracks =
    Array.isArray(x.tracks) && x.tracks.length <= 4096
      ? [...new Set(x.tracks.map(string).filter(Boolean))]
      : [];
  const t = x.trackPreferences || {};
  return {
    season: season(x.season),
    league: string(x.league),
    competition: string(x.competition),
    track: tracks.length ? "" : string(x.track),
    tracks,
    trackMode: choice(x.trackMode, ["exclude"], "include"),
    within: string(x.within),
    leagueFamily: choice(x.leagueFamily, [
      "premiership",
      "elitserien",
      "denmark",
    ]),
    homeAway: choice(x.homeAway, ["HOME", "AWAY"]),
    lastN: choice(x.lastN, [5, 10, 20, 50], 0),
    profileView: choice(
      x.profileView,
      ["form", "stats", "threshold"],
      "results",
    ),
    threshold: line(x.threshold),
    pointsMode: choice(x.pointsMode, ["pointsBonus"], "points"),
    formLimit: choice(x.formLimit, ["3", "5", "10", "15", "20", "all"], "10"),
    formMetric: choice(x.formMetric, ["heat"], "points"),
    sort: choice(x.sort, ["old"], "new"),
    fromSeason: season(x.fromSeason),
    toSeason: season(x.toSeason),
    fromDate: date(x.fromDate),
    toDate: date(x.toDate),
    raceType: choice(x.raceType, Object.keys(raceTypes)),
    capacity: string(x.capacity),
    venueTrack: string(x.venueTrack), venueCountry: string(x.venueCountry),
    country: string(x.country), rawTrack: string(x.rawTrack),
    age: choice(x.age, ["u21","senior"]), invalidScope: string(x.invalidScope),
    trackPreferences: {
      from: season(t.from),
      to: season(t.to),
      type: choice(t.type, Object.keys(raceTypes)),
      country: string(t.country),
      competition: string(t.competition),
      min: choice(t.min, ["1", "3", "5", "10", "20"], "1"),
      rides: /^\d{1,7}$/.test(string(t.rides)) ? t.rides : "0",
      sort: choice(
        t.sort,
        [
          "track",
          "country",
          "starts",
          "heats",
          "total",
          "bonus",
          "avg",
          "heatAvg",
          "median",
          "best",
          "winPct",
          "last",
        ],
        "starts",
      ),
      dir: choice(t.dir, ["asc"], "desc"),
      line: line(t.line).replace(",", "."),
    },
  };
}

function setupProfile() {
  const toggle = $("keepProfile");
  toggle.checked = getJSON(keepKey, "on") !== "off";
  const saved = getJSON(profileKey, null);
  if (toggle.checked && saved?.version === 1)
    profileMemory = cleanProfile(saved);
  toggle.onchange = () => {
    profileMemory = null;
    try {
      localStorage.setItem(
        keepKey,
        JSON.stringify(toggle.checked ? "on" : "off"),
      );
      localStorage.removeItem(profileKey);
    } catch {
      toast("Preferencja obowiązuje tylko do zamknięcia aplikacji");
    }
    if (toggle.checked) rememberProfile(currentRoute());
  };
  for (const id of scopeFields)
    $(id).onchange = () => {
      $(id).reportValidity();
      applyFilters();
      persistHistoryContext();
    };
  $("profileEmpty").querySelector("button").onclick = () =>
    clearProfileFiltersV45();
}

function rememberProfile(route) {
  if (temporaryProfile || route.invalidScope || route.view !== "player" || !$("keepProfile").checked) return;
  const next = cleanProfile({ ...route, sort: sortMode, trackPreferences });
  if (JSON.stringify(next) === JSON.stringify(profileMemory)) return;
  profileMemory = next;
  try {
    localStorage.setItem(profileKey, JSON.stringify({ version: 1, ...next }));
  } catch {
    toast("Filtry są dostępne tylko w tej sesji");
  }
}

function profileSettings(route, context) {
  const saved = $("keepProfile").checked ? profileMemory : null;
  const preferences = saved || {
    threshold: $("thresholdLine").value,
    pointsMode: $("thresholdPoints").value,
    sort: sortMode,
    formLimit: formChartLimit,
    formMetric: formChartMetric,
  };
  if (!route) return cleanProfile(preferences);
  if (context?.analysis) return cleanProfile(context.analysis);
  // Jawny zakres w udostępnionym URL nie dziedziczy dodatkowych ograniczeń.
  if (!Object.keys(route).some((k) => k !== "playerKey" && k !== "view"))
    return cleanProfile(preferences);
  return cleanProfile({
    threshold: preferences.threshold,
    formLimit: preferences.formLimit,
    formMetric: preferences.formMetric,
    sort: route.profileSort || preferences.sort,
    ...route,
  });
}

function setProfileChoice(node, value) {
  if (
    value &&
    node.options &&
    ![...node.options].some((o) => o.value === value)
  )
    node.add(new Option(value + " · brak dopasowania", value));
  node.value = value;
}

function restoreProfile(state) {
  profileInvalid = state.invalidScope;
  playerView = state.profileView;
  sortMode = state.sort;
  activeLeagueFamily = state.leagueFamily;
  advancedTrackMode = state.trackMode;
  advancedTrackSelection = new Set(state.tracks);
  advancedTrackQuery = "";
  $("multiTrackSearch").value = "";
  formChartLimit = state.formLimit;
  formChartMetric = state.formMetric;
  trackPreferences = state.trackPreferences;
  for (const id of ["season", "league", "track", "capacity", ...profileLocations])
    setProfileChoice($(id), state[id]);
  setProfileChoice($("comp"), state.competition);
  setControlValues({
    sort: state.sort,
    within: state.within,
    thresholdLine: state.threshold,
    thresholdPoints: state.pointsMode,
    thresholdLast: String(state.lastN),
    thresholdPlace: state.homeAway,
    fromSeason: state.fromSeason,
    toSeason: state.toSeason,
    fromDate: state.fromDate,
    toDate: state.toDate,
    raceType: state.raceType,
  });
}

function profileRange(rows, f) {
  if (!scopeFields.some((k) => f[k])) return rows;
  const core = typeof module === "object" ? require("./app-core") : CORE;
  return rows.filter(r => core.matchesRange(r, f));
}

function resetProfileScope() {
  profileInvalid = ""; temporaryProfile = false;
  for (const id of scopeFields) $(id).value = "";
  $("multiTrackSearch").value = "";
  trackPreferences = {
    sort: trackPreferences.sort,
    dir: trackPreferences.dir,
    line: trackPreferences.line,
  };
}

function scopeChips(add) {
  for (const [id, label] of Object.entries({
    fromSeason: "Od sezonu",
    toSeason: "Do sezonu",
    fromDate: "Od",
    toDate: "Do",
    raceType: "Rodzaj",
    capacity: "Klasa", country:"Kraj rozgrywek", venueCountry:"Kraj rozegrania",
    venueTrack:"Rozpoznany tor", age:"Wiek", rawTrack:"Tor z rodzajem zawodów",
  })) {
    const value = $(id).value;
    if (value)
      add(
        label,
        id === "raceType"
          ? raceTypes[value]
          : id.endsWith("Date")
            ? fmtDate(value)
            : $(id).selectedOptions?.[0]?.textContent.split(" · brak dopasowania")[0] || value,
        id,
      );
  }
}

function syncProfileEmpty() {
  $("profileEmpty").classList.toggle(
    "hidden",
    filtered.length > 0 || playerView === "results",
  );
}

if (typeof module === "object")
  module.exports = { cleanProfile, profileRange, profileSettings };
