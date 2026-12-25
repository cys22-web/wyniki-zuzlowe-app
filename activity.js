// Jedno wystąpienie w eventIndex odpowiada jednemu zakresowi logicznemu DB.events.
(function (root, core, stats, locations) {
  "use strict";
  const metrics = [
    ["events", "Najwięcej zawodów"],
    ["tracks", "Najwięcej różnych torów"],
    ["countries", "Najwięcej różnych krajów"],
  ];
  const active = (metric) => metrics.some(([id]) => id === metric);
  function matches(ev, f) {
    return (
      (!f.from || +ev.season >= +f.from) &&
      (!f.to || +ev.season <= +f.to) &&
      (!f.competition ||
        core.filterLabel(ev.competition) === core.filterLabel(f.competition)) &&
      (!f.type || ev.type === f.type) &&
      (!f.league ||
        core.filterLabel(ev.league) === core.filterLabel(f.league)) &&
      (!f.country || stats.country(ev.league) === f.country) &&
      (!f.track || stats.trackKey(ev) === f.track)
    );
  }
  function matchesVenue(venue, filters) {
    return (!filters.venueCountry || venue.country === filters.venueCountry) &&
      (!filters.venueTrack || venue.track === filters.venueTrack);
  }
  function venueOptions(index, resolve = locations.resolve) {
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
  function missingLocations(index, resolve = locations.resolve) {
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
  function* scan(db, index, f = {}, resolve = locations.resolve) {
    const people = new Map(),
      seen = new Set();
    const missing = { age: 0, since: 0 };
    for (let i = 0; i < index.length; i++) {
      if (i && i % 800 === 0) yield;
      const ev = index[i];
      if (!matches(ev, f)) continue;
      const occurrence = ev.season + ":" + ev.eventIndex;
      if (seen.has(occurrence)) continue;
      const venue = resolve(ev);
      if (!matchesVenue(venue, f)) continue;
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
        if (f.age) {
          const age = stats.age(p[2], ev.eventDate);
          if (age == null) {
            missing.age++;
            continue;
          }
          if (age <= 21 !== (f.age === "u21")) continue;
        }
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
      const key = JSON.stringify([locations.version, filters]);
      if (!valid()) return;
      if (cache.has(key)) return cache.get(key);
      const work = scan(db, index, filters);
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
  const api = { metrics, active, scan, aggregate, order, groups, createCache, matchesVenue, venueOptions, missingLocations };
  if (typeof module === "object") module.exports = api;
  root.WZActivity = api;
})(
  globalThis,
  typeof module === "object" ? require("./app-core") : WZAppCore,
  typeof module === "object" ? require("./analytics") : WZStats,
  typeof module === "object" ? require("./locations") : WZLocations,
);
