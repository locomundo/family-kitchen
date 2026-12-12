// spec: kitchen-xiq.2
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// Loaded inside each case, so a missing function fails each case on its own.
async function load() {
  const m = await import("../foods.js");
  assert.equal(typeof m.phaseLabel, "function", "foods.js has no phaseLabel");
  assert.equal(typeof m.phaseTags, "function", "foods.js has no phaseTags");
  return m;
}

test("C1: phaseLabel and phaseTags give Strict, Month 3 and Reintroduce, never a bare number", async () => {
  const { phaseLabel, phaseTags } = await load();
  // runs: phaseLabel(1)
  assert.deepEqual([phaseLabel(1), phaseLabel(2), phaseLabel(3)], ["Strict", "Month 3", "Reintroduce"]);
  // runs: phaseTags([1, 2])
  const tag = phaseTags([1, 2]);
  assert.equal(tag, "Strict, Month 3");
  assert.equal(phaseTags([1, 2, 3]), "All phases");
});

test("C2: app.js writes no bare phase number where a person sees it, and the Fits phase boxes show the names", () => {
  // runs: read("app.js")
  const app = read("app.js");
  assert.doesNotMatch(app, /Phase [123]\b/, "app.js still writes Phase 1, 2 or 3");
  assert.doesNotMatch(app, /Phase \$\{/, "app.js still writes Phase followed by numbers");
  assert.doesNotMatch(app, /> \$\{p\}<\/label>/, "the Fits phase boxes still show the bare number");
  assert.match(app, /phaseLabel\(/, "app.js does not use phaseLabel");
  assert.match(app, /phaseTags\(/, "app.js does not use phaseTags");
});

test("C3: sw.js keeps foods.js for offline use and its cache name is no longer kitchen-v4", () => {
  // runs: read("sw.js")
  const sw = read("sw.js");
  const shell = sw.match(/const SHELL = \[([^\]]*)\]/);
  assert.ok(shell, "sw.js has no SHELL list");
  assert.match(shell[1], /"foods\.js"/, "SHELL does not keep foods.js");
  const cache = sw.match(/const CACHE = "([^"]+)"/);
  assert.ok(cache, "sw.js has no CACHE name");
  assert.notEqual(cache[1], "kitchen-v4", "the cache name is still kitchen-v4");
});
