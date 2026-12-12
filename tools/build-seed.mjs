// Builds private/seed.sql (paste into the Supabase SQL Editor once) and
// private/starter-recipes.json (used by demo mode when running locally)
// from private/starter-recipes.mjs.
// Usage: node tools/build-seed.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../private/", import.meta.url));
const { default: recipes } = await import(new URL("../private/starter-recipes.mjs", import.meta.url));

const q = (s) => "'" + String(s ?? "").replace(/'/g, "''") + "'";
const arr = (a, type = "text") => a.length ? `array[${a.map(type === "int" ? Number : q).join(", ")}]::${type}[]` : `'{}'::${type}[]`;
const cols = ["id", "title", "meal", "phases", "serves", "time", "diet", "veg_swap", "family", "ingredients", "steps", "note", "prep", "source"];

const rows = recipes.map((r) => "  (" + [
  q(r.id), q(r.title), q(r.meal), arr(r.phases, "int"), Number(r.serves), q(r.time), q(r.diet), q(r.veg_swap), q(r.family),
  arr(r.ingredients), arr(r.steps), q(r.note), q(r.prep), q(r.source),
].join(", ") + ")");

const sql = `-- Starter recipes (${recipes.length}). Run once after schema.sql. Existing recipes with the same id are left alone.
insert into public.recipes (${cols.join(", ")}) values
${rows.join(",\n")}
on conflict (id) do nothing;
`;
writeFileSync(dir + "seed.sql", sql);
writeFileSync(dir + "starter-recipes.json", JSON.stringify(recipes, null, 1));
console.log(`Wrote ${recipes.length} recipes to private/seed.sql and private/starter-recipes.json`);
