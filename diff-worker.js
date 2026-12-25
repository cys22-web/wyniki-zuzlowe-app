"use strict";
importScripts("app-core.js", "data-quality.js");
async function readFile(file) {
  if (!file?.size || file.size > 64 * 1024 * 1024)
    throw Error("Pusty plik lub przekroczony limit 64 MiB.");
  const stream = file.stream().pipeThrough(new DecompressionStream("gzip"));
  const chunks = [];
  let total = 0;
  for await (const part of stream) {
    total += part.length;
    if (total > 192 * 1024 * 1024)
      throw Error("Za duża baza po rozpakowaniu (limit 192 MiB).");
    chunks.push(part);
  }
  const db = JSON.parse(await new Blob(chunks).text());
  if (
    db?.version !== 4 ||
    !Array.isArray(db.strings) ||
    !Array.isArray(db.players) ||
    db.players.length !== db.stats?.players ||
    !db.events ||
    !db.years
  )
    throw Error("Nieprawidłowa baza WZDB v4.");
  let n = 0;
  for (const [season, rows] of Object.entries(db.years)) {
    let pos = 0;
    if (
      !Array.isArray(rows) ||
      rows.some(
        (row) =>
          !Array.isArray(row) ||
          !Number.isInteger(row[0]) ||
          !db.players[row[0]],
      )
    )
      throw Error("Nieprawidłowe wiersze lub odwołania do zawodników.");
    for (const [start, count] of db.events[season] || []) {
      if (start !== pos || !Number.isInteger(count) || count <= 0)
        throw Error("Nieciągły indeks wydarzeń.");
      pos += count;
    }
    if (pos !== rows.length) throw Error("Niepełny indeks sezonu.");
    n += pos;
  }
  if (n !== db.stats.rows) throw Error("Niepełna liczba rekordów.");
  return WZDataQuality.buildAuditInput(db);
}
self.onmessage = async ({ data }) => {
  try {
    const rows = WZDataQuality.compareInputs(
      await readFile(data[0]),
      await readFile(data[1]),
    );
    const counts = new Map();
    for (const r of rows) counts.set(r.kind, (counts.get(r.kind) || 0) + 1);
    const fields = ["kind", "key", "player", "before", "after", "loss"];
    const csv = new Blob(["\ufeff", WZDataQuality.issuesToCSV(rows, fields)], {
      type: "text/csv;charset=utf-8",
    });
    self.postMessage({
      count: rows.length,
      summary: [...counts],
      preview: rows.slice(0, 30),
      csv,
    });
  } catch (err) {
    self.postMessage({ error: "Sprawdź pliki. " + err.message });
  }
};
