# The roadmap

`bin/gier roadmap` tells the strategy epic by epic; the shell fills the
markers below. Each open epic, in roadmap order (its beads priority, then its
filing date, oldest first), is a block of three lines: the name line, the
epic's whole outcome, then the why line (the first sentence of the epic's
intent), with a blank line between blocks. Done, deferred and file-less
epics follow as one line each, then a blank line and the totals. See
README.md and docs/INTERNALS.md for where each part comes from.

**<name>** (<id>, P<priority>): <progress>, <done> of <total> stories done

**<name>** (<id>, P<priority>): no stories yet

Why it matters: <text>

- <name> (<id>): done

- <name> (<id>): deferred until <date>

- <name> (<id>): deferred

- <id>: an epic with no outcome recorded yet.

<n> epics: <done> done, <active> in progress, <deferred> deferred, <no-stories> without stories yet<missing>
