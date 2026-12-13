// Builds private/food-rules.sql (paste into the Supabase SQL Editor) from
// private/food-rules.mjs. The private file exports a list of rules:
// { food, words, unless, phases } as described in foods.js.
// Usage: node tools/build-food-rules.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const q = (s) => "'" + String(s ?? "").replace(/'/g, "''") + "'";
const arr = (a) => a.length ? `array[${a.map(q).join(", ")}]::text[]` : `'{}'::text[]`;
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function foodRulesSql(rules) {
  const seen = new Set();
  const rows = rules.map((r) => {
    const id = "food-" + slug(r.food);
    if (seen.has(id)) throw new Error(`Two foods give the same id: ${r.food}`);
    seen.add(id);
    return "  (" + [q(id), q(r.food), arr(r.words || []), arr(r.unless || []), q(JSON.stringify(r.phases || {})) + "::jsonb"].join(", ") + ")";
  });
  return `-- Food rules (${rules.length}). Run after schema.sql. Safe to run twice: a rule with the same id is updated.
insert into public.food_rules (id, food, words, unless, phases) values
${rows.join(",\n")}
on conflict (id) do update set food = excluded.food, words = excluded.words, unless = excluded.unless, phases = excluded.phases;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { default: rules } = await import(new URL("../private/food-rules.mjs", import.meta.url));
  writeFileSync(fileURLToPath(new URL("../private/food-rules.sql", import.meta.url)), foodRulesSql(rules));
  console.log(`Wrote ${rules.length} food rules to private/food-rules.sql`);
}
