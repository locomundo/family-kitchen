// spec: kitchen-e48.2
import { test } from "node:test";
import assert from "node:assert/strict";

// Made-up recipes and food list: the real ones stay in private/ and never reach this test.
// Phases: 1 Strict, 2 Month 3, 3 Reintroduce. A recipe with skip: true stays in the
// file but is left out of the SQL.
const rules = [
  { food: "zork fruit", words: ["zork"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
];
const base = { meal: "dinner", serves: 4, time: "", diet: "veg", veg_swap: "", family: "", steps: [], note: "", prep: "", source: "" };
const plain = { ...base, id: "blim-soup", title: "Blim soup", phases: [1, 2, 3], ingredients: ["2 blim beans"] };
const warned = { ...base, id: "zork-pie", title: "Zork pie", phases: [1], ingredients: ["1 zork"] };
const skipped = { ...base, id: "plonk-stew", title: "Plonk stew", phases: [3], ingredients: ["1 plonk"], skip: true };
const recipes = [plain, warned, skipped];

async function load() {
  try { return await import("../tools/build-seed.mjs"); }
  catch (e) { assert.fail(`tools/build-seed.mjs cannot be imported: ${e.message}`); }
}

test("C1: the build prints one line per recipe with its title, phases and warnings, and leaves recipes marked skip out of the SQL", async () => {
  const m = await load();
  assert.equal(typeof m.reviewLines, "function", "tools/build-seed.mjs has no reviewLines");
  assert.equal(typeof m.seedSql, "function", "tools/build-seed.mjs has no seedSql");

  // runs: reviewLines(recipes, rules)
  const lines = m.reviewLines(recipes, rules);
  assert.equal(lines.length, recipes.length, "the review list does not have one line per recipe");
  const line = (title) => lines.find((l) => l.includes(title));
  for (const r of recipes) assert.ok(line(r.title), `the review list has no line for "${r.title}"`);
  assert.match(line("Blim soup"), /All phases/, "the line for a recipe in every phase does not show its phases");
  assert.match(line("Zork pie"), /Strict/, "the line for a Strict recipe does not show its phase");
  assert.match(line("Zork pie"), /avoid zork fruit/, "the line for a recipe with an avoided food does not show the warning");
  assert.doesNotMatch(line("Blim soup"), /avoid/, "a recipe with no listed food shows a warning");

  // runs: seedSql(recipes)
  const sql = m.seedSql(recipes);
  assert.ok(sql.includes("Blim soup") && sql.includes("Zork pie"), "the SQL leaves out a recipe that is not marked skip");
  assert.ok(!sql.includes("Plonk stew") && !sql.includes("plonk-stew"), "the SQL still has the recipe marked skip");
  assert.equal(recipes.length, 3, "building the SQL dropped a recipe from the list");
});
