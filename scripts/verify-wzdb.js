"use strict";
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const zlib = require("node:zlib");
const core = require("../app-core");
const {verifyCapacityPartition} = require("./verify-capacities");

const [file,manifest] = process.argv.slice(2);
if (!file || !manifest) throw Error("Usage: node scripts/verify-wzdb.js <latest.wzdb> <version.json>");
const bytes = fs.readFileSync(file);
const meta = JSON.parse(fs.readFileSync(manifest,"utf8"));
const hash = crypto.createHash("sha256").update(bytes).digest("hex");
assert.equal(hash,meta.wzdb_sha256);
const db = JSON.parse(zlib.gunzipSync(bytes));
assert.equal(db.version,4);
assert.equal(meta.version,4);
assert.equal(db.strings[0],"");
assert.equal(db.players.length,db.stats.players);
const read = i => {
  if (i == null) return "";
  assert.ok(Number.isInteger(i) && typeof db.strings[i] === "string", "Invalid string reference");
  return db.strings[i];
};
for (const player of db.players) {
  assert.ok(typeof player[3] === "string" && player[3].length);
  read(player[1]);
}
const seasons = Object.keys(db.years).filter(y=>db.years[y].length).sort();
assert.deepEqual(Object.keys(db.events).sort(),Object.keys(db.years).sort());
assert.ok(seasons.length);
let records=0, fragments=0, events=0;
const keys = new Set();
for (const [season, rows] of Object.entries(db.years)) {
  assert.match(season,/^[1-9]\d{3}$/);
  for (const row of rows) {
    assert.ok([14,15].includes(row.length) && Number.isInteger(row[0]) && db.players[row[0]]);
    for (let i=1;i<row.length;i++) read(row[i]);
  }
  records+=rows.length;
  const physical = db.events[season].map(([start,count,fragmentCount,teams,date])=>{
    assert.ok(Number.isInteger(start) && Number.isInteger(count) && count>0 && start+count<=rows.length);
    const row=rows[start], eventDate=read(date);
    if (eventDate) assert.ok(!core.analysisScope({fromDate:eventDate}).invalidScope);
    return {start,count,season,fragmentCount,teams,eventDate,home:read(row[5]),away:read(row[6]),
      score:read(row[7]),league:read(row[8]),track:read(row[9]),competition:read(row[10]),
      round:read(row[11]),capacity:read(row[12])};
  });
  const logical = core.mergeAdjacentEvents(physical);
  verifyCapacityPartition(physical,logical,rows.length);
  const ordinals = new Map();
  for (const event of logical) {
    const signature=core.eventSignature(event), ordinal=ordinals.get(signature)||0;
    ordinals.set(signature,ordinal+1);
    const key=core.stableEventKey(event,ordinal);
    assert.ok(!keys.has(key));
    keys.add(key);
  }
  fragments+=physical.length;
  events+=logical.length;
}
for (const [field,n] of Object.entries({rows:records,events:fragments,seasons:seasons.length,
  from:+seasons[0],to:+seasons.at(-1),players:db.players.length})) {
  assert.equal(+db.stats[field],n,field);
  if (meta.stats) assert.equal(+meta.stats[field],n,field);
}
console.log({hash,records,fragments,events,seasons});
