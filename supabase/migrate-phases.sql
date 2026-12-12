-- Moves recipes to the new phases (Strict, Month 3, Reintroduce). Run once in an existing project.
-- A second run changes nothing. A new project does not need it.
begin;

create table if not exists public.migrations (
  name   text primary key,
  ran_at timestamptz not null default now()
);
alter table public.migrations enable row level security;

-- Recipes that would be left with no phase. They stay unchanged: choose their phases by hand.
select r.id, r.title from public.recipes r
where not exists (select 1 from public.migrations m where m.name = 'migrate-phases')
  and cardinality((select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)) = 0;

update public.recipes r set phases = (select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)
where not exists (select 1 from public.migrations m where m.name = 'migrate-phases')
  and cardinality((select coalesce(array_agg(distinct x order by x), '{}'::int[]) from unnest(r.phases) p, unnest(case p when 1 then '{}'::int[] when 2 then array[1, 2]::int[] when 3 then array[3]::int[] else '{}'::int[] end) x)) > 0;

insert into public.migrations (name) values ('migrate-phases') on conflict (name) do nothing;

commit;
