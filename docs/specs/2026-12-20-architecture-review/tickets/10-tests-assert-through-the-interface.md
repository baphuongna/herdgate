# 10 — Tests assert through the interface, not on the source text

**Status:** ready-for-agent
**Wave:** 2
**Blocked by:** —
**Blocks:** —

85 of the root suite's 137 test files read a source file with `readFileSync`; 46 of them assert on the
text — `assert.match(src, /MAX_ATTACHMENTS\b/, "the cap constant exists")` — a count by heuristic over
the files that both read a source and match a regex or `includes` on it. A test that has to change when
the implementation changes is testing past the interface.

- [ ] Each of the 46 files is triaged in this ticket's closing comment: for every textual assertion either
      a behavioural assertion of the same fact exists in the suite (the textual one is deleted) or the
      assertion is rewritten to observe behaviour.
- [ ] The count after: written here.
- [ ] Root suite 0 fail.
