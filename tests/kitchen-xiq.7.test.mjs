// spec: kitchen-xiq.7
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// A short made-up food list (the real one stays private). Phases: 1 Strict, 2 Month 3, 3 Reintroduce.
const rules = [
  { food: "tomato", words: ["tomato"], unless: [], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  {
    food: "beans and lentils", words: ["chickpea", "lentil", "bean"], unless: [],
    phases: { 1: { limit: "once or twice a week" }, 2: { limit: "once or twice a week" }, 3: { limit: "once or twice a week" } },
  },
  { food: "oats", words: ["oat"], unless: [], phases: { 1: "avoid", 2: { limit: "small amounts" }, 3: "ok" } },
];

// Loaded inside each case, so a missing function fails each case on its own.
async function load() {
  const m = await import("../foods.js");
  assert.equal(typeof m.groupedFoodTags, "function", "foods.js has no groupedFoodTags function");
  return m.groupedFoodTags;
}

test("C1: 2 tomatoes and 1 tin chickpeas give Avoid tomato: Strict, Month 3, then Limit beans and lentils: all phases", async () => {
  const groupedFoodTags = await load();
  // runs: groupedFoodTags(["2 tomatoes", "1 tin chickpeas"], rules)
  const tags = groupedFoodTags(["2 tomatoes", "1 tin chickpeas"], rules);
  assert.deepEqual(
    tags.map((t) => t.text),
    ["Avoid tomato: Strict, Month 3", "Limit beans and lentils: all phases"],
    `got ${JSON.stringify(tags)}`,
  );
  assert.deepEqual(tags.map((t) => t.kind), ["avoid", "limit"]);
});

test("C2: oats avoided in Strict and limited in Month 3 give two tags, the limit text as a separate detail", async () => {
  const groupedFoodTags = await load();
  // runs: groupedFoodTags(["1 cup oats"], rules)
  const tags = groupedFoodTags(["1 cup oats"], rules);
  assert.deepEqual(tags.map((t) => t.text), ["Avoid oats: Strict", "Limit oats: Month 3"], `got ${JSON.stringify(tags)}`);
  const limit = tags.find((t) => t.kind === "limit");
  assert.equal(limit.detail, "small amounts", "the limit tag carries its limit text as detail");
  assert.ok(tags.every((t) => !t.text.includes("small amounts")), "the limit text is never in the tag's words");
});

test("C3: the card shows grouped tags without limit text, the recipe page shows the limit text, both through groupedFoodTags", () => {
  // runs: read("app.js")
  const app = read("app.js");
  assert.match(app, /import \{[^}]*\bgroupedFoodTags\b[^}]*\} from "\.\/foods\.js"/, "app.js does not import groupedFoodTags");
  assert.doesNotMatch(app, /(?<![\w.])foodTags\(/, "app.js still shows the long per-phase tags from foodTags");

  const def = app.split("\n").find((l) => /const foodTagHtml = /.test(l));
  assert.ok(def, "app.js has no foodTagHtml helper");
  assert.match(def, /groupedFoodTags\(/, "foodTagHtml does not use groupedFoodTags");
  assert.match(def, /\.detail/, "foodTagHtml never writes the limit text");

  const card = app.slice(app.indexOf('class="card rcard"'), app.indexOf("</button>", app.indexOf('class="card rcard"')));
  assert.ok(card.length > 0, "no recipe card template found in app.js");
  assert.match(card, /foodTagHtml\(r\)/, "the card does not show the short food tags");
  assert.doesNotMatch(card, /detail/, "the card writes the limit text");

  const page = app.split("\n").find((l) => l.includes('$("#modal").innerHTML = modalHead(r.title'));
  assert.ok(page, "no recipe page template found in app.js");
  assert.match(page, /foodTagHtml\(r, true\)/, "the recipe page does not show the limit text");
});
