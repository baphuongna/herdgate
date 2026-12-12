# 06 — Workbench leftovers from 01

**Status:** ready-for-human: built on branch herdview-v2-kit-first (03e41829), owner review pending. **Wave:** 1. **Blocked by:** 01. **Blocks:** 08.

Re-cut on 2026-12-12 to sketch A (K10–K12); the owner approved the sketch and ticket 01. Same frame as 01: the left sidebar stays, the page fills the centre. Use the kit components and look already in place from 01; no kit SaaS screen; no kit sample data. Data herdview does not have is left out and listed under Comments, never invented. Shots at 1440 and 390, dark and light, under `01-shots/`-style folder `NN-shots/`; `npm test` and the page's verify suites pass.

## Acceptance

- [ ] Terminal palette follows the theme when Theme is System and the OS switches light/dark (today it follows only `data-theme` changes). Owner approved palette-only edits in `attach.ts`/`find.ts` (2026-12-12).
- [ ] `workbench-frame` really compares the phone key row with v1 (today v1 returns no key labels, so parity is not compared): fix the selector or say why it cannot.
- [ ] `verify` runs `workbench-frame` in a fresh worktree after `npm ci` in `herdview/`, or the suite says what it needs instead of failing on a missing package.

## Comments
