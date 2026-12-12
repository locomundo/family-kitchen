---
description: Where are we, and what is the next artefact — in the method's words.
---

Run this before anything else in the session. A "where are we" question asked later in the session is answered by running bin/gier where and relaying its output, not by this command's own report.

!`bin/gier status --porcelain || true`

!`bin/gier status || true`

If `bin/gier` is missing, the project is not primed. Say so and stop.

If the pre-run output above is empty, the inline pre-run did not capture
stderr, so run `bin/gier status` yourself via the shell tool and read the
message there. If it exits 1, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

Translate every state using this table, never the raw identifier:

| state | say |
|---|---|
| no-epic | there is no epic yet |
| active (project) | work is in progress |
| active (epic) | the epic has stories in progress |
| epic-no-stories | the epic has no stories yet |
| deferred | the epic is deferred until <date> |
| epic-file-missing | a story names an epic that has no file |
| story-no-spec | the story has no spec yet |
| spec-no-criteria | the spec is waiting for your acceptance criteria |
| spec-no-test | the spec names no test yet, so it is not ready |
| test-not-red | the acceptance test exists but the red bar has not been shown |
| red-not-green | red: implementation in progress |
| green-refactor-pending | green; refactor still to do as its own commit |
| awaiting-review | green and refactored; waiting for review |
| mr-open | the merge request is open; once it (and every other repo's) merges, finish catches this checkout up and closes the story |
| spec-in-planning | the story's spec is only on `plan/<epic-id>`, whose planning request is still open; `/work` and `/goal` skip it until the request merges |
| waiting | a claimed story waits on someone outside the session (`bin/gier wait`); it shows who, since when and for what, and the closing next: line never names it |
| merged-log-missing | merged; the log entry is missing |
| done | done |

Report, in this order:

1. One line per epic: its outcome, always taken from the epic's own file
   (the first line of the `outcome:` value in `epics/<id>.yaml`); if that
   file cannot be read, say there is an epic with no outcome recorded yet.
   Never fall back to the id.
2. One line per story, named by its title (the spec's `story:` field; if
   there is no spec yet, say the story has no spec).
3. One closing sentence: the next artefact and who writes it. The human
   authors acceptance criteria; the session derives tests from them.

Never name an id, a hash, or a branch in this report. Say "the epic", "the
story", "the test" — never an id or a branch name. Keep sentences short.

## Close

End by running `bin/gier report --done "the status was reported" --next
"<the next artefact from point 3>" --who <you or session>` (and `--blocked
"<why>"` when this command stopped early), with the wording from the
report above, and relay its output verbatim as the last thing you say.
Nothing follows it.
