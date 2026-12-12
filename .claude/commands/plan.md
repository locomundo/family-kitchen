---
description: The planning game: from a goal, existing notes or a beads database to epics and admitted stories, in conversation.
argument-hint: <a sentence, or a path to notes/spec/TODO> (optional)
---

Run this before anything else in the session.

!`bin/gier status --porcelain || true`

!`ls epics specs 2>/dev/null || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Gather

The argument is: $ARGUMENTS

If the argument is a path, read that file. If it is a directory, or no
argument was given, look for work descriptions instead: README, `TODO*`,
`docs/**/*.md`, `NOTES*`. If a `.beads` directory exists, also run `bd list`
and read what comes back; if it does not exist, say plainly that beads is not
available here. Do not read code — the planning game works from stated
intent, not from implementation.

## An existing epic

When the argument is the id of an existing epic (`epics/<id>.yaml` exists) or a fragment of an existing epic's title (a case-insensitive substring of the `title:` lines of `epics/*.yaml`), this is the existing-epic path. Several matches are listed by title and the human is asked which one, in the **Deciding:** shape. Skip proposing epics here: do not run Summarise or Propose epics, and create no epic bead and no epic file.

Read the epic's `outcome`, `constraints` and `out_of_scope` and its stories, done and open, with their specs (`bin/gier status`, `bd list`). Propose new stories against the outcome, split as in Split into stories below, with the same admission rule: each has one anchoring check and a priority, and none repeats a story that is done. Also propose a spec for each open story that has none; it has a bead already, so it is not filed again.

Write nothing until the human agrees. Then land them as in Write nothing until agreed below, with `<epic-id>` the epic's id and without its epic bullets.

## Summarise

Summarise back, in under ten lines, what already exists, in the method's own
words: the outcomes you can see, the constraints already stated, the parts
that read like stories, and the parts that are still just notes. Then ask one
question at a time — never a list of questions — to close the gaps. Each is a
decision block that poses the gap itself. The session fills the options with its candidate answers to the gap and recommends one. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first.

**Deciding:** <the gap, as a question about the work>

1. **<Candidate answer>** <what it means for the plan>. <When ...: I recommend this because <reason>>
2. **<Candidate answer>** <what it means for the plan>
3. **<Candidate answer>** <what it means for the plan>

<The gap, asked as a question>?

For each candidate story, first look for evidence in the repository that it
is already true — rendered manifests, configuration, existing tests, docs —
before proposing it as new work; when only the live system can settle it, ask
the human one question in this shape. The session fills the options and recommends one.

**Deciding:** whether <thing> already works today.

1. **Works today** the live system already does it. <When the evidence points that way: I recommend this because <reason>>
2. **Does not work** it is new work
3. **Unsure** the human cannot tell without trying it

Does <thing> already work today?

A story that is
already true becomes a guard-and-document story instead — a test that pins
it plus the docs — or is dropped, and the summary says which (the first
story in the field was already built, and the red bar only found that out
after the plan).

## Propose epics

Propose one epic per demonstrable outcome. Fill each against
`templates/epic.yaml`'s fields: title, outcome, intent, constraints, out_of_scope,
demo. An epic is not a feature list — it is the one thing you can show
working when it is done. Ask for agreement on the epics before doing
anything else, in this shape. The session fills the options with the concrete epics and recommends one.

**Deciding:** whether the proposed epics are agreed.

1. **Agree** the epics stand as proposed. <When each is one demonstrable outcome: I recommend this because <reason>>
2. **Change** an epic's wording or scope. The human says which.
3. **Drop** an epic. Nothing is created for it.

Are the proposed epics agreed?

Give each epic a priority, 0 (highest) to 4 (lowest), with a one-line
reason beside it in the proposal, keeping a number someone already chose.
Silence is consent: the proposed priority stands unless the human objects,
and no separate question is asked about it.

## Split into stories

For each agreed epic, split it into stories until every story has a writable
acceptance test. That is the split criterion, and it is also the admission
rule: a story without a writable acceptance test is not ready for the
backlog — it stays a note on the epic instead. When the human's story is too
big or too vague to write a test for, say so in one sentence and split it
again.

Make that split criterion visible: for each proposed story, propose
one observable criterion, proving the story is testable, phrased as an
observable statement ("... when ..."). Ask the human to accept, change, or drop it. The session fills the options with the concrete choice and recommends one.

**Deciding:** whether this criterion proves the story is testable.

1. **Accept** it as worded. <When it is observable without a live system: I recommend this because <reason>>
2. **Change** the wording. The human gives the revision.
3. **Drop** it. The story is split further or stays a note.

Accept, change, or drop?

Give each proposed story a priority the same way, 0 to 4 with its one-line
reason; it stands unless the human objects.

For an accepted criterion, ask how it would be observed without a live
environment (rendered manifests, a plan, a dry run, a unit of the script for
an infra project). A story for which no such criterion is found is split
further, or stays a note on the epic instead.

A note that isn't ready to become a story yet does not go in the epic file's
fields — `templates/epic.yaml` has no `notes:` field. Instead, either add it
as a commented line under the epic's `out_of_scope:`, or record it on the
epic bead itself with `bd update <epic-id> --notes "<note>"`.

## Write nothing until agreed

Write nothing until the human agrees to the whole plan — every epic and
every story split. Once agreed:

First run `cd <project> && bin/gier plan-sync pull`. `<project>` is the
project's checkout, the folder the session started in (when a shell is inside
a worktree under `.gier/worktrees/`, the folder above its `.gier`); every
command below runs as `cd <folder> && ...`, never relying on an earlier step's
`cd`.

- For each epic: give it one title, a short name of a few words, and use that same
  one title twice: here as the epic bead's title and below as the epic file's `title:`,
  so `bin/gier check` finds them equal. Create the epic bead with the priority proposed
  for it and the label that records it as chosen (`bd create "<title>" -t epic --priority <0-4> --labels priority-chosen`).
- For each story: file it with `bin/gier new-story <epic-id> "<title>" --priority <0-4>`,
  passing the priority proposed for it,
  asking for a short title of at most 60 characters (the full story sentence
  goes in the spec and the bead's description; longer titles are refused)
  (it pulls and pushes the plan itself and prints the new id last), and
  wire any real ordering with `bd dep add`.
- Once the last epic bead exists, run `cd <project> && bin/gier plan-sync push`. A `warn` line is
  relayed (for pull or push) and the command goes on.
- Make the planning worktree: `cd <project> && git fetch origin`, then `cd <project> && bin/gier branch --plan <epic-id>`,
  `<epic-id>` being the first epic's id (one planning session makes one worktree and one request: when
  several epics were agreed, every one of them and its stories go in it, and the first names it). It
  finds or makes `.gier/worktrees/plan-<epic-id>` on `plan/<epic-id>`, cut from the default branch,
  switches nothing in the project and prints its path as the last line: call it `<plan>`. Everything
  this plan writes is written in `<plan>`, never in the project's checkout. It
  holds planning files only, and it is not rendered.
- For each epic: write `epics/<id>.yaml` in `<plan>` (id = the epic bead's id) with the fields
  agreed above, and `title:` set to the one title the epic was created with, the same text
  written in double quotes (`title: "<title>"`) so a title holding `: ` stays one value.
- For each story: draft `specs/<story-id>.yaml` in `<plan>` from `templates/spec.yaml`
  with `id` (the story's beads id), `epic` (the epic's id), `story`, `intent`,
  `in_scope`, `out_of_scope`, `constraints`, and `expected_diff_size` filled
  in from the conversation. Under `acceptance_criteria:`, write the single
  criterion agreed for that story in the split above, starting with its id `C1: `, with its trailing
  `# observed by: ...` comment; `/story` completes the rest of the list.
  Leave `test_ref:` empty — a spec is not ready to dispatch until it is
  filled in.
- If an existing test already serves one of these stories, add a
  `# spec: <story-id>` line to it, but only once the human confirms which
  story it serves.

Then land them, whatever `merge=` says. Commit the epic and spec files and the
decisions below in `<plan>`: `cd <plan> && git add epics specs knowledge` and
`cd <plan> && git commit -m "<epic-id>: plan"` with subject `<epic-id>: plan`
(planning commits never count as merged — only `/work`'s own implementation
commit does). Read `merge=` from `.gier/config`; a missing key means `merge=local`.

Under `merge=mr`: push `plan/<epic-id>` (`cd <plan> && git push -u origin plan/<epic-id>`) and open
one planning request for it, the same way `/close` opens its requests, with a description that says what it
carries (the epics and the stories' specs it adds, and the decisions): `glab mr create
--source-branch plan/<epic-id> --target-branch <default> --title "<epic-id>: plan"
--description "<what it carries>" --yes`, or `gh pr create` with the same fields on github.com.
Write the request's address into the marker, `cd <project> && printf '%s\n' "<address>" >
.gier/mr/plan-<epic-id>`: while it exists, `bin/gier branch <id> --worktree` refuses a story of
the epic, and `bin/gier status` reports a spec found only on `plan/<epic-id>` as
`spec-in-planning`, which `/work` and `/goal` skip. When the marker already exists and
`bin/gier branch --plan <epic-id>` found the branch with its request still open, the push adds to
that request and no second one is opened. The human merges the request, and `/story` on one of
its stories waits until then. Once the commit is pushed, remove the worktree:
`cd <project> && bin/gier branch --plan <epic-id> --back`.

Under `merge=local`: fast-forward the default branch from `plan/<epic-id>`: 
`cd <project> && git merge --ff-only plan/<epic-id>` (the project's checkout must be on the default branch, which it is: nothing here
switched it). If it refuses, stop and report. Then remove the worktree, `cd <project> && bin/gier branch --plan <epic-id> --back`, and delete the branch, `cd <project> && git branch -d plan/<epic-id>`.

A knowledge or notes-list line that belongs to no story is committed the same way in its own planning
worktree, `bin/gier branch --plan notes` (branch `plan/notes`), and lands through its own planning
request, or a fast-forward under `merge=local`: one request is open at a time, a later line adds to it
while it is open, and once it merged `bin/gier branch --plan notes` cuts the branch fresh.

## Record each decision as it is made

Every time the human answers a decision block above (a gap closed, the epics
agreed, a criterion accepted), write it into memory at once, inside that
answer, with no new question to the human, and mark it as the human's. With
`<ns>` from `bin/gier know namespace`, a short slug `<slug>`, and today's date,
run `bin/gier know add --in <ns>:decisions --from <epic-id> urn:<ns>:<slug>
<relation> <object>` for `urn:<ns>:says` (what was decided), `urn:<ns>:because`
(the human's reason, or the recommendation the human accepted),
`urn:<ns>:decided-on` (the date) and `urn:<ns>:decided-by` with the value
`human` (a choice the session made on its own is `session`). Write them once the
epic bead exists, so `--from` is always the epic's real id; a decision made
before that waits, and is recorded right after the epic is created and the planning worktree is made. Run them in the planning worktree, `cd <plan> &&
bin/gier know add ...`, so the decisions are written there. They go in the plan's commit
(`<epic-id>: plan`): `knowledge/<ns>/decisions.nq` and
`knowledge/<ns>/decisions.prov.nq` are staged with the epic and spec files, and land with
them through the planning request (or the fast-forward under `merge=local`).

## Close

Lead with the first story by title. Say that `/story <id>` will propose the
remaining acceptance criteria in one numbered list (every candidate at once,
with its observation note) for the human to accept all, change or drop by
number, or add one, then check the spec, and that `/test` will then show the red bar.
Never say the acceptance criteria are empty — the spec already has its
anchor. Say the id once, alongside the story's title, since the human must
type it there. `/status` shows where things stand from here.

End by running `bin/gier closing plan --epics "<how many>" --stories
"<how many>" --first "<story title>" --done "the plan is set,
leading with <story title>" --next "/story for the <story title> story
(<id>), to propose acceptance criteria" --who you` (and `--blocked "<why>"`
when this command stopped early), with the wording above, and relay its
output verbatim as the last thing you say. Nothing follows it.
