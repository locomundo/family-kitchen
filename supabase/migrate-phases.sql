-- Moves recipes to the new phases (Strict, Month 3, Reintroduce). Run once in an existing project.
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
where not exists (select 1 from public.migrations m where m.name = 'migrate-phases')
  and cardinality((select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)) = 0
on conflict (recipe_id) do nothing;

select r.id, r.title from public.recipes r
where not exists (select 1 from public.migrations m where m.name = 'migrate-phases')
  and cardinality((select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)) = 0;

update public.recipes r set phases = (select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)
where not exists (select 1 from public.migrations m where m.name = 'migrate-phases')
  and cardinality((select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)) > 0;

insert into public.migrations (name) values ('migrate-phases') on conflict (name) do nothing;

commit;

-- The SQL Editor shows the last result: recipes that need phases chosen by hand. Changes nothing.
select r.id, r.title from public.phase_review p
join public.recipes r on r.id = p.recipe_id
order by r.title;
