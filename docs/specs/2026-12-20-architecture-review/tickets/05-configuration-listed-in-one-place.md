# 05 — Configuration is listed in one place

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

163 environment-variable names are the configuration surface (120 `HERDGATE_*`, 20 `HERDVIEW_*`,
24 `HERDR_*`), read where they are used. Rewiring 163 call sites in one go would be a rewrite, not a
seam; what is missing is that nothing lists them.

- [x] `docs/ENVIRONMENT.md` lists every name with the processes that read it, its default where the code
      gives one, and one line on what it is for — written by `scripts/env-doc.mjs`, which finds the names
      and their read sites; the descriptions are kept in `scripts/env-descriptions.json`.
- [x] A test fails when a name is read in the code and missing from the document, or the reverse.
- [x] `README.md` and `DEPLOY.md` point at the document instead of repeating parts of the list.

No call site changes in this ticket.

## Closing — 2026-12-21

Commits `89ef9a2e`, `544b4d64`.

- `scripts/env-doc.mjs` scans the code for `HERDGATE_*`, `HERDVIEW_*`, `HERDR_*` in read form
  (`process.env.X`, `env.X`, `"X" in env`), not TS constants that merely start with the prefix, and
  writes `docs/ENVIRONMENT.md`: 173 names — 128 `HERDGATE_*`, 24 `HERDVIEW_*`, 21 `HERDR_*` — each with
  the processes that read it (by directory), its default where the line gives a literal, and one line of
  what it is for, kept in `scripts/env-descriptions.json` (a hand-written entry per name; `--skeleton`
  lists the missing ones). `--check` exits 1 when the document is not what the code says.
- `test/env-doc.test.ts` 1 / 1: runs `--check`. It caught the CLI move of ticket 03 (the command modules
  under `src/host/` are the CLI's, and the area rule now says so).
- `README.md` and `DEPLOY.md` point at the document; the lists they repeated are gone.
- Root gate on the branch tip `8e152378`: `npm run check` 0 errors; `npm test` — 1,138 tests, 1,120 pass,
  0 fail, 18 skipped (690 s). On `main` at the release it was 1,121 / 1,104 / 17. The first full run
  of the branch (`a3ed4873`) had 2 red: `test/env-doc.test.ts` (the CLI's modules had moved under
  `src/host/`, so the names they read were filed under the wrong area — fixed in `544b4d64`) and one
  snapshot test in `agents-plugin.test.ts` that passes alone (106 / 106) and in the final run.
