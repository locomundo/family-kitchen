---
description: Prime this project for the loop, in conversation: logging, your test command, then gier init.
---

Run this before anything else in the session.

!`ls .gier 2>/dev/null || true`

!`cat .gier/config 2>/dev/null || true`

!`ls epics specs 2>/dev/null || true`

If `.gier/manifest` is absent, gier is not installed here. Say so, give
the one command to run from a gier checkout — `bin/gier install <this
project>` — and stop.

If `.gier/config` already has an `initialised=` line, this is an existing
gier project: run `bin/gier init` (it is idempotent), show its `ok`
lines and the status it prints, and stop with the one-sentence rule below.

Otherwise ask, one question at a time, in plain language — never both at
once. Each question is a decision block. The session fills the options with the concrete choice and recommends one. The recommended option goes first; when the session recommends a different option than the template's first, it reorders so the recommended one is first.

1. Keep project logging on? In one sentence: when it is on, `/work` appends
   a measurements row after every story merges (and a line on the notes list, `journal.md`, only when the story taught something). Default
   yes.
2. Which command runs this project's own tests? Detect from what is on
   disk — `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, a
   `Makefile`, or a `Gemfile` — and offer that command, saying which file
   gave rise to it, so the human can confirm or override. If none of these
   is present, ask for a command outright, or "none".

Question 1 takes this shape:

**Deciding:** whether project logging is on.

1. **On** `/work` records a measurements row per story. I recommend this because it is the default and costs nothing.
2. **Off** nothing is recorded

Keep project logging on?

Question 2 takes this shape:

**Deciding:** which command runs this project's tests.

1. **Detected command** the command found on disk, naming the file that gave rise to it. <When a file was found: I recommend this because it matches the project.>
2. **Another command** the human gives one
3. **None** the project has no test command

Which command runs this project's tests?

Never ask a third question.

Apply the answers: if the answer to question 2 differs from what was
detected, or nothing was detected at all, write `runner=<cmd>` into
`.gier/config` (create the file if it is absent; replace an existing
`runner=` line; preserve every other line) before running init — init only
records a detected runner when the key is not already set. Then run
`bin/gier init --log=on` or `bin/gier init --log=off`, matching the
answer to question 1, via the shell tool, and show its summary line and the
status lines that follow.

Say what the next artefact is for this starting point, taken from the
status just shown: no epic yet — the next artefact is an epic, written with
`/plan` (an empty project needs one sentence describing the outcome; a
project with existing notes or a TODO should point `/plan` at them); an
epic already present — `/status` says the rest.
