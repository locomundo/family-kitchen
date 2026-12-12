---
description: One story from red bar to merge: implementation, refactor, independent review, then a merge request for the human (or a fast-forward into main when there is no remote), then the log.
argument-hint: <story id>
---

Run this before anything else in the session.

!`bin/gier rules || true`

!`bin/gier status --porcelain || true`

!`cat .gier/config 2>/dev/null || true`

!`git status --short || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Working folders

A story's worktree lives from `/story` to `/close`: `/story` made
`.gier/worktrees/<id>` on `story/<id>`, `/test` and `/work` continue in it, and
it is removed only once the story has merged. The project's checkout stays on
the default branch and never holds a story's uncommitted files.

Every command below names its working folder and runs as `cd <folder> &&
...`, never relying on an earlier step's `cd` (Claude Code keeps a shell's
folder between calls and OpenCode does not). `<project>` is the project's
checkout, the folder the session started in; when a shell is inside a story's
worktree (its path holds `/.gier/worktrees/`), the project's checkout is the
folder above that `.gier`. `<worktree>` is the story's worktree, the absolute
path `bin/gier branch <id> --worktree` prints (the Branch step below). Each
command begins in the project's checkout, `cd <project> && ...`, until the
worktree is known; from the Branch step on, the story's own steps say `cd
<worktree> && ...`, and the steps that move the default branch or read the
project say `cd <project> && ...`. A second story run in the same session
starts from the project's checkout as well.

## Resolve the story

The argument is: $ARGUMENTS. It is a story id or a fragment of a story's title: a fragment is matched case-insensitively, as a substring, against the titles (`bin/gier name <id>` prints one; `bin/gier status` lists them) of the admitted stories of active epics. One match is the story; several are listed by title and the human is asked which one is meant, in the **Deciding:** shape; none is said so, and the command stops. Take the story id of the story it names — call it `<id>`
from here on; do not pass anything else on to `bin/gier`.

Run `cd <project> && bin/gier ready <id>`. If it exits non-zero, stop and show its
message — do not branch or switch on top of uncommitted work or someone
else's branch.

## Preconditions

The story is `<id>`.

Read its state from `cd <project> && bin/gier status --porcelain`. The story must be
admitted: state `spec-no-test`, `test-not-red`, or any later state
(`red-not-green`, `green-refactor-pending`, `awaiting-review`,
`merged-log-missing`, `done`).

If the state is `spec-no-criteria` or `story-no-spec`, the story is not yet
admitted. Say so, send it to `/story`, and stop.

If the state is `spec-in-planning`, the story's spec is only on `plan/<epic-id>`
and its planning request is still open: skip it, say the request must merge
first (the request's address is in `.gier/mr/plan-<epic-id>`), and stop. Run from
`/goal`, `/work` is never handed one.

If `bin/gier status --porcelain` reports the story as `waiting` (its bead
records a wait for an answer from outside the session), the answer has come:
run `cd <project> && bin/gier wait <id> --clear`, say in one line whose answer it resumes
after (the who the command prints), then resume by the story's state
read again from `cd <project> && bin/gier status --porcelain`, which no longer says `waiting`.
Run from `/goal`, `/work` is never handed a waiting story and never clears a wait.

The story is already claimed in beads: `cd <project> && bin/gier ready <id>`, run above,
claims it, and refuses a story someone else holds. Do not claim it again. Write
the start timestamp, before any branch work, with `cd <project> && bin/gier started <id>`: it
keeps an existing `.gier/claimed/<id>` as it is, and writes a missing one from
beads' `started_at` of an in_progress story, else the story branch's first
commit time, else now.

Run `cd <project> && bin/gier protected <id>`. If it exits 1 or 3, stop and show its
output — the default branch is not confirmed protected on the remote (this
project's, or that of a repo `<id>`'s spec touches), so the story does not
start.

If `git remote get-url origin` fails, there is no remote — skip the
fetch and treat the project as `merge=local` for this run. Otherwise run
`git fetch origin` and compare `git rev-list --count <default>..origin/<default>`:
a non-zero count means the local default branch is behind origin — stop
and say so, telling the human to fast-forward the local default branch
before this story starts. Skip this stop when the state read above is
`mr-open`: `/work` only declines or stops there, and `/close` catches the
default branch up with origin — the fetch just run feeds the `merged` check.

`bin/gier ready <id>`'s own behind-origin check only sees the last
fetch, and nothing before this fetches the repos `<id>`'s spec touches —
so also run `git fetch origin` inside each repo `cd <project> && bin/gier touched <id>`
prints (a path relative to this project's root; skip a repo whose own
`git remote get-url origin` fails, the same as above), then run
`cd <project> && bin/gier ready <id>` again so its behind check sees fresh state. If it
now exits non-zero, stop and show its message.

Read `merge=` from `.gier/config`; a missing key means `merge=local`.

Read `suite=` from `.gier/config`; a missing key means `suite=local`. It decides what "run the suite" means at every commit point below (Green, Refactor, Merge).

Under `suite=local` the whole suite runs at each commit point: `./test`, as written below, unchanged.

Under `suite=pipeline` each commit point runs `./test --story <id>` instead of the whole suite: it runs `bin/gier story-tests <id>` itself and refuses, with exit 2, when that fails or selects no test (that is not a red bar). The run covers the story's own test and the test files it changed. Read the summary line the same way. Tell the review the run was selected (`.gier/last-test` carries a `selected:` line) and that the full suite runs in the merge request's pipeline; the review runs the same selected tests itself and does not accept `.gier/last-test`. In Merge, run the selected tests too, skipping `bin/gier last-test --fresh`. `bin/gier last-test --fresh` refuses a selected run, so the selected run repeats at each commit point; it is seconds. Add one line to the merge request description, after building it in Merge, saying the full suite runs in the merge request's pipeline.

## Branch

Resume where the story's own state says to, keyed off the state read above.
`bin/gier branch <id> --worktree` never `-c`s a branch that already exists — a fresh
`-c` on an existing branch is the tell that this table was skipped.

| state | branch command | continue at |
|---|---|---|
| `spec-no-test` / `test-not-red` | `cd <project> && bin/gier branch <id> --worktree` (finds the worktree `/story` made at `.gier/worktrees/<id>`, or makes it when the story has none yet, on story/<id> from the default branch; every repo `bin/gier touched <id>` prints gets the story's own worktree of it, `.gier/worktrees/<id>.repos/<name>`, on its story branch, and its own checkout is left alone) | Red bar |
| `red-not-green` | `cd <project> && bin/gier branch <id> --worktree` | Green |
| `green-refactor-pending` | `cd <project> && bin/gier branch <id> --worktree` | Refactor |
| `awaiting-review` | `cd <project> && bin/gier branch <id> --worktree` | Review |
| `merged-log-missing` | stay on the default branch, no switch | `cd <project> && bin/gier post-merge <id>` first, then Log |
| `mr-open` | `git fetch origin`, then follow the mr-open resume rule in Merge | stop: `/close` closes it once merged |
| `done` | none | say the story is done, and stop |

`cd <project> && bin/gier branch <id> --worktree` gives the story a checkout of
its own, or finds the one `/story` made, and switches nothing in the project:
it makes `.gier/worktrees/<id>` on `story/<id>` when there is none (or finds it
there from an earlier step), links the project's `.gier/mr`,
`.gier/claimed`, `.gier/activity` and `.gier/evidence` into it (`.gier/last-test`
and `.gier/test-cache` stay the worktree's own, so another session's test run
never overwrites the story's), builds `go/bin/gier-go` in it when the project is
gier's own checkout, and prints the worktree's absolute path as its last line.
The project's checkout stays on the default branch, so other sessions' work in
it never blocks the story; each repo `bin/gier touched <id>` prints is the same: the
story's worktree of it sits in `.gier/worktrees/<id>.repos/<name>` (named by the repo's
folder name, so `../web` from the `api` worktree is the story's `web`), no repo's own
checkout is switched or asked to be clean, and a change to a touched repo is made and
committed in that worktree. Read that printed path as `<worktree>` and run
everything the story does from here in it as `cd <worktree> && ...`, never in
the project's checkout: each brief for the developer and the review names it as
the folder to work in, the commit points (Green, Refactor and Merge, with the
suite run there) are made there, and `cd <worktree> && bin/gier submit <id>`
runs there. The worktree is never removed or made again by a step of this
command until the story has merged. Resuming at `merged-log-missing` needs no
worktree: stay in the project's checkout on the default branch.

Catch up before the first run. Under `merge=mr`, and in every state that has a worktree, right after the branch command and before any suite run (the first `./test` below), run `cd <worktree> && git status --porcelain` and then, when it prints nothing, `cd <worktree> && bin/gier catch-up <id>`. It fetches origin and, in this project and in every repo the story touches, merges origin's default branch into the story branch when that branch moved (a merge commit, never a rebase or a push), so a fix merged after `/test` does not make the first run fail on another story's test. On exit 0 say in one line what it did (`up to date`, or the repo it merged into). On exit 1 stop with catch-up's lines as they are (the repo and the conflicting files), the branch unchanged, and say so; do not go on to the run. When `git status --porcelain` prints anything (a resume with uncommitted changes), skip the catch-up and say so in one line ("Skipped catch-up: the worktree has uncommitted changes"); `bin/gier submit` runs its own catch-up before the request, so the branch is still brought up to date there. Under `merge=local` skip it: main moves only locally and there is nothing to compare with.

Resuming at `merged-log-missing`: run `cd <project> && bin/gier post-merge <id>` on the default
branch before Log. While it exits non-zero the default branch is still red:
stop as the Merge step does, with the story left `in_progress` and no log
written. Only when it passes, continue at Log.

## Red bar

If the state is `spec-no-test` or `test-not-red`, do exactly what `/test`
does for this story — follow `/test` for this story — and STOP with its
question: does the test fail for the right reason? Before asking, run
`cd <project> && bin/gier recommend right-reason`. On exit 0, and only when the test fails on
its assertions (a test that passes at once or does not run is still reported
and asked about), take "Right reason" without asking, say in one line:
"Took the recommendation: <decision> — <option>. Say so to reverse it."
Remember it for the closing's `--took`, and resume.

Otherwise resume only when the human says the failure is for the right reason.

When this session is invoked from `/goal` (the session knows because
`/goal` said so, running unattended), the question is answered without the
human: a red that fails on an assertion derived from a criterion counts as
plausible — note "red: unattended" in the measurements commit message and continue. A
test that passes immediately, or does not run at all, is a stop condition
even unattended: `bd update <id> --notes "<what stopped>"`, stop and report.
A build failure (go test's `[build failed]` or `[setup failed]`) is a test
that does not run at all, and so a stop; a story that only adds Go code shows
its stubbed test failing on its assertions.

## Green

Run `cd <worktree> && bin/gier brief <id> session` and read the file it prints unchanged, never trimmed, before the developer is dispatched. Run it again each time rather than reusing an earlier file, and use only the current story's brief. Then add the notes you used from it, one name per line (or the word `none`), to `.gier/evidence/briefs/<id>-session-used`.

Run `cd <worktree> && bin/gier brief <id> developer`. It writes the developer's whole brief
to a file (the spec, the test path, the size limit, and the output of
`bin/gier know for-story specs/<id>.yaml` as it is) and prints the file's
path as its last line. Dispatch the implementation role (the
`gier-implementer` agent) with that file's contents unchanged: add nothing,
trim nothing, and nothing else from `knowledge/` — the developer's brief
carries the statements that bear on the story automatically; the human is
never asked about concepts. Say the repo and that only `./test`
decides green in one sentence beside the file, not inside it. The agent
reports back; do not pass its report onward as evidence of green.

Every dispatch of the developer or the review carries its time limit, said beside the brief, not inside it, as "return within <n> minutes, saying where you stand": 60 minutes for the developer, 30 for the review. That covers this dispatch and its red retries, the tidy-up in Refactor, the fix pass and the re-review in Review, and the own-failure fix under Merge. When the role runs through `bin/gier dispatch`, the limit is its `--minutes <n>`, which kills the role's process group at the limit. Note the time a subagent is dispatched and compare it with the time it returns; a subagent's own account of its time is not read. A role that comes back past its limit, or that `bin/gier dispatch` stopped (exit 124), is a stop, never a fix round: `bd update <id> --notes '<role> ran past its <n>-minute limit'`, stop and report, naming the role.

Under `suite=local`, run `cd <worktree> && bin/gier last-test --fresh` first: an exit of 0 means the recorded
run is already green for this tree — skip the run below and use that
recorded summary line. Otherwise run, in `<worktree>` (as `cd <worktree> && ./test`):

```
./test
```

Under `suite=pipeline`, run `cd <worktree> && ./test --story <id>` in its place and make no `last-test --fresh` call, which refuses a selected run.

The runner writes `.gier/last-test` itself: read the summary line
(`N passed, M failed`), never the exit code, and commit only when it reads
`0 failed`, or when it is red and `cd <worktree> && bin/gier known-red <id>` exits 0 (every
failure a known red of a declared repo this story does not touch: show the lines it prints);
otherwise a red suite at any commit point stops with the FAIL lines shown and no commit.

If the suite is red, dispatch the `gier-implementer` again with the failure, and with its limit: return within 60 minutes, saying where you stand. Repeat
at most twice on red; a third red is a stop — leave the branch, `bd update
<id> --notes "<what stopped>"`, and report.

## Refactor

A separate pass, with the instruction "no behaviour change, tests stay
green", committed on its own commit, its dispatch carrying the developer's limit: return within 60 minutes, saying where you stand. Skip it when the implementation
changed fewer than 50 lines (`git diff --stat` on the implementation
commit), or when there is nothing to clean, and say so in one line. Under `suite=local`, run
`cd <worktree> && bin/gier last-test --fresh` first: an exit of 0 (a no-op tidy-up left
the tree exactly as the last green run recorded it) means skip the run
below. Otherwise run `cd <worktree> && ./test` (under `suite=pipeline`, `cd <worktree> && ./test --story <id>`, with no `last-test --fresh` call), read the
summary line (`N passed, M failed`; never the exit code), and commit
only when it reads `0 failed`, or when it is red and `cd <worktree> && bin/gier known-red <id>`
exits 0 (show the lines it prints); otherwise a red suite at any commit point stops with
the FAIL lines shown and no commit.

## Review

Run `cd <worktree> && bin/gier brief <id> review`. It writes the review's whole brief to
a file (the spec, the test path, the size limit, the output of
`bin/gier know for-story specs/<id>.yaml` as it is, and `bin/gier
story-diff <id>` and `.gier/last-test` as what to inspect) and prints the
file's path as its last line. Dispatch the `gier-reviewer` agent with that
file's contents unchanged, and nothing else from `knowledge/` — the
reviewer's brief carries the statements that bear on the story
automatically; the human is never asked about concepts. Beside the file,
not inside it, give the story id and the review's limit: return within 30 minutes, saying where you stand. It applies the standing done criteria and
the simplicity budget. It never receives the implementation's account. Under `suite=local` it
may accept `.gier/last-test` as-is, the same way `bin/gier last-test
--fresh` does above, instead of re-running the suite itself, when that
check would pass for the tree it is looking at.

On NEEDS-WORK or FAIL, record each gap the review names as you meet it, with the review's own judgement unchanged and without asking the human whether memory held it: `cd <worktree> && bin/gier finding add <id> --from review --known <the review's known value> --what "<the gap, one line>" --mistake <name> --criterion <id|none>`, adding `--note <the review's note>` when it said `yes` and `--kind <the review's kind>` when it said `no` (`trap`, `missed-intent`, `trade-off` or `other`: `--known no` is refused without one). The mistake is the name the review gave from `mistakes.md` and the criterion the id it gave or `none` (`--mistake` and `--criterion` are refused when left out); a name the list lacks is recorded as `other`, never added to the list. A PASS's risks are not findings.

