---
description: The testing activity for a story: derive the acceptance test and show the red bar, or run the story's tests.
argument-hint: <story id> (optional when exactly one story is in state spec-no-test or test-not-red)
---

Run this before anything else in the session.

!`bin/gier status --porcelain || true`

!`cat .gier/config 2>/dev/null || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Resolve the story

The argument is: $ARGUMENTS

- If it names a story, by id or by a fragment of its title, use it. A fragment is matched case-insensitively, as a substring, against the titles (`cd <project> && bin/gier name <id>` prints one) of the admitted stories of active epics: one match is the story, several are listed by title as below, none is said so.
- Otherwise, look for the single story in state `spec-no-test` or
  `test-not-red`. If there is exactly one, use it.
- If there are none, or several, say which stories qualify (by title) and
  stop — ask which one before doing anything else, in this shape. The session fills the options with the qualifying stories (title only) and recommends one; the recommended option goes first.

**Deciding:** which story this test is for.

1. **<Story title>** <one line on its state>. <When it is the most recent: I recommend this because <reason>>
2. **<Story title>** <one line on its state>

Which story is this test for?

## Branch

A story's worktree lives from `/story` to `/close`: `/test` works in it, and
the project's checkout stays on the default branch and is never switched.

Every command below names its working folder and runs as `cd <folder> &&
...`, never relying on an earlier step's `cd` (Claude Code keeps a shell's
folder between calls and OpenCode does not). `<project>` is the project's
checkout, the folder the session started in; when a shell is inside a story's
worktree (its path holds `/.gier/worktrees/`), the project's checkout is the
folder above that `.gier`. `<worktree>` is the story's worktree, the absolute
path `bin/gier branch <id> --worktree` prints. Each command begins in the
project's checkout, `cd <project> && ...`, and a step that works in the
worktree says `cd <worktree> && ...`.

Run `cd <project> && bin/gier ready <id>` before branching. If it exits
non-zero, stop and show its message.

Read `merge=` from `.gier/config`; a missing key means `merge=local`.

Under both settings, run `cd <project> && bin/gier branch <id> --worktree` and
take the path it prints as `<worktree>`: it finds the story's worktree, or
makes it when this story has none yet (one `/plan` specced, or one specced
before the worktree's life began), on `story/<id>` from the default branch,
and it switches nothing in the project; every other repo `cd <project> &&
bin/gier touched <id>` prints is switched to its story branch. Everything
below is written and run in `<worktree>`, and `/test` never switches the
project's checkout back or elsewhere: the worktree stays for `/work` and
`/close`.

A spec, an epic file or decisions a `/story` of before the worktree's life left
uncommitted in the project's checkout are moved into `<worktree>` and
committed with the spec: run `cd <worktree> && bin/gier know stage-decisions
<id>`, which moves this story's own waiting decisions from the project's
checkout and stages them, and carries the spec and the epic file the spec names
the same way. Add the spec (and the epic file `/plan` left new or changed,
`epics/<epic-id>.yaml`) with plain `git add`, never a plain `git add` of the
two decisions files, and commit as `<id>: spec` on `story/<id>` with `cd
<worktree> && git commit`, unless `/story` already did. The project's checkout
is left without them; every other waiting decision stays in it, for its own
story. Once the acceptance test below is derived, commit it as `<id>: test`
with `cd <worktree> && git commit`, together with a spec still uncommitted
there. Each commit is the subject line, and at most one sentence of why in the
body, nothing else, unless a `voice: <reason>` line overrules it. Run the
suite below in `<worktree>`. Say that `/work` will then resume in the same
worktree.

## If the spec has no test

A spec has no test when `test_ref:` is empty, or names a file that does not
exist.

Run `cd <worktree> && bin/gier brief <id> session` and read the file it prints unchanged, never trimmed, before deriving the test. Run it again each time rather than reusing an earlier file, and use only the current story's brief. Then add the notes you used from it, one name per line (or the word `none`), to `.gier/evidence/briefs/<id>-session-used`.

Run `cd <worktree> && bin/gier new-test <id>` before deriving anything. It writes what follows from the spec alone: the line naming the spec and one case per criterion that needs one, each named by its criterion's id and words and failing on the line `C<n>: not written yet`, and it sets `test_ref:` in the spec. It prints the path of each file it wrote: the shell test `tests/test_<id>.sh` where `.gier/config` has no `runner=` line or `runner=none`, and in gier's own checkout (the one holding `go/internal/gierscript`) a Go test file with a folder of scripts, one per case; give a second argument to name the Go test, as in `bin/gier new-test <id> commit_kinds`, or it is named from the story id. Where it wrote a file, that file is the test: fill in each case (replace its `not written yet` line, `fail 'C<n>: not written yet'`, with the observed assertion of the criterion in the comment above it, writing the case's body, helper files and fixtures yourself) and write the `# runs:` lines below; leave the lines gier wrote alone. Under a runner whose tests are `tests/test_<id>.sh` beside it, which the project's earlier stories show, add `--shell`. Where it wrote nothing (it says why on standard error and exits 0: every criterion is dropped, since check-spec refuses a spec whose live checks are all left to the review or a deploy, or the runner has a form of its own), derive the test by hand as below. It refuses, with exit 2, one line and nothing changed, when the spec is missing or has no criteria, a criterion carries no id, or the story has a test or a file it would write exists: read the line and fix that.

