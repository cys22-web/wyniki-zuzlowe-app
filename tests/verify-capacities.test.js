"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { verifyCapacityPartition, verifyCapacityGroups } = require("../scripts/verify-capacities");

const fragments = [
  { start: 0, count: 2, capacity: "50 ccm" },
  { start: 2, count: 1, capacity: "50 ccm" },
  { start: 3, count: 4, capacity: "85-140 ccm" },
  { start: 7, count: 1, capacity: "" },
];
const merged = [{ ...fragments[0], count: 3 }, ...fragments.slice(2)];

test("same class can merge and a new class can be appended", () => {
  verifyCapacityPartition(fragments, merged, 8);
  const extra = { start: 8, count: 3, capacity: "125 ccm" };
  verifyCapacityPartition([...fragments, extra], [...merged, extra], 11);
});

test("a merge across classes or a blank class fails", () => {
  for (const index of [1, 2]) {
    const bad = fragments.slice();
    bad.splice(index, 2, { ...bad[index], count: bad[index].count + bad[index + 1].count });
    assert.throws(() => verifyCapacityPartition(fragments, bad, 8), /capacity boundary/);
  }
});

test("a gap, overlap, split fragment or incomplete coverage fails", () => {
  assert.throws(() => verifyCapacityPartition(fragments, merged.slice(1), 8), /Gap/);
  assert.throws(() => verifyCapacityPartition(fragments, [...merged, merged[2]], 8), /overlap/);
  assert.throws(() => verifyCapacityPartition(fragments, [{ ...merged[0], count: 1 }], 8), /splits/);
  assert.throws(() => verifyCapacityPartition(fragments, merged.slice(0, 2), 8), /Unassigned/);
  assert.throws(() => verifyCapacityPartition(fragments, merged, 9), /Incomplete/);
});

test("more than ten unrelated groups cannot replace a known group", () => {
  const unrelated = Array.from({ length: 26 }, (_, i) => ({ track: "Test " + i }));
  assert.throws(() => verifyCapacityGroups(unrelated, "future"), /Missing.*Glasgow/);
});