On NEEDS-WORK: one fix pass back to the implementer (return within 60 minutes, saying where you stand), then one re-review (return within 30 minutes, saying where you stand)
that checks only the findings and that the suite is still green — not the
whole story again. A second failure is a stop: leave the branch as it is, `bd update <id>
--notes "<what stopped>"` (stay `in_progress`), and report — do not force a
third pass.

## Merge

On PASS (under `suite=pipeline`, run the selected tests instead and skip this): run `cd <worktree> && bin/gier last-test --fresh` first — an exit of 0 means the
recorded run is still green for this tree, so skip the run below. Otherwise
run `cd <worktree> && ./test`, read the summary line
(`N passed, M failed`; never the exit code), and commit only when it
reads `0 failed`, or when it is red and `cd <worktree> && bin/gier known-red <id>` exits 0
(show the lines it prints); otherwise a red suite at any commit point stops with the FAIL lines
shown and no commit. Commit if anything is uncommitted (an impersonal
message, the story id first): the subject line, and at most one sentence
of why in the body — nothing else, unless a `voice: <reason>` line
overrules it.

In a repo whose `repo=` line carries `client`, the ticket key replaces the
id: every subject there starts with the spec's `ticket:` key (`AB-1283: ...`)
and carries no gier id, on the branch `feature/<ticket>`.

