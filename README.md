# Family Kitchen

A small web app for our family: recipes (Candida-friendly, with a vegetarian version for each one),
a week planner, a shopping list built from the plan, and a prep-ahead list.
It works on laptop and phone, and can be added to the phone's home screen.

## How it's built

- **Front end:** plain HTML, CSS and JavaScript (no build step), hosted on **GitHub Pages**.
- **Data and sign-in:** **Supabase** (Postgres database, login, photo storage), free plan.
  - The database only lets in the email addresses listed in the `members` table
    (row level security in `supabase/schema.sql`).
  - The publishable key in `config.js` is meant to be public. It identifies the project; it doesn't grant access.
- **Offline:** the app keeps a copy of the data in the browser: recipes, plan, shopping list, ratings and food rules.
  The food tags and the suggested phases also work with no internet.
  With no internet, the app opens with the saved copy when the browser keeps a sign-in, even after the sign-in has run out.
  Changes made offline wait in a queue. They are sent only after the sign-in is renewed over the internet. `sw.js` keeps the app itself.
- **Recipes aren't in this repo.** The book's recipes are private: they live only in Supabase and in the
  git-ignored `private/` folder on my laptop.

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The app |
| `shopping.js` | Reads ingredient lines ("2 tins chickpeas") and adds them up for the shopping list |
| `foods.js` | Tells, for one ingredient line, which phases a food is avoided or limited in (`matchFoods(line, rules)`), names the phases (`phaseLabel`, `phaseTags`), and suggests which phase boxes the recipe form ticks (`suggestPhases`); a box changed by hand stays as it is |
| `cache.js` | Turns the app's data into the text saved in the browser (`cacheText`) and reads it back (`readCache`); a copy from an older app loads with empty food rules and ratings |
| `session.js` | Reads the member from the sign-in kept in the browser (`keptMember`), decides whether to show the app or the sign-in page at the start (`startView`), and says when changes may go to Supabase (`syncState`): only after the sign-in is renewed |
| `config.js` | Supabase project URL and publishable key, and the sign-in mode |
| `supabase/schema.sql` | Database tables, access rules and the photo bucket. Safe to run again. |
| `tools/migrate-phases.mjs` | Writes `supabase/migrate-phases.sql` (`node tools/migrate-phases.mjs`) |
| `supabase/migrate-phases.sql` | Moves existing recipes from the old phases (Ramp-up, Strict, Reintroduce) to Strict, Month 3, Reintroduce. Run once in an existing project. A second run changes nothing. It lists recipes that would have no phase and leaves them unchanged. |
| `tools/build-food-rules.mjs` | Turns `private/food-rules.mjs` into `private/food-rules.sql` for Supabase |
| `tools/build-seed.mjs` | Turns `private/starter-recipes.mjs` into `private/seed.sql` for Supabase |
| `sw.js`, `manifest.webmanifest`, `icon*` | Home-screen app and offline support |

The app has three phases: Strict (days 1-60 of the strict diet), Month 3 (days 61-90) and Reintroduce (after 90 days).

A recipe card and the recipe page show short food tags from `groupedFoodTags(lines, rules)` in `foods.js`: one tag per food and kind, with its phases grouped in it, such as "Avoid peas: Strict, Month 3" or "Limit beans and lentils: all phases". A food avoided in one phase and limited in another gets two tags. Avoid tags come first. The card shows the tags only. The recipe page also shows the limit text of each limit tag, such as "(small amounts)". A limit tag never takes a phase away.

## Setting it up from scratch

1. **Supabase project.** Create a free account at supabase.com and a project in the **Frankfurt (eu-central-1)**
   region. The region can't be changed later.
2. **Database.** In **SQL Editor**, paste `supabase/schema.sql` and run it.
   Then add the family at the bottom (uncomment the `insert into public.members` lines, fill in emails and names; the lines in the file are placeholders, and the file can be run again)
   and run it again.
