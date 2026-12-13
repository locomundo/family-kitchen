// spec: kitchen-xiq.6
import { test } from "node:test";
import assert from "node:assert/strict";

// A made-up food list (the real one stays private). Phases: 1 Strict, 2 Month 3, 3 Reintroduce.
const rules = [
  { food: "tomato", words: ["tomato"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  { food: "sweet potato", words: ["sweet potato"], unless: [], phases: { 1: { limit: "3 times a week" }, 2: "ok", 3: "ok" } },
];

test("C1: adding 2 tomatoes to the ingredients unticks Strict and Month 3, and a box ticked by hand after that stays ticked", async () => {
  const { suggestPhases } = await import("../foods.js");
  assert.equal(typeof suggestPhases, "function", "foods.js has no suggestPhases function");
  // The form starts with all three boxes ticked and none touched by hand.
  const start = { checked: { 1: true, 2: true, 3: true }, touched: {} };

  const lines = ["1 sweet potato", "2 tomatoes"];
  const state = start;
  // runs: suggestPhases(lines, rules, state)
  const after = suggestPhases(lines, rules, state);
  assert.deepEqual(after, { 1: false, 2: false, 3: true }, "tomatoes should untick Strict and Month 3 only");

  // A limit food alone unticks nothing.
  assert.deepEqual(suggestPhases(["1 sweet potato"], rules, start), { 1: true, 2: true, 3: true }, "a limit food unticked a box");

  // The human ticks Strict by hand; the next suggestion keeps it ticked.
  const byHand = { checked: { ...after, 1: true }, touched: { 1: true } };
  const again = suggestPhases(["1 sweet potato", "2 tomatoes", "1 onion"], rules, byHand);
  assert.equal(again[1], true, "a box ticked by hand was unticked by the suggestion");
  assert.equal(again[2], false, "an untouched box stopped following the suggestion");
});
