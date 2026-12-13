// spec: kitchen-lok.2
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// runs: read("supabase/schema.sql")
test("C1: schema.sql holds no address outside example.com, and schema.sql and app.js name no family role", () => {
  const schema = read("supabase/schema.sql");
  const others = [...schema.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)]
    .map((m) => m[0]).filter((a) => !/@example\.com$/i.test(a));
  assert.deepEqual(others, [], `schema.sql holds addresses outside example.com: ${others.length}`);
  for (const f of ["supabase/schema.sql", "app.js"]) {
    const roles = read(f).match(/\b(mum|dad|son|daughter)\b/gi) || [];
    assert.deepEqual(roles, [], `${f} names a family role: ${roles.join(", ")}`);
  }
});

// runs: read("supabase/schema.sql")
test("C2: the uncommented members example ends with on conflict (email) do update set name = excluded.name;", () => {
  const lines = read("supabase/schema.sql").split("\n");
  const start = lines.findIndex((l) => /^\s*--\s*insert into public\.members/i.test(l));
  assert.ok(start >= 0, "schema.sql has no commented insert into public.members");
  const block = [];
  for (let i = start; i < lines.length && /^\s*--/.test(lines[i]); i++) {
    block.push(lines[i].replace(/^\s*--\s?/, ""));
    if (/;\s*$/.test(lines[i])) break;
  }
  const sql = block.join("\n").trim();
  assert.match(sql, /on conflict \(email\) do update set name = excluded\.name;$/i, `the members example does not end with the on conflict line: ${sql.slice(-80)}`);
  assert.equal((sql.match(/;/g) || []).length, 1, "the members example is not one statement");
});
