# The backlog

`bin/gier backlog` renders every story not yet done, in the order to do
them, and nothing else; the shell fills the markers below. An epics table
comes first, one row per open epic in roadmap order (the epic's priority, then
its filing date): position, short name, priority, id, and the count of its
open stories. Then one heading per priority, P0 first, each over a table of
its stories; the numbers run on across the priorities, and the Waits on column
holds the numbers of the open stories a story waits on. Within a priority the
stories follow their epic's place, then their filing date, oldest first, but a
story never comes before one it waits on. A wait on a story of a lower
priority keeps its row in its own priority and adds "(lower priority)" after
the number. A story that has started carries its state in italics after its
title: spec written, test shown, in progress, in review, request open. Last,
one line counts the stories under deferred epics and the deferred stories,
which are not listed. Story ids never appear; the epic id does.

**Epics**

| # | Epic | Priority | Id | Open stories |
|---|---|---|---|---|

**P<priority>**

| # | Story | Epic | Waits on |
|---|---|---|---|

with no open story at all, one line:

Nothing is waiting in the backlog.

the deferred line, many then one:

<n> stories are deferred and not listed.
1 story is deferred and not listed.
