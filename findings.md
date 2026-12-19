| story | date | source | known | note | what | kind | model | mistake | criterion |
|---|---|---|---|---|---|---|---|---|---|
| kitchen-xiq.3 | 2026-12-12 | second-look | no | none | The planned migration was not safe to run twice: after one run, phase 2 means Month 3, and a second run would add Strict to it | trap | sonnet | other | none |
| kitchen-xiq.3 | 2026-12-12 | second-look | no | none | The plan said the migration updates private/starter-recipes.mjs, but its phases ([1, 2, 3] and [3]) map to themselves, so no change is needed | other | sonnet | other | none |
| kitchen-xiq.3 | 2026-12-12 | review | no | none | The list of recipes left with no phase is not the last statement, so the Supabase SQL Editor never shows it, and it cannot be found again after the run | missed-intent | sonnet | other | C3 |
| kitchen-lok.1 | 2026-12-13 | bug | no | none | A missing ] in app.js (from Named phases in the app) stopped the live app from loading; no test parsed app.js, so tests and review passed | trap | sonnet | other | none |
| kitchen-xiq.6 | 2026-12-13 | review | no | none | The ingredients field calls suggestPhases with S.foodRules or an empty list, so with no rules loaded every keystroke ticks every untouched phase box | trap | sonnet | other | none |
| kitchen-e48.1 | 2026-12-13 | review | no | none | README does not say the seed build can stop on a missing vegetarian version, or what veg_alt holds | other | sonnet | other | none |
| kitchen-lok.3 | 2026-12-15 | human | no | none | The draft left the ratings out of the offline copy; the human wants them in | missed-intent | sonnet | other | none |
| kitchen-lok.3 | 2026-12-15 | second-look | no | none | loadCache read localStorage outside its try, so a browser that blocks storage would stop the app at the start | trap | sonnet | other | C2 |
| kitchen-lok.3 | 2026-12-15 | review | no | none | README.md Offline line is one sentence of about 40 words | other | sonnet | other | none |
| kitchen-lok.16 | 2026-12-15 | bug | no | none | With no internet and an expired sign-in, the app shows the sign-in page instead of the saved copy | trap | sonnet | other | none |
