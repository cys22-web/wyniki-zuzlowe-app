// Jedno wystąpienie w eventIndex odpowiada jednemu zakresowi logicznemu DB.events.
(function (root, core, stats, locations) {
  "use strict";
  const metrics = [
    ["events", "Najwięcej zawodów"],
    ["tracks", "Najwięcej różnych torów"],
    ["countries", "Najwięcej różnych krajów"],
  ];
  const active = (metric) => metrics.some(([id]) => id === metric);
  const venues = new WeakMap();
  function venueFor(ev) {
    const event = ev.event || ev;
    if (!venues.has(event)) venues.set(event, locations.resolve(event));
    return venues.get(event);
  }
  function rankingScope(f) {
    const span = active(f.metric) ? f.span : "";
    const time = span === "year" ? {season:f.year} : span === "career" ? {}
      : span === "range" ? {fromSeason:f.first, toSeason:f.last}
      : {fromSeason:f.from, toSeason:f.to};
    return core.analysisScope({...time, rawTrack:f.track, raceType:f.type, country:f.country,
      league:f.league, competition:f.competition, venueTrack:f.venueTrack, venueCountry:f.venueCountry,
      age:f.age, lastN:f.metric === "form" ? f.period : 0, invalidScope:f.invalidScope});
  }
  function matchesEvent(ev, f, resolve = venueFor) {
    return core.matchesRange(ev, f) &&
      (!f.competition || core.filterLabel(ev.competition) === core.filterLabel(f.competition)) &&
      (!f.league || core.filterLabel(ev.league) === core.filterLabel(f.league)) &&
      (!f.country || stats.country(ev.league) === f.country) &&
      (!f.rawTrack || core.canonicalTrackKey(stats.trackKey(ev)) === core.canonicalTrackKey(f.rawTrack)) &&
      (!(f.venueCountry || f.venueTrack) || matchesVenue(resolve(ev), f));
  }
  function matchesAge(birth, date, filter, missing) {
    if (!filter) return true;
    const age = stats.age(birth, date);
    if (age == null) {
      if (missing) missing.age++;
      return false;
    }
    return (age <= 21) === (filter === "u21");
  }
  function scopedRecords(rows, filters, birth, chronological=true) {
    const f = core.analysisScope(filters);
    if (core.scopeError(f)) return [];
    const selected = Object.keys(f).length
      ? rows.filter(r => matchesEvent(r.event || r, f) && matchesAge(birth,r.eventDate,f.age))
      : rows;
    const {track, tracks, trackMode, leagueFamily, within:search, homeAway} = f;
    const records = core.filterRecords(selected, {track, tracks, trackMode, leagueFamily, search, homeAway});
    return chronological || f.lastN ? core.lastRecords(records, f.lastN) : records;
  }
  function matchesVenue(venue, filters) {
    return (!filters.venueCountry || venue.country === filters.venueCountry) &&
      (!filters.venueTrack || venue.track === filters.venueTrack);
  }
  function venueOptions(index, resolve = venueFor) {
    const countries = new Set(), tracks = new Map();
    for (const event of index) {
      const venue = resolve(event);
      if (venue.country) countries.add(venue.country);
      if (!venue.track) continue;
      if (!tracks.has(venue.track))
        tracks.set(venue.track, {
          key: venue.track,
          label: venue.label,
          names: new Set([core.canonicalTrackKey(venue.label)]),
        });
      tracks.get(venue.track).names.add(core.canonicalTrackKey(event.track));
    }
    return {
      countries: [...countries].sort(collator.compare),
      tracks: [...tracks.values()].sort((a, b) => collator.compare(a.label, b.label)),
    };
  }
  function missingLocations(index, resolve = venueFor) {
    const issues = [];
    for (const event of index) {
      const venue = resolve(event);
      if (venue.track && venue.country) continue;
      issues.push({
        eventKey: event.key,
        season: event.season,
        date: event.eventDate,
        title: event.title,
        track: event.track,
        league: event.league,
        round: event.round,
        reason: !venue.track ? "Tor i kraj nieustalone" : "Kraj nieustalony",
      });
    }
    return issues;
  }
  function* scan(db, index, f = {}, resolve = venueFor) {
    const people = new Map(),
      seen = new Set();
    const missing = { age: 0, since: 0 };
    const scope = rankingScope(f);
    const invalid = core.scopeError(scope);
    for (let i = 0; !invalid && i < index.length; i++) {
      if (i && i % 800 === 0) yield;
      const ev = index[i];
      if (!matchesEvent(ev, scope, resolve)) continue;
      const occurrence = ev.season + ":" + ev.eventIndex;
      if (seen.has(occurrence)) continue;
      const venue = resolve(ev);

      seen.add(occurrence);
      const [start, count] = db.events[ev.season][ev.eventIndex],
        rows = db.years[ev.season];
      const participants = new Set(),
        item = { ev, venue };
      for (let j = start; j < start + count; j++) {
        const pid = rows[j][0];
        if (participants.has(pid)) continue;
        participants.add(pid);
        const p = db.players[pid];
        if (!p || (f.nation && db.strings[p[1]] !== f.nation)) continue;
        if (!matchesAge(p[2], ev.eventDate, f.age, missing)) continue;
        if (!people.has(pid))
          people.set(pid, {
            pid,
            name: p[0],
            items: [],
            tracks: new Set(),
            countries: new Set(),
            unknownTrack: 0,
            unknownCountry: 0,
            date: "",
          });
        const r = people.get(pid);
        r.items.push(item);
        if (venue.track) r.tracks.add(venue.track);
        else r.unknownTrack++;
        if (venue.country) r.countries.add(venue.country);
        else r.unknownCountry++;
        if (ev.eventDate > r.date) r.date = ev.eventDate;
      }
    }
    const rows = [];
    let unknownCountry = 0,
      unknownTrack = 0,
      total = 0;
    for (const r of people.values()) {
      if (r.items.length < Number(f.minimum || 1)) continue;
      if (f.since && r.date < f.since) {
        if (
          r.items.some(
            ({ ev }) => !ev.eventDate && +ev.season >= +f.since.slice(0, 4),
          )
        )
          missing.since++;
        continue;
      }
      unknownCountry += r.unknownCountry;
      unknownTrack += r.unknownTrack;
      total += r.items.length;
      rows.push({
        ...r,
        events: r.items.length,
        tracks: r.tracks.size,
        countries: r.countries.size,
      });
    }
    return { rows, missing, unknownCountry, unknownTrack, total };
  }
  function aggregate(...args) {
    const work = scan(...args);
    let step;
    do {
      step = work.next();
    } while (!step.done);
    return step.value;
  }
  const collator = new Intl.Collator("pl", { numeric: true });
  function order(rows, metric) {
    const sorted = [...rows].sort(
      (a, b) =>
        b[metric] - a[metric] ||
        collator.compare(a.name.split(" ").at(-1), b.name.split(" ").at(-1)) ||
        collator.compare(a.name, b.name) ||
        a.pid - b.pid,
    );
    let place = 0;
    return sorted.map((r, i) => {
      if (!i || r[metric] !== sorted[i - 1][metric]) place = i + 1;
      return { ...r, place };
    });
  }
  function groups(row, metric) {
    const byTrack = metric === "tracks",
      map = new Map();
    for (const item of row.items) {
      const v = item.venue,
        k = byTrack ? v.track : v.country;
      if (!map.has(k))
        map.set(k, { key: k, label: byTrack ? v.label : k, items: [] });
      map.get(k).items.push(item);
    }
    return [...map.values()].sort(
      (a, b) =>
        Number(!a.key) - Number(!b.key) ||
        b.items.length - a.items.length ||
        collator.compare(a.label, b.label),
    );
  }
  // Osobna instancja dla każdego otwarcia i bazy. Sortowanie nie skanuje indeksu ponownie.
  function createCache(db, index) {
    const cache = new Map();
    return async function calculate(f, valid, pause) {
      const { metric, ...filters } = f;
      const key = JSON.stringify([locations.version, rankingScope(f), filters]);
      if (!valid()) return;
      if (cache.has(key)) return cache.get(key);
      const work = scan(db, index, f);
      for (;;) {
        await pause(0);
        if (!valid()) return;
        const step = work.next();
        if (step.done) {
          if (cache.size >= 2) cache.delete(cache.keys().next().value);
          cache.set(key, step.value);
          return step.value;
        }
      }
    };
  }
  const api = { rankingScope, matchesEvent, matchesAge, scopedRecords, venueFor, metrics, active, scan, aggregate, order, groups, createCache, matchesVenue, venueOptions, missingLocations };
  if (typeof module === "object") module.exports = api;
  root.WZActivity = api;
})(
  globalThis,
  typeof module === "object" ? require("./app-core") : WZAppCore,
  typeof module === "object" ? require("./analytics") : WZStats,
  typeof module === "object" ? require("./locations") : WZLocations,
);
