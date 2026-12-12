# Templates

## Where things live

- Specs live at `specs/<story-id>.yaml`.
- Epics live at `epics/<epic-id>.yaml`.
- Ids are beads issue ids.
- The notes list lives at `journal.md`: one line per lesson, written only
  when a story taught something (see `journal.md` template below and the measurements row
  format it accompanies).

## Containers

- **Roadmap** = the set of epic beads plus the dependencies between them
  (`bd dep add <later-epic> <earlier-epic>`). An epic bead's title is its
  one-line outcome. Order lives only in `bd dep`.
  May not hold: dates, estimates, specs, paragraphs.

- **Epic** = an epic bead plus its `epics/<id>.yaml`; its child tasks are its
  stories. Done when the `demo` can be shown.
  May not hold: code (branches are per story, never per epic).

- **Backlog** = `bd ready` excluding epics. A story is admitted only when its
  acceptance test is writable; before that it is a note on the epic.
  The pre-commit hook runs `bin/check-spec` on every staged `specs/*.yaml`
  and refuses the commit on `refuse:`, enforcing the file-level half of
  this.
  May not hold: stories without writable acceptance tests.

- **Log** = `measurements.md` plus the notes list `journal.md`, written
  after a story merges (when `.gier/config` has `log=on`, the default).
  `measurements.md` gets one row appended in this format: `| <story-id> |
  <elapsed> | <active> | <cycles> | yes|no |` (story id, elapsed minutes,
  active minutes, review
  cycles to green, whether the test failed before the fix). `journal.md`
  gets one line — `- <date> <story-id>: <lesson>` — only when the story
  taught something that should change how the work is done; most stories
  add nothing.
  May not hold: entries for a story that has not merged.
