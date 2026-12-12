---
description: One story from idea to admitted: draft the spec, the human authors the acceptance criteria, check it.
argument-hint: <story id, or a sentence>
---

Run this before anything else in the session.

!`bin/gier status --porcelain || true`

!`ls specs epics 2>/dev/null || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Working folders

A story's worktree lives from `/story` to `/close`: `/story` makes
`.gier/worktrees/<id>` on `story/<id>`, writes the spec and its decisions
there, and `/test` and `/work` continue in it. The project's checkout stays on
the default branch and never holds a story's uncommitted files: nothing of
this command is written into it.

Every command below names its working folder and runs as `cd <folder> &&
...`, never relying on an earlier step's `cd` (Claude Code keeps a shell's
folder between calls and OpenCode does not). `<project>` is the project's
checkout, the folder the session started in; when a shell is inside a story's
worktree (its path holds `/.gier/worktrees/`), the project's checkout is the
folder above that `.gier`. `<worktree>` is the story's worktree, the absolute
path `bin/gier branch <id> --worktree` prints. Each command begins in the
project's checkout, `cd <project> && ...`, and a step that works in the
worktree says `cd <worktree> && ...`; a second `/story` in the same session,
after the first one's worktree exists, starts from the project's checkout as
well.

## Resolve the story

The argument is: $ARGUMENTS

When the argument is not a story id, first try it as a fragment of a title: match it case-insensitively, as a substring, against the titles (`bin/gier name <id>` prints one) of the admitted stories of active epics: one match resumes that story, several are listed by title and the human is asked which one is meant, in the **Deciding:** shape, and none is said so before the argument is read as the sentence of a new story.

Once the id is known (for a sentence, once `bin/gier new-story` below printed
it), run `cd <project> && bin/gier ready <id>` before drafting or touching the
spec. If it exits non-zero, stop and show its message. Then run
`cd <project> && bin/gier branch <id> --worktree` and take the path it prints
as `<worktree>`: it finds the story's worktree or makes it, from the
default branch, and it needs no spec yet. Draft the spec and record the
decisions below in `<worktree>`, never in the project's checkout. When that
command refuses in one line naming a planning request that is still open (the
story's spec is only on `plan/<epic-id>`), stop and relay the line: the story
waits until the human merges that request. An abandoned
`/story` leaves the worktree and the claim in place: `/story <id>` resumes in
the same worktree, and `/close <id> because <reason>` drops it.

- If it is an id that already has a spec (`specs/<id>.yaml` exists in the
  worktree, or on `story/<id>`, or in the project), work on that spec.
- If it is an id beads knows about but with no spec yet (state
  story-no-spec), draft one for it.
- If it is a sentence, this is a new story. When `.gier/config` has an
  `upkeep=<epic-id>` line, the project's upkeep epic, and the human says the
  story is small or the project has no other open, undeferred epic (read
  `epics/*.yaml` and ask beads), file the story under the upkeep epic without
  the epic question. Say so in the "Took the recommendation" line below, with
  the upkeep epic as the option: the human reverses it as any such decision, by
  naming another epic. Remember the decision and option for the closing's
  `--took`, and go on to the priority below. Otherwise ask which epic it
  belongs to; never take the epic from words in the sentence, and for several stories on an existing epic point to `/plan <epic id or title>`. Read the epics from `epics/*.yaml`. If there are no epics, say to run
  `/plan` first, and stop. Otherwise ask in this shape, the options being
  the epics by outcome (the two to four best fits; say so if more exist).
  Before asking, run `cd <project> && bin/gier recommend epic`. On exit 0, and only when the
  session names one epic as fitting best (when no epic fits, or two fit
  equally, it asks), take that epic without asking, say in one line:
  "Took the recommendation: <decision> — <option>. Say so to reverse it."
  Remember the decision and option for the closing's `--took`, and go on to the
  priority below. On any other exit, ask:

  **Deciding:** which epic this story belongs to.

  1. **<Epic outcome>** <one line on why it fits>. <When it fits best: I recommend this because <reason>>
  2. **<Epic outcome>** <one line on why it fits>

  Which epic does this story belong to?

  Once the human names the epic, propose the story's priority, 0 (highest)
  to 4 (lowest), in one line with its reason; it stands unless the human
  objects, and no separate question is asked about it. Then
  file the story with `cd <project> && bin/gier new-story <epic-id> "<title>" --priority <0-4>`, where the
  title is a short title of at most 60 characters (the full story sentence
  stays in the spec and the bead's description), and use
  the id it prints last from here on. It pulls and pushes the plan itself
  (through `bin/gier plan-sync`; a `warn` line is relayed and it goes on), and when the epic is closed it
  reopens it and says so: relay that line to the human.

Before drafting, run `cd <worktree> && bin/gier brief <id> session` and read the file it prints unchanged: with no spec yet it is picked from the bead's title and description and its epic, so the draft starts from what the project already knows.

## Draft the spec

Draft `specs/<id>.yaml` in `<worktree>` from `templates/spec.yaml`. Fill in:

- `id`: the story's own id.
- `epic`: the parent epic's id.
- `story`: one sentence, the outcome and its value — not a task list.
- `intent`: why this story exists.
- `in_scope`: what this story actually builds, including one line naming where
  the story's documentation will move: the repo and the path. The path must be
  one a documentation check counts: `README.md`, `docs/**`, or a `docs=<glob>`
  (on the repo's `repo=` line in `.gier/config`, or in the repo's own
  `.gier/config`) that matches it. When the place the documentation belongs is
  not counted (a chart README, a client repo's recipe README), say so in the
  draft and propose adding `docs=<glob>` to that repo's `repo=` line, or a
  counted place, rather than writing `docs: none`.
- `out_of_scope`: inherit and narrow from the epic file's `out_of_scope`; say
  what was inherited.
- `constraints`: inherit from the epic file's `constraints`; add only what is
  particular to this story.
- `expects:` (optional): the consequences the story is expected to have, one line
  each, written now so that memory later learns only where the prediction was
  wrong: `bin/gier submit` lists an `expects:` line the review verdict contradicts
  (the review writes `Held: <the line>` or `Contradicted: <the line>` for each line in its verdict) as a mismatch, and
  `/close` prints each line beside what happened (`bin/gier expects <id>`). Leave
  it out when nothing is expected beyond the acceptance criteria.
- `keys:` (optional): for a story that touches a client repo, ask whether it adds,
  renames or removes a secret or config key (an ExternalSecret key, a mounted file such
  as `/etc/secrets/<name>`, an app env var). When it does, fill `keys:` with a list of
  each key as the app reads it, and propose a live criterion per env, observed by
  `live: <path>`, that reads the app's logs from the rollout on and fails on read errors
  for the key's path, not only on restarts or readiness. The criterion names every key and
  says logs; `bin/check-spec` refuses the spec until each key is named in such a criterion.
  Leave `keys:` out when no key changes.
- `targets:` and `trend:` (optional, gier repo): `targets:` lists tree-read measures
  of `bin/gier know health` (`gone-about-links`, `picked-size`, `picking-score`) the
  story must not make worse; `bin/gier submit` stops for the human when one gets
  worse. `trend:` lists lines `<log-read measure>, better <lower|higher>, judged
  over the next 10 merged stories against <bar>` that are reported once ten more
  stories have merged and never stop anything; the bars are `not higher`, `not
  lower`, `a fall of at least N%`, `a rise of at least N%`, `equal to N` and `at
  most N times the mean of the window before`. `bin/check-spec` refuses any other
  name or bar.
- `expected_diff_size`: small, medium, or large, with a line estimate. Start it with
  `small` only for a change under 150 lines in at most one repo: that marks the
  story small (the human saying so is enough to try it), and `bin/check-spec`
  refuses `small` with two repos.

Keep the draft as first written: before the brief below, any second look, any finding and before it is shown, commit it with this one command, on a line of its own:

`cd <worktree> && test -e specs/<id>.draft || { cp specs/<id>.yaml specs/<id>.draft && git add specs/<id>.draft && git commit -q -m '<id>: spec, first draft' -- specs/<id>.draft; }`

It commits `specs/<id>.draft` alone, byte for byte as written, and nothing else in the worktree; a resumed `/story` finds the file and commits nothing. Skip the step when the spec existed before this `/story` wrote it (`/plan` wrote it, or an admitted story's checks are revised): a draft is only what `/story` first wrote. `git diff` between the draft and the spec later shows what the second look and the human changed.

Run `cd <worktree> && bin/gier brief <id> session` and read the file it prints unchanged, never trimmed, right after writing the draft and before you show it, so the draft does not break a lesson you could not see. Run it again each time rather than reusing an earlier file, and use only the current story's brief. Then add the notes you used from it, one name per line (or the word `none`), to `.gier/evidence/briefs/<id>-session-used`.

Record each gap the human or a second look finds in the draft, as you meet it (the spec file need not exist yet: beads holding the story is enough), after looking at the lessons (`cd <worktree> && bin/gier know show $(bin/gier know namespace):lessons`) and without asking the human whether memory held it: `cd <worktree> && bin/gier finding add <id> --from human|second-look --known yes|no|not-a-trap --what "<one line>" --mistake <name> --criterion <id|none>`, with `--mistake` a name of `mistakes.md` (`other` when none fits; the list is the human's to extend) and `--criterion` an id of the spec or `none` (`none` while the spec is not written or carries no ids; the command refuses an id the spec does not hold), adding `--note <name>` when memory held it (`yes`; the note must have been written before this story began) and `--kind trap|missed-intent|trade-off|other` when it did not (`no`; the refusal without one is part of the command): a `trap` is a mistake any story could make again, a `missed-intent` a purpose or want that was not in memory, a `trade-off` a choice between two designs memory could not settle, `other` none of these. For a story that fixes a pipeline failure or a bug found after merge, record that failure or bug under the new story's own id with `--from pipeline` or `--from bug`.

Leave `acceptance_criteria:` and `test_ref:` empty for now. Show the draft,
then ask for corrections one question at a time — never a list of
questions. These stay open prose: a correction has no fixed options.

## Record each decision as it is made

Every time the human answers a decision block with a choice on a gap or gives
a correction to the draft, write it into memory at once, inside that answer, with no new
question to the human. It is the human's decision, so mark it so. With `<ns>`
from `bin/gier know namespace`, a short slug `<slug>` naming the decision, and
today's date, run these in the worktree, so the decision is written there and
not in the project's checkout, and the same `--from <id>` (the story's id) for
each:

    cd <worktree> && bin/gier know add --in <ns>:decisions --from <id> urn:<ns>:<slug> urn:<ns>:says "<what was decided>"
    cd <worktree> && bin/gier know add --in <ns>:decisions --from <id> urn:<ns>:<slug> urn:<ns>:because "<the human's reason, or the recommendation the human accepted>"
    cd <worktree> && bin/gier know add --in <ns>:decisions --from <id> urn:<ns>:<slug> urn:<ns>:decided-on "<YYYY-MM-DD>"
    cd <worktree> && bin/gier know add --in <ns>:decisions --from <id> urn:<ns>:<slug> urn:<ns>:decided-by "human"

`--from <id>` links the decision to its story, and the story's spec links it to
its epic, so a later story in the same epic, or one that names this story, finds
it with `know for-story`. The value of `decided-by` is `human` for the human's
own decision; a choice the session made on its own is `session`, never
`human`. A correction of an earlier decision is written with `--replaces`, as
the knowledge step of `/work` does. Write only what the human decided; a
decision the human left to the recommendation is written with the
recommendation accepted as the `because`. The checks the human accepts and the
epic the story is filed under are not written: the spec holds the checks and
the epic, and its request holds the human's acceptance, so a statement would
only repeat them in the brief.

## Acceptance criteria

The human authors the acceptance criteria: nothing goes into the spec that
the human did not accept in wording the human accepted. This helped step
also runs on an admitted story when the human asks, to revise its criteria.

Run `cd <worktree> && bin/gier brief <id> session` and read the file it prints unchanged, never trimmed, before proposing checks, as the spec may have changed since the draft. Run it again each time rather than reusing an earlier file, and use only the current story's brief. Then add the notes you used from it, one name per line (or the word `none`), to `.gier/evidence/briefs/<id>-session-used`.

Read the story, the epic's `outcome`/`constraints`/`out_of_scope`, and this
spec's `in_scope`. Run `cd <worktree> && bin/gier earlier-checks <id>` and read every line: they
are the accepted checks of earlier stories on the same behaviour. Then read the
real system each candidate describes: the code a check names, a command's real
output, the file it writes, the real case a bug came from, an external API's
real answers. Propose every candidate criterion in one numbered list
(at most eight; at most three when the spec's `expected_diff_size` starts with
`small`, so a one-line fix costs a short loop), all at once. Each candidate is phrased
as an observable statement ("... when ...") and carries its proposed
observation note ("observed by: ..."), then `earlier: <spec-id> C<n>
agrees|contradicts` (C<n> is the earlier criterion's id) or `earlier: none`, and `read: <what was read or run>`; a
candidate that can only be observed
in a live environment is marked as a post-deploy check by hand.

Read `pending.md` at the coordination repo's root when it exists. For every row whose repo the spec names in `repos:`, show the row to the human before proposing checks, and propose one candidate that covers it: what the row says changes, observed in the env the row names, and naming both that env and the row's story id, so that `bin/check-spec` accepts the spec. A spec is not held to a row of its own story, nor to any row once its story is closed in beads.

A candidate that reads a release is phrased against the story's branch (a
version file, a chart's version), never against a tag on a repo's origin that
only the reviewed merge creates: that tag exists only after the review, so a
check reading it would have the release tagged and merged before its review.

When a
candidate contradicts an earlier check, put it to the human first, before the
list, as a Deciding question: the earlier check stands, or this story replaces
it and its test is flipped as the spec's `in_scope` says. Then give
the session's recommendation, then one decision block. The human's answer is
to accept all, to change or drop some by number, or to add one. The session
fills the options with the concrete choice and recommends one. The recommended option goes first; when the
session recommends a different option than the template's first, it
reorders so the recommended one is first.

**Deciding:** which of these checks go into the spec.

1. **Accept all** the list as worded. <When every wording is observable and every in_scope item is covered: I recommend this because <reason>>
2. **Change or drop some** by number, with the change. The human gives the revision.
3. **Add one** one more check is needed. The human gives it.

Which of these checks go into the spec?

Accepting all completes the list. A change or a drop is written as the human
worded it and, when nothing is to be added, completes the list in that same
answer. Only an addition (or a human who asks for another look) shows the
revised list once more with the same decision block.

For every accepted criterion, the observation note says how it would be
observed without a live environment (rendered manifests, a plan, a dry run,
a unit of the script for an infra project). Record it in the spec as a
trailing comment `# observed by: ...; earlier: ...; read: ...`. A criterion
nobody can observe is not accepted. A check a test can read (a file, a count,
an output) is observed by the story's own test, and its note says so; `the
review` is only for what no test reads. A spec whose every check is left to the
review or to a deploy is refused by `bin/check-spec`, which names them: give a
check a test can read a note naming the story's test.

If a criterion can only be observed in a live environment (a cluster,
production, the network), record it as `# observed by: post-deploy check by
hand (or the smoke job); part of done, not part of the acceptance test`.
Never propose an environment variable gate or a conditional assertion as a
substitute: a gated assertion is a skip under another name, and the suite
must never contain one.

Write each accepted criterion with its id at the start of its string, `C1: ...`,
`C2: ...`, numbered from 1 in the order accepted: the id stays with the criterion for
the life of the spec and is never given to another. A criterion taken out of a spec
that was already committed, or reworded away, stays as one line
`C<n>: dropped <date> (<reason>)` with the reason the human gave; the commit is refused
without it. Never renumber, and never give a dropped id to a new criterion: a new one
takes the next number after the highest the spec holds, dropped ones included. When
`bin/check-spec` refuses a criterion for a missing, repeated or reused id, it names the
id to write; write that one and choose none yourself. A spec whose story was filed
before 2026-12-06 may stay without ids, but a spec that gives some criteria an id gives
every criterion one.

Invite the human's own criteria alongside the list and write those
verbatim.

Never propose more than eight candidates. Never add a criterion the human
did not accept; never soften one once accepted.

## Check

Run `cd <worktree> && bin/check-spec specs/<id>.yaml` and `cd <worktree> &&
bin/gier earlier-checks <id> --check` and translate their output:

- Each `refuse:` line becomes one plain sentence, plus what to change to fix
  it. `no criterion is left to the story's test` names the checks the review or
  a deploy observes: ask which of them a test can read, and give it a note
  naming the story's test.
- Each line of `earlier-checks --check` names an accepted check with no
  `earlier:` or no `read:` note; the check is not admitted until it has both.
- `warn: ... test_ref empty` means the story is drafted but not yet
  admitted: it still needs its acceptance test, which `/test` derives and
  shows as the red bar.

## Close

The story is admitted once `bin/check-spec` passes with only the `test_ref`
warning and `bin/gier earlier-checks <id> --check` passes.

Under `merge=mr` and `merge=local` alike, commit the spec with this story's
decisions on `story/<id>`, in the worktree: run `cd <worktree> && bin/gier know
stage-decisions <id>`, which stages `knowledge/<ns>/decisions.nq` and
`knowledge/<ns>/decisions.prov.nq`, add the spec (and the epic file when `/plan`
left a new or changed `epics/<epic-id>.yaml`) with a plain `git add`, never a
plain `git add` of the decisions files, and commit with `cd <worktree> && git commit` as
`<id>: spec` (planning commits never count as merged, only `/work`'s own
implementation commit does): the subject line, and at most one sentence of why
in the body, nothing else, unless a `voice: <reason>` line overrules it. The
spec reaches the default branch only inside the story's own request, and
nothing is written into the project's checkout.

Say so, and say the next step is `/test <id>` for the story, which
continues in the same worktree and shows the red bar — say the id once, alongside the story's title, since the
human must type it there.

End by running `cd <project> && bin/gier closing story --title "<story title>" --checks
"<how many checks were accepted>" --admitted "<admitted, or refused, and
why>"
--done "the spec is admitted" --next "/test for the <story title> story
(<id>), to show the red bar" --who you` (and `--blocked "<why>"` when this
command stopped early), with the wording above, adding `--took "<decision> — <option>"` once for each question taken without asking,
and `--asked epic` when the epic question was put to the human (an unattended run passes none), and relay its output
verbatim as the last thing you say. Nothing follows it.
