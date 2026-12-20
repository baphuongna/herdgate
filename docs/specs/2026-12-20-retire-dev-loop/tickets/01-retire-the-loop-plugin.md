# 01 — Retire the loop plugin: the plugin, its op, its two screens and their tests; one stale docs line

**Status:** done
**Wave:** 1
**Blocked by:** — (`remove-old-herdview`, stacked on it: merged first, `a14dc5e9`)
**Blocks:** —

Scope and numbers: `../README.md`. One integration branch, `retire-dev-loop`, cut from `remove-old-herdview` @
`3238b438` (so it carries that branch's two commits and merges after them); the code is one commit, `60f8fc6b`
— 36 files, +22 / −3,831. Merged only on the owner's word — that is the step left, hence the label.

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
   `test/loop-audit.test.ts`, `test/devloop-docs.test.ts`, `test/loop-boot.test.ts`,
   `test/disk-guard.test.ts` — 77 tests with the PWA's one.
6. `scripts/disk-guard.sh`: the dev-loop timer's disk guard, used by nothing else in the tree.
7. v2's Insights sub-view: `"loop"` in `ActivityScreen.tsx`'s type and `#loop` hash, the "Loops" button and
   its frame; `insights.loop` and `insights.activityLoopBtn` in `scripts/testids.ts`; the 20 `ux.learn.*`
   words and `activity.loopTitle` in `i18n.ts` and `i18n.vi.ts`.
8. `herdview_v2/test/alive-keys.test.ts` re-measured: `src/lib` reaches 196 dictionary keys by plain match,
   192 dotted (was 215 / 211 — the card's code named nineteen).
9. `package.json` `files` (the two `plugin/loop/…` globs), README.md `:310`.
10. `docs/DEV-LOOP.md`: a notice under the header and the word "retired" in the driver bullet and the disk
    rule — the workflow lives in Herdgate Agents and one worktree per worker. The file, `AUTO.md` and the
    two monthly logs stay as written otherwise (history).

## Acceptance

- [x] The exhaustive grep (README, "A second, exhaustive grep") outside history finds only: `docs/DEV-LOOP.md`
      (the record, now marked retired), `experiments/ovis-fork/evidence/*.json` (evidence of 2026-12-05),
      comments in `experiments/pi-spawn/sdd.mjs` that cite `AUTO.md`, and one old string inside a fixture
      (`herdview_v2/test/release-protocol.test.ts:41`). The first grep missed `test/loop-boot.test.ts` —
      its path to the plugin is built with `join(…, "plugin", "loop", …)` — and the root test run caught it
      (one red file), which is why the numbers below are from a second full run.
- [x] Root: cold `npm run check` 0; `npm test` **1,074 = 1,058 pass / 0 fail / 16 skipped** (774 s) —
      1,151 on `remove-old-herdview` minus 77: 65 + 4 + 7 in the six loop/timer files and the PWA's one.
      `test/web.test.ts` keeps its allowlist assert: the client sends exactly the ops it lists.
- [x] Herdview v2: cold typecheck 0; `tsc -p tsconfig.test.json` **66 = the baseline 73 minus the seven that
      sat in `test/loop-status.test.ts`**, none new (compared by file + code + message; the three
      `palette-registry` messages differ only in the key count they quote); `npm test` **1,985 = 1,984 / 0 /
      1** (was 1,995: ten were the loop's); `rm -rf .next && npm run build` exit 0 in 40 s; `verify` 62 =
      58 pass / 0 fail / 4 skipped (611 s), `insights-screen` among them.
- [x] `docs/DEV-LOOP.md` is 30,770 bytes after the edit — under the 32 KiB cap the dropped test held
      (30,162 before).
- [x] README.md and `package.json` no longer list the plugin or the op; the npm tarball carries no
      `plugin/loop/**`: 1,915 files (was 1,920 — the plugin's five); the three shape tests green.

## Closing — 2026-12-20

Merged `a8700aa3` ("Merge retire-dev-loop") after `a14dc5e9` ("Merge remove-old-herdview"); pushed
`origin/main` `afc1206e` → `a8700aa3`. On this machine, on the owner's word: the plugin **disabled**, then
**uninstalled**; the two units, the drop-in and the script **removed** (copies in `../evidence/`), and what
the uninstall leaves behind removed by hand. Commands and results in
`../README.md`, "Merged, pushed, and this machine". Every box above is ticked.

## Not this ticket (the owner's word each)

- On this machine (README, "What changes"): `herdr plugin disable dev.herdgate.loop` (then uninstall), keep
  `~/.local/state/herdr/plugins/dev.herdgate.loop/` as the evidence; and the older driver's three files under
  `~/.config/systemd/user/` (`herdgate-dev-loop.service`, `herdgate-devloopd.service`,
  `herdgate-dev-loop.service.d/30-disk-guard.conf` — the last names the script this ticket removes) with
  `~/.local/bin/herdgate-dev-loop.sh`. All inactive; none started by a timer.
- Order matters on this machine: `herdr plugin list` shows the installed plugin as
  `dev.herdgate.loop (herdgate-loop) enabled [local:/home/bom/source/herdgate/plugin/loop]` — it is linked
  to the live checkout's directory. Disable it **before** the live checkout moves to a tree without
  `plugin/loop` (what Herdr does with an enabled plugin whose directory is gone was not measured here; its
  two `[[events]]` hooks are what would be looked for on every settle). The same holds for a machine whose
  installed copy came from the npm package, at its next update.
- Done since, on "làm luôn các phần chưa làm": merge, push; on this machine the disable, the uninstall
  (`herdr plugin uninstall dev.herdgate.loop`), the removal of the units and the script, and of what the
  uninstall leaves behind (`../README.md`).
- Done since: the release — **0.20.0** (`2c9efc88`, tag `v0.20.0`, on npm; `../README.md`, "Released as 0.20.0").
- The laptop, measured (probe pane, closed): no loop plugin installed — one plugin, `dev.herdgate.agents` — so the
  order above does not apply there.
- Still the owner's word: `herdgate update` on the laptop (0.19.2, Node 22.14.0) — it would take away that machine's
  local Herdview v1, until Herdview v2 is in the package (the owner decided on 2026-12-20 that it is packaged the way
  v1 was). Deployed here at 19:00 on the owner's word (`../README.md`, "Deployed").

## Comments

2026-12-20 — claimed, built in `/tmp/hv-rm-v1` on `retire-dev-loop` (cut from `remove-old-herdview` @
`3238b438`), committed `60f8fc6b`. Logs in `/tmp/hv-perf/`: `gate-loop-{root-check,v2-typecheck,v2-tc-test,
v2-unit,shape,v2-clean-build,v2-verify}.log` (the first pass: one red file, `test/loop-boot.test.ts`), then
`gate-loop2-{root-check,v2-unit,root-test}.log` on the final tree (the v2 code did not change between the
two, only that one test file was removed and the alive-keys pin corrected). Verify output:
`/tmp/hv-rm-v1-verify-loop`.

Mistakes of mine on the way, none reaching a commit: the first map (and a first exhaustive grep) missed two
test files — `test/loop-boot.test.ts`, whose import path is assembled with `join`, and
`test/disk-guard.test.ts` with its script, which the first table did not mention at all; the test run was
the net. A first comparison of the test-typecheck errors said "65 new" because the two runs print
`file(line,col)` and `file:line` and I sorted them under two collations — compared by file + code + message
it is 73 → 66. A splice into `test/alive-keys.test.ts` left the old body under the new one (the file did not
load) before it was cut off. The verify suites rewrote 219 screenshots under `docs/specs/**` once more:
restored before the commit (0 docs/specs files in it).

**Three textual conflicts with `gate-data-plane` @ `b741bbcc`** (that branch moved twice while this was
built), each one hunk where it edited the lines beside the ones this branch removed. The merged forms, each
written out and checked to parse (`node --check`; 0 `loop.status` / `herdview` left):

- `README.md`: their attachment paragraph (the upload's blocks, quota) and this branch's closing line
  "— plus the SSH/mobile leg below.", without their `· \`loop.status\` …` line.
- `test/web.test.ts`: their `allowed` list — `"attachment.abort", "attachment.chunk"` added — without
  `"loop.status"`.
- `plugin/server/index.mjs`: the publisher's `hello` line with their `…(agentBinaryEnabled() ? { binary: true }
  : {})` and without `…(herdview ? ["herdview"] : [])` — the same hunk `remove-old-herdview` meets.
