---
description: The roadmap -- where the project stands, epic by epic.
---

Run this before anything else in the session.

!`bin/gier roadmap || true`

If `bin/gier` is missing, the project is not primed. Say so and stop.

If the pre-run output above is empty, the inline pre-run did not capture
stderr, so run `bin/gier roadmap` yourself via the shell tool and read
the message there. If it exits 1, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

Relay `bin/gier roadmap`'s output verbatim, unchanged: it is already the
report: a block per open epic in roadmap order (name, epic id and priority,
progress, outcome, why it matters), one line per done or deferred epic, then
the totals line. Add nothing and re-word nothing.

## Close

End by running `bin/gier report --done "the roadmap was reported" --next
"<the next artefact named by the roadmap's totals>" --who you` (and
`--blocked "<why>"` when this command stopped early), and relay its output
verbatim as the last thing you say. Nothing follows it.
