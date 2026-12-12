# The request description

Every merge/pull request description is filled from this fixed shape by
`bin/gier request-description <story-id> <verdict-file> [--unreviewed
<ref>]`, run from a project root, and used by `/work` and `/close`. It
replaces gluing strings in the shell: one template, filled the same way
every time.

```
## Story
<the spec's story sentence>

## Spec and test
`specs/<story-id>.yaml` (its acceptance criteria are the checks the review judged against); `<test_ref>`

## Review verdict
<every line of the verdict file, in order>
```

The whole verdict goes under `## Review verdict`, as the file holds it, its
trailing blank lines dropped. A heading line of the verdict outside a fenced
block gets two more `#`, six at most, so `# Verdict: <story>` stands below
`## Review verdict` and not beside it; a line outside a fenced block that
starts with a slash command gets that command in backticks; every other line,
and every line inside a fenced block, is written as it is. The voice check
reads every line of it.

When the spec's criteria carry ids and the story has a record of its first
failing run (`specs/<story-id>.first-run`), the description starts with one
more part, written by gier from the spec, the record, the last local run
(`.gier/last-test`) and the story's commits, and edited by no role. It stands
between two lines that GitLab and GitHub do not show, above `## Story`:

```
<!-- gier:criteria -->
## Criteria

| Criterion | Case | Seen failing | Passes (last local run) |
| --- | --- | --- | --- |
| C1: <the criterion's first sentence> | `<the case that names it>` | yes | yes |
| C2: <...> | `<case>` | not seen | no |
| C3: <...> | the review | - | - |
| C4: <...> | after deploy | - | - |
| C5: <...> | not in the record | - | - |

## Test changes
- `<short hash>`: <reason>

<!-- gier:criteria end -->
```

A later submit of a story whose request is open rewrites what stands between the two marks with the part as it is then, and no other line of the description.

A dropped criterion has no row. Passes reads `yes`, `no` or `not run`; the
last run's tree is not compared. `## Test changes` stands inside the part
when the story has any, and after the verdict for a story with no such part.

When `--unreviewed <ref>` is given, one more paragraph follows a blank
line:

```
The last commit, <ref>, was not reviewed.
```

Literal forms — the story sentence, the spec and test paths, a leading slash
command of the verdict — go in backticks; GitLab reads a raw `<` outside a code span as
HTML and drops it, so `request-description` refuses one, naming the line,
rather than silently losing it. Run `bin/gier check-voice` on the filled
description before opening the request.
