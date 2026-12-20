# 01 — Retire the loop plugin: the plugin, its op, its two screens and their tests; one stale docs line

**Status:** claimed
**Wave:** 1
**Blocked by:** `remove-old-herdview` (stacked on it: Herdview v1's loop files left with v1 there)
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `retire-dev-loop`, from `remove-old-herdview`; the
code is one commit. Merged only on the owner's word.

## What changes

1. `git rm -r plugin/loop experiments/devloop-plugin`.
2. The publisher (`plugin/server/index.mjs`): the `loop.status` branch (`:938–976`) and the two tail caps
   (`MAX_LOOP_LOG_TAIL`, `MAX_LOOP_LOG_LINE`, `:43–44`).
3. The Gate PWA (`src/web/app.js`): the `loop` field of the worker state, the loop line and its words, the
   `loop.status` ask beside `worker.health`, the two reply branches; `test/web.test.ts` — the allowlist
   (`:137`), the loop test (`:180–191`), the "old host's refusal" assertion.
4. Herdview v2: `adapter/loop-status.ts`, `src/lib/protocol/loop.ts`, `src/lib/client/loop-status.ts`,
   `src/components/insights/LoopStatusCard.tsx`, `test/loop-status.test.ts`; the wiring in
   `adapter/tui-backend.ts`, `src/lib/protocol/hv.ts`, `ActivityScreen.tsx`; the `ux.learn.*` loop strings
   in both i18n files; the wiring row in `test/batch1-wiring.test.ts`; the comments that cite the files in
   `adapter/release-records.ts`, `scripts/kit-usage.mjs`, `test/release-protocol.test.ts`.
5. Root tests gone with what they tested: `test/loop-plugin.test.ts`, `test/loop-status-op.test.ts`,
   `test/loop-audit.test.ts`, `test/devloop-docs.test.ts`.
6. `package.json` `files` (the two `plugin/loop/…` globs), README.md `:310`.
7. `docs/DEV-LOOP.md`: line 9 names the plugin as the driver — it says the plugin is retired (2026-12-20)
   and the workflow lives in Herdgate Agents and one worktree per worker. The file, `AUTO.md` and the two
   monthly logs stay as written otherwise (history).

## Acceptance

- [ ] `git grep -nE "loop\.status|dev\.herdgate\.loop|LoopStatus|protocol/loop|plugin/loop|devloop-plugin"`
      outside `docs/` finds nothing but the comment that says the plugin is retired.
- [ ] The publisher still answers every other op: root `npm test` green; `test/web.test.ts` green with the
      loop entries gone.
- [ ] Herdview v2: cold typecheck 0; `tsc -p tsconfig.test.json` no new error; `npm test` green; `rm -rf
      .next && npm run build`; `npm run verify` — every suite green, the Insights suites among them.
- [ ] `docs/DEV-LOOP.md` is within the 32 KiB cap the dropped test held (measured, the number written here).
- [ ] README.md and `package.json` no longer list the plugin or the op; the npm tarball carries no
      `plugin/loop/**` (`npm pack --dry-run`).

## Not this ticket (the owner's word each)

- On this machine: `herdr plugin disable dev.herdgate.loop` (then uninstall), keep
  `~/.local/state/herdr/plugins/dev.herdgate.loop/` as the evidence.
- Merge (after `remove-old-herdview`), push, the release that carries it, `herdgate update` on the laptop.

## Comments

2026-12-20 — claimed; the branch is cut from `remove-old-herdview` @ `3238b438` (its second commit,
`herdgate view` → Herdview v2, is in).
