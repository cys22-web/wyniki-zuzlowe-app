(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.WZAppCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Filter spelling only. Never use this for identities, classes or event keys.
  function filterLabel(value) {
    return String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  }
  function filterLabels(values) {
    const labels = new Map();
    for (const value of values) {
      const key = filterLabel(value);
      if (key && !labels.has(key)) labels.set(key, value);
    }
    return [...labels.values()];
  }

  function normalize(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/ł/g, "l")
      .trim()
      .replace(/\s+/g, " ");
  }

  function canonicalEntityKey(value) {
    return normalize(value)
      .replace(/[\-‐‑‒–—−]+/g, " ")
      .replace(/[.'’`]/g, "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function canonicalTrackKey(value) {
    return canonicalEntityKey(value);
  }

  function canonicalTeamKey(value) {
    return canonicalEntityKey(value);
  }

  function canonicalDisplayValues(values, type = "track") {
    const keyFor = type === "team" ? canonicalTeamKey : canonicalTrackKey;
    const grouped = new Map();
    for (const raw of values || []) {
      const value = String(raw || "").trim();
      const key = keyFor(value);
      if (!key) continue;
      let displays = grouped.get(key);
      if (!displays) grouped.set(key, displays = new Map());
      displays.set(value, (displays.get(value) || 0) + 1);
    }
    return [...grouped.values()].map((displays) => [...displays]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pl"))[0][0]
    ).sort((a, b) => a.localeCompare(b, "pl"));
  }

  function findAliasCandidates(entries, { type = "track" } = {}) {
    const keyFor = type === "team" ? canonicalTeamKey : canonicalTrackKey;
    const unique = new Map();
    for (const entry of entries || []) {
      const value = String(entry?.value || entry || "").trim();
      if (!value) continue;
      let item = unique.get(value);
      if (!item) unique.set(value, item = { value, count: 0, seasons: new Set() });
      item.count += Number(entry?.count) || 1;
      for (const season of entry?.seasons || []) item.seasons.add(String(season));
    }
    const items = [...unique.values()].map((item) => ({ ...item, seasons: [...item.seasons].sort() }));
    const candidates = [];
    const highPairs = new Set();
    const groups = new Map();
    for (const item of items) {
      const key = keyFor(item.value);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    for (const [canonical, variants] of groups) {
      if (variants.length < 2) continue;
      for (let left = 0; left < variants.length; left += 1) {
        for (let right = left + 1; right < variants.length; right += 1) {
          const a = variants[left], b = variants[right];
          highPairs.add([a.value, b.value].sort().join("\u0000"));
          candidates.push({ type, variantA: a.value, variantB: b.value, countA: a.count, countB: b.count, seasons: [...new Set([...a.seasons, ...b.seasons])].sort(), proposedCanonical: canonical, confidence: "HIGH" });
        }
      }
    }
    for (let left = 0; left < items.length; left += 1) {
      const a = items[left], aKey = keyFor(a.value);
      for (let right = left + 1; right < items.length; right += 1) {
        const b = items[right], pairKey = [a.value, b.value].sort().join("\u0000");
        if (highPairs.has(pairKey)) continue;
        const bKey = keyFor(b.value);
        if (!aKey || !bKey || aKey[0] !== bKey[0] || Math.abs(aKey.length - bKey.length) > 1) continue;
        if (boundedDamerauLevenshtein(aKey, bKey, 1) !== 1) continue;
        const preferred = a.count > b.count || (a.count === b.count && a.value.length <= b.value.length) ? a : b;
        candidates.push({ type, variantA: a.value, variantB: b.value, countA: a.count, countB: b.count, seasons: [...new Set([...a.seasons, ...b.seasons])].sort(), proposedCanonical: keyFor(preferred.value), confidence: "REVIEW" });
      }
    }
    return candidates.sort((a, b) =>
      Number(b.confidence === "HIGH") - Number(a.confidence === "HIGH") ||
      (b.countA + b.countB) - (a.countA + a.countB) ||
      a.variantA.localeCompare(b.variantA, "pl")
    );
  }

  function eventDateValue(value) {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString().slice(0, 10);
    }
    const text = String(value).trim();
    if (/^\d+(?:\.\d+)?$/.test(text)) {
      const serial = Number(text);
      if (!Number.isFinite(serial)) throw new Error(`Invalid Excel date serial: ${text}`);
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000)
        .toISOString()
        .slice(0, 10);
    }
    let match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
      const local = text.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
      if (local) match = [local[0], local[3], local[2], local[1]];
    }
    if (!match) throw new Error(`Unsupported event date: ${text}`);
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) throw new Error(`Invalid event date: ${text}`);
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function resolveEventDate(values) {
    const dates = new Set();
    const invalidValues = [];
    for (const item of values || []) {
      const value = item && typeof item === "object" && "value" in item ? item.value : item;
      try {
        const parsed = eventDateValue(value);
        if (parsed) dates.add(parsed);
      } catch (error) {
        invalidValues.push({ value: String(value), error: error.message || String(error) });
      }
    }
    const eventDateCandidates = [...dates].sort();
    const eventDateConflict = eventDateCandidates.length > 1 || invalidValues.length > 0;
    return {
      eventDate: !eventDateConflict && eventDateCandidates.length === 1
        ? eventDateCandidates[0]
        : null,
      eventDateConflict,
      eventDateCandidates,
      invalidValues,
    };
  }

  function basePoints(value) {
    const match = String(value || "")
      .trim()
      .replace(",", ".")
      .match(/-?\d+(?:\.\d+)?/);
    return match ? Number(match[0]) : null;
  }

  function parsePointsBreakdown(value) {
    const text = String(value ?? "").trim();
    const match = text.match(
      /^(\d+(?:[.,]\d+)?)\s*(?:\+\s*(\d+(?:[.,]\d+)?))?$/
    );
    if (!match) {
      const leading = text.match(/^(\d+(?:[.,]\d+)?)/);
      const points = leading ? Number(leading[1].replace(",", ".")) : null;
      return {
        points,
        bonus: null,
        totalWithBonus: null,
        reliable: false,
        pointsReliable: points !== null,
      };
    }
    const points = Number(match[1].replace(",", "."));
    const bonus = match[2] ? Number(match[2].replace(",", ".")) : 0;
    return {
      points,
      bonus,
      totalWithBonus: points + bonus,
      reliable: true,
      pointsReliable: true,
    };
  }

  /*
   * WZDB stores one heat entry per comma-separated token. Numeric entries and
   * on-track codes (d/u/w/f) count as rides. Empty slots, '-', ns and tape/time
   * exclusions do not: they do not prove that a heat was actually ridden.
   */
  function parseHeats(value) {
    const text = String(value ?? "").trim();
    if (!text) {
      return { rides: 0, points: 0, bonus: 0, tokens: 0, unknown: 0 };
    }
    let rides = 0;
    let points = 0;
    let bonus = 0;
    let unknown = 0;
    const tokens = text.split(",").map((token) => token.trim());
    for (const original of tokens) {
      const token = original.toLowerCase().replace(/^[([]+|[)\]]+$/g, "").trim();
      if (!token || /^(?:-|–|—|ns|n|r|m|\?|z\/z)$/i.test(token)) continue;
      if (/^(?:t|tt|w\/(?:2m|2min))(?:\b|[!/])/i.test(token)) continue;
      const numeric = token.match(/^(\d+(?:[.]\d+)?)(\*)?/);
      if (numeric) {
        rides += 1;
        points += Number(numeric[1]);
        if (numeric[2]) bonus += 1;
        continue;
      }
      if (/^(?:d|u|w|f)(?:\b|[!/0-9])/i.test(token)) {
        rides += 1;
        continue;
      }
      unknown += 1;
    }
    return { rides, points, bonus, tokens: tokens.length, unknown };
  }

  function boundedDamerauLevenshtein(left, right, maxDistance = 2) {
    const a = normalize(left);
    const b = normalize(right);
    if (a === b) return 0;
    if (!a || !b) return Math.max(a.length, b.length);
    if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;

    let previousPrevious = null;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      const current = [i];
      let rowMinimum = current[0];
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let distance = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + cost
        );
        if (
          previousPrevious &&
          i > 1 &&
          j > 1 &&
          a[i - 1] === b[j - 2] &&
          a[i - 2] === b[j - 1]
        ) {
          distance = Math.min(distance, previousPrevious[j - 2] + 1);
        }
        current[j] = distance;
        rowMinimum = Math.min(rowMinimum, distance);
      }
      if (rowMinimum > maxDistance) return maxDistance + 1;
      previousPrevious = previous;
      previous = current;
    }
    return previous[b.length];
  }

  function searchTier(entry, query, allowFuzzy = true) {
    const key = entry.key;
    const tokens = entry.tokens || key.split(" ");
    if (key === query || tokens.includes(query)) return [0, 0];
    if (key.startsWith(query) || tokens.some((token) => token.startsWith(query))) {
      return [1, 0];
    }
    if (key.includes(query)) return [2, 0];
    if (!allowFuzzy || query.length < 4) return null;

    const maxDistance = query.length <= 7 ? 1 : 2;
    let distance = maxDistance + 1;
    for (const candidate of [...tokens, key]) {
      if (Math.abs(candidate.length - query.length) > maxDistance) continue;
      distance = Math.min(
        distance,
        boundedDamerauLevenshtein(candidate, query, maxDistance)
      );
      if (distance === 1) break;
    }
    return distance <= maxDistance ? [3, distance] : null;
  }

  function rankPlayers(entries, value, limit = 12) {
    const query = normalize(value);
    if (!query) return [];
    const ranked = [];
    for (const entry of entries) {
      const tier = searchTier(entry, query);
      if (!tier) continue;
      ranked.push({
        ...entry,
        tier: tier[0],
        distance: tier[1],
      });
    }
    ranked.sort(
      (a, b) =>
        a.tier - b.tier ||
        a.distance - b.distance ||
        Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
        a.key.length - b.key.length ||
        a.key.localeCompare(b.key, "pl")
    );
    return ranked.slice(0, limit);
  }

  function eventType(event) {
    if (event?.multiTeam || event?.type === "multi") return "multi";
    if (event?.classicTeam || event?.type === "team") return "team";
    return "individual";
  }

  function eventTimestamp(event) {
    const value = resultDateValue(event);
    return value === null ? null : value;
  }

  function compareEvents(left, right, sort = "newest") {
    const leftDate = eventTimestamp(left);
    const rightDate = eventTimestamp(right);
    const fallback = (a, b, direction) =>
      (Number(a?.season) - Number(b?.season)) * direction ||
      (Number(a?.order) - Number(b?.order)) * direction;
    const newest = (a, b) =>
      Number(b !== null) - Number(a !== null) ||
      (a !== null && b !== null ? b - a : 0);
    if (sort === "oldest") {
      return (
        Number(leftDate !== null) - Number(rightDate !== null) ||
        (leftDate !== null && rightDate !== null ? leftDate - rightDate : 0) ||
        fallback(left, right, 1)
      );
    }
    if (sort === "track") {
      return (
        String(left?.track || "").localeCompare(String(right?.track || ""), "pl") ||
        newest(leftDate, rightDate) ||
        fallback(left, right, -1)
      );
    }
    if (sort === "competition") {
      return (
        String(left?.competition || "").localeCompare(String(right?.competition || ""), "pl") ||
        newest(leftDate, rightDate) ||
        fallback(left, right, -1)
      );
    }
    return newest(leftDate, rightDate) || fallback(left, right, -1);
  }

  function filterEvents(events, filters = {}) {
    const search = normalize(filters.search);
    const team = canonicalTeamKey(filters.team);
    let result = (events || []).filter((event) => {
      if (filters.season && String(event?.season) !== String(filters.season)) return false;
      if (filters.type && eventType(event) !== filters.type) return false;
      if (filters.league && filterLabel(event?.league) !== filterLabel(filters.league)) return false;
      if (filters.track && canonicalTrackKey(event?.track) !== canonicalTrackKey(filters.track)) return false;
      if (filters.competition && filterLabel(event?.competition) !== filterLabel(filters.competition)) return false;
      if (team && !(event?.teamKeys || []).some((value) => canonicalTeamKey(value) === team)) return false;
      if (search && !normalize(event?.searchText || "").includes(search)) return false;
      return true;
    });

    const time = filters.time || "all";
    if (time === "latest") {
      result = [...result].sort((a, b) => compareEvents(a, b, "newest")).slice(0, 20);
    } else if (time === "7d" || time === "30d") {
      const dated = result.map(eventTimestamp).filter((value) => value !== null);
      if (dated.length) {
        const anchor = Math.max(...dated);
        const days = time === "7d" ? 7 : 30;
        const minimum = anchor - (days - 1) * 86400000;
        result = result.filter((event) => {
          const value = eventTimestamp(event);
          return value !== null && value >= minimum && value <= anchor;
        });
      } else {
        result = [];
      }
    }
    return [...result].sort((a, b) => compareEvents(a, b, filters.sort || "newest"));
  }

  function eventFilterFacets(events, filters = {}, limit = 7) {
    const withoutLeague = { ...filters, league: "", sort: "newest" };
    const labels = new Map(filterLabels(events.map(e => e?.league)).map(x => [filterLabel(x),x]));
    const counts = new Map();
    for (const event of filterEvents(events, withoutLeague)) {
      const league = labels.get(filterLabel(event?.league));
      if (league) counts.set(league, (counts.get(league) || 0) + 1);
    }
    const leagues = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pl"))
      .slice(0, Math.max(0, Number(limit) || 0))
      .map(([value, count]) => ({ value, count }));
    if (filters.league && !leagues.some((item) => item.value === filters.league)) {
      leagues.push({ value: filters.league, count: counts.get(filters.league) || 0 });
    }
    return { leagues };
  }

  const GLOBAL_SEARCH_TYPES = ["player", "event", "track", "team", "competition"];

  function buildGlobalSearchIndex({ players = [], events = [] } = {}) {
    const index = [];
    for (const player of players) {
      const display = String(player?.display || "").trim();
      if (!display) continue;
      index.push({
        type: "player",
        display,
        key: normalize(display),
        searchKeys: [normalize(player?.key), normalize(display)],
        pid: player.pid,
        playerKey: player.key,
        meta: String(player?.meta || ""),
        count: Number(player?.count) || 0,
      });
    }

    const aggregates = {
      track: new Map(),
      team: new Map(),
      competition: new Map(),
    };
    const knownKeys = {track:new Map(),team:new Map(),competition:new Map()};
    const addAggregate = (type, value, event, filters) => {
      const display = String(value || "").trim();
      const cache = knownKeys[type];
      if (!cache.has(display)) cache.set(display, type === "track" ? canonicalTrackKey(display) : type === "team" ? canonicalTeamKey(display) : normalize(display));
      const key = cache.get(display);
      if (!key) return;
      let entry = aggregates[type].get(key);
      if (!entry) {
        const canonicalFilters = type === "track" ? { track: display } : type === "team" ? { team: display } : filters;
        entry = { type, display, key, count: 0, seasons: new Set(), filters: canonicalFilters };
        aggregates[type].set(key, entry);
      }
      entry.count += 1;
      if (event?.season) entry.seasons.add(String(event.season));
    };

    for (const event of events) {
      const title = String(event?.title || event?.competition || event?.league || "Wydarzenie");
      const searchText = String(event?.searchText || [title, event?.track, event?.league, event?.round].filter(Boolean).join(" "));
      const titleKey = normalize(title);
      index.push({
        type: "event",
        display: title,
        key: titleKey,
        searchKeys: [titleKey, normalize(`${event?.competition || ""} ${event?.track || ""}`), normalize(searchText)],
        eventKey: String(event?.key || ""),
        season: String(event?.season || ""),
        meta: [event?.eventDate, event?.track, event?.league, event?.round].filter(Boolean).join(" • "),
      });
      addAggregate("track", event?.track, event, { track: event?.track });
      for (const team of event?.teamKeys || []) addAggregate("team", team, event, { team });
      addAggregate("competition", event?.competition, event, { competition: event?.competition });
      addAggregate("competition", event?.league, event, { league: event?.league });
    }
    for (const type of ["track", "team", "competition"]) {
      for (const entry of aggregates[type].values()) {
        index.push({
          ...entry,
          seasons: [...entry.seasons].sort((a, b) => Number(b) - Number(a)),
          searchKeys: [entry.key],
          meta: `${entry.count.toLocaleString("pl-PL")} wydarzeń`,
        });
      }
    }
    return index;
  }

  function globalSearchTier(entry, query, allowFuzzy = true) {
    let best = null;
    for (const key of [...new Set([entry?.key, ...(entry?.searchKeys || [])].filter(Boolean))]) {
      if (!allowFuzzy && !key.includes(query)) continue;
      const tier = searchTier({ key, tokens: key.split(" ") }, query, allowFuzzy);
      if (!tier) continue;
      if (!best || tier[0] < best[0] || (tier[0] === best[0] && tier[1] < best[1])) best = tier;
    }
    return best;
  }

  function searchGlobal(index, value, limits = {}) {
    const query = normalize(value);
    const groups = Object.fromEntries(GLOBAL_SEARCH_TYPES.map((type) => [type, []]));
    if (!query) return { query, groups, results: [], top: null };
    const typePriority = new Map(GLOBAL_SEARCH_TYPES.map((type, position) => [type, position]));
    const ranked = [];
    for (const entry of index || []) {
      const tier = globalSearchTier(entry, query, false);
      if (!tier) continue;
      ranked.push({ ...entry, tier: tier[0], distance: tier[1] });
    }
    if (!ranked.length && query.length >= 4) {
      const maxDistance = query.length <= 7 ? 1 : 2;
      for (const entry of index || []) {
        if (entry?.type === "event" && Math.abs(String(entry.key || "").length - query.length) > maxDistance) continue;
        const tier = globalSearchTier(entry, query, true);
        if (!tier) continue;
        ranked.push({ ...entry, tier: tier[0], distance: tier[1] });
      }
    }
    ranked.sort((a, b) =>
      a.tier - b.tier ||
      a.distance - b.distance ||
      (typePriority.get(a.type) ?? 99) - (typePriority.get(b.type) ?? 99) ||
      Number(b.count || 0) - Number(a.count || 0) ||
      a.key.length - b.key.length ||
      a.key.localeCompare(b.key, "pl")
    );
    for (const entry of ranked) {
      const limit = Number(limits[entry.type]) || (entry.type === "player" || entry.type === "event" ? 6 : 4);
      if (groups[entry.type]?.length < limit) groups[entry.type].push(entry);
    }
    return { query, groups, results: GLOBAL_SEARCH_TYPES.flatMap((type) => groups[type]), top: ranked[0] || null };
  }

  function seasonStats(records) {
    const grouped = new Map();
    for (const record of records || []) {
      const season = String(record.season ?? "");
      if (!season) continue;
      let item = grouped.get(season);
      if (!item) {
        item = {
          season,
          starts: 0,
          numeric: 0,
          total: 0,
          bonus: 0,
          totalWithBonus: 0,
          heats: 0,
          heatRides: 0,
          heatPoints: 0,
          heatAvg: null,
          avg: null,
          best: null,
        };
        grouped.set(season, item);
      }
      item.starts += 1;
      const breakdown = parsePointsBreakdown(record.points);
      const heats = parseHeats(record.heats);
      item.heats += heats.rides;
      if (!breakdown.pointsReliable) continue;
      const points = breakdown.points;
      item.numeric += 1;
      item.total += points;
      item.bonus += breakdown.reliable ? breakdown.bonus : 0;
      item.totalWithBonus += breakdown.reliable ? breakdown.totalWithBonus : points;
      if (heats.rides > 0) {
        item.heatRides += heats.rides;
        item.heatPoints += breakdown.reliable ? breakdown.totalWithBonus : points;
      }
      item.best = item.best === null ? points : Math.max(item.best, points);
    }
    return [...grouped.values()]
      .map((item) => ({
        ...item,
        avg: item.numeric ? item.total / item.numeric : null,
        heatAvg: item.heatRides ? item.heatPoints / item.heatRides : null,
      }))
      .sort((a, b) => Number(b.season) - Number(a.season));
  }

  function bestSeason(stats) {
    return [...(stats || [])]
      .filter((item) => item.avg !== null)
      .sort(
        (a, b) =>
          b.avg - a.avg ||
          b.numeric - a.numeric ||
          Number(b.season) - Number(a.season)
      )[0] || null;
  }

  function bestHeatSeason(stats) {
    return [...(stats || [])]
      .filter((item) => item.heatAvg !== null)
      .sort(
        (a, b) =>
          b.heatAvg - a.heatAvg ||
          b.heats - a.heats ||
          Number(b.season) - Number(a.season)
      )[0] || null;
  }

  function playerMetric(records) {
    const stats = seasonStats(records);
    const total = stats.reduce((sum, item) => sum + item.total, 0);
    const bonus = stats.reduce((sum, item) => sum + item.bonus, 0);
    const totalWithBonus = total + bonus;
    const heats = stats.reduce((sum, item) => sum + item.heats, 0);
    const heatRides = stats.reduce((sum, item) => sum + item.heatRides, 0);
    const heatPoints = stats.reduce((sum, item) => sum + item.heatPoints, 0);
    const numeric = stats.reduce((sum, item) => sum + item.numeric, 0);
    const bestValues = stats.map((item) => item.best).filter((value) => value !== null);
    return {
      starts: (records || []).length,
      numeric,
      total,
      bonus,
      totalWithBonus,
      heats,
      heatRides,
      heatPoints,
      avg: numeric ? total / numeric : null,
      heatAvg: heatRides ? heatPoints / heatRides : null,
      best: bestValues.length ? Math.max(...bestValues) : null,
      seasons: stats.length,
      bestSeason: bestSeason(stats),
      bestHeatSeason: bestHeatSeason(stats),
      seasonStats: stats,
    };
  }

  const QUICK_LEAGUE_FAMILIES = [
    { id: "premiership", label: "Premiership" },
    { id: "denmark", label: "Dania" },
    { id: "elitserien", label: "Elitserien" },
  ];

  function leagueQuickFilterMatches(record, family) {
    const league = normalize(record?.league);
    const competition = normalize(record?.competition);
    if (family === "premiership") return league === "premiership";
    if (family === "elitserien") return league === "elitserien";
    if (family === "denmark") return league === "dania" && competition === "dm danii";
    return false;
  }

  function leagueQuickFilters(records) {
    return QUICK_LEAGUE_FAMILIES
      .filter((family) => (records || []).some((record) =>
        leagueQuickFilterMatches(record, family.id)
      ))
      .map((family) => ({ ...family }));
  }

  function filterRecords(records, filters = {}) {
    const search = normalize(filters.search);
    const selectedTracks = new Set(
      Array.isArray(filters.tracks)
        ? filters.tracks.map(canonicalTrackKey).filter(Boolean)
        : []
    );
    const trackMode = filters.trackMode === "exclude" ? "exclude" : "include";
    return (records || []).filter((record) => {
      if (filters.season && String(record.season) !== String(filters.season)) return false;
      if (filters.league && filterLabel(record.league) !== filterLabel(filters.league)) return false;
      if (filters.leagueFamily && !leagueQuickFilterMatches(record, filters.leagueFamily)) return false;
      if (filters.competition && filterLabel(record.competition) !== filterLabel(filters.competition)) return false;
      if (filters.track && canonicalTrackKey(record.track) !== canonicalTrackKey(filters.track)) return false;
      if (selectedTracks.size) {
        const selected = selectedTracks.has(canonicalTrackKey(record.track));
        if (trackMode === "include" && !selected) return false;
        if (trackMode === "exclude" && selected) return false;
      }
      if (filters.homeAway && record.homeAway !== filters.homeAway) return false;
      if (search) {
        const haystack = normalize(
          record.searchText ||
            [record.league, record.competition, record.track, record.home, record.away]
              .filter(Boolean)
              .join(" ")
        );
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
  }

  const FILTER_FIELDS = ["season", "league", "competition", "track"];

  function cascadingFilterOptions(records, filters = {}, fields = FILTER_FIELDS) {
    const result = {};
    for (const field of fields) {
      const otherFilters = {};
      for (const candidate of fields) {
        if (candidate !== field && filters[candidate]) {
          otherFilters[candidate] = filters[candidate];
        }
      }
      const values = filterRecords(records, otherFilters)
        .map((record) => String(record[field] ?? "").trim())
        .filter(Boolean);
      result[field] = field === "track"
        ? canonicalDisplayValues(values, "track")
        : filterLabels(values).sort((a, b) => field === "season"
          ? Number(b) - Number(a)
          : a.localeCompare(b, "pl"));
    }
    return result;
  }

  function chronologicalValue(record, fallback) {
    const season = Number(record?.season) || 0;
    const order = Number.isFinite(Number(record?.order)) ? Number(record.order) : fallback;
    return [season, order];
  }

  function resultDateValue(record) {
    const raw = record?.date ?? record?.eventDate;
    if (raw instanceof Date) {
      const value = raw.getTime();
      return Number.isFinite(value) ? value : null;
    }
    if (typeof raw !== "string" || !raw.trim()) return null;
    const value = Date.parse(raw.trim());
    return Number.isFinite(value) ? value : null;
  }

  function sortPlayerResults(records, direction = "new") {
    const multiplier = direction === "old" ? 1 : -1;
    const decorated = (records || []).map((record, index) => ({
      record,
      index,
      date: resultDateValue(record),
      chronological: chronologicalValue(record, index),
    }));
    return decorated
      .sort((a, b) =>
        (a.chronological[0] - b.chronological[0]) * multiplier ||
        (Number(b.date !== null) - Number(a.date !== null)) ||
        (a.date !== null && b.date !== null ? (a.date - b.date) * multiplier : 0) ||
        (a.chronological[1] - b.chronological[1]) * multiplier ||
        a.index - b.index
      )
      .map((item) => item.record);
  }

  function lastRecords(records, limit) {
    const count = Number(limit) || 0;
    if (!count) return sortPlayerResults(records, "old");
    return sortPlayerResults(records, "new").slice(0, count).reverse();
  }

  function trackHistory(records, track, options = {}) {
    const filtered = filterRecords(records, {
      track,
      season: options.season || "",
    });
    return {
      track: String(track || ""),
      records: sortPlayerResults(filtered, "new"),
      metric: playerMetric(filtered),
      last5: sortPlayerResults(filtered, "new").slice(0, 5),
    };
  }

  function formSeries(records, limit = 10, metric = "points") {
    const count = limit === "all" || Number(limit) === 0 ? 0 : Number(limit) || 10;
    return lastRecords(records, count).map((record) => {
      const points = parsePointsBreakdown(record.points);
      const heats = parseHeats(record.heats);
      const heatAverage = points.pointsReliable && heats.rides
        ? points.points / heats.rides
        : null;
      return {
        record,
        eventKey: String(record.eventKey || record.key || ""),
        date: record.eventDate || record.date || "",
        track: String(record.track || ""),
        competition: String(record.competition || ""),
        round: String(record.round || ""),
        points: points.pointsReliable ? points.points : null,
        heats: heats.rides,
        heatAverage,
        value: metric === "heat" ? heatAverage : points.pointsReliable ? points.points : null,
      };
    });
  }

  function formChartPointAtPosition(points, x, y) {
    const items = Array.isArray(points) ? points : [];
    if (!items.length || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    let nearest = null;
    let nearestDistance = Infinity;
    let tied = false;
    for (const item of items) {
      const pointX = Number(item?.x);
      const pointY = Number(item?.y);
      if (!Number.isFinite(pointX) || !Number.isFinite(pointY)) continue;
      const distance = (pointX - x) ** 2 + (pointY - y) ** 2;
      if (distance < nearestDistance - 1e-12) {
        nearest = item;
        nearestDistance = distance;
        tied = false;
      } else if (Math.abs(distance - nearestDistance) <= 1e-12) {
        tied = true;
      }
    }
    return tied ? null : nearest;
  }

  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  }

  function standardDeviation(values) {
    if (!values.length) return null;
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce(
      (sum, value) => sum + (value - average) ** 2,
      0
    ) / values.length;
    return Math.sqrt(variance);
  }

  function formStats(records, limit = 10) {
    const limited = lastRecords(records, limit);
    const metric = playerMetric(limited);
    const numeric = limited
      .map((record) => parsePointsBreakdown(record.points).points)
      .filter((value) => value !== null);
    return {
      requested: Number(limit) || limited.length,
      available: limited.length,
      records: limited,
      results: [...limited].reverse().map((record) => String(record.points ?? "").trim() || "—"),
      average: numeric.length
        ? numeric.reduce((sum, value) => sum + value, 0) / numeric.length
        : null,
      heatAverage: metric.heatAvg,
      min: numeric.length ? Math.min(...numeric) : null,
      max: numeric.length ? Math.max(...numeric) : null,
      standardDeviation: standardDeviation(numeric),
      numeric: numeric.length,
    };
  }

  function currentForm(records) {
    return {
      last5: formStats(records, 5),
      last10: formStats(records, 10),
    };
  }

  function sampleSizeLabel(size) {
    if (size < 5) return "bardzo mała próba";
    if (size < 10) return "mała próba";
    if (size < 20) return "umiarkowana próba";
    return "większa próba";
  }

  function analyzeThreshold(records, threshold, options = {}) {
    const line = Number(String(threshold).replace(",", "."));
    if (!Number.isFinite(line)) {
      return { threshold: null, sample: 0, over: 0, under: 0, push: 0, results: [] };
    }
    const pointsMode = options.pointsMode === "pointsBonus" ? "pointsBonus" : "points";
    const limited = lastRecords(records, options.lastN);
    const results = [];
    for (const record of limited) {
      const breakdown = parsePointsBreakdown(record.points);
      if (!breakdown.pointsReliable) continue;
      if (pointsMode === "pointsBonus" && !breakdown.reliable) continue;
      const value = pointsMode === "pointsBonus"
        ? breakdown.totalWithBonus
        : breakdown.points;
      const outcome = value > line ? "OVER" : value < line ? "UNDER" : "PUSH";
      results.push({ record, value, outcome });
    }
    const values = results.map((item) => item.value);
    const sample = values.length;
    const total = values.reduce((sum, value) => sum + value, 0);
    const mean = sample ? total / sample : null;
    const heatInfo = results.map((item) => parseHeats(item.record.heats));
    const totalHeats = heatInfo.reduce((sum, item) => sum + item.rides, 0);
    const heatPoints = results.reduce((sum, item, index) => {
      if (!heatInfo[index].rides) return sum;
      return sum + item.value;
    }, 0);
    const over = results.filter((item) => item.outcome === "OVER").length;
    const under = results.filter((item) => item.outcome === "UNDER").length;
    const push = results.filter((item) => item.outcome === "PUSH").length;
    return {
      threshold: line,
      pointsMode,
      sample,
      over,
      under,
      push,
      overPct: sample ? (over / sample) * 100 : 0,
      underPct: sample ? (under / sample) * 100 : 0,
      pushPct: sample ? (push / sample) * 100 : 0,
      mean,
      median: median(values),
      min: sample ? Math.min(...values) : null,
      max: sample ? Math.max(...values) : null,
      standardDeviation: standardDeviation(values),
      heats: totalHeats,
      averageHeats: sample ? totalHeats / sample : null,
      heatAverage: totalHeats ? heatPoints / totalHeats : null,
      sampleLabel: sampleSizeLabel(sample),
      results,
    };
  }

  function thresholdTrend(records, threshold, options = {}) {
    const chronological = lastRecords(records, Math.max(1, (records || []).length));
    const all = analyzeThreshold(chronological, threshold, { ...options, lastN: 0 });
    const last5 = analyzeThreshold(records, threshold, { ...options, lastN: 5 });
    const last10 = analyzeThreshold(records, threshold, { ...options, lastN: 10 });
    const newest = sortPlayerResults(
      all.results.map((item) => ({ ...item, ...item.record })),
      "new"
    );
    const outcome = newest[0]?.outcome || null;
    let streak = 0;
    while (streak < newest.length && newest[streak].outcome === outcome) streak += 1;
    return {
      last5: { over: last5.over, sample: last5.sample },
      last10: { over: last10.over, sample: last10.sample },
      streak: { outcome, count: streak },
    };
  }

  /*
   * Team-event rows in WZDB are stored as two contiguous rider blocks. We only
   * accept a split when both blocks reproduce the published match score and a
   * single most-balanced boundary exists; otherwise every rider stays UNKNOWN.
   */
  function classifyTeamEvent(records, event = {}) {
    const rows = records || [];
    const score = String(event.score || rows[0]?.score || "");
    const match = score.match(/(\d+(?:[.,]\d+)?)\s*[-:]\s*(\d+(?:[.,]\d+)?)/);
    const home = String(event.home || rows[0]?.home || "").trim();
    const away = String(event.away || rows[0]?.away || "").trim();
    const unknown = { classified: false, split: null, sides: rows.map(() => "UNKNOWN") };
    if (!home || !away || !match || rows.length < 6) return unknown;
    const homeScore = Number(match[1].replace(",", "."));
    const awayScore = Number(match[2].replace(",", "."));
    // Explicit non-starters contribute nothing to a team sum. Missing scores cannot confirm a split.
    const points = [];
    for (const row of rows) {
      const result = parsePointsBreakdown(row.points);
      if (result.reliable) points.push(result.points);
      else if (/^(?:z\/?z|r\/r|ns|zastępstwo zawodnika)$/i.test(String(row.points).trim())) points.push(0);
      else return unknown;
    }
    const candidates = [];
    for (let split = 3; split <= rows.length - 3; split += 1) {
      const left = points.slice(0, split).reduce((sum, value) => sum + value, 0);
      const right = points.slice(split).reduce((sum, value) => sum + value, 0);
      if (Math.abs(left - homeScore) < 1e-9 && Math.abs(right - awayScore) < 1e-9) {
        candidates.push({ split, balance: Math.abs(split * 2 - rows.length) });
      }
    }
    candidates.sort((a, b) => a.balance - b.balance);
    if (!candidates.length || (candidates[1] && candidates[0].balance === candidates[1].balance)) {
      return unknown;
    }
    const split = candidates[0].split;
    return {
      classified: true,
      split,
      sides: rows.map((_, index) => index < split ? "HOME" : "AWAY"),
    };
  }

  function stableHash(value, seed = 0) {
    const text = String(value || "");
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 2654435761);
      h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const combined = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return combined.toString(36);
  }

  const EVENT_FIELDS = [
    "season",
    "home",
    "away",
    "score",
    "league",
    "track",
    "competition",
    "round",
    "capacity",
  ];

  function eventSignature(event) {
    return EVENT_FIELDS.map((field) => normalize(event?.[field])).join("\u001f");
  }

  function stableEventKey(event, ordinal = 0) {
    const season = String(event?.season || "0").replace(/[^0-9a-z-]/gi, "");
    return `e${season}-${stableHash(eventSignature(event))}-${Number(ordinal).toString(36)}`;
  }

  const LOGICAL_EVENT_FIELDS = ["season", "league", "track", "competition", "round"];

  function logicalEventSignature(event) {
    return LOGICAL_EVENT_FIELDS.map((field) =>
      field === "track" ? canonicalTrackKey(event?.[field]) : normalize(event?.[field])
    ).join("\u001f");
  }

  function hasTeamLabel(value) {
    return /[a-z\u00c0-\u024f\u1e00-\u1eff]/iu.test(String(value || "").trim());
  }

  function hasStandingScore(value) {
    return /^\d+(?:[.,]\d+)?(?:\s*\+\s*\d+(?:[.,]\d+)?)?$/.test(String(value || "").trim());
  }

  function hasClassicTeamStructure(event) {
    const home = String(event?.home || "").trim();
    const away = String(event?.away || "").trim();
    const score = String(event?.score || "").trim();
    return Boolean(score && home && away && hasTeamLabel(home) && hasTeamLabel(away));
  }

  function standingTeam(event) {
    const home = String(event?.home || "").trim();
    const away = String(event?.away || "").trim();
    const score = String(event?.score || "").trim();
    const name = home || away;
    const supportedByRows = Number(event?.count) >= 2;
    if (!score || Boolean(home) === Boolean(away) || (!supportedByRows && !hasTeamLabel(name)) || (!supportedByRows && !hasStandingScore(score))) return null;
    return { name: home || away, score };
  }

  function teamStructureEvidence(events) {
    const source = events || [];
    const classicTeam = source.some(hasClassicTeamStructure);
    const teams = [];
    const seenTeams = new Set();
    for (const event of source) {
      const candidates = [standingTeam(event)];
      for (const team of Array.isArray(event?.teams) ? event.teams : []) {
        const name = String(team?.name || "").trim();
        const score = String(team?.score || "").trim();
        if (name && score && (Number(event?.count) >= 2 || (hasTeamLabel(name) && hasStandingScore(score)))) candidates.push(team);
      }
      for (const team of candidates.filter(Boolean)) {
        const key = normalize(team.name);
        if (!key || seenTeams.has(key)) continue;
        seenTeams.add(key);
        teams.push({ name: String(team.name), score: String(team.score || "") });
      }
    }
    const multiTeam = !classicTeam && teams.length > 1;
    return { classicTeam, multiTeam, teamShaped: classicTeam || multiTeam, teams };
  }

  function legacyStandingTeams(events) {
    const teams = [];
    const seenTeams = new Set();
    for (const event of events || []) {
      const home = String(event?.home || "").trim();
      const away = String(event?.away || "").trim();
      const score = String(event?.score || "").trim();
      const candidates = Array.isArray(event?.teams) && event.teams.length
        ? event.teams.filter((team) =>
          String(team?.name || "").trim() &&
          (String(team?.score || "").trim() || Number(event?.count) >= 2)
        )
        : score && Boolean(home) !== Boolean(away) ? [{ name: home || away, score }] : [];
      for (const team of candidates) {
        const key = normalize(team?.name);
        if (!key || seenTeams.has(key)) continue;
        seenTeams.add(key);
        teams.push({ name: String(team.name), score: String(team.score || "") });
      }
    }
    return teams;
  }

  /*
   * Some multi-team meetings are exported as adjacent physical blocks: one
   * block per team. Merge only a strong, row-contiguous identity with at least
   * two distinct single-team standings. Ordinary two-team matches (both team
   * fields set) and individual categories therefore remain separate.
   */
  function mergeAdjacentEvents(events) {
    const source = events || [];
    const merged = [];

    const appendSeparate = (eventsToAppend) => {
      for (const event of eventsToAppend) {
        merged.push({
          ...event,
          fragmentCount: Number(event.fragmentCount || 1),
          multiTeam: Boolean(event.multiTeam),
          teams: Array.isArray(event.teams) ? event.teams : [],
          eventDate: event.eventDate || null,
          eventDateConflict: Boolean(event.eventDateConflict),
          eventDateCandidates: Array.isArray(event.eventDateCandidates) ? event.eventDateCandidates : [],
        });
      }
    };

    const appendMerged = (run, teams, multiTeam) => {
      const first = run[0];
      const last = run.at(-1);
      const eventDateCandidates = [...new Set(
        run.map((event) => String(event?.eventDate || "").trim()).filter(Boolean)
      )];
      const eventDateConflict = eventDateCandidates.length > 1;
      merged.push({
        ...first,
        count: Number(last.start) + Number(last.count) - Number(first.start),
        fragmentCount: run.reduce((sum, event) => sum + Number(event.fragmentCount || 1), 0),
        multiTeam,
        teams,
        eventDate: eventDateCandidates.length === 1 ? eventDateCandidates[0] : null,
        eventDateConflict,
        eventDateCandidates: eventDateConflict ? eventDateCandidates : [],
      });
    };

    for (let index = 0; index < source.length;) {
      const first = source[index];
      const signature = logicalEventSignature(first);
      const strong = Boolean(
        String(first?.season || "").trim() &&
        String(first?.track || "").trim() &&
        String(first?.competition || "").trim()
      );
      let end = index + 1;
      while (
        strong &&
        end < source.length &&
        logicalEventSignature(source[end]) === signature &&
        Number(source[end - 1].start) + Number(source[end - 1].count) === Number(source[end].start)
      ) end += 1;

      const run = source.slice(index, end);
      let groupIndex = 0;
      while (groupIndex < run.length) {
        /*
         * Capacity is an exact, hard boundary for every merge path. A blank
         * value is compatible only with another blank value.
         */
        const capacity = String(run[groupIndex]?.capacity || "").trim();
        let groupEnd = groupIndex + 1;
        while (
          groupEnd < run.length &&
          String(run[groupEnd]?.capacity || "").trim() === capacity
        ) groupEnd += 1;

        const capacityGroup = run.slice(groupIndex, groupEnd);
        /*
         * G:I is overloaded in PL2. A team shape needs a named two-team
         * fixture, or at least two distinct standings backed by numeric totals
         * or multiple rider rows. Rider-specific places/statuses and
         * event.teams by themselves are not team evidence.
         */
        const eventDate = String(capacityGroup[0]?.eventDate || "").trim();
        const sameDate = Boolean(eventDate) && capacityGroup.every(
          (event) => String(event?.eventDate || "").trim() === eventDate
        );
        const eventDateCandidates = [...new Set(capacityGroup
          .map((event) => String(event?.eventDate || "").trim())
          .filter(Boolean))];
        const dateConflict = eventDateCandidates.length > 1;
        const evidence = teamStructureEvidence(capacityGroup);
        const legacyTeams = eventDateCandidates.length ? [] : legacyStandingTeams(capacityGroup);

        if (!strong || capacityGroup.length < 2 || dateConflict || evidence.classicTeam) {
          appendSeparate(capacityGroup);
        } else if (legacyTeams.length > 1) {
          // Historical seasons have no mapped dates; retain their established
          // multi-team grouping instead of reinterpreting ambiguous G:I data.
          appendMerged(capacityGroup, legacyTeams, true);
        } else if (evidence.multiTeam) {
          appendMerged(capacityGroup, evidence.teams, true);
        } else if (sameDate) {
          appendMerged(capacityGroup, [], false);
        } else {
          appendSeparate(capacityGroup);
        }
        groupIndex = groupEnd;
      }
      index = end;
    }
    return merged;
  }

  function comparisonTrackOptions(leftTracks, rightTracks) {
    const grouped = new Map();
    const add = (values, side) => {
      for (const raw of values || []) {
        const value = String(raw || "").trim(), key = canonicalTrackKey(value);
        if (!key) continue;
        let item = grouped.get(key);
        if (!item) grouped.set(key, item = { displays: new Map(), left: false, right: false });
        item[side] = true;
        item.displays.set(value, (item.displays.get(value) || 0) + 1);
      }
    };
    add(leftTracks, "left");add(rightTracks, "right");
    return [...grouped.values()]
      .map((item) => ({
        value: [...item.displays].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pl"))[0][0],
        scope: item.left && item.right ? "both" : item.left ? "left" : "right",
      }))
      .sort((a, b) =>
        Number(b.scope === "both") - Number(a.scope === "both") ||
        a.value.localeCompare(b.value, "pl")
      );
  }

  function playerDeepLinkKey(player) {
    const key = Array.isArray(player) ? player[3] || player[0] : player?.key || player;
    if (!validParam("player", key)) return "";
    // Klucze generatora zachowują ł, w odróżnieniu od wyszukiwarki.
    return key.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
  }

  const extraScope = ["fromSeason","toSeason","fromDate","toDate","raceType","capacity",
    "within","venueCountry","venueTrack","country","age","rawTrack","invalidScope"];
  const scopeParams = [...extraScope, "season","track","league","competition","leagueFamily","homeAway","lastN"];
  const profileParams = [...extraScope,"scope","formMetric","formLimit","profileSort"];
  const rankParams = ["metric", "span", "year", "first", "last", "minimum", "track",
    "venueTrack", "venueCountry", "period", "min", "rides", "from", "to", "country",
    "competition", "type", "league", "nation", "age", "since", "invalidScope"];
  const options = {
    age:["u21","senior"], raceType:["team","multi","individual"], homeAway:["HOME","AWAY"],
    leagueFamily:["premiership","elitserien","denmark"], lastN:["5","10","20","50"],
    span:["year","range","career"], minimum:["1","3","5","10","20"], min:["1","3","5","10","20"],
    period:["5","10","20"], metric:["heatAvg","plainAvg","avg","median","starts","heats",
      "total","bonus","wins","winPct","form","sd","events","tracks","countries"],
  };
  function validParam(key, value) {
    if (typeof value !== "string" || value.length > 512 || !value.trim() ||
        /[\u0000-\u001f]|^(?:undefined|null|\[object Object\])$/i.test(value)) return false;
    if (["season","fromSeason","toSeason","from","to","year","first","last"].includes(key))
      return /^[1-9]\d{3}$/.test(value);
    if (["since","fromDate","toDate"].includes(key))
      return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
        && new Date(value).toISOString().slice(0,10) === value;
    if (key === "rides") return /^\d{1,7}$/.test(value);
    const allowed = options[key === "type" ? "raceType" : key];
    return !allowed || allowed.includes(value);
  }
  function readParams(input, keys) {
    const result = {};
    for (const key of keys) {
      let value = input?.[key];
      if (value == null || value === "" || (key === "lastN" && !Number(value) && [0,"0"].includes(value))) continue;
      if (key === "lastN" && typeof value === "number") value = String(value);
      if (validParam(key, value)) result[key] = key === "lastN" ? Number(value) : value.trim();
      else result.invalidScope = "1";
    }
    return result;
  }
  function analysisScope(input = {}) {
    const scope = readParams(input, scopeParams);
    if (input.tracks?.length) {
      if (!Array.isArray(input.tracks) || input.tracks.length > 4096 ||
          input.tracks.some(t => !validParam("track",t))) scope.invalidScope = "1";
      else {
        scope.tracks = [...new Set(input.tracks.map(t => t.trim()))];
        if (input.trackMode && !["include","exclude"].includes(input.trackMode)) scope.invalidScope = "1";
        scope.trackMode = input.trackMode === "exclude" ? "exclude" : "include";
        delete scope.track;
      }
    }
    return scope;
  }
  function scopeError(scope) {
    if (scope.invalidScope) return "Nieprawidłowy filtr. Wyczyść zakres i wybierz filtry ponownie.";
    if ((scope.fromSeason && scope.toSeason && scope.fromSeason > scope.toSeason) ||
        (scope.fromDate && scope.toDate && scope.fromDate > scope.toDate))
      return "Początek zakresu nie może być późniejszy niż koniec.";
    return "";
  }
  function matchesRange(r, f) {
    return (!f.season || r.season === f.season) &&
      (!f.fromSeason || r.season >= f.fromSeason) && (!f.toSeason || r.season <= f.toSeason) &&
      (!f.fromDate || (r.eventDate && r.eventDate >= f.fromDate)) &&
      (!f.toDate || (r.eventDate && r.eventDate <= f.toDate)) &&
      (!f.raceType || f.raceType === r.type) && (!f.capacity || f.capacity === r.capacity);
  }
  function normalizeRoute(route) {
    if (route?.view === "rankings") {
      const filters = readParams(route.filters, rankParams);
      return { view: "rankings", filters };
    }
    if (route?.view === "player" && playerDeepLinkKey(route.playerKey)) {
      const playerRoute = {
        view: "player", playerKey: playerDeepLinkKey(route.playerKey), ...analysisScope(route),
      };
      if (route.scope === "explicit") playerRoute.scope = route.scope;
      if (["form", "stats", "threshold"].includes(route.profileView)) playerRoute.profileView = route.profileView;
      if (/^(?:\d{1,5}(?:[.,]\d{1,6})?|[.,]\d{1,6})$/.test(route.threshold)) playerRoute.threshold = route.threshold;
      if (route.pointsMode === "pointsBonus") playerRoute.pointsMode = "pointsBonus";
      if (["heat","points"].includes(route.formMetric)) playerRoute.formMetric = route.formMetric;
      if (["3","5","10","15","20","all"].includes(route.formLimit)) playerRoute.formLimit = route.formLimit;
      if (["new","old"].includes(route.profileSort)) playerRoute.profileSort = route.profileSort;
      return playerRoute;
    }
    if (route?.view === "event" && route.eventKey) {
      return { view: "event", eventKey: String(route.eventKey) };
    }
    if (route?.view === "compare") {
      return {
        view: "compare",
        playerA: playerDeepLinkKey(route.playerA),
        playerB: playerDeepLinkKey(route.playerB),
        ...analysisScope(route),
      };
    }
    if (route?.view === "events") {
      const eventsRoute = { view: "events" };
      for (const field of ["eventSeason", "eventType", "eventLeague", "eventTrack", "eventCompetition", "eventSearch", "eventTeam"]) {
        if (route[field]) eventsRoute[field] = validParam(field==="eventSeason"?"season":field,route[field])
          ? route[field] : "Nieprawidłowy filtr";
      }
      if (["latest", "7d", "30d"].includes(route.eventTime)) eventsRoute.eventTime = route.eventTime;
      if (["oldest", "track", "competition"].includes(route.eventSort)) eventsRoute.eventSort = route.eventSort;
      return eventsRoute;
    }
    if (route?.view === "data-quality") return { view: "data-quality" };
    return { view: "home" };
  }

  function routeFromUrl(input) {
    const url = new URL(input, "https://app.invalid/");
    const eventKey = url.searchParams.get("event");
    if (eventKey) return { view: "event", eventKey };
    if (url.searchParams.get("events") === "1") return normalizeRoute({
      view: "events",
      eventSeason: url.searchParams.get("eventSeason"),
      eventType: url.searchParams.get("eventType"),
      eventLeague: url.searchParams.get("eventLeague"),
      eventTrack: url.searchParams.get("eventTrack"),
      eventCompetition: url.searchParams.get("eventCompetition"),
      eventSearch: url.searchParams.get("eventSearch"),
      eventTeam: url.searchParams.get("eventTeam"),
      eventTime: url.searchParams.get("eventTime"),
      eventSort: url.searchParams.get("eventSort"),
    });
    if (url.searchParams.get("view") === "compare") return normalizeRoute({
      view:"compare", playerA:url.searchParams.get("cmp.a"), playerB:url.searchParams.get("cmp.b"),
      ...Object.fromEntries(scopeParams.map(key => [key,url.searchParams.get("cmp."+key)])),
      tracks:url.searchParams.getAll("cmp.trackItem"), trackMode:url.searchParams.get("cmp.trackMode"),
    });
    const playerKey = playerDeepLinkKey(url.searchParams.get("player"));
    if (playerKey) return normalizeRoute({
      view: "player",
      playerKey,
      profileView: url.searchParams.get("view"),
      ...Object.fromEntries(profileParams.map(key => [key,url.searchParams.get(key)])),
      threshold: url.searchParams.get("line") || undefined,
      season: url.searchParams.get("season"),
      league: url.searchParams.get("league"),
      leagueFamily: url.searchParams.get("leagueFamily"),
      competition: url.searchParams.get("competition"),
      track: url.searchParams.get("track"),
      tracks: url.searchParams.has("trackItem") ? url.searchParams.getAll("trackItem") : (url.searchParams.get("tracks") || "").split(",").filter(Boolean),
      trackMode: url.searchParams.get("trackMode"),
      homeAway: url.searchParams.get("place"),
      lastN: url.searchParams.get("last"),
      pointsMode: url.searchParams.get("points"),
    });
    if (url.searchParams.get("view") === "rankings") return normalizeRoute({
      view: "rankings",
      filters: Object.fromEntries(rankParams.map(key => [key, url.searchParams.get("rank." + key)])),
    });
    if (url.searchParams.get("view") === "data-quality") return { view: "data-quality" };
    return { view: "home" };
  }

  function urlForRoute(input, route) {
    const url = new URL(input, "https://app.invalid/");
    url.searchParams.delete("player");
    url.searchParams.delete("trackItem");
    url.searchParams.delete("event");
    url.searchParams.delete("events");
    for (const name of [...profileParams, "view", "line", "season", "league", "leagueFamily", "competition", "track", "tracks", "trackMode", "place", "last", "points"]) {
      url.searchParams.delete(name);
    }
    for (const name of ["eventSeason", "eventType", "eventLeague", "eventTrack", "eventCompetition", "eventSearch", "eventTeam", "eventTime", "eventSort"]) {
      url.searchParams.delete(name);
    }
    for (const key of rankParams) url.searchParams.delete("rank." + key);
    for (const key of [...url.searchParams.keys()]) if (key.startsWith("cmp.")) url.searchParams.delete(key);
    const normalized = normalizeRoute(route);
    if (normalized.view === "compare") {
      url.searchParams.set("view","compare");
      if (normalized.playerA) url.searchParams.set("cmp.a",normalized.playerA);
      if (normalized.playerB) url.searchParams.set("cmp.b",normalized.playerB);
      for (const key of scopeParams) if (normalized[key]) url.searchParams.set("cmp."+key, normalized[key]);
      for (const track of normalized.tracks || []) url.searchParams.append("cmp.trackItem",track);
      if (normalized.trackMode) url.searchParams.set("cmp.trackMode",normalized.trackMode);
    } else if (normalized.view === "player") {
      url.searchParams.set("player", normalized.playerKey);
      if (normalized.profileView) url.searchParams.set("view", normalized.profileView);
      for (const key of profileParams) if (normalized[key]) url.searchParams.set(key, normalized[key]);
      if (normalized.threshold !== undefined) url.searchParams.set("line", normalized.threshold);
      if (normalized.season) url.searchParams.set("season", normalized.season);
      if (normalized.league) url.searchParams.set("league", normalized.league);
      if (normalized.leagueFamily) url.searchParams.set("leagueFamily", normalized.leagueFamily);
      if (normalized.competition) url.searchParams.set("competition", normalized.competition);
      if (normalized.track) url.searchParams.set("track", normalized.track);
      if (normalized.tracks?.length) {
        if (normalized.tracks.some(t=>t.includes(","))) {
          for (const track of normalized.tracks) url.searchParams.append("trackItem",track);
        } else url.searchParams.set("tracks", normalized.tracks.join(","));
        url.searchParams.set("trackMode", normalized.trackMode || "include");
      }
      if (normalized.homeAway) url.searchParams.set("place", normalized.homeAway);
      if (normalized.lastN) url.searchParams.set("last", normalized.lastN);
      if (normalized.pointsMode === "pointsBonus") url.searchParams.set("points", "pointsBonus");
    } else if (normalized.view === "event") {
      url.searchParams.set("event", normalized.eventKey);
    } else if (normalized.view === "events") {
      url.searchParams.set("events", "1");
      for (const name of ["eventSeason", "eventType", "eventLeague", "eventTrack", "eventCompetition", "eventSearch", "eventTeam", "eventTime", "eventSort"]) {
        if (normalized[name]) url.searchParams.set(name, normalized[name]);
      }
    } else if (normalized.view === "rankings") {
      url.searchParams.set("view", "rankings");
      for (const [key, value] of Object.entries(normalized.filters)) url.searchParams.set("rank." + key, value);
    } else if (normalized.view === "data-quality") {
      url.searchParams.set("view", "data-quality");
    }
    url.hash = "";
    return url.toString();
  }

  function formatPlayerUrl(input, playerKey) {
    return urlForRoute(input, { view: "player", playerKey });
  }

  function formatEventUrl(input, eventKey) {
    return urlForRoute(input, { view: "event", eventKey });
  }

  function commonEventValue(event, pointsMode) {
    const points = parsePointsBreakdown(event?.points);
    if (pointsMode === "pointsBonus") return points.reliable ? points.totalWithBonus : null;
    return points.pointsReliable ? points.points : null;
  }

  function commonEvents(left, right, options = {}) {
    const pointsMode = options.pointsMode === "pointsBonus" ? "pointsBonus" : "points";
    const eventKey = (event) => String(event?.key || event?.eventKey || "");
    const rightByKey = new Map(
      (right || []).map((event) => [eventKey(event), event]).filter(([key]) => key)
    );
    const events = [];
    let leftWins = 0;
    let rightWins = 0;
    let ties = 0;
    let compared = 0;
    let leftTotal = 0;
    let rightTotal = 0;
    for (const leftEvent of left || []) {
      const key = eventKey(leftEvent);
      if (!key) continue;
      const rightEvent = rightByKey.get(key);
      if (!rightEvent) continue;
      const leftPoints = commonEventValue(leftEvent, pointsMode);
      const rightPoints = commonEventValue(rightEvent, pointsMode);
      let difference = null;
      if (leftPoints !== null && rightPoints !== null) {
        compared += 1;
        leftTotal += leftPoints;
        rightTotal += rightPoints;
        difference = leftPoints - rightPoints;
        if (difference > 0) leftWins += 1;
        else if (difference < 0) rightWins += 1;
        else ties += 1;
      }
      events.push({
        key,
        left: leftEvent,
        right: rightEvent,
        leftPoints,
        rightPoints,
        difference,
      });
    }
    return {
      events,
      leftWins,
      rightWins,
      ties,
      compared,
      leftAverage: compared ? leftTotal / compared : null,
      rightAverage: compared ? rightTotal / compared : null,
      pointsMode,
    };
  }

  function comparisonContext(left, right, filters = {}, options = {}) {
    const leftRecords = filterRecords(left, filters);
    const rightRecords = filterRecords(right, filters);
    return {
      leftRecords,
      rightRecords,
      leftMetric: playerMetric(leftRecords),
      rightMetric: playerMetric(rightRecords),
      common: commonEvents(leftRecords, rightRecords, options),
    };
  }

  function latestEventRefs(eventRefs, limit = 10) {
    return sortPlayerResults(eventRefs || [], "new").slice(0, limit);
  }

  return {
    EVENT_FIELDS,
    basePoints,
    bestHeatSeason,
    bestSeason,
    boundedDamerauLevenshtein,
    buildGlobalSearchIndex,
    canonicalDisplayValues,
    canonicalTeamKey,
    canonicalTrackKey,
    analyzeThreshold,
    cascadingFilterOptions,
    classifyTeamEvent,
    comparisonContext,
    comparisonTrackOptions,
    commonEvents,
    currentForm,
    eventSignature,
    eventDateValue,
    eventFilterFacets,
    eventType,
    formatEventUrl,
    formatPlayerUrl,
    filterLabel, filterLabels,
    filterRecords,
    filterEvents,
    findAliasCandidates,
    formChartPointAtPosition,
    formSeries,
    formStats,
    latestEventRefs,
    logicalEventSignature,
    hasClassicTeamStructure,
    lastRecords,
    leagueQuickFilterMatches,
    leagueQuickFilters,
    normalize,
    analysisScope, matchesRange, scopeError,
    normalizeRoute,
    playerDeepLinkKey,
    playerMetric,
    parseHeats,
    parsePointsBreakdown,
    rankPlayers,
    mergeAdjacentEvents,
    resolveEventDate,
    routeFromUrl,
    seasonStats,
    sampleSizeLabel,
    searchGlobal,
    sortPlayerResults,
    standardDeviation,
    stableEventKey,
    stableHash,
    teamStructureEvidence,
    thresholdTrend,
    trackHistory,
    urlForRoute,
  };
});
