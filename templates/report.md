# The report block

Every command ends with this block, printed by `bin/gier report` and
relayed verbatim as the last thing said -- nothing follows it.

```
Blocked: <why, only when the command stopped early>
Done: <what this command did, one sentence>
Next: <the next artefact, one sentence>
Who: <you|session, whoever does that next thing>
```

`Blocked:` appears only when the command stopped before finishing, and
names why in one sentence. `Done:` names in one sentence what this
command actually did. `Next:` names the next artefact -- a spec, a red
test, a review -- in one sentence. `Who:` says who produces it: `you`
(the human) or `session` (the assistant). Plain language throughout: no
story or epic id unless the human must type it, and then only as a title
with the id in parentheses, e.g. `the update story (gier-pst.69)`.
