---
description: The backlog -- every story not yet done, by priority and epic.
---
Run this before anything else in the session.

!`bin/gier backlog || true`

If `bin/gier` is missing, the project is not primed. Say so and stop.

If the pre-run output above is empty, the inline pre-run did not capture
stderr, so run `bin/gier backlog` yourself via the shell tool and read
the message there. If it says the backlog needs beads, relay that and stop.
If it exits 1, this is not a gier project. Say to run `bin/gier install`
from a gier checkout, then prime the project, and stop.

Relay `bin/gier backlog`'s output verbatim, unchanged: it is already the
report, the epics table, then a table per priority, then the deferred count.

## Close

End by running `bin/gier report --done "the backlog was reported" --next
"<the first story in the backlog's first table>" --who you` (and
`--blocked "<why>"` when this command stopped early), and relay its output
verbatim as the last thing you say. Nothing follows it.