If the spec has a live check (an `# observed by: live: <path>` line), run `cd <worktree> && bin/gier live <id>` before merging. Exit 0 goes on. Exit 4 prints `needs session:` and stops: ask the human to log in, then run it again. Exit 1 is a failure: send the story back to the developer with the output.

Before merging, run `cd <worktree> && bin/gier docs-moved <id>` — it checks every repo the
story touches (`cd <worktree> && bin/gier story-diff <id> --name-only`), not just this
project's own diff, and already honours a `docs: none` key on the spec. If
it refuses, show its one-line message and stop: the story is not finished
until its documentation moved with it, and the only way out is a
`docs: none  # <reason>` line in the spec, added and committed on the
branch, if the story truly changes no documentation. Then continue to
Review/Green as needed — do not fast-forward a story whose documentation
did not move.

Before touching the branch further, compute the log inputs now, while
`story/<id>` still exists and the default branch has not yet moved — name a
ref that exists at this moment, not one that will exist after deletion:

- Minutes: two numbers. Elapsed minutes: `(now - claimed)/60`, where `claimed` is the UTC epoch read from
  `.gier/claimed/<id>` (written by `bin/gier started <id>`: beads' `started_at`, else the
  story branch's first commit time, else now) and `now` is `date -u +%s`. If that file is absent,
  run `cd <worktree> && bin/gier started <id>` first. Active minutes: the number `cd <worktree> && bin/gier active <id>` prints,
  which leaves out gaps over `idle_minutes` (default 30). Under
  `merge=mr` these minutes run from claiming the story to opening the
  request, which the submit step below computes before the push; under
  `merge=local` they keep their present meaning, from claiming the story to
  the merge below.
- Cycles: the number of review rounds run above.
- Red-before-implementation: yes/no — yes if the red bar was shown before
  the implementer's first pass, no otherwise.

Check `cd <project> && git worktree list`. It shows the project's main checkout, this story's
own worktree, the worktrees of other stories that are specced, in progress or
have a request open (each lives from `/story` to `/close`), gier's own planning
and closing worktrees (`.gier/worktrees/plan-*` and `close-*`, which `/plan` and
an epic's `/close` make and remove) and the human's own
worktrees outside the project, and none of those stops the run. It stops only
on a worktree under `.gier/worktrees/` of a story not in flight, one that is none of those (a
closed story's, or one a run that stopped left): run `git worktree prune` and
check again; if one still remains, stop and show the list — do not proceed with
a leftover worktree in place.

Under `merge=mr`: stay on `story/<id>` in its worktree — do not switch to the default
branch yet. When there is a lesson to propose, first ask the notes-list question
of the Log step below and take the human's answer. Closing the story is then
two calls: write the submit file `.gier/evidence/submit/<id>.yaml`
(under `.gier/evidence/`, which is gitignored, so it never reaches a commit),
then run `cd <worktree> && bin/gier submit <id>`; the Log step below says what its parts
hold. The file's keys:

- `verdict`: the path of the file holding the reviewer's report; write the
  report there first.
- `cycles`: the number of review rounds run above, a whole number.
- `red_before`: `yes` if the red bar was shown before the implementer's
  first pass, else `no`.
- `agents`: one item per developer and review agent: `role` (`developer` or
  `review`); `session` (under OpenCode, the session id that agent's dispatch
  returned) or else `model` and `tokens` (what the host reported, the last
  total for a resumed agent); `brief` (the path of the brief file that
  agent was given); `used` (the claims of its `Statements used:` lines as a
  list of `"name: evidence"`, each name one its brief file carried and each
  evidence a `file:line` of the story's diff, a finding row or a check, or
  `none`; submit exits 2 naming a note its brief did not carry or one with no
  evidence). A resumed agent is one item; if it is listed twice with the
  same `session` and `brief`, its claims fold into one row. A fresh agent for
  a fix, a tidy-up or a re-review is a new one. Optional per item: `host` and
  `provider` (`claude-code` and `anthropic` when left out).
- `knowledge`: the statements the Log step's Knowledge item describes, each
  with `concept` (`<ns>:lessons` or `<ns>:decisions`), `subject`, `relation`,
  `object` and `about` (a list of `file:<path>` or `command:<name>`); `[]`
  when none.
- `notes_line`: the line the human gave for the notes list; left out when
  there is none, and always left out when unattended (from `/goal`).
- Optional: `orchestrator_model` (the session's own model; else the
  `orchestrator=` line of `.gier/config`) and `unreviewed` (a ref, as
  `--unreviewed` takes below).

`bin/gier submit <id>` checks the file whole before any step runs (a
missing or malformed key exits 2 naming the key, and nothing is written),
then runs these steps, each through the verb that does it:

1. `bin/gier catch-up <id>`: it fetches origin and, in this project and in
   each repo the story touches, merges origin's default branch into the
   story branch when that branch moved (a merge commit, never a rebase or a
   push). After a clean merge it reruns the story's tests (the selected
   tests under `suite=pipeline`, the whole suite under `suite=local`) and goes
   on only when they read 0 failed. On a conflict (the command exits
   non-zero and names the repo and files) or a red run it stops, and no request opens.
   After catch-up, submit runs each `request_check=` line of `.gier/config` in file order from the project root, and a failing one stops submit, naming the check and its output, before any request opens (none of the lines: nothing runs).
2. The Log step's knowledge items, before the log commit: `bin/gier know
   import-memories`, then each statement and its about-links through `bin/gier
   know add`, committed alone as `<id>: knowledge` when any were written
   (a small story has no such commit: its knowledge goes into the log commit).
3. The log commit on the story branch, before the request is opened: every
   row and line the Log step below describes (the measurements row, one usage
   row per agent through `bin/gier usage add <id> --role developer|review
   --from-opencode <session id>` under OpenCode or else the reported model and
   tokens, the orchestrator row, the knowledge-use rows, `bin/gier finding
   log <id>`, the notes line), then `.gier/claimed/<id>` and
   `.gier/activity/<id>` removed, committed as `<id>: log`.
4. The request description, from `bin/gier request-description <id>
   <verdict-file> [--unreviewed <ref>] --knowledge <n>` (`<n>` is the count of
   statements the knowledge step wrote): the fixed template's story sentence
   from the spec, the spec path (its acceptance criteria are the checks the
   review judged against) and the acceptance test path, and the whole review
   verdict under `## Review verdict` (every line, its headings two levels
   deeper and a leading slash command in backticks). When the spec's criteria carry ids and the story
   has a record of its first failing run (`specs/<id>.first-run`), the
   description opens with a `## Criteria` table between two mark lines, one
   row per criterion: its id and first sentence, the case that names it,
   whether it was seen failing and whether it passes in the last local run.
   gier writes that part and no role edits it; the test changes stand under
   the table, inside the marks. The verdict file lives under `.gier/evidence/`,
   which the forge never sees, so the description is the only place that
   carries it. Under
   `suite=pipeline` it adds the line saying the full suite runs in the
   request's pipeline. When the story writes to the lessons,
   the request also states the lessons section's size in bytes before and after, against the 8 KB budget (a report line, never a refusal).
5. `bin/gier check-voice` on that description, without the lines between the
   criteria marks; a refusal stops submit before
   any request opens, so fix the verdict's wording and run it again.
6. `bin/gier open-requests <id> <description-file>`: it pushes `story/<id>`
   and opens one merge (or pull) request in each repo the story touches, in
   dependency order, then the project's own request last, titled `<id>: <bead
   title>` (the beads task title from `bd show <id> --json`, which is short —
   GitLab refuses titles over 255 characters, and a story sentence is
   routinely longer; without bd, the first 200 characters of the story
   sentence), and carrying, in every request after the first, a line naming
   the request it waits on. It writes every URL it opens to `.gier/mr/<id>`,
   one per line in opening order. If it exits 1 saying `nothing to open`, no
   repo has a change of its own: stop and report it (no marker was written).
7. The way out: run in the story's worktree, submit leaves the worktree in
   place, from `/story` to `/close`, and runs nothing that switches the
   project's checkout.

It ends with one line naming the request's URL and the next command,
`bin/gier pipeline <id> --wait` (run as `cd <worktree> && bin/gier pipeline <id> --wait`, in the story's worktree, which stays). A step that refuses stops submit there: it
prints the step's name and the verb's own message and exits non-zero, with
every earlier step's commits left in place. Fix what it names (run `bd update
<id> --notes` saying what stopped when it was a conflict or a red run) and run
`cd <worktree> && bin/gier submit <id>` again: it skips a knowledge or log commit already on the
branch and a request already recorded in `.gier/mr/<id>`, and goes on from the
step that refused. Say the story branch stays in place for the human's merge,
that the merge request is now the human's to merge: nothing merges locally, no
`bd close` — `bin/gier status` will show `mr-open` for this story. Do not
delete the story branch. What happens next depends on who started the run.

Run from `/goal` (unattended), the session does not follow the `next:` line submit ends with and reads no pipeline: it leaves the story `in_progress` with its request open and returns to `/goal`, whose next check reads the pipeline (decided 2026-11-21: right after open-requests a plain read can show GitLab's branch pipeline as `skipped`). It watches, retries and fixes nothing here.

Run by the human on its own, `/work` ends with the watch as the run's closing report, so the request's pipeline never sits red unseen and nothing waits behind it:

Run `cd <worktree> && bin/gier pipeline <id> --wait` (it polls about once a minute until no request is running, 60 minutes at most; `--timeout <minutes>` and `--interval <seconds>` change that) and read its word:

- `passed` or `none`: the story ends as above.
- `unknown` (Bitbucket, or a forge that cannot be asked): say the pipeline cannot be watched and end as above.
- `skipped`: say the pipeline was skipped, so no test ran in it; stop and report, leave the story `in_progress` with `bd update <id> --notes "pipeline skipped, no test ran"`, and run no retry or fix round.
- `running` at the deadline (exit 4): stop and report; leave the story `in_progress` with `bd update <id> --notes "pipeline still running at the deadline"`.
- `failed`: run `cd <worktree> && bin/gier pipeline <id> --retry` once (it re-runs the failed jobs and says so), then `cd <worktree> && bin/gier pipeline <id> --wait` again. A pass on the re-run is a flaky run: note it with `bd update <id> --notes "flaky pipeline run, passed on re-run"` and the story ends as above. Still `failed`: run `cd <worktree> && bin/gier pipeline <id> --failed`, which prints one line per failing test file (a failing Go test names its `*_test.go`, a failed Go package with no failing test its folder), tagged `own` or `main`, or the single line `runner`; a lint job's shellcheck findings give one `<file> own|main` line per file named.
  - `own`: the story's own failure (the test is in `bin/gier story-tests <id>`, or did not fail in the default branch's latest finished pipeline). Dispatch the developer, with its limit (return within 60 minutes, saying where you stand), on the story's branch, in the story's own worktree, which is neither removed nor made again, and with a brief from `cd <worktree> && bin/gier brief <id> developer` run after `--failed` (it lists the failing tests of the request's pipeline with the command that runs them, and its contents go to the developer unchanged); the developer runs only those failing tests and `./test --story <id>`; the fix goes through review again exactly as above, the review running the same, and only a fix that passed review goes through `cd <worktree> && bin/gier submit <id>` (it catches up, reruns the request checks, pushes the same branch and, for a story with a criteria table, rewrites it in the request's description between its marks, so the request updates and its own pipeline runs on the fix); then run `cd <worktree> && bin/gier pipeline <id> --wait` again. At most two fix rounds (the first fix and one more); still failing after the second, stop and report with the story left `in_progress` and a note. A `<file> own` line is a lint file: the story's own when it is in the story's diff or the default branch's lint does not name it, and the developer gets the shellcheck finding from the failed job's log.
  - `main`: the test also fails in the default branch's latest pipeline, so it is not this story's (a lint file that the default branch's lint also names is covered the same way). Record it with `cd <worktree> && bin/gier finding add <id> --from pipeline --known no --kind other --what "<the test> fails on the default branch" --mistake <name> --criterion <id|none>`, draft no fix inside this story, and stop and report the test and the default branch's pipeline, so the human starts a fix story with `/story`.
  - `repo <path>: <names>` (or `runner: <names>`): a declared repo's runner failed those tests; fix them in that repo, as for an `own` test (the developer works in that repo, through its own branch and request).
  - `runner` (no failure named at all: setup, image, timeout) after the retry: stop and report with the failed job's URL (`pipeline --failed` prints it on stderr); nothing is fixed.

  Never merge, never retry more than once, never push the default branch. A fix round runs on this story's branch only and never carries another story's work; it works in the story's existing worktree and leaves it in place.

Under `merge=local`: return to the project's checkout and run `cd <project> && git merge --ff-only story/<id>` there: the fast-forward moves the default branch of the project's checkout, and it is where the story merges, so it is also where the story's worktree ends. After the fast-forward, `/work` first ends the story's worktree of each repo `cd <project> && bin/gier touched <id>` prints (`<name>` is the repo's folder name, `<wt>` is `<project>/.gier/worktrees/<id>.repos/<name>`). For each: read its branch, `cd <wt> && git rev-parse --abbrev-ref HEAD` (`story/<id>`, or `feature/<ticket>` for a client repo); check it is clean, `cd <wt> && git status --porcelain`, and when that prints anything stop and report that repo, removing nothing in it; remove the worktree, `cd <repo> && git worktree remove --force <wt>` (forced only because git refuses a worktree that holds a submodule, which the clean check has made safe); then delete the branch, `cd <repo> && git branch -D <branch>` (git refuses it while the worktree holds it, so it comes after the removal). Afterwards remove the empty folder `<project>/.gier/worktrees/<id>.repos` (`cd <project> && rmdir .gier/worktrees/<id>.repos`). Then the story's own worktree, `cd <project> && git worktree remove --force .gier/worktrees/<id>` (the folders it links are the project's own and stay). If the merge refuses (the default branch moved underneath this
run), stop, leave the branch and the worktree, `bd update <id> --notes "<what stopped>"`,
and report — do not force it. Otherwise delete the branch, then run
`cd <project> && bin/gier post-merge <id>` on the default branch: it runs the whole suite
(never the `last-test` shortcut, never the selected tests of `suite=pipeline`).
When it exits non-zero the default branch is red: stop before `bd close`,
`bin/gier plan-sync push` and Log, leave the story `in_progress` with
`bd update <id> --notes "<the failure>"` (post-merge already writes one), so
`bin/gier status` shows it as `merged-log-missing`, say so, and never undo the
merge. (Post-merge itself goes on, exit 0, when every failure is a known red of a declared repo this
story does not touch, judged against where the merge came from: it prints the known-red lines and adds
them to the bead's note.) When it passes: `bd close
<id>`, then `cd <project> && bin/gier plan-sync push` (a
`warn` line is relayed, nothing stops), and continue to Log. Never push a branch.

### Resuming at mr-open

When the story's state is `mr-open` (a `.gier/mr/<id>` marker exists from
an earlier run that opened a merge request), run `git fetch origin` inside
this project and inside each repo `cd <project> && bin/gier touched <id>` prints, then
run `cd <project> && bin/gier merged <id>` — it exits 0 when the project and every
touched repo's own origin default branch (as just fetched) contains
`story/<id>`, or holds a squash commit whose subject starts with `<id>:` or
`<id> `; otherwise it prints one line per repo still open, naming it. If it
passes: decline — end with `cd <project> && bin/gier report --done "the work is done" --next
"/close for the <story title> story (<id>) closes it" --who you`, relayed verbatim, and stop;
`/work` does not finish or close it. If `bin/gier merged <id>` does not pass: show
its lines, say the merge request(s) are still open, and stop.

## Log

If `.gier/config` has `log=on` (the default when the key is absent), using
the minutes/cycles/red-before-implementation computed in Merge above.
Under `merge=mr`, `cd <worktree> && bin/gier submit <id>` does this step from the submit file
Merge above has you write (the statements, the agents' rows, the notes line);
what follows says what each part holds, and is what a `merge=local` run does
by hand:

- Knowledge. First run `cd <worktree> && bin/gier know import-memories`, so a memory noted
  during the story reaches a home in this story (a memory is an inbox entry,
  never a second store). Send each statement to its home by kind: a trap any
  story can hit, one line, goes to `<ns>:lessons`; why the code is as it is
  goes to `<ns>:decisions`; what changed how gier itself works goes to the
  notes list (`journal.md`), not to knowledge; `know add` types each note.
  Write only what surprised this story, never the spec restated: `bin/gier
  submit <id>` lists each mismatch between what the spec expected and what
  happened, read from files and the bead alone (an `expects:` line of the spec
  that the review verdict contradicts with a line `Contradicted: <the line>`, a
  finding of the story's no `expects:` line foresaw, and a wait recorded on the
  bead with `bin/gier wait`, a cleared one too), as `submit: mismatch <ref>: <text>`
  with the refs `expects-<n>`, `finding-<n>` and `stop-<n>`. Only the verdict
  contradicts an `expects:` line; a finding is listed apart. Write the submit file with
  `knowledge: []` first and run `bin/gier submit <id> --mismatches`: it prints
  the listing and stops, running no step (the same listing comes before any
  refusal of an item). Confirm or drop each
  listed item with the human's review in hand; only a confirmed item is written
  as a statement, at most ten, with `cd <worktree> && bin/gier know add --in
  $(bin/gier know namespace):<concept> --from <id> <subject> <relation>
  <object>`; in the submit file each knowledge item names the `mismatch:` it
  came from and its `kind:`, one of `trap`, `missed-intent`, `trade-off` or
  `other` (the list `finding add --kind` takes), and submit refuses an item with
  neither before any step runs; the item may add `corrects: <subject>` to
  replace the live statement of that subject in the same concept (written with
  `--replaces`);
  the subject and the relation are full URNs, `urn:<ns>:<name>` with
  `<ns>` that namespace, and the object is either a URN or quoted text —
  a worked line: `urn:<ns>:<slug> urn:<ns>:says "<text>"`;
  a statement that corrects an earlier one is written with `--replaces <id>`
  (find the id with `bin/gier know show <ns:concept> --ids`), not as
  "Corrects the earlier statement";
  for each statement, also write an about-link for each file or gier
  command it concerns, as the relation `urn:<ns>:about` to
  `urn:<ns>:file:<path>` or `urn:<ns>:command:<name>` (a know subcommand is
  `know-<word>`), in `<ns>:links`: `bin/gier know add --in <ns>:links
  --from <id> <subject> urn:<ns>:about urn:<ns>:file:<path>`; links are
  not counted in `n`, and a statement about no file or command needs none;
  then `git add knowledge/` and commit them alone as `<id>: knowledge`,
  before the log commit. Never: restate the spec as statements; copy a
  value from a manifest, a config file or a cluster — knowledge is why a
  thing is what it is, not what is running now. Zero statements is a valid
  outcome, and the usual one for a story that went as the spec expected
  (submit prints `knowledge: none written`); unattended: the same. Count the
  statements written (`n`, 0 when none) for the request description's `--knowledge <n>` in Merge above.
- Append the measurements row to `measurements.md`:
  `| <id> | <elapsed> | <active> | <cycles> | yes|no |`.
- Record the usage: one row per developer and review agent of this story,
  from what the host reported, each with `bin/gier usage add <id> --role
  developer|review --model <model> --host <host> --provider <provider>
  --tokens <n>`. An agent resumed with more work (a fix pass, a re-review
  that resumes the same agent) is the same agent: its one row carries the
  last total the host reported for it. A fresh agent dispatched for a fix,
  a tidy-up or a re-review is a new agent and has its own row. Note each
  agent's latest reported total as results return, replacing the earlier
  figure when that agent is resumed, so it survives until this step. In
  Claude Code, take each Agent result's total tokens (a resumed agent's
  figure is a running total that already holds the earlier pass); the model
  is the one that ran the agent: the `claude:` line for that role in
  `.gier/config.local` when it has one, else the `model:` line of the role's
  definition in `.claude/agents/` (`gier-implementer.md` for the developer,
  `gier-reviewer.md` for the review), host `claude-code`, provider `anthropic`. Add one orchestrator row
  with `bin/gier usage add <id> --role orchestrator --model <the session's
  own model> --host claude-code --provider anthropic`, leaving out `--tokens`
  so the row reads 'not reported' (the session cannot see its own usage).
  Under OpenCode, write each developer and review row with `bin/gier usage
  add <id> --role developer|review --from-opencode <session id>`, the session
  id being the one that agent's dispatch returned. The row's host, provider,
  model, tokens and cost then come from `opencode session export`. Under OpenCode
  the model is not read from the role file. A resumed agent keeps its session
  id, so its one row carries its whole session. The
  orchestrator row stays 'not reported' under both hosts, because one
  orchestrator session spans several stories.
  A role dispatched through `bin/gier dispatch` on pi already wrote its usage row, so the orchestrator adds none for it: list it in the submit file with `host: pi`, its `model` and no `session`, and submit writes no usage row for it but still records its notes used.
  Leave out any value the host did not report; never guess one. `usage.md`
  goes into the `<id>: log` commit with `measurements.md`.
- Record knowledge use: one row per developer and review agent, with
  `bin/gier know used <id> --role developer|review --brief <n> <subjects...>`,
  where `n` is the number on the `Picked notes: <n>` line of the brief file
  that agent was given (the lines `bin/gier know for-story` printed for it) and the subjects are those it named on any of its `Statements used:`
  lines, each once, as `name: evidence` (`none`: no subjects); a use written
  without evidence counts none when `know for-story` orders lessons. A
  resumed agent is the same agent and adds no second row. A report without
  that line is recorded as none. `bin/gier submit` writes this row with the
  agent's model, its brief file's size in bytes, the names the brief carried
  and the UTC time of the log in the four columns after `statements`.
- Record the session's knowledge use: one session row, with
  `bin/gier know used <id> --role session --brief <n> <subjects...>`, where
  `n` is the number on the `Picked notes: <n>` line of
  `.gier/evidence/briefs/<id>-session.md` and the subjects are the names
  read from `.gier/evidence/briefs/<id>-session-used`, each once (`none` or
  an absent file: no subjects). The row goes in the log commit on the story
  branch, not on main.
- Log the findings: run `bin/gier finding log <id>`; it moves the rows
  recorded for this story into `findings.md` (nothing recorded prints
  `no findings`), and `findings.md` goes into the `<id>: log` commit.
  When a mistake the rows just logged name is now in three stories or more and
  `mistakes.md` has no line below its entry, the command also prints one
  line for it, `finding: <name> is in <n> stories (...) and mistakes.md
  names no check for it: ...`; relay each such line to the human
  unchanged and file nothing yourself: the check's story, its epic and
  its priority, and the line below the entry in `mistakes.md` are the
  human's. One more line, `finding: mistakes.md cannot be read, so no
  mistake was counted: bin/gier update writes it`, is relayed the same way,
  and so are the same lines `bin/gier submit` prints after `submit: log: `.
- Do not write a journal entry per story: `journal.md` is the notes list,
  one line per lesson, written only when this story taught something that
  should change how gier works (a check that could not fail, a trap paid
  for twice, a step that cost more than it returned). The session may
  propose the line from the discovered-work lines the developer and the review
  reported; neither role writes `journal.md`. Run
  `cd <project> && bin/gier recommend notes-line` first. On exit 0 the human's own
  `.gier/config.local` says to take recommendations: take the recommended
  option without asking (the proposed line, or nothing when the session
  recommends nothing), say in one line:
  "Took the recommendation: <decision> — <option>. Say so to reverse it."
  Remember the decision and option for the closing's `--took`, and go on. On any other exit, ask the human once,
  in this shape. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first. The session fills the options with the concrete choice and recommends one. The session proposes the line: option 1 is that line itself, in quotes. The human accepts it, changes it, or gives their own. Append what
  they give, verbatim, as `- <date> <id>: <the line>`. Unattended (from
  `/goal`): append nothing.

  **Deciding:** whether this story taught a lesson for the notes list.

  1. **"<the proposed line>"** the line the session proposes, in quotes, for the notes list. <I recommend this because <reason>>
  2. **Nothing** no lesson to record

  Use this line, change it, or nothing?

- Remove `.gier/claimed/<id>` and `.gier/activity/<id>` now that their timestamps have been used.
- Record the story's row of `bin/gier know health`: run `bin/gier know health --record <id>`, which appends one dated row of the measures to `memory.md` (`bin/gier submit` does this itself under `merge=mr`).
- Commit the log (`measurements.md`, `usage.md`, `knowledge-use.md`, `findings.md`, `memory.md` and the notes line, if any) with message `<id>: log`.

Under `merge=mr`, this step runs on the story branch, inside `cd <worktree> && bin/gier submit <id>`, before the request is opened by Merge above: the minutes therefore run from
claiming the story to opening the request, not to whatever later moment the
human merges the request. Commit the log there as `<id>: log`; Merge above
pushes and opens the request only once this commit exists, so the request
carries the measurements row (and the notes line, when there is one).

Under `merge=local`, this step is unchanged: it runs after the ff-merge, on
the default branch. Commit the log on the default branch with message
`<id>: log`.

A story resumed at `merged-log-missing` has no story branch left to read
timestamps from: apply the same rule using `.gier/claimed/<id>` if it is
still present (run `cd <project> && bin/gier started <id>` when it is absent: beads'
`started_at`, else the branch's first commit time, else now), and
`bin/gier active <id>` for the active minutes, then remove both
`.gier/claimed/<id>` and `.gier/activity/<id>`.

## Close

End by running `cd <project> && bin/gier closing work --green "<N passes>"
--tidy-up "<done, or skipped and why>" --review "<how many rounds>"
--verdict "<the verdict>" --url "<the request's URL>" --knowledge "<the
knowledge count>" --done "<what this run of /work did>" --next "<the next
artefact, naming the story by its title>" --who <you or session>` (and `--blocked "<why>"` when this
command stopped early), with the wording from this section, adding `--took "<decision> — <option>"` once for each question taken without asking,
and `--asked right-reason` when the right-reason question was put to the human and `--asked notes-line` when the notes-list question was (an unattended run passes none), and relay its
output verbatim as the last thing you say. Nothing follows it.
