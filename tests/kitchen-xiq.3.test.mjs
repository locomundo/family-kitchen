// spec: kitchen-xiq.3
import { test } from "node:test";
import assert from "node:assert/strict";

// Loaded inside each case, so a missing function fails each case on its own.
async function load() {
  const m = await import("../tools/migrate-phases.mjs");
  assert.equal(typeof m.newPhases, "function", "tools/migrate-phases.mjs has no newPhases");
  assert.equal(typeof m.migrationSql, "function", "tools/migrate-phases.mjs has no migrationSql");
  return m;
}

// The statement that changes the recipes' phases, up to its closing semicolon.
function recipeUpdate(sql) {
  const m = sql.match(/update\s+(public\.)?recipes\b[^;]*;/i);
  assert.ok(m, "the SQL has no update of the recipes table");
  return { text: m[0], at: m.index };
}

test("C1: old [2, 3] becomes [1, 2, 3], old [3] stays [3], and a Ramp-up-only recipe needs a look", async () => {
  const { newPhases } = await load();
  // runs: newPhases([2, 3])
  assert.deepEqual(newPhases([2, 3]), [1, 2, 3]);
  assert.deepEqual(newPhases([3]), [3]);
  // A recipe that was Ramp-up only is never given an empty list.
  assert.equal(newPhases([1]), null, "a Ramp-up-only recipe is not marked as needs a look");
});

test("C2: the SQL records that it ran and checks that record before it changes anything", async () => {
  const { migrationSql } = await load();
  // runs: migrationSql()
  const sql = migrationSql();
  const update = recipeUpdate(sql);
  assert.match(sql, /insert\s+into\s/i, "the SQL records nothing in the database");
  const check = sql.search(/exists\s*\(\s*select/i);
  assert.ok(check >= 0, "the SQL never checks whether it ran before");
  assert.ok(check < update.at, "the check that it ran comes after the recipes are changed");
});

test("C3: the SQL lists recipes that would have no phase by id and title, and never saves an empty list", async () => {
  const { migrationSql } = await load();
  // runs: migrationSql()
  const sql = migrationSql();
  const update = recipeUpdate(sql);
  const list = sql.search(/select\s+(r\.)?id\s*,\s*(r\.)?title\b/i);
  assert.ok(list >= 0, "the SQL does not list recipes by id and title");
  assert.ok(list < update.at, "the list of recipes with no phase comes after the update");
  assert.match(update.text, /\bwhere\b/i, "the update changes every recipe, with no condition");
  assert.match(update.text, /cardinality|array_length|<>\s*'\{\}'|!=\s*'\{\}'/i,
    "the update does not skip recipes that would be left with no phase");
});
