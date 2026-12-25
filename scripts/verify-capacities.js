"use strict";

const assert = require("node:assert/strict");

// These ten groups existed in wyniki-zuzlowe-db@ea44383. The source changed
// Stralsund's round between ea44383 and 24bd643. Keep the two observed labels
// local to this regression check, never to the application's grouping key.
const baseline = [
  ["2026-04-12", "Miniżużel", "Glasgow", "British Youth Championship", ["1 runda"], ["250 ccm", "125 ccm"], 2, 2],
  ["2026-05-02", "Miniżużel", "Stanowice", "Grand Prix Stanowic", ["31 edycja"], ["85-140 ccm", "50 ccm"], 3, 3],
  ["2026-05-08", "Czechy", "Slany", "Memoriał Antonina Vildego", ["Pary"], ["(blank)", "500R"], 9, 3],
  ["2026-05-24", "Miniżużel", "Równe", "IM Ukrainy", ["1 runda"], ["250 ccm", "125 ccm"], 2, 2],
  ["2026-06-07", "Miniżużel", "Równe", "IM Ukrainy", ["2 runda"], ["250 ccm", "140 ccm"], 2, 2],
  ["2026-07-04", "Niemcy", "Landshut", "ADAC Bayern Cup", ["3 runda"], ["50 ccm", "125 ccm", "250 ccm", "(blank)"], 15, 15],
  ["2026-07-04", "Niemcy", "Stralsund", "Liga Nord", ["1 runda", "3 runda"], ["(blank)", "250ccm/500R"], 13, 12],
  ["2026-07-18", "Niemcy", "Olching", "ADAC Bayern Cup", ["? runda"], ["50 ccm", "(blank)", "125 ccm"], 12, 10],
  ["2026-08-15", "Miniżużel", "Middlesbrough", "British Youth Championship", ["4 runda"], ["250 ccm", "125 ccm"], 2, 2],
  ["2026-08-16", "Miniżużel", "Leicester", "British Youth Championship", ["5 runda"], ["250 ccm", "125 ccm"], 2, 2],
];

function verifyCapacityGroups(groups, hash) {
  const historical = hash === "d6587b0510896675a7c5bf2ea153eef66b165a4323c153fc1b46ac83ba7a8fd6";
  if (historical) assert.equal(groups.length, 10, "Unexpected group count for ea44383");
  if (hash === "afe4d33b9a64361db06bfbfd90f7953256fe621cd7838eb9676122da81018586") {
    assert.equal(groups.length, 25, "Unexpected group count for 24bd643");
  }
  for (const [date, league, track, competition, rounds, capacities, physical, logical] of baseline) {
    const matches = groups.filter(group => group.date === date && group.league === league &&
      group.track === track && group.competition === competition && rounds.includes(group.round));
    const label = [date, track, competition].join(" ");
    assert.equal(matches.length, 1, "Missing or duplicate capacity group: " + label);
    const [group] = matches;
    assert.deepEqual(group.capacities, capacities, label);
    assert.equal(group.physicalEvents, physical, label);
    assert.equal(group.logicalEvents, logical, label);
  }
}

// Check every season, including new groups absent from the baseline.
function verifyCapacityPartition(physical, logical, rowCount) {
  let index = 0;
  let next = 0;
  for (const event of logical) {
    assert.equal(event.start, next, "Gap or overlap between logical events");
    assert.ok(event.count > 0, "Empty logical event");
    const end = event.start + event.count;
    while (next < end) {
      const fragment = physical[index++];
      assert.ok(fragment && fragment.start === next && fragment.count > 0, "Invalid physical coverage");
      assert.equal(fragment.capacity.trim(), event.capacity.trim(),
        "Logical event crosses a capacity boundary at row " + next);
      next += fragment.count;
    }
    assert.equal(next, end, "Logical event splits a physical fragment");
  }
  assert.equal(index, physical.length, "Unassigned physical fragments");
  assert.equal(next, rowCount, "Incomplete season coverage");
}

module.exports = { verifyCapacityGroups, verifyCapacityPartition };
