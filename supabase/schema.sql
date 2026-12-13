-- Family Kitchen: database setup.
-- Paste this whole file into Supabase > SQL Editor and press Run. It is safe to run again.
-- Then add the family's email addresses at the bottom (or in Table Editor > members).

-- Who may use the app. Only these emails can read or change anything.
create table if not exists public.members (
  email text primary key,
  name  text not null default ''   -- shown next to their recipe ratings
);
alter table public.members add column if not exists name text not null default '';

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists public.recipes (
  id          text primary key,
  title       text not null,
  meal        text not null default 'dinner' check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'drink')),
  phases      int[] not null default '{1,2,3}',
  serves      numeric not null default 4,
  time        text not null default '',
  diet        text not null default 'veg' check (diet in ('veg', 'swap', 'not')),
  veg_swap    text not null default '',
  family      text not null default '',
  ingredients text[] not null default '{}',
  steps       text[] not null default '{}',
  note        text not null default '',
  prep        text not null default '',
  source      text not null default '',
  photo       text not null default '',  -- path in the recipe-photos bucket
  updated_at  timestamptz not null default now()
);

-- One row per planned meal. mult = how many times the recipe is made (0 = leftovers, nothing to buy).
alter table public.recipes add column if not exists photo text not null default '';

create table if not exists public.plan (
  id         text primary key,
  day        date not null,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id  text references public.recipes (id) on delete cascade,
  label      text not null default '',
  mult       numeric not null default 1,
  updated_at timestamptz not null default now()
);
create index if not exists plan_day on public.plan (day);

-- Shopping list state per week: ticks on generated items, and items added by hand.
create table if not exists public.grocery (
  id         text primary key,
  week       date not null,
  key        text not null default '',
  label      text not null default '',
  section    text not null default 'other',
  checked    boolean not null default false,
  manual     boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists grocery_week on public.grocery (week);

-- Star ratings: one per person per recipe (id = recipe_id|email).
create table if not exists public.ratings (
  id         text primary key,
  recipe_id  text not null references public.recipes (id) on delete cascade,
  email      text not null,
  stars      int not null check (stars between 1 and 5),
  updated_at timestamptz not null default now(),
  unique (recipe_id, email)
);

-- Food rules from the book (private list, loaded by tools/build-food-rules.mjs).
-- phases is json: {"1": "avoid", "2": {"limit": "3 times a week"}, "3": "ok"}.
create table if not exists public.food_rules (
  id      text primary key,
  food    text not null,
  words   text[] not null default '{}',
  unless  text[] not null default '{}',
  phases  jsonb not null default '{}'
);

alter table public.members enable row level security;
alter table public.food_rules enable row level security;
alter table public.ratings enable row level security;
alter table public.recipes enable row level security;
alter table public.plan    enable row level security;
alter table public.grocery enable row level security;

drop policy if exists "members read members" on public.members;
create policy "members read members" on public.members for select to authenticated using (public.is_member());

drop policy if exists "members read" on public.food_rules;
create policy "members read" on public.food_rules for select to authenticated using (public.is_member());

drop policy if exists "family" on public.recipes;
create policy "family" on public.recipes for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists "family" on public.plan;
create policy "family" on public.plan for all to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists "family" on public.grocery;
create policy "family" on public.grocery for all to authenticated using (public.is_member()) with check (public.is_member());

-- Everyone in the family sees all ratings, but each person can only set their own.
drop policy if exists "family reads" on public.ratings;
create policy "family reads" on public.ratings for select to authenticated using (public.is_member());
drop policy if exists "own rating" on public.ratings;
create policy "own rating" on public.ratings for all to authenticated
  using (public.is_member() and lower(email) = lower(auth.jwt() ->> 'email'))
  with check (public.is_member() and lower(email) = lower(auth.jwt() ->> 'email'));

-- Recipe photos: a private bucket only the family can read and write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "family photos" on storage.objects;
create policy "family photos" on storage.objects for all to authenticated
  using (bucket_id = 'recipe-photos' and public.is_member())
  with check (bucket_id = 'recipe-photos' and public.is_member());

-- Table access for signed-in users (the policies above still limit it to the family).
-- Newer Supabase projects don't grant this automatically. Signed-out visitors get nothing.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.recipes, public.plan, public.grocery, public.ratings to authenticated;
grant select on public.members to authenticated;
grant execute on function public.is_member() to authenticated;
revoke all on public.recipes, public.plan, public.grocery, public.ratings, public.members from anon;

-- Live updates: a tick on one phone shows up on the other.
do $$ declare t text; begin
  foreach t in array array['recipes', 'plan', 'grocery', 'ratings'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- The family. Uncomment, replace with real addresses (lowercase) and run.
-- These lines are placeholders. Do not commit real addresses: the repo is public.
-- It is safe to run again: a second run updates the names.
-- insert into public.members (email, name) values
--   ('person1@example.com', 'Person 1'), ('person2@example.com', 'Person 2')
-- on conflict (email) do update set name = excluded.name;
