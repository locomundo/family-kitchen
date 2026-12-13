// Builds private/seed.sql (paste into the Supabase SQL Editor once) and
// private/starter-recipes.json (used by demo mode when running locally)
// from private/starter-recipes.mjs.
// Usage: node tools/build-seed.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { foodTags, phaseTags } from "../foods.js";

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

// One line per recipe: title, phases and food check warnings. A skipped
// recipe is listed too, marked "(skip)", so the list shows what is left out.
export function reviewLines(recipes, rules) {
  return recipes.map((r) => {
    const warnings = foodTags(r.ingredients || [], rules).map((t) => t.text);
    const parts = [r.title, phaseTags(r.phases) || "no phase"];
    if (r.skip) parts.push("(skip)");
    parts.push(warnings.length ? warnings.join("; ") : "no warnings");
    return parts.join(" | ");
  });
}

// The SQL for the recipes not marked skip. Does not change the list.
export function seedSql(recipes) {
  const kept = recipes.filter((r) => !r.skip);
  const q = (s) => "'" + String(s ?? "").replace(/'/g, "''") + "'";
  const arr = (a, type = "text") => a.length ? `array[${a.map(type === "int" ? Number : q).join(", ")}]::${type}[]` : `'{}'::${type}[]`;
  const cols = ["id", "title", "meal", "phases", "serves", "time", "diet", "veg_swap", "family", "ingredients", "steps", "note", "prep", "source"];
  const rows = kept.map((r) => "  (" + [
    q(r.id), q(r.title), q(r.meal), arr(r.phases, "int"), Number(r.serves), q(r.time), q(r.diet), q(r.veg_swap), q(r.family),
    arr(r.ingredients), arr(r.steps), q(r.note), q(r.prep), q(r.source),
  ].join(", ") + ")");
  return `-- Starter recipes (${kept.length}). Run once after schema.sql. Existing recipes with the same id are left alone.
insert into public.recipes (${cols.join(", ")}) values
${rows.join(",\n")}
on conflict (id) do nothing;
`;
}

async function main() {
const dir = fileURLToPath(new URL("../private/", import.meta.url));
const { default: recipes } = await import(new URL("../private/starter-recipes.mjs", import.meta.url));
let rules = [];
try { ({ default: rules } = await import(new URL("../private/food-rules.mjs", import.meta.url))); }
catch { console.log("No private/food-rules.mjs: the review list shows no food warnings."); }

checkVegVersions(recipes);

const kept = recipes.filter((r) => !r.skip);
console.log(reviewLines(recipes, rules).join("\n"));
writeFileSync(dir + "seed.sql", seedSql(recipes));
writeFileSync(dir + "starter-recipes.json", JSON.stringify(kept, null, 1));
console.log(`Wrote ${kept.length} recipes to private/seed.sql and private/starter-recipes.json (${recipes.length - kept.length} skipped)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { await main(); } catch (e) { console.error(e.message); process.exit(1); }
}
