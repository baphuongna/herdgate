# 0004. A citation is evidence only when pinned: `key@sha:path:line`, checked by `docs/specs/tools/cite.py`

Status: accepted (the owner's word was "làm luôn cả 5", 2026-12-21; spec `docs/specs/2026-12-20-agents-brief-inputs-and-evidence/`,
ticket 02). Measured first: on 2026-12-20 `docs/` held 5,575 `file:line` citations, 261 (4.7%) resolvable in this repository, 72% bare
file names (`store.ts` alone exists five times in openclaw), and the external trees had moved or were not the checkout that was researched.

A research document, a lesson's evidence (herdgate-teams 04 §7) and a `contradicts` report all cite a source. A citation is
evidence only when a later reader can re-derive it without the author's checkout, so it names three things a bare `file:line` does not:

```
`key@sha:path:line`                  L1  the path exists at that commit and the line is inside it
`key@sha:path:first-last`            L1  the same, for a range
"verbatim words" (key@sha:path:line)  L2  the same, and the quoted words stand within ±5 lines of `line`
```

- `key` is `this` (the repository the check runs in) or a line `key = /absolute/path` of a roots file kept with the owner's
  `teams.json`, never in the repository: a path is of one machine, the citation is not.
- `sha` is a commit (7–40 hex digits), never a branch. Branches move; evidence may not. Objects are read with `git cat-file` and
  `git show`: no checkout, no fetch.
- Only the citations a change **adds** are checked (lines added since `main`); what earlier documents cite is history. An unpinned
  citation is a warning (`--strict-unpinned` makes it a problem); a root not on this machine is a problem, since the check cannot
  vouch for what it cannot open (`--allow-missing-roots` makes it a warning).
- The gate runs it as a named test: `teams.json` `test_commands.citations` (lenient) and `citations-strict`; a research charter's
  `test`, or a task's `--test`, names one of them.

## Considered options

- **Keep `file:line` and resolve bare names by search.** Rejected: 95% of today's citations resolve nowhere, and a search by
  basename passes on the wrong `store.ts`.
- **Pin to a branch or a date.** Rejected: both move; only a commit reproduces the lines.
- **Check every citation in the repository.** Rejected: 5,575 unverifiable citations make the gate red for good; the rule that
  old specs are history applies to their citations too.
- **Rewrite the 5,575 old citations.** Not now: they are left as warnings, and only new lines are held to the format.
