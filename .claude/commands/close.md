---
description: Close a story once its request has merged, close an epic after its demo, or drop a story with a reason.
argument-hint: <epic or story, by id or title> [because <reason>]
---

Run this before anything else in the session.

!`bin/gier status --porcelain || true`

!`bin/gier status || true`

If `bin/gier` is missing, this is not a gier project. Say to run
`bin/gier install` from a gier checkout, then prime the project, and
stop.

## Resolve

The argument is: $ARGUMENTS

It names an epic or a story, by id or by a fragment of its title. Match it,
case-insensitively, as a substring of the title, against the epics and stories in the pre-run output above
(`bin/gier name <id>` prints a title). If nothing matches, say so and stop. If the fragment
matches more than one, list the matches and ask which one is meant, in this shape. The session fills the options with the matches (title only) and recommends one; the recommended option goes first.

**Deciding:** which epic or story is meant.

1. **<Match title>** <one line on what it is>. <When it fits the fragment best: I recommend this because <reason>>
2. **<Match title>** <one line on what it is>

Which one is meant?

Say the
id once, alongside its title, since the human must type it — never again
after that.

If the argument contains `anyway because <reason>` and names a story, this is
the story-close path with the failed-pipeline override below. Otherwise, if
the argument contains `because <reason>`, this is the drop path below.
Otherwise, if it names an epic, this is the epic path; if it names a story,
this is the story-close path.

## Epic path

If the epic is the upkeep epic (its id is the `upkeep=` line of `.gier/config`),
refuse in one line, "<epic-id> is the upkeep epic and stays open: it is never
closed", and stop: ask no demo question, run no `bd close` and open no `close/`
branch or request.

If any story of the epic is not done, name them (by title) and stop —
demo only what is actually finished.

Otherwise read the epic file's `demo:` field and ask ONE question, in this
shape. The session fills the options with the concrete choice and recommends one.

**Deciding:** whether the epic's demo was shown.

1. **Shown** the demo ran and the human says what it showed. <When the demo was run: I recommend this because <reason>>
2. **Not yet** the demo has not been shown, so the epic stays open

Was the demo shown, and what did it show?

Run `bin/gier ready <epic-id>` before touching `journal.md`. If it exits
non-zero, stop and show its message.

