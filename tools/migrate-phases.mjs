// Moves stored recipes from the old phases (1 Ramp-up, 2 Strict, 3 Reintroduce)
// to the new ones (1 Strict, 2 Month 3, 3 Reintroduce).
// Usage: node tools/migrate-phases.mjs   (writes supabase/migrate-phases.sql)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Old phase -> new phases. Old 1 (Ramp-up) goes away.
const MAP = { 1: [], 2: [1, 2], 3: [3] };
const NAME = "migrate-phases";

// New phases for an old list: sorted, no repeats, or null when nothing is left (needs a look).
export function newPhases(old) {
  const out = [...new Set(old.flatMap((p) => MAP[p] ?? []))].sort((a, b) => a - b);
  return out.length ? out : null;
}

export function migrationSql() {
  const ints = (a) => (a.length ? `array[${a.join(", ")}]::int[]` : `'{}'::int[]`);
  const cases = Object.entries(MAP).map(([k, v]) => `when ${k} then ${ints(v)}`).join(" ");
  const mapped = `(select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p ${cases} else '{}'::int[] end) x)`;
  const notRan = `not exists (select 1 from public.migrations m where m.name = '${NAME}')`;
  return `-- Moves recipes to the new phases (Strict, Month 3, Reintroduce). Run once in an existing project.
-- A second run changes nothing. A new project does not need it.
begin;

create table if not exists public.migrations (
  name   text primary key,
  ran_at timestamptz not null default now()
);
alter table public.migrations enable row level security;

create table if not exists public.phase_review (
  recipe_id text primary key references public.recipes (id) on delete cascade
);
alter table public.phase_review enable row level security;

-- Recipes that would be left with no phase. They stay unchanged: choose their phases by hand.
-- Their ids are saved in phase_review, so the list can be shown again after this run.
insert into public.phase_review (recipe_id)
select r.id from public.recipes r
where ${notRan}
  and cardinality(${mapped}) = 0
on conflict (recipe_id) do nothing;

select r.id, r.title from public.recipes r
where ${notRan}
  and cardinality(${mapped}) = 0;

update public.recipes r set phases = ${mapped}
where ${notRan}
  and cardinality(${mapped}) > 0;

insert into public.migrations (name) values ('${NAME}') on conflict (name) do nothing;

commit;

-- The SQL Editor shows the last result: recipes that need phases chosen by hand. Changes nothing.
select r.id, r.title from public.phase_review p
join public.recipes r on r.id = p.recipe_id
order by r.title;
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("../supabase/migrate-phases.sql", import.meta.url), migrationSql());
  console.log("Wrote supabase/migrate-phases.sql");
}
