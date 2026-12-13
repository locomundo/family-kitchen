// spec: kitchen-e48.1
import { test } from "node:test";
import assert from "node:assert/strict";

// Made-up recipes: the real ones stay in private/ and never reach this test.
// diet is "veg" (vegetarian already), "swap" or "not" (meat or fish).
// veg_swap is the vegetarian version as text; veg_alt is the id of another
// recipe to make instead.
const base = { meal: "dinner", phases: [1], serves: 4, time: "", family: "", ingredients: [], steps: [], note: "", prep: "", source: "" };
const lentils = { ...base, id: "zork-lentils", title: "Zork lentils", diet: "veg", veg_swap: "" };
const swapped = { ...base, id: "blim-chicken", title: "Blim chicken", diet: "swap", veg_swap: "Chickpeas instead of chicken" };
const withAlt = { ...base, id: "plonk-fish", title: "Plonk fish", diet: "swap", veg_swap: "", veg_alt: "zork-lentils" };
const bare = { ...base, id: "grunt-beef", title: "Grunt beef", diet: "not", veg_swap: "" };
const badAlt = { ...base, id: "wobble-lamb", title: "Wobble lamb", diet: "swap", veg_swap: "", veg_alt: "no-such-recipe" };

test("C1: the build stops and names the recipe when a meat or fish recipe has no swap and no alternative, or when its alternative names a recipe that does not exist", async () => {
  // Importing the build must not run it: private/ is not there in a test.
  let m;
  try { m = await import("../tools/build-seed.mjs"); }
  catch (e) { assert.fail(`tools/build-seed.mjs runs the build when imported, so its check cannot be called: ${e.message}`); }
  assert.equal(typeof m.checkVegVersions, "function", "tools/build-seed.mjs has no checkVegVersions");

  // runs: checkVegVersions(recipes)
  // A list where every meat or fish recipe has a version passes.
  const recipes = [lentils, swapped, withAlt];
  assert.doesNotThrow(() => m.checkVegVersions(recipes), "a list with a swap and a valid alternative was stopped");

  // No swap and no alternative: the build stops and names the recipe.
  assert.throws(() => m.checkVegVersions([lentils, swapped, bare]), (e) => e.message.includes("Grunt beef"),
    "a meat recipe with no swap and no alternative did not stop the build with its title");

  // An alternative that names a missing recipe: the build stops and names the recipe.
  assert.throws(() => m.checkVegVersions([lentils, badAlt]), (e) => e.message.includes("Wobble lamb"),
    "an alternative naming a missing recipe did not stop the build with the recipe's title");

  // The check never drops a recipe: the list it was given is unchanged.
  const list = [lentils, swapped, bare];
  try { m.checkVegVersions(list); } catch {}
  assert.equal(list.length, 3, "the check dropped a recipe from the list");
});
