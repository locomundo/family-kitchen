# Measurements

If operator minutes do not fall against how you work today, this is not working.

Operator minutes are the time from starting the story to opening the merge request under `merge=mr`, or to merging it under `merge=local`, not the span between its commits.

Elapsed minutes run from the story's first start (`bin/gier started <id>`: beads' `started_at` of the in_progress story, else the story branch's first commit time, else now) to the same end point, never from the latest `/work` run.

Active minutes are the elapsed time leaving out every pause longer than `idle_minutes` (`.gier/config`, default 30) between two `bin/gier` calls (`bin/gier active <id>`), so a laptop that slept or a night nobody worked does not count.

| story-id | elapsed-minutes | active-minutes | review-cycles-to-green | red-before-implementation (yes/no) | model |
|---|---|---|---|---|---|
| | | | | | |
| kitchen-xiq.1 | 45 | 18 | 1 | yes | sonnet |
| kitchen-xiq.2 | 21 | 7 | 1 | yes | sonnet |
| kitchen-xiq.3 | 61 | 4 | 2 | yes | sonnet |
| kitchen-lok.1 | 9 | 7 | 1 | yes | sonnet |
| kitchen-xiq.4 | 3 | 3 | 1 | yes | sonnet |
| kitchen-xiq.5 | 55 | 4 | 1 | yes | sonnet |
| kitchen-xiq.6 | 13 | 13 | 2 | yes | sonnet |
| kitchen-lok.2 | 4 | 2 | 1 | yes | sonnet |
| kitchen-e48.1 | 4 | 4 | 2 | yes | sonnet |
| kitchen-e48.2 | 3 | 3 | 1 | yes | sonnet |
| kitchen-xiq.7 | 26 | 3 | 1 | yes | sonnet |
| kitchen-lok.3 | 16 | 3 | 2 | yes | sonnet |
| kitchen-lok.16 | 6519 | 6 | 1 | yes | sonnet |