The closing entry is committed in a worktree on `close/<epic-id>`, so the
project's checkout is never switched or dirtied. Every command here runs as `cd
<folder> && ...`: `<project>` is the project's checkout, the folder the session
started in. Run `cd <project> && bin/gier branch --close <epic-id>`: it finds or
makes `.gier/worktrees/close-<epic-id>` on `close/<epic-id>`, cut from the
default branch, switches nothing in the project and prints the worktree's path as
its last line; call it `<close>`. It is built and not rendered: it holds
`journal.md` and the fixes of the documentation sweep below.

Run the documentation sweep before the closing entry. It is never skipped.
Each story's own review read one story's lines. The sweep reads the whole
document once the epic is done, so the documentation stays true as a whole.

1. List the documentation the epic's stories touched: the files `README.md`
   and `docs/**` that appear in the merged diff of each story of the epic
   (`cd <project> && git log -p --grep '^<story-id>:' <default> -- README.md
   docs` shows it). A story that touched no documentation adds nothing.
2. Read each touched section whole, in `<close>`, against the code as it is now,
   at three levels. Does the document still work as a whole (developmental)?
   Does each paragraph hold one idea (line)? Are the words, names and paths
   right (proofreading)?
3. Fix, in `<close>`, what is no longer true or what a client would not
   understand. Commit the fixes alone with subject `<epic-id>: docs sweep`
   (`cd <close> && git add <files>`, then `cd <close> && git commit -m
   "<epic-id>: docs sweep"`). When nothing needs a fix, make no commit.
4. Run the voice check over the touched files: `cd <close> && bin/gier
   check-voice <the touched files>`. Fix or overrule what it refuses.
5. Write the result as one paragraph for the closing entry: what was read and
   what was changed. A sweep that finds nothing says so in one line, such as
   "Documentation sweep: read <files>; nothing needed a change."

Append an epic entry to `journal.md` in `<close>`:

```
## <epic-id> — <outcome first line> (<date>)
<the human's answer, verbatim, as one line>
<the sweep's one paragraph: what was read, what was changed>
```

Then `cd <project> && bd close <epic-id> --reason "demo shown: <answer>"`, then
`cd <project> && bin/gier plan-sync push` (a `warn` line is relayed and the command goes on).

Read `merge=` from `.gier/config`; a missing key means `merge=local`. Commit
`journal.md` alone in `<close>` with subject `<epic-id>: close` (`cd <close> && git add journal.md`,
then `cd <close> && git commit -m "<epic-id>: close"`).

Under `merge=local`: fast-forward the default branch from it, 
`cd <project> && git merge --ff-only close/<epic-id>` (the project's checkout is on the default branch: nothing here
switched it; when it refuses, stop and report), then remove the worktree,
`cd <project> && bin/gier branch --close <epic-id> --back`, and delete the branch,
`cd <project> && git branch -d close/<epic-id>`.

Under `merge=mr`: this closing entry gets its own request, the same as a
story's code — it does not go straight to the default branch. Push it
(`cd <close> && bin/gier push-branch close/<epic-id>`, the push a story's request gets, so the request runs one pipeline). Build the description as
`bin/gier request-description` shapes a story's: a `## Demo` heading and the
answer, one sentence. Run `bin/gier check-voice` on it, fix or overrule
anything it refuses, then open a merge request for it (`glab mr create
--source-branch close/<epic-id> --target-branch <default> --title
"<epic-id>: close" --description "<the demo answer>" --yes`, or `gh pr
create` with the same fields on github.com). Then remove the worktree, `cd <project> &&
bin/gier branch --close <epic-id> --back`; the project's checkout was never switched.

Say the roadmap's next epic (`bd ready` among epics), or say the roadmap is
empty.

## Story-close path (a story, no `because`)

Read the story's state from `bin/gier status --porcelain` above.

When the state is `mr-open`: run `git fetch origin` in this project and in
every repo `bin/gier touched <id>` prints, then `bin/gier merged <id>`.
Read the request's URL from `.gier/mr/<id>` now, before finish removes it.
Run `bin/gier expects <id>` too: it prints each `expects:` line of the story's
spec beside what happened (`contradicted` or `held` as the review judged it,
`not judged` when the verdict names it neither way, or `not checked` when the
story has no review verdict file to read) and nothing for a spec with none; say
those lines to the human with the merge, so a prediction that was wrong is seen.
If `merged` passes, run `bin/gier pipeline <id>` before finish and read its
word:

- `running`: say the pipeline is still running, so wait for it and run
  `/close <id>` again; change nothing, and do not run finish.
- `passed` or `none`: go on to finish.
- `skipped`: no test ran in the request's pipeline, so look for other evidence that they passed: run `bin/gier pipeline <id> --merged`, which reads a skipped request as passed when main's pipeline on the commit the request merged passed or, under `suite=local`, the story's own full local run covered the request's head. When it prints `passed`, record each `evidence <url>: ...` line it printed with `bd update <id> --notes "closed with a skipped request pipeline: <evidence>"` (several lines go in one note, one to a line, since `--notes` replaces the note), say in one line which evidence you used (main's pipeline on the merge commit, or the local run), and go on to finish. When it prints `skipped`, no evidence was found: stop before finish and change nothing. Name the request (its URL) and say the pipeline was skipped, so no test ran in it and no other evidence was found; if a pipeline on the merge commit is still running, say to wait for it and run `/close <id>` again, or to override. The way out is the one `failed` has: `/close <id> anyway because <reason>` closes it despite the skipped pipeline, recording the reason with `bd update <id> --notes "closed with a skipped pipeline: <reason>"`, then go on to finish. Without a reason, ask for one and stop. When it prints `failed` or `running`, handle that word as below. A story with several requests closes without the override only when every skipped request has evidence.
- `unknown`: say in one line that the pipeline could not be read, then go
  on to finish.
- `failed`: stop before finish and change nothing. Name the request (its
  URL), and give the two ways out. A flaky run is re-run on the forge, then
  `/close <id>` is run again; a flaky failure that passes on the re-run is
  not a finding. A real failure gets a fix story through `/story`, and the
  fix story records the failure (`--from pipeline`) as it is drafted; this
  story is closed with `/close <id> anyway because <reason>`, which closes it despite the failed pipeline. When the
  argument carries `anyway because <reason>`, a failed pipeline does not
  stop it: record the reason with `bd update <id> --notes "closed with a
  failed pipeline: <reason>"`, then go on to finish. `anyway because` is
  only for a merged story whose pipeline failed; without a reason, ask
  for one and stop.

Once the pipeline allows it, run `bin/gier close-issue <id>` (it reads the
request's URL from `.gier/mr/<id>`, which finish removes, and the story's
external reference from beads). When that reference is an issue URL it
comments on the issue with the request's URL and closes it through `gh` or
`glab`, asking nothing: the merge is the human's yes. When the tool is
missing, not authenticated or refused, it leaves the issue open, says so and
prints the comment to paste; relay that. Then run `bin/gier finish <id>` on
its own, never joined to the next command with `;` or `&&`, and read its exit
status. Only when it exits 0, run `bd close <id>`, then
`bin/gier plan-sync push` (a `warn` line is relayed, nothing stops), and
end by running `bin/gier closing close-story --title "<title>" --url
"<the request's URL>" --done "the story was merged and closed" --who you`
(it works out the Next line from the backlog; do not pass `--next`) and relay
its output verbatim as the last thing you say.

When finish exits non-zero it has refused in one line on stderr
(`gier: finish: <id>: <what>`) and the story is still at `mr-open`: stop
there. Run no `bd close`, no `bin/gier plan-sync push` and no
`bin/gier closing close-story`. Relay finish's line as printed, say the story stays
open, and say the way on is to fix what finish named and run `/close <id>`
again. End by running `bin/gier report --done "the story stays open in beads" --next "run /close again once what finish named is fixed" --blocked "finish refused: <finish's line after 'gier: finish: <id>: '>" --who you`
and relaying its output verbatim as the last thing you say (the id goes in
the sentence you say, as `/close <id>` again, never in the report, whose
bare-id rule refuses it here).

Run `bin/gier finish` from the project's checkout, never from inside a story's worktree under `.gier/worktrees/`: finish removes that worktree, never switches a checkout that is on another branch (it moves the default branch's ref and leaves the checkout and its HEAD reflog alone; a checkout already on the default branch is only fast-forwarded, and one on the finished story's own branch is switched to the default branch, since that branch is deleted) and refuses inside one.

If `merged` does not pass, a request is
still open: name the open repos from its lines and change nothing, and end
with `bin/gier report --done "nothing changed" --next "merge the request"
--who you`.

Any other state: change nothing and give the direction from the state.

- `story-no-spec`, `spec-no-criteria`: run `/story`.
- `spec-no-test`, `test-not-red`: run `/test`.
- `red-not-green`, `green-refactor-pending`, `awaiting-review`,
  `merged-log-missing`: run `/work`.
- `mr-open` with a request still open: merge the request.
- `waiting`: the story waits on someone outside the session; it is not ready
  to close.
- `done`: nothing left to do.

Directions end with `bin/gier report --done "nothing changed" --next
"<the command from the state>" --who you` (add `--blocked "<why>"` where it
fits), relayed verbatim. This path does not use the Close section below.

## Drop path (`because <reason>`)

Require the `because <reason>` clause (open prose: a reason has no fixed options). If it is missing, ask for the reason
and stop — a dropped story always carries one.

Refuse if the story's state is `red-not-green` or any later state (work is
in flight or merged): say that `/work` owns that story now, or that
`/close <id>` closes it once merged, and stop. This path is only for a
story nobody has started building.

A dropped story never closes its issue: this path does not run the close
step, and a reported issue stays open.

Run `cd <project> && bin/gier ready <id>` before touching the spec. If it exits non-zero,
stop and show its message.

The story's worktree and story branch go with it: a story lives in its worktree
from `/story` to `/close`, and a dropped one has none left to live in. Every
command here runs as `cd <folder> && ...`, each beginning in `<project>`, the
project's checkout. Read the spec from where it is (`specs/<id>.yaml` in the
story's worktree `.gier/worktrees/<id>`, on `story/<id>`, or in the project).
The story's own knowledge and notes-list lines (what `/story` recorded under
`knowledge/` and any line in `journal.md` on `story/<id>`) belong to no story
once it is dropped, so they are carried onto `plan/notes` while the story's
worktree still exists: `cd <project> && bin/gier branch --plan notes` makes (or
finds) `.gier/worktrees/plan-notes` on `plan/notes` and prints its path as
`<notes>`; copy those knowledge lines and notes-list lines into `<notes>` (the
knowledge files and `journal.md` merge by union), commit them there with subject
`<id>: drop notes`, and land them as `/plan` lands its commit: under `merge=mr`
push `plan/notes` and open one planning request, or add to the one already open
(`.gier/mr/plan-notes` holds its address), under `merge=local` fast-forward the
default branch from `plan/notes`, delete the branch and remove the worktree.
Then, from the project's checkout, read each declared repo's story branch from
`cd <project> && bin/gier touched <id>` (`story/<id>`, `feature/<ticket>` for a
client repo), remove the story's worktree and the worktrees it holds of the
declared repos with `cd <project> && bin/gier branch <id> --back` (it refuses
one with uncommitted changes: stop and show its message), and delete the story
branch of the project and of each declared repo: `cd <project> && git branch -D
story/<id>` and `cd <repo> && git branch -D <its story branch>` (skip each that
does not exist).

Otherwise:

1. `mkdir -p epics/<epic-id>.notes`
2. `git mv specs/<id>.yaml epics/<epic-id>.notes/<id>.yaml` (a spec that
   lived only on the story's branch is written to that path from the copy read
   above and added) — a parked spec is a note on the epic, not a story anymore.
3. `bd update <id> --notes "dropped: <reason>"`
4. `bd close <id> --reason "dropped: <reason>"`, then
   `bin/gier plan-sync push` (a `warn` line is relayed, nothing stops)

Read `merge=` from `.gier/config`; a missing key means `merge=local`.

Under `merge=local`: commit with subject `<id>: drop`, straight onto the
default branch, as today.

Under `merge=mr`: the drop gets its own request, the same as a story's
code — it does not go straight to the default branch. `git switch -c
drop/<id>` (from the default branch), commit with subject `<id>: drop`,
push it (`bin/gier push-branch drop/<id>`, the push a story's request gets, so the request runs one pipeline). Build the description as
`bin/gier request-description` shapes a story's: a `## Reason` heading
and the drop reason, one sentence. Run `bin/gier check-voice` on it,
fix or overrule anything it refuses, then open a merge request for it
(`glab mr create --source-branch drop/<id> --target-branch <default>
--title "<id>: drop" --description "<reason>" --yes`, or `gh pr create`
with the same fields on github.com). Then `git switch <default>`.

Then show what `bin/gier status` says now.

## Close

End by running `bin/gier closing close --closed "<what was closed or
dropped>" --note "<where its note went>" --done "the epic or story was
closed or dropped" --who you` (and `--blocked "<why>"` when this command
stopped early), with the wording from the path taken above; it works out the
Next line from the backlog, so do not pass `--next`. Relay its output
verbatim as the last thing you say. Nothing follows it.
