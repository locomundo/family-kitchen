// Builds private/seed.sql (paste into the Supabase SQL Editor once) and
// private/starter-recipes.json (used by demo mode when running locally)
// from private/starter-recipes.mjs.
// Usage: node tools/build-seed.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Stops the build, naming the recipe, when a meat or fish recipe (diet is not
// "veg") has no vegetarian version. A version is a text in veg_swap, or
// veg_alt: the id of another recipe in the list. Never changes the list.
export function checkVegVersions(recipes) {
  const ids = new Set(recipes.map((r) => r.id));
  const problems = [];
  for (const r of recipes) {
    if (r.diet === "veg") continue;
    const swap = String(r.veg_swap ?? "").trim();
    const alt = String(r.veg_alt ?? "").trim();
    if (alt && !ids.has(alt)) problems.push(`"${r.title}": its alternative "${alt}" is not a recipe in the list`);
    else if (!swap && !alt) problems.push(`"${r.title}": a meat or fish recipe needs a vegetarian swap or an alternative`);
  }
  if (problems.length) throw new Error("Vegetarian check failed:\n" + problems.join("\n"));
}

async function main() {
const dir = fileURLToPath(new URL("../private/", import.meta.url));
const { default: recipes } = await import(new URL("../private/starter-recipes.mjs", import.meta.url));

checkVegVersions(recipes);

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
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { await main(); } catch (e) { console.error(e.message); process.exit(1); }
}
