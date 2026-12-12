// spec: kitchen-xiq.1
import { test } from "node:test";
import assert from "node:assert/strict";

// A short made-up food list (the real one stays private). Phases: 1 Strict, 2 Month 3, 3 Reintroduce.
const rules = [
  { food: "tomato", words: ["tomato"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  { food: "pepper", words: ["pepper"], unless: ["black pepper"], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  { food: "pea", words: ["pea"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  {
    food: "sweet potato", words: ["sweet potato"], unless: [],
    phases: { 1: { limit: "3 times a week" }, 2: { limit: "3 times a week" }, 3: "ok" },
  },
];

// Loaded inside each case, so a missing foods.js fails each case on its own.
async function load() {
  return (await import("../foods.js")).matchFoods;
}

// One finding as "food|Strict|Month 3|Reintroduce", each phase as avoid, limit:<text> or -.
function show(f) {
  const s = (v) => (v === "avoid" ? "avoid" : v && typeof v === "object" && v.limit ? `limit:${v.limit}` : "-");
  const p = f.phases || {};
  return [f.food, s(p[1]), s(p[2]), s(p[3])].join("|");
}

test("C1: matchFoods 2 ripe tomatoes returns avoid for Strict and Month 3, nothing for Reintroduce", async () => {
  const matchFoods = await load();
  // runs: matchFoods("2 ripe tomatoes", rules)
  const found = matchFoods("2 ripe tomatoes", rules).map(show);
  assert.deepEqual(found, ["tomato|avoid|avoid|-"]);
});

test("C2: matchFoods 1 tsp black pepper returns no finding, 1 tin chickpeas does not match pea", async () => {
  const matchFoods = await load();
  // runs: matchFoods("1 tsp black pepper", rules)
  assert.deepEqual(matchFoods("1 tsp black pepper", rules), []);
  // runs: matchFoods("1 tin chickpeas", rules)
  const foods = matchFoods("1 tin chickpeas", rules).map((f) => f.food);
  assert.ok(!foods.includes("pea"), `chickpeas matched pea: ${JSON.stringify(foods)}`);
});

test("C3: matchFoods 2 sweet potatoes returns limit 3 times a week for Strict and Month 3", async () => {
  const matchFoods = await load();
  // runs: matchFoods("2 sweet potatoes", rules)
  const found = matchFoods("2 sweet potatoes", rules).map(show);
  assert.deepEqual(found, ["sweet potato|limit:3 times a week|limit:3 times a week|-"]);
});
