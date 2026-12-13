// spec: kitchen-xiq.4
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A made-up list: the real one stays in private/ and never reaches this test.
const rules = [
  { food: "Zork fruit", words: ["zork"], unless: ["zork leaf"], phases: { 1: "avoid", 2: "avoid", 3: "ok" } },
  { food: "Blim bean", words: ["blim", "blim bean"], unless: [], phases: { 1: { limit: "2 times a week" }, 2: "ok", 3: "ok" } },
];

test("C1: the build turns a two-food made-up list into SQL that adds both foods, and a second run adds nothing new", async () => {
  const m = await import("../tools/build-food-rules.mjs");
  assert.equal(typeof m.foodRulesSql, "function", "tools/build-food-rules.mjs has no foodRulesSql");
  // runs: foodRulesSql(rules)
  const sql = m.foodRulesSql(rules);
  assert.match(sql, /insert\s+into\s+(public\.)?food_rules\b/i, "the SQL does not insert into food_rules");
  assert.ok(sql.includes("Zork fruit") && sql.includes("Blim bean"), "the SQL does not add both foods");
  assert.ok(sql.includes("2 times a week"), "the SQL drops the limit text");
  assert.match(sql, /on\s+conflict\s*\(\s*id\s*\)\s*do\b/i, "a second run would add the foods again: no on conflict (id)");
  // The id is stable: the same list builds the same SQL.
  assert.equal(m.foodRulesSql(rules), sql, "two builds of the same list differ, so the ids are not stable");

  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  assert.match(schema, /create\s+table\s+if\s+not\s+exists\s+public\.food_rules\s*\(/i, "schema.sql has no food_rules table");
  assert.match(schema, /alter\s+table\s+public\.food_rules\s+enable\s+row\s+level\s+security/i, "food_rules has no row level security");
  assert.match(schema, /create\s+policy[^;]*on\s+public\.food_rules\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*public\.is_member\(\)\s*\)/i,
    "food_rules is not readable by members only");
});