3. **Recipes.** Run `node tools/build-seed.mjs`.
   The build stops and names any recipe that is not vegetarian (`diet` is not `veg`) and has no vegetarian version.
   A vegetarian version is text in `veg_swap` (a swap in the dish, or a ready dish such as a veggie burger from the freezer).
   It can also be `veg_alt`, the id of another recipe in the list.
   The build checks `veg_alt`, but does not write it to the SQL yet. The app does not show it yet.
   Fix the named recipe and run the build again.
   The build prints one line per recipe: title, phases and food check warnings (from `private/food-rules.mjs`).
   To leave a recipe out, add `skip: true` to it in `private/starter-recipes.mjs`. The recipe stays in the file, but not in `seed.sql`. A recipe you delete in the app later gets `skip: true` in the file, so it does not come back.
   The build does not delete anything in Supabase.
   Then paste `private/seed.sql` into the SQL Editor and run it.
   It is safe to run again, for example after adding a new batch of recipes. A recipe whose id is already in Supabase is left as it is, so only the new recipes are added.
   In an existing project (made before the phase names), also paste `supabase/migrate-phases.sql` and run it once.
   A new project does not need it. The list of recipes with no new phase shows at the end of the run. Those recipes keep their old phases until you choose new ones.
   Run the SQL again to show the list again. Drop the table `public.phase_review` once those recipes have phases.
   `schema.sql` also adds the `food_rules` table. Only family members can read it.
   The food list from the book lives in `private/food-rules.mjs`. Git ignores that file.
   To load it, run `node tools/build-food-rules.mjs`, then paste `private/food-rules.sql` into the SQL Editor and run it.
   It is safe to run again. A food with the same id is updated.
4. **Email sign-in.** Supabase's built-in email only reaches the project's own team, so it needs its own sender:
   - Use a **separate Gmail account** just for this (not your main one: an app password can also read that inbox).
   - On that account, turn on **2-Step Verification** (Google Account → Security), then create an
     **app password** at myaccount.google.com/apppasswords. If that page says "not available", 2-Step Verification
     is off, or you're looking at a different Google account (check the picture at the top right).
   - In Supabase: **Authentication → Emails → SMTP settings**, turn on custom SMTP:
     host `smtp.gmail.com`, port `465`, username and sender email = that Gmail address,
     password = the 16-character app password, sender name `Family Kitchen`.
   - **Authentication → Emails → Templates:** in **Magic link** and **Confirm signup**, add a line with the code,
     so it works in the home-screen app (where tapping the link opens the browser instead):
     `<p>Or type this code in the app: <b>{{ .Token }}</b></p>`
5. **Web address.** In **Authentication → URL Configuration**, set **Site URL** to the GitHub Pages address
   and add the same address under **Redirect URLs**.
6. **config.js.** Fill in the **Project URL** and the **publishable key** (green **Connect** button, or
   Project Settings → API). `emailLogin: true` signs in with an emailed code; `false` uses email + password.
7. **Publish.** Push to GitHub and turn on **Settings → Pages → Deploy from branch → main, / (root)**.

Without step 6 (empty `config.js`) the app runs in **demo mode**: data stays in that browser only.

## Day-to-day

- **Run the tests:** run `./test`. Read its last summary line. It also checks that every script the app serves has no syntax error.
- **Add a family member:** add their email to the `members` table (Table Editor → members, with a name).
  They sign in with their email and get a code. Remove the row to take access away.
  The first email often lands in **spam** (a new Gmail account sending automated mail). Mark it "Not spam"
  once, or add the sender to contacts, and later ones arrive normally.
- **Sign-in without email:** someone who has set a password ("Change password" at the bottom of the app) can use
  "I have a password". To reset a password: Authentication → Users → the person → reset or set a new one.
- **Try it locally:** `python3 -m http.server 8765` in this folder, then open http://localhost:8765.
- **Change the app:** edit, commit and push. Pages updates within a minute or two. If phones keep showing the
  old version, raise the cache name in `sw.js` (`kitchen-v1` → `kitchen-v2`).
- **Backups:** Supabase's free plan has no backups you can restore yourself. A weekly GitHub Actions job in a
  separate **private** repo copies the database (and photos) there; its README explains the setup and how to restore.

## Troubleshooting

- **"permission denied for table …" in the app:** newer Supabase projects don't give signed-in users access to
  tables automatically. Run the `grant` lines from `supabase/schema.sql` again in the SQL Editor
  (this fixed it on 2026-12-12). The error message in the app shows the role; it should be `authenticated`.
- **Sign-in email not arriving:** check spam (see above).

## Costs and limits

All free: Supabase free plan (500 MB database, 1 GB photo storage; a project is paused after a week with no
use and comes back from the dashboard), GitHub Pages, Gmail (500 emails a day).
