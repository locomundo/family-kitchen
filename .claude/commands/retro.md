---
description: Read the week's notes-list lessons and propose them as stories, one at a time.
argument-hint: (no arguments)
---

Run this before anything else in the session.

!`bin/gier status --porcelain || true`

!`ls .gier/retro 2>/dev/null | tail -1 || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Read the source

Look for this week's digest under `.gier/retro/` (the pre-run output
above lists the most recent file, if any, written by the headless
`bin/gier retro scan`). If a digest for the current week exists, read it:
it already names the projects, quotes every notes line (and every Wish line of the older per-story entries), quotes every review
finding that recurred, and carries the model's own summary.

If no digest exists yet, read the journals directly instead — walk
`.gier/projects` (one project path per line) and read each project's
`journal.md` and `measurements.md` yourself — and say plainly that you are
reading the journals directly because no digest was found.

## The mistakes asked for

A mistake that three stories of `findings.md` now carry, with no line below its entry in `mistakes.md`,
was asked for by the log of the story's findings (one `finding: <name> is in <n> stories ...` line each).
At the weekly retro the human answers each: a story that files the check
(`bin/gier new-story <epic-id> 'A check holds <name>' --priority <0-4>`, then `planned in: <its id>`
below the entry), or `held by: <file>` when a check already holds it, or `no check: <reason>` when no
program can. The human writes that line; the session files nothing and writes nothing in `mistakes.md`.
The human also names the next mistake: read the `other` rows of `findings.md` (`other` is never
counted), propose a name for the ones that look alike, and leave the new entry in `mistakes.md` to the
human to write.

## Propose candidates one at a time

From the notes lines (and the older Wish lines), the repeated review findings, and (if reading a
digest) the model's summary, propose candidate stories one at a time —
never as a list. Each candidate names the project it came from, quotes the
journal line it is built from, and states the story in one sentence. After
each candidate, ask the human to accept, change, or drop it. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first. The session fills the options with the concrete choice and recommends one.

**Deciding:** whether this candidate becomes a story.

1. **Accept** it as worded. <When the journal line repeats or cost real time: I recommend this because <reason>>
2. **Change** the wording. The human gives the revision.
3. **Drop** it. Nothing is created.

Accept, change, or drop?

- Accept: move to routing, below.
- Change: revise the wording the human gives, then ask again.
- Drop: say so, and move to the next candidate without creating anything.

## Route accepted candidates

Where an accepted candidate is created depends on what kind of lesson it
is:

- A lesson about how a specific project's own work went (a notes line, an older Wish, or a
  repeated review finding from that project's journal) is created as a
  story on the backlog of the project the lesson came from: run
  `bin/gier new-story` from that project's own directory, so the
  story lands on that project's backlog, not gier's.
- A lesson about the method itself — the shared machinery, the commands,
  the loop — goes to gier's own tracker, and where depends on the
  project. Tell them apart by `.gier/manifest`:
  - Absent: this is gier's own source checkout. File the story on gier's own backlog with
    `bin/gier new-story`, as below.
  - Present: this is a project that uses gier. It never writes a story into
    gier's plan; it reports an issue, as below.

### A lesson about gier, from a project that uses gier

Run `bin/gier retro issue --can-create`. Gier's tracker is read from the
manifest's `source=` line: an address names the forge project, a local
checkout names it through its origin remote. The forge tool is `gh` for
github.com and `glab` for any other host. If the command exits 0, the tool
is installed and authenticated: ask once for this issue, in the shape
below, whether to create it.

**Deciding:** whether to create this issue on gier's tracker now.

1. **Create** it. <When the lesson is clear and the author can write to the tracker: I recommend this because <reason>>
2. **Draft only** I copy and paste it myself.

Create the issue, or only draft it?

- Create: run `bin/gier retro issue "<the notes line, verbatim>" --create`.
  It prints the draft and the issue's URL; relay the URL. The draft stays in
  `.gier/retro/<date>-issue-<n>.md`. The tool is never called without this
  yes.
- Draft only, or the command exited non-zero (the tool is missing or not
  authenticated, or no tracker could be found): run
  `bin/gier retro issue "<the notes line, verbatim>"` without `--create`,
  and show the draft file's path and its text for the human to copy and
  paste. If it says it could not tell where gier's tracker is, say so.
- If `--create` fails (it exits non-zero and keeps the draft), show the
  draft file's path and its text the same way.

A story that later fixes a reported issue carries the issue's URL: file it
in gier's checkout and run `bd update <id> --external-ref <url>`; `/close`
then comments on the issue and closes it once the story has merged.

A story without an epic is work the roadmap cannot see, so ask which epic
each accepted story belongs to before filing it. List the epics of the project the story is filed into (that project's own
backlog, read from its own directory), by outcome (the two to four best
fits; say so if more exist), in the same shape as the story command uses.
If that project's `bin/gier` has no `new-story` (an older install), run
`bin/gier update` in that project first, or file the story there by hand
with its epic, and tell the human which you did.

**Deciding:** which epic this story belongs to.

1. **<Epic outcome>** <one line on why it fits>. <When it fits best: I recommend this because <reason>>
2. **<Epic outcome>** <one line on why it fits>

Which epic does this story belong to?

This applies to a story on a project's own backlog and to a story in gier's
own checkout; an issue about gier from a project that uses gier is never
filed this way. Once the human names the epic, propose the story's
priority, 0 (highest) to 4 (lowest), in one line with its reason; it stands
unless the human objects, and no separate question is asked about it. Then
file the story with `bin/gier new-story <epic-id> "<title>" --priority <0-4>`
and use the id it prints last.
It pulls and pushes the plan itself (a `warn` line is relayed and the command
goes on), and when the epic is closed it reopens it and says so: relay that
line to the human.

Every created story's description must quote the journal line the human
accepted, verbatim, so the story is traceable back to what actually
happened.

Once all candidates from the source have been proposed, say how many were
accepted, changed, or dropped, and stop.

## Sort memory

After the candidates, sort this project's memory. Run `bin/gier retro sort`: a
model judges every note in this project's memory (lessons, decisions and every
topic concept, never the rules or the archive), in batches of
at most 50 notes (notes left without a verdict get one second pass, in batches of at most 25), and writes
`.gier/retro/<date>-sort.md`, one line per note with a verdict (keep, move to
lessons, move to decisions, merge with another note of the same concept,
compress, or drop), a one-line
reason, and for each lesson whether it is general (true of any gier project) or
this project's own. Two notes that say one thing merge into one note whose
provenance names both. A note written more than 28 days ago (the model is told
which) may be compressed: the verdict carries the same note in fewer words, never
a fact less. A topic note never moves to lessons or decisions. A verdict that
failed a check (a missing id, a move to lessons that is over 200 characters or
names a story, a compress of a note not that old or with text no shorter) is
marked struck with its
reason: say so, and never propose it. A note listed under the no verdict heading
got no verdict from the model, even after the second pass: it is not proposed. The command says how many
notes were judged and how many got none; relay both counts. If the command fails, say why in one line
and skip this section.

Read the file and propose each verdict other than keep one at a time, never as a
list: the note's text, the verdict, the reason. Keep verdicts are not proposed.
The model only proposes; nothing in `knowledge/` changes without the human
accepting that one verdict. Ask in the same shape as above, the recommended
option first:

**Deciding:** whether this note moves as proposed.

1. **Accept** the verdict. <When the reason holds: I recommend this because <reason>>
2. **Change** it. The human names another verdict (keep, lessons, decisions, drop); edit that line's verdict column in the sort file.
3. **Drop** it. The note stays where it is.

Accept, change, or drop?

Every merge and every compress is one of these verdicts: it is shown with the
note's text, a merge's partner text and the new text, and is applied only when the
human accepts that one verdict. Consolidation runs here, between sessions, never
inside a story.

When every verdict has been proposed, apply the accepted ones together with
`bin/gier retro apply .gier/retro/<date>-sort.md <note-id>...`, naming exactly
the accepted notes. An accepted move, merge or compress is written through
`know add --replaces` (the old notes are superseded, not deleted, the new one
has the type of its home, and its provenance names every note it came from); an accepted drop is a supersede with no
replacement; a lesson that lands in lessons gets a `urn:gier:scope` statement,
general or project. They land as one commit whose message gives the lessons
file's size in bytes before and after, against the 8 KB budget. Relay the
command's last line and say how many verdicts were accepted, changed, or
dropped.
