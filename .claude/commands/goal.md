---
description: Drain a beads epic to completion unattended — one short-lived branch per story, reviewer-gated, bounded loop.
argument-hint: <epic-id>
---

Run this before anything else in the session.

!`bin/gier rules || true`

Drive epic $ARGUMENTS to completion, unattended, within the bounds below. This invocation is your explicit authorization to skip the normal "stop and report before dispatching the next task" rule from AGENTS.md — but that authorization is scoped and time-limited: it covers only beads under epic $ARGUMENTS, and it expires the instant the epic completes or any stop condition below fires. It never carries to another epic or a later session.

## Branching (load-bearing): one branch per story, never per epic
An epic is a label on stories, not a place code accumulates. A branch that lives for an epic diverges from main for weeks, which is what continuous integration exists to prevent. So:
- Each bead gets its own short-lived branch `story/<bead-id>`, created from the current tip of the default branch at the moment the bead is picked.
- Each story runs in its own worktree, `.gier/worktrees/<id>`, which lives from `/story` to `/close`: `/story` made it, and `/test` and `/work` continue in it. This run makes, removes and recreates no worktree of its own and runs each story's steps in the one `/story` made; a story with no worktree yet (one `/plan` specced, or one specced before the worktree's life began) gets it from the first of `/test` or `/work` that runs, so this run never assumes one exists. The worktrees `.gier/worktrees/plan-*` and `close-*` are gier's own, made and removed by `/plan` and an epic's `/close`; a leftover one does not stop this run. The project's checkout stays on the default branch the whole run, so the run's own checkout is never switched and other sessions' uncommitted work there never blocks a story.
- Every command here names its working folder and runs as `cd <folder> && ...`, never relying on an earlier step's `cd` (Claude Code keeps a shell's folder between calls and OpenCode does not): `<project>` is the project's checkout, the folder the session started in (when a shell is inside a story's worktree, the folder above its `.gier`), and each command of this run begins there, `cd <project> && ...`; a step in a story's worktree says `cd <worktree> && ...`, `<worktree>` being `.gier/worktrees/<id>` under the project.
- All commits for the bead land on that branch, made in its worktree. Never commit directly to the default branch.
- `/work` reads `merge=` from `.gier/config` for the story. Under `merge=local`, nothing changes: on reviewer PASS the branch is integrated into the local default branch with `git merge --ff-only story/<bead-id>` and then deleted. This local fast-forward is the one unattended concession: without it the next story cannot branch from work it depends on. It is not a push — nothing leaves the machine.
- Under `merge=mr`, `/work` pushes the story's branch (`git push -u origin story/<id>`) and opens a merge request. This run never merges anything itself; the default branch advances only when the human merges the request.
- A failed bead's branch is left in place, unmerged, for the human to inspect.
- Other than the story-branch push under `merge=mr` and the plan push (`bin/gier plan-sync push`, beads' own `refs/dolt/data`, not a branch), you never push, never rebase the default branch, and never merge anything that is not a fast-forward. If `--ff-only` refuses, that is a stop condition.
The human's gate is the merge: whether local (the default branch reviewed and pushed by hand) or by merge request (the human merges it).

## Per-cycle loop
For each cycle:
At the top of each cycle, before step 1's fetch and fast-forward and before the no-wait pipeline checks of the requests this run opened earlier, run `cd <project> && bin/gier close-merged` and relay its lines. It closes every story whose request the human has merged, through `/close`'s story-close path (merged, the pipeline word, close-issue, finish, `bd close`, one plan push), so a merged story's dependents are unblocked in beads before step 2 reads `bd ready`; every other marker in `.gier/mr` it leaves with one line saying why. Nothing it prints is a stop condition: a story it leaves, a skipped pipeline included, is named in its line and the run goes on; it exits 0 whenever it read the markers. A request it closed drops out of the pipeline checks below, its marker being gone.
1. Before picking the story, check `git remote get-url origin`. If it fails, there is no remote — skip the fetch and the fast-forward, and treat this run as `merge=local` (otherwise unchanged from the current behaviour). Otherwise run `git fetch origin` and fast-forward the local default branch to `origin/<default>`. If it cannot fast-forward, stop and report.
2. Pick the highest-priority admitted story of the epic: cross-reference `cd <project> && bin/gier status --porcelain` (state `spec-no-test` or later) with `bd ready` scoped to epic $ARGUMENTS, skipping a story whose state is `spec-in-planning` (its spec is only on `plan/<epic-id>`, whose planning request is still open; when every remaining story of the epic is in that state, stop and report the request to merge), leaving out a story whose state is `waiting` (a wait on someone outside the session; `/work` run from here never clears one). When every remaining admitted story of the epic is waiting, stop and report each with who and since (from the `waiting on <who> since <date>` of `bin/gier status --porcelain`), and do not declare the epic done. If none qualify and none is waiting, the epic is done; go to Completion below. If the next admitted story's spec names a dependency on a story whose merge request is still open (unmerged, as told by the presence of `.gier/mr/<id>`), stop and report rather than branching without it — it cannot start until that MR is merged.
3. Assert the local default branch equals `origin/<default>` (when there is a remote) — this is not an action, just a check: `/work` will branch the story from this fetched tip.
4. Run `cd <project> && bin/gier ready <id>` before starting the story. If it exits non-zero, stop and report its message — do not paper over it.
5. Run `/work <id>` for the story, in unattended mode (so its red-bar question and its log questions are answered per its own unattended rules, not asked of the human). `/work` dispatches the `gier-implementer` and `gier-reviewer` agents and owns branching, the red bar, green, refactor, review — which runs the selected tests under `suite=pipeline` (the merge request's pipeline running the full suite) and the full suite under `suite=local`, and inspects the real diff, every time, never trusting an implementer's account in place of that — and, on PASS, the merge (fast-forward under `merge=local`, or push and merge request under `merge=mr`) and the log. `/work` also owns the bead bookkeeping: the story was claimed by `bin/gier ready <id>` (step 4), and it closes it (`bd close <id>`) right after a `merge=local` merge; on any stop it leaves the story `in_progress` with `bd update <id> --notes "<what stopped>"`.
6. Adjudicate the outcome `/work` reports:
   - Merged under `merge=local` (and closed by `/work` itself) → move to the next cycle.
   - MR opened under `merge=mr` → this is the story's end as `/work` runs it from here: `/work` has written `.gier/mr/<id>` and said the merge request is now the human's to merge; the story stays `in_progress` (not closed), and `/work` read no pipeline (run from this loop it never waits on one). Remember the id as a request opened earlier in this run, with how many times it was retried (none yet) and how many fix rounds it had (none yet). Move to the next cycle — do not wait for the merge request to be merged or for its pipeline to finish.
     Before starting each next story (the top of the cycle, before step 1), run `cd <project> && bin/gier pipeline <id>` (no wait) for every request this run opened earlier in the run, and read its word before the next story starts. The session keeps, per request, whether it was retried and how many fix rounds it had (at most two). The result decides:
     - `failed` at the first failed read of that request: run `cd <project> && bin/gier pipeline <id> --retry` (it re-runs the failed jobs and says so) and go on to the next story; the next check reads the result.
     - `failed` at a later check, after its retry: run `cd <project> && bin/gier pipeline <id> --failed`, which prints one line per failing test file (a failing Go test names its `*_test.go`, a failed Go package with no failing test its folder), tagged `own` or `main`, or the single line `runner`.
       - `own` (a `<file> own` lint line too): the story's own failure. Dispatch the developer on that story's branch, in that story's worktree, which stays in place, with a brief from `cd <worktree> && bin/gier brief <id> developer` run after `--failed` (it lists the failing tests of the request's pipeline with the command that runs them, and its contents go to the developer unchanged); the developer runs only those failing tests and `./test --story <id>`; the fix goes through the review as `/work` runs it, the review running the same, and only a fix that passed review goes through `cd <worktree> && bin/gier submit <id>` (it catches up, reruns the request checks and pushes the same branch, so the request updates). Then go on; the next check reads the result. That is one fix round.
       - `repo <path>: <names>` (or `runner: <names>`): a declared repo's runner failed those tests; fix them in that repo as for `own`, and go on.
       - `main`: the test also fails on the default branch, so it is not this story's. Record it with `cd <project> && bin/gier finding add <id> --from pipeline --known no --kind other --what "<the test> fails on the default branch" --mistake <name> --criterion <id|none>` and stop.
       - `runner` (no failure named at all): stop and report with the failed job's URL (`pipeline --failed` prints it on stderr); nothing is fixed.
       - still `failed` after the second fix round: stop and report; the story stays `in_progress`.
     - `skipped`: a stop. Report the request and say the pipeline was skipped, so no test ran in it; retry nothing and start no next story.
     - `running`, `passed`, `none` and `unknown`: go on to the next story.
   - `/work` stopped (red bar not plausible, a third red, a second NEEDS-WORK, a merge refusal, or any of its own stop conditions) → treat as a stop condition below; do not paper over it, retry beyond what `/work` itself already did, or close the bead — `/work` has already left it `in_progress` with notes.

While running unattended, a turn ends only with a role dispatched, a command running whose end the session is told of, or a stop reported in the Deciding shape below, never with nothing in flight.

The existing stop conditions below still apply, plus one: a story whose red
bar passes immediately, or does not run at all (a build failure included),
is a stop condition — the same rule `/work` applies when it is run
unattended.

## Hard ceiling
Stop and report after 15 stories finished in this run (or sooner if you judge the budget exhausted), even if the epic isn't finished. A story counts as finished when `/work` merged and closed it under `merge=local`, or opened its merge request under `merge=mr`, where no bead closes during the run; only the stories this run built count, and the stories `cd <project> && bin/gier close-merged` closed are not counted. This is a runaway-loop backstop, not a target.

## Stop conditions — halt immediately, do not dispatch further work, and report to the human

When a stop fires, offer the human the way forward in this shape. The session fills the options with the concrete choice and recommends one. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first.

**Deciding:** how to proceed after the stop.

1. **Fix and resume** the human settles the cause and `/goal` restarts. <When the cause is clear: I recommend this because <reason>>
2. **Adjust the story** change its spec or split it before resuming
3. **End the run** leave the story `in_progress` and stop here

How should the run proceed?

- When a dispatched role ran past its time limit (the 60 minutes of the developer or the 30 of the review, as `/work` says; `cd <project> && bin/gier dispatch` exit 124 too): stop, naming the role, never a fix round: the cause is not known.
- A bead fails review twice: leave it `in_progress` with notes on what's wrong; do not force a third pass.
- Any red run at a commit point: stop immediately, do not attempt to attribute the cause yourself, unless every failure is a known red: a run not at `0 failed` at a commit point is committed only when `cd <project> && bin/gier known-red <id>` exits 0 (run in the story's worktree, its lines shown in the report), and it stops, as every red did, when that exits non-zero.
- A decision needs operator input: spec ambiguity, scope change, or UX/semantics not already settled by the bead's description.
- `git merge --ff-only` refuses (the default branch moved underneath the run).
- `cd <project> && bin/gier post-merge <id>` exits non-zero after a merge (a red suite on the default branch): the story stays `in_progress`, merged and unlogged; do not close, log or dispatch further work.
- Anything requires a push other than the story branch push under `merge=mr`, a config change, or touching files outside the project.
- Two consecutive infrastructure/API errors: before concluding it's an API outage, check the lessons (`cd <project> && bin/gier know show <ns>:lessons`) for machine-sleep or known-flake notes.

## Logging
`/work` writes the measurements row; unattended it adds nothing to the
notes list (`journal.md`). Do not stop to ask the human for a notes line —
that belongs to the human's own pass, not to this run.

## On epic completion (or hitting the ceiling)
Before the summary, the run's closing report, run `cd <project> && bin/gier pipeline <id> --wait` for every request this run opened that is still running, or that was retried or fixed since its last check, since nothing waits behind the closing report. A request that failed is handled there as `/work` run on its own handles it, with its waits: `cd <project> && bin/gier pipeline <id> --retry` once and `--wait` again, then `--failed` and, for `own`, `repo` or `runner: <names>`, the fix rounds through the developer (in that story's worktree, handed the failing tests of its brief) and the review, the fix of each sent by `bin/gier submit <id>`, each followed by `--wait` (at most two rounds); `main` records `bin/gier finding add <id> --from pipeline --mistake <name> --criterion <id|none>` (as above) and `runner` reports the job's URL. A `skipped` one is reported with nothing retried: say no test ran in its pipeline. Report each request's word (passed, failed, skipped, none, unknown or running at the deadline).
Run the full test suite once more under `suite=local`; under `suite=pipeline` main's pipeline runs it, so run nothing more. Summarize: stories finished (those merged and closed, and those whose merge request was opened, all built by this run, then, apart from them, the stories `bin/gier close-merged` closed during the run), commits made (with ids), any follow-ups filed as beads, and residual risks that need human hands-on attention. List the discovered work the developer and the review reported during the run, one line each, since an unattended run appends nothing to `journal.md` and loses none of it. List the open MRs from this run, with their URLs read from `.gier/mr/*` — main advanced only through merged merge requests, never through this run merging anything itself. Land the plane per the session-close protocol — the run files no bead for discovered work, then push the plan with `bin/gier plan-sync push`. Anything requiring push authority is reported as a PROPOSED command for the human to run, never executed by you.

## Invariants — restate these to yourself at the end of the report
- One bead in flight at a time.
- One story per branch; a story's commits are its own (implementation,
  refactor, log) and never carry another story's work.
- Never close a bead the reviewer didn't pass.
- One short-lived branch per story; the default branch only ever advances by fast-forward merge of a reviewer-passed story. Never a push except the story branch under `merge=mr`; never a push of the default branch.
