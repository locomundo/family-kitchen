// spec: kitchen-xiq.5
import { test } from "node:test";
import assert from "node:assert/strict";

// A short made-up food list (the real one stays private). Phases: 1 Strict, 2 Month 3, 3 Reintroduce.
const rules = [
  { food: "tomato", words: ["tomato"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  {
    food: "sweet potato", words: ["sweet potato"], unless: [],
    phases: { 1: { limit: "3 times a week" }, 2: { limit: "3 times a week" }, 3: "ok" },
  },
];

// Loaded inside the case, so a missing function fails on its own assertion.
async function load() {
  const m = await import("../foods.js");
  assert.equal(typeof m.foodTags, "function", "foods.js has no foodTags function");
  return m.foodTags;
}

test("C1: foodTags shows Strict: avoid tomato for 2 tomatoes and limit sweet potato, 3 times a week for 1 sweet potato", async () => {
  const foodTags = await load();

  // runs: foodTags(["2 tomatoes"], rules)
  const tomato = foodTags(["2 tomatoes"], rules);
  const strictTomato = tomato.find((t) => t.phase === 1);
  assert.ok(strictTomato, `no Strict tag for tomatoes: ${JSON.stringify(tomato)}`);
  assert.equal(strictTomato.kind, "avoid");
  assert.equal(strictTomato.text, "Strict: avoid tomato");
  assert.ok(!tomato.some((t) => t.phase === 3), "Reintroduce allows tomato, so it has no tag");

  // runs: foodTags(["1 sweet potato"], rules)
  const sweet = foodTags(["1 sweet potato"], rules);
  const strictSweet = sweet.find((t) => t.phase === 1);
  assert.ok(strictSweet, `no Strict tag for sweet potato: ${JSON.stringify(sweet)}`);
  assert.equal(strictSweet.kind, "limit");
  assert.equal(strictSweet.text, "Strict: limit sweet potato, 3 times a week");
  assert.ok(sweet.every((t) => t.kind !== "avoid"), "a limit food never gives an avoid tag");
});
