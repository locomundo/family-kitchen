// spec: kitchen-lok.3
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { groupedFoodTags } from "../foods.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// Made-up data: the real food list stays private.
const data = () => ({
  recipes: [{ id: "soup", title: "Soup", ingredients: ["2 tomatoes"] }],
  plan: [{ id: "p1", day: "2026-12-15", recipe_id: "soup" }],
  grocery: [{ id: "g1", week: "2026-12-14", name: "Salt", checked: false }],
  ratings: [{ id: "soup|a@example.com", recipe_id: "soup", email: "a@example.com", stars: 4 }],
  foodRules: [{ id: "tomato", food: "tomato", words: ["tomato"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } }],
});
const tagTexts = (d) => groupedFoodTags(d.recipes[0].ingredients, d.foodRules).map((t) => t.text);

// Loaded inside each case, so a missing file or function fails each case on its own.
async function load() {
  assert.ok(existsSync(new URL("../cache.js", import.meta.url)), "there is no cache.js");
  const m = await import("../cache.js");
  assert.equal(typeof m.cacheText, "function", "cache.js has no cacheText function");
  assert.equal(typeof m.readCache, "function", "cache.js has no readCache function");
  return m;
}

test("C1: data saved and read back is the same, and 2 tomatoes still give Avoid tomato: Strict, Month 3", async () => {
  const { cacheText, readCache } = await load();
  // runs: cacheText(data())
  const text = cacheText(data());
  assert.equal(typeof text, "string", "the saved copy is not text");
  // runs: readCache(text)
  const back = readCache(text);
  for (const [name, rows] of Object.entries(data())) assert.deepEqual(back[name], rows, `${name} changed in the saved copy`);
  assert.deepEqual(tagTexts(back), ["Avoid tomato: Strict, Month 3"]);
});

test("C2: an old copy keeps its data with empty food rules and ratings, and a missing or damaged copy gives no error", async () => {
  const { readCache } = await load();
  const { recipes, plan, grocery } = data();
  // runs: readCache(JSON.stringify({ recipes, plan, grocery }))
  const old = readCache(JSON.stringify({ recipes, plan, grocery }));
  assert.deepEqual(old.recipes, recipes, "the old copy lost its recipes");
  assert.deepEqual(old.plan, plan, "the old copy lost its plan");
  assert.deepEqual(old.grocery, grocery, "the old copy lost its shopping list");
  assert.deepEqual(old.foodRules, [], "an old copy does not give an empty list of food rules");
  assert.deepEqual(old.ratings, [], "an old copy does not give an empty list of ratings");
  // null is what the browser returns when nothing is saved.
  for (const bad of [null, "", "null", '{"recipes": [', "5"]) {
    // runs: readCache(bad)
    assert.equal(readCache(bad), null, `readCache(${JSON.stringify(bad)}) does not say there is no copy`);
  }
});

test("C3: app.js saves and loads through cache.js, signing out clears rules and ratings, and sw.js serves cache.js under a new name", async () => {
  // runs: read("app.js")
  const app = read("app.js");
  const imported = (app.match(/import \{([^}]*)\} from "\.\/cache\.js"/) || [])[1] || "";
  assert.match(imported, /\bcacheText\b/, "app.js does not import cacheText from cache.js");
  assert.match(imported, /\breadCache\b/, "app.js does not import readCache from cache.js");

  // Run the app's own saveCache and loadCache, with a stand-in for the browser's storage.
  const src = app.slice(app.indexOf("function saveCache("), app.indexOf("const outbox ="));
  assert.ok(src.includes("function loadCache("), "saveCache and loadCache are not found before the outbox in app.js");
  const { cacheText, readCache } = await load();
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const tables = ["recipes", "plan", "grocery", "ratings"];
  const appWith = (S) => new Function("S", "TABLES", "CACHE_KEY", "localStorage", "cacheText", "readCache",
    `${src}; return { saveCache, loadCache };`)(S, tables, "test-copy", localStorage, cacheText, readCache);
  const empty = () => ({ recipes: [], plan: [], grocery: [], ratings: [], foodRules: [] });

  const fresh = empty();
  assert.equal(appWith(fresh).loadCache(), false, "with nothing saved, loadCache says there is a copy");
  assert.deepEqual(fresh, empty(), "with nothing saved, loadCache changes the app's data");
  appWith(data()).saveCache();
  const reopened = empty();
  assert.equal(appWith(reopened).loadCache(), true, "loadCache does not find the saved copy");
  assert.deepEqual(reopened, data(), "the app does not get all its data back after a reload");

  const logout = app.slice(app.indexOf('case "logout":'), app.indexOf('case "login-reset":'));
  assert.match(logout, /S\.foodRules = \[\]/, "signing out does not clear the food rules");
  assert.match(logout, /S\.ratings = \[\]/, "signing out does not clear the ratings");

  // runs: read("sw.js")
  const sw = read("sw.js");
  assert.match((sw.match(/const SHELL = \[([^\]]*)\]/) || [])[1] || "", /"cache\.js"/, "sw.js does not list cache.js");
  const name = (sw.match(/const CACHE = "([^"]+)"/) || [])[1];
  assert.ok(name, "sw.js has no CACHE name");
  assert.notEqual(name, "kitchen-v7", "the cache name is still kitchen-v7");
});