Read only `<worktree>/specs/<id>.yaml`: `acceptance_criteria` (and `constraints` for
any setup limits). Do not read the implementation, and do not read any other
code beyond what the test itself must call.

Derive one test from the acceptance criteria alone:

- Default (shell) form: `tests/test_<id>.sh`, executable, first lines
  `#!/usr/bin/env bash` then `# spec: <id>`, then `set -euo pipefail`,
  sourcing `tests/lib.sh`. One observed assertion per acceptance criterion,
  each using `fail "<criterion>: <what was observed>"` on failure, written as
  a function run with `check <n> "<words>" <function>` (`tests/lib.sh`): each
  check runs on its own in a subshell, so a broken check cannot hide behind the
  first one, and prints `ok <n>`, `not ok <n> - <words> # assertion: <message>`
  or `not ok <n> - <words> # error: exit <rc> at line <L>` (a check that died
  on its own, as a setup error does); the test exits non-zero when any check
  failed. Set the test's own `trap ... EXIT` before its first `check`.
- A small story (its `expected_diff_size` starts with `small`) gets that one
  test with one check per accepted criterion (at most three) and no scaffolding
  beyond `tests/lib.sh`: no helper files, fixtures or extra libraries.
- Native form: when `.gier/config` has `runner=<cmd>` and that command is
  not `none`, the test goes wherever that runner finds tests instead, in
  that language's native test form; it still carries a `# spec: <id>`
  comment line (using that language's comment syntax), and
  `tests/test_<id>.sh` is not created. State in one sentence that this is
  the runner's own form, and where the file was placed.

When the story touches a Helm chart, a CloudFormation template or an ApplicationSet, the
test sources `tests/lib-infra.sh` beside `tests/lib.sh` and calls its helpers instead of
writing its own loops: `infra_render <chart> [helm args]` (one `env<TAB>JSON` line per
document of each `values.<env>.yaml`), `infra_kubeconform <schema-dir>` (reads those lines;
the schemas must already be on disk), `infra_cfn_lint <template>...`,
`infra_cfn_guard <rules> <template>...`, and `infra_target_revisions <applicationset>`
(`env<TAB>targetRevision` per clusters generator). A missing tool prints one line, `needs <tool>`.
`infra_change_sets <template> <target-env> <env> <stack> <params-file>...` is for a live script
(`tests/live_*`), not for the acceptance test: it creates, describes and deletes a change set per
environment, never executes one, and exits 77 without a session.

Each case of the test names the criteria it checks, by `C<n>` in its name (`C` or `c`, the number, and no
letter or digit on either side): a shell test's `check <n> "C3: <words>" <function>` in its words, a Go
test's script in its file name (`c3_add_appends.txtar`, `c3_c4_both` for two criteria) and its subtest in the
literal of `t.Run`. A criterion needs a case unless it is dropped or its observation note starts `live:`,
`post-deploy check` or `the review`; `bin/gier check` fails a criterion with no case, a case that names an id
the spec lacks or has dropped and a case that names none.

Each assertion block opens with a comment line `# runs: <what a user runs>`
(`//` or `--` in a native runner's language), naming the entry point the
criterion describes as the user reaches it: a command line as typed, the
scaffold, the rendered output that is applied, never an internal step it
calls. One or more per criterion. The command is then called on a later
line of the test, which is what `bin/gier runs-check` reads.

Refuse to write any assertion that is conditional on an environment variable
or on network or cluster availability: a gated assertion is a skip under
another name, and the suite must never contain one. When a criterion is
live-only, leave
it out of the test, and say so in the red-bar report, naming it as a
post-deploy check.

A check reads a release from the story's branch (a version file, a chart's
version), never from a tag on a repo's origin that only the reviewed merge
creates: such a tag does not exist until the review has passed, so a check
that reads it makes the release be tagged and merged before its review.

Do not write any implementation code, stubs, or fixtures beyond what the
test itself needs to run. One exception: where the test's language must
compile before any test runs (Go), write with the test, and under `merge=mr`
commit as `<id>: test` together with it, a stub of each function, method or
type the test calls that does not exist yet: its signature and a zero-value
return, nothing else, so the test runs and fails on its assertions. A check
that passes against the stubs is reported in the red bar, as a test that
passes at once is.

Set `test_ref:` in `specs/<id>.yaml` to the new file's path (`bin/gier new-test` has set it for a file it wrote).

Right after deriving the test, run `cd <worktree> && bin/gier runs-check <id>`. It refuses, one line per fault
naming the file and line, a test with no `# runs:` line and a `# runs:` line whose command no
later line calls. Fix each refusal before the red bar, as a `bin/gier check` refusal is fixed
before the right-reason question.

## Run the suite

Read `suite=` from `.gier/config`; a missing key means `suite=local`.

Under `suite=local` (a missing key means `suite=local`), run the whole suite in the worktree (as `cd <worktree> && ./test`):

```
./test
```

This is how `gier status` learns red or green — say so when you run it.
The runner writes `.gier/last-test` itself: read the summary line
(`N passed, M failed`), never the exit code.

Show the red bar: the `FAIL` line for this story's test and its failure
message, verbatim, followed by the summary line. Then run `cd <worktree> && bin/gier red-bar <id>`
and show every line it prints, one per check: `ok <n>`, `not ok <n> - <words> # assertion: <message>`
or `not ok <n> - <words> # error: exit <rc> at line <L>`. See the right-reason rule below.

A lint break or a test the repository refuses (`bin/gier check`, shellcheck) is a finding: record it as you meet it, after looking at the lessons (`cd <worktree> && bin/gier know show $(bin/gier know namespace):lessons`) and without asking the human whether memory held it, with `cd <worktree> && bin/gier finding add <id> --from lint --known yes|no|not-a-trap --what "<one line>" --mistake <name> --criterion <id|none>`, with `--mistake` a name of `mistakes.md` (`other` when none fits) and `--criterion` an id of the spec or `none`, adding `--note <name>` when a lesson or note held it (`yes`) and `--kind trap|missed-intent|trade-off|other` when none did (`no`; a lint break is usually a `trap`).

Under `suite=pipeline`, run only the story's own tests and then the
repository's rules, in `<worktree>` (each as `cd <worktree> && ...`).
`./test --story <id>` runs `bin/gier story-tests <id>` itself and refuses, with exit 2 and one line,
when that fails or selects no test, because `./test` with no arguments is the full run. Run:

```
./test --story <id>
bin/gier check
```

Show the red bar: the `FAIL` line for this story's test and its failure
message, verbatim, followed by the selected run's summary line. Then run
`cd <worktree> && bin/gier red-bar <id>` and show every line it prints, one per check: `ok <n>`,
`not ok <n> - <words> # assertion: <message>` or `not ok <n> - <words> # error: exit <rc> at line <L>`
(see the right-reason rule below). Say that the run was selected
and that the full suite runs in the merge request's pipeline. If `bin/gier story-tests` fails
or prints nothing, or `./test` refuses with exit 2, show the message and stop: that
is not a red bar. If `bin/gier check` refuses, show its message: a test the repository
refuses is not a valid red bar, so it is fixed before the right-reason question is asked.

`bin/gier red-bar <id>` reads the story test's check lines in `.gier/last-test`; for a Go test it reads the
failing cases of the tests the test file declares, and prints one line per criterion. Either way it writes
`specs/<id>.first-run`, one line per criterion of the spec: `C3 seen failing: <case>`, `C5 not seen: <case>`,
`C8 the review` or `C9 after deploy`. The record is the test's: it goes into the `<id>: test` commit with `cd <worktree> && git add specs/<id>.first-run && git commit --amend --no-edit`, and only while `git log -1 --format=%s` reads exactly `<id>: test` (when another commit follows it, commit the record on its own with that subject), and is never
edited by hand. A later run keeps each `seen failing` line whose case the test still holds and adds a line for a
new criterion, so run it again after a criterion or a case is added. It exits 0 only when
every check or case failed; only then is the question below asked. On exit 1 a check passed
or errored (an `# error:` line is a failure in the check's own setup, never the behaviour missing): show
each such check, say that the test does not fail for the right reason, and fix the test until every
check fails on its assertion, with no question asked. On exit 2 read the line it printed on standard
error. When it says that cases are not written yet, the test still holds a case as `bin/gier new-test` wrote it: nothing was recorded, so fill in each case it names and run the suite and `red-bar` again. When it says the test is "not a shell test or a Go test" (another native runner's test) or "printed no check lines"
(a shell test written the old way, with a bare `fail`), go on as before, the `FAIL` line and its message
shown, and the question asked. Any other exit 2 (no `.gier/last-test`, no result line for the test, no
such spec) is not a red bar: show the line and stop, as when `./test` refuses.

Before asking, run `cd <project> && bin/gier recommend right-reason`. On exit 0, and only
when the test fails on its assertions, take the recommended option without
asking, say in one line:
"Took the recommendation: <decision> — <option>. Say so to reverse it."
Remember the decision and option for the closing's `--took`. A test that passes at once or does not run is still reported and
asked about, whatever the exit. On any other exit:

Then stop and ask one question, in this shape. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first.
The session fills the options with the concrete choice and recommends one.

**Deciding:** whether the test fails for the right reason.

1. **Right reason** it fails because the behaviour is missing. <When the failure message names the missing behaviour: I recommend this because <reason>>
2. **Wrong reason** it fails for another cause, such as a typo or a setup error
3. **Unsure** the failure message does not say

Does it fail for the right reason?

State these rules plainly:

- A test that passes immediately is a misunderstanding — the criterion is
  already met, or the test asserts nothing — and is reported, not fixed
  silently.
- A test that does not run at all (a syntax error, a missing fixture, a
  build failure) is fixed until it runs and fails on its assertion, not
  worked around.
- A test whose assertion mirrors an imagined implementation rather than the
  criterion is rewritten from the criterion, not patched to match code that
  does not exist yet.

Never proceed to implementation in this command.

## If a test already exists

Read `suite=` from `.gier/config`; a missing key means `suite=local`.

Under `suite=local` (a missing key means `suite=local`), run the same suite in `<worktree>` (as `cd <worktree> && ./test`) and capture:

```
./test
```

Under `suite=pipeline`, run only the story's own tests and then the repository's rules,
in `<worktree>` (each as `cd <worktree> && ...`).
`./test --story <id>` runs `bin/gier story-tests <id>` itself and refuses, with exit 2 and one line,
when that fails or selects no test, because `./test` with no arguments is the full run. Run and capture:

```
./test --story <id>
bin/gier check
```

If `bin/gier story-tests` fails or prints nothing, or `./test` refuses with exit 2, show
the message and stop: that is not a red bar. Say that the run was selected and that the full suite
runs in the merge request's pipeline. If `bin/gier check` refuses, show its message and fix
it: a test the repository refuses is not a valid result.

Report one line: green or red, with the summary line. Then show the `FAIL`
lines and their messages, if any, and, for a red run, the check lines `cd <worktree> && bin/gier red-bar <id>`
prints (it exits 2 for a test with no check lines: nothing more to show).

If it is green and the story is not yet implemented (state `test-not-red`),
say that a passing acceptance test before implementation means the test
does not test the story, and stop.

## Close

Red for the right reason: the next artefact is `/work <id>` (say the id
once, alongside the story's title), or the implementation by hand. Green:
the next artefact is refactor, review, then merge.

End by running `cd <project> && bin/gier closing test --check "<the failing check, by
number and words>" --summary "<the summary line>" --question "<the one
question>" --done "the red bar was shown" --next "/work for the <story
title> story (<id>), or refactor then review if already green" --who
you` (and `--blocked "<why>"` when this command stopped early), with the
wording above, adding `--took "<decision> — <option>"` once for each question taken without asking,
and `--asked right-reason` when the right-reason question was put to the human, and relay its output verbatim as the last thing you say.
Nothing follows it.
