# Notes list

One line per lesson, written only when a story taught something that
should change how gier works. Not a diary: no entry per story, no
restating what happened. The retro reads these lines and proposes the
ones worth acting on as stories.

- <date> <story-id>: <what we learned, and what it should change>
- 2026-12-12 kitchen-xiq.1: When a spec changes the test command, /test writes the test in the new runner's form from the start; a shell test first cost a rewrite and a second red run.
- 2026-12-13 kitchen-lok.1: Tests that only search a file's text pass even when the file is not valid code; a story that edits a browser script needs a parse check.

## kitchen-e48 — Book recipes, checked before loading (2026-12-13)
Shown
Documentation sweep: read the recipes step of README.md (setup step 3), which both stories changed. Two changes: the step now says `private/seed.sql` is safe to run again, since a recipe whose id is already in Supabase is left as it is; and the line on `veg_alt` now sits next to the line that defines it.

## kitchen-xiq — Phase check from the book's food lists (2026-12-15)
Shown: typing 200 g peas in a new recipe unticked Strict and Month 3, and Reintroduce stayed ticked.
Documentation sweep: read the parts of README.md that the seven stories changed (the file table, the food tags paragraph, setup step 3 and the test line). Two changes: the README now says what the three phases are, and the example of an avoid tag is now peas, since the real food list limits tomato and does not avoid it.
