(function (root, core) {
  "use strict";
  const pct = (n, d) => (d ? (100 * n) / d : null);
  function groups(rows, key) {
    const map = new Map();
    for (const row of rows) {
      const k = key(row);
      if (k == null || k === "") continue;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(row);
    }
    return map;
  }
  function quantile(sorted, q) {
    if (!sorted.length) return null;
    const x = q * (sorted.length - 1),
      i = Math.floor(x);
    return sorted[i] + (x - i) * (sorted[Math.ceil(x)] - sorted[i]);
  }
  // Keep the legacy averages. Interpret individual outcomes more conservatively.
  function rides(raw) {
    const outcomes = [],
      unknown = [];
    let sum = 0,
      stars = 0,
      unusual = false;
    for (const rawToken of String(raw ?? "").split(",")) {
      const token = rawToken
        .trim()
        .toLowerCase()
        .replace(/^[([]+|[)\]]+$/g, "")
        .trim();
      if (!token || /^(?:-|–|—|ns|n|r|m|z\/z|t|tt|w\/2m(?:in)?)$/.test(token))
        continue;
      if (/^\d+(?:\.\d+)?\*?$/.test(token)) {
        const value = parseFloat(token);
        if (value > 3 || !Number.isInteger(value)) unusual = true;
        outcomes.push(String(value));
        sum += value;
        if (token.endsWith("*")) stars++;
      } else if (/^[duwf](?:[!/]\w*)?$/.test(token)) outcomes.push(token[0]);
      else unknown.push(rawToken);
    }
    return { outcomes, unknown, sum, stars, unusual };
  }
  function summary(rows) {
    const metric = core.playerMetric(rows);
    const values = [],
      counts = new Map(),
      unresolved = new Map();
    let complete = 0,
      checked = 0,
      winSample = 0,
      wins = 0,
      parsed = 0,
      bonusN = 0,
      plain = 0,
      rideN = 0,
      knownRides = 0;
    const add = (map, key) => map.set(key, (map.get(key) || 0) + 1);
    for (const r of rows) {
      const ps = core.parsePointsBreakdown(r.points),
        hs = rides(r.heats);
      if (ps.pointsReliable) values.push(ps.points);
      if (ps.reliable) bonusN++;
      const n = hs.outcomes.length;
      for (const k of hs.outcomes) add(counts, k);
      parsed += n;
      for (const k of hs.unknown) add(unresolved, k);
      if (!n || hs.unknown.length) continue;
      knownRides += n;
      if (!ps.reliable || hs.sum !== ps.points || hs.stars !== ps.bonus)
        continue;
      plain += ps.points;
      rideN += n;
      if (hs.unusual || r.nonstandard) continue;
      checked++;
      winSample += n;
      const won = hs.outcomes.filter((k) => k === "3").length;
      wins += won;
      if (won === n) complete++;
    }
    values.sort((a, b) => a - b);
    return {
      ...metric,
      total: values.length ? metric.total : null,
      bonus: bonusN ? metric.bonus : null,
      min: values[0] ?? null,
      max: values.at(-1) ?? null,
      q1: quantile(values, 0.25),
      median: quantile(values, 0.5),
      q3: quantile(values, 0.75),
      sd: core.standardDeviation(values),
      plainAvg: rideN ? plain / rideN : null,
      rideN,
      knownRides,
      checked,
      complete,
      completePct: pct(complete, checked),
      winSample,
      wins: winSample ? wins : null,
      winPct: pct(wins, winSample),
      bonusN,
      counts,
      parsed,
      unresolved,
      distribution: groups(values, (x) => x),
    };
  }
  function form(rows, n) {
    const recent = core.sortPlayerResults(rows, "new"),
      length = Number(n) || recent.length;
    const now = recent.slice(0, length),
      before = recent.slice(length, length * 2);
    const current = summary(now),
      prior = before.length === length && length ? summary(before) : null;
    const change = (key) =>
      prior && current[key] != null && prior[key] != null
        ? current[key] - prior[key]
        : null;
    return {
      now,
      current,
      prior,
      delta: change("avg"),
      heatDelta: change("heatAvg"),
      medianDelta: change("median"),
    };
  }
  const countries = new Map(
    "Wielka Brytania|Chorwacja|Niemcy|Polska|Słowenia|Czechy|Włochy|Austria|Ukraina|Szwecja|Dania|Rumunia|USA|Argentyna|Rosja|Finlandia|Norwegia|Węgry|Francja|Słowacja|Belgia|Łotwa|Holandia|Bułgaria|Australia|Nowa Zelandia|RPA|Estonia|Kanada"
      .split("|")
      .map((v) => [core.filterLabel(v), v]),
  );
  const country = (league) => countries.get(core.filterLabel(league)) || "";
  const trackKey = (r) =>
    r.track
      ? r.track +
        (["miniżużel", "longtrack", "grasstrack", "gala lodowa"].includes(
          core.filterLabel(r.league),
        )
          ? " · " + r.league
          : "")
      : "";
  function compare(a, b, dir = "desc") {
    if (a == null || b == null) return Number(a == null) - Number(b == null);
    return (
      (dir === "asc" ? 1 : -1) *
      (typeof a === "number"
        ? a - b
        : String(a).localeCompare(String(b), "pl", { numeric: true }))
    );
  }
  function age(birth, date) {
    const valid = (s) =>
      /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      Number.isFinite(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s;
    if (!valid(birth) || !valid(date) || birth > date) return null;
    const n =
      +date.slice(0, 4) -
      +birth.slice(0, 4) -
      Number(date.slice(5) < birth.slice(5));
    return n > 100 ? null : n;
  }
  function ranking(rows, key) {
    const digits = key.endsWith("Avg") ? 3 : key === "winPct" ? 1 : 2;
    const ordered = rows
      .filter((r) => Number.isFinite(r[key]))
      .map((r) => ({ ...r, value: +r[key].toFixed(digits) }));
    ordered.sort(
      (a, b) =>
        compare(a.value, b.value, key === "sd" ? "asc" : "desc") ||
        a.pid - b.pid,
    );
    for (let i = 0; i < ordered.length; i++)
      ordered[i].place =
        i && ordered[i].value === ordered[i - 1].value
          ? ordered[i - 1].place
          : i + 1;
    return ordered;
  }
  function matchResult(ev, name, score) {
    if (
      ev.type !== "team" ||
      ev.multiTeam ||
      !ev.home ||
      !ev.away ||
      ev.home === ev.away ||
      ![ev.home, ev.away].includes(name)
    )
      return null;
    const m = String(score).match(
      /^\s*(\d+(?:[.,]\d+)?)\s*[-:–]\s*(\d+(?:[.,]\d+)?)\s*$/,
    );
    if (!m) return null;
    const home = ev.home === name;
    return {
      home,
      for: Number(m[home ? 1 : 2].replace(",", ".")),
      against: Number(m[home ? 2 : 1].replace(",", ".")),
    };
  }
  const api = {
    matchResult,
    age,
    ranking,
    country,
    trackKey,
    compare,
    pct,
    groups,
    quantile,
    rides,
    summary,
    form,
  };
  if (typeof module === "object") module.exports = api;
  root.WZStats = api;
})(
  globalThis,
  typeof module === "object" ? require("./app-core.js") : WZAppCore,
);
