# 05 — Configuration is listed in one place

**Status:** ready-for-agent
**Wave:** 1
**Blocked by:** —
**Blocks:** —

163 environment-variable names are the configuration surface (120 `HERDGATE_*`, 20 `HERDVIEW_*`,
24 `HERDR_*`), read where they are used. Rewiring 163 call sites in one go would be a rewrite, not a
seam; what is missing is that nothing lists them.

- [ ] `docs/ENVIRONMENT.md` lists every name with the processes that read it, its default where the code
      gives one, and one line on what it is for — written by `scripts/env-doc.mjs`, which finds the names
      and their read sites; the descriptions are kept in `scripts/env-descriptions.json`.
- [ ] A test fails when a name is read in the code and missing from the document, or the reverse.
- [ ] `README.md` and `DEPLOY.md` point at the document instead of repeating parts of the list.

No call site changes in this ticket.
