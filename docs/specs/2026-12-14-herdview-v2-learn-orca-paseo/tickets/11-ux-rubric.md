# 11 — UX rubric for herdview, applied to Chat, Settings and Needs you

**Status:** ready-for-human (round 2 built on `herdview-v2-learn`; tickets 13–21 are its output, `needs-triage`, wave 4). **Wave:** 3. **Blocked by:** 01 ✓, 09 ✓. **Blocks:** –. **Type:** research + fixes.

From Orca's rubric (`orca/docs/styleguide/ux-review-rubric.md:11-32`) and UX rules (`orca/docs/STYLEGUIDE.md:81-88`),
Paseo's copy (`paseo/docs/design.md:192-212`), states (`:214-236`) and space budgets (`:180`, `:186`).
Decisions L1, L9, L10. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `537b26f8`)

- herdview has a look law (K8: tokens, sizes, icons, motion) and a kit law (K1–K5); it has **no written UX
  rubric** a review can read (`docs/specs/2026-12-12-herdview-v2-kit-first/README.md`, the K table; the
  tickets' "Open" sections note findings one at a time — e.g. ticket 17's "the phone chip row ends in a fade;
  the last chip is cut").
- Layout budgets: the shell's drawers at ≤ 900 px (app-shell fork), the right panel 280–460 px
  (`components/workbench/RightSidePanel.tsx:4-5`), the settings column 760 px in a 1 080 px frame (ticket 17).
  No table records the centre minimum, the composer's compact width, or the phone boundaries per region.
- Copy: EN + VI in one commit is enforced (`test/i18n-leak.test.ts`); no rule checks trailing periods,
  title-case buttons, or in-flight labels.

## Target

1. **`05-ux-rubric.md`** beside this spec's files: Orca's 18 judging points re-worded for a terminal-centred
   dev tool, each with (a) the rule in one line, (b) the herdview file(s) that must satisfy it, (c) how to
   check it in a review (a shot, a measurement, a grep). Points, in the rubric's order: progressive
   disclosure; action hierarchy; click count; default focus and Enter / Esc; keyboard navigation (the
   palette); shortcut labels (kbd only for real bindings — `components/kit/KeyBar.tsx`,
   `lib/client/key-bindings.ts`); alignment to the rails; copy quality (L10); settings subtext (one line);
   dialog size; empty and error states (the kit `EmptyState` + one action; `frame_too_large` as the test case);
   external links (the setup guide); affordance; density; cards; side-by-side; animation and reduced motion
   (`prefers-reduced-motion`: 1 file today — `grep` it, name it); SSH latency (the TUI backend's remote
   panes: disable at once, show loading after 200 ms).
2. **Layout budgets table** filled in [04-spec §4](../04-spec.md#4-layout-budgets-to-measure-in-ticket-11-and-record-here):
   measure at 1440 / 1024 / 768 / 390 the left sidebar width, the right bar's width and when it becomes a
   drawer, the centre's minimum before the key bar wraps, the composer's tools-bar wrap width, the settings
   column and gutters, the page headers' heights. Today → Target per row; where a page disagrees with its
   budget, a ticket.
3. **Apply once**: review Chat (the composer and the transcript), Settings (the page and the layer) and
   Needs you against the rubric on shots at 1440 and 390, dark and light; write the findings as a numbered
   list in `05-ux-rubric.md` § Findings with the shot and the element named; the top three per screen become
   tickets (numbered after 12) or are fixed in this ticket when they are one line each.
4. **Copy pass** over the strings the three screens show (`herdview_v2/src/lib/i18n.ts`, `i18n.vi.ts`):
   sentence case; no trailing period on labels and single-clause hints; imperative buttons; in-flight
   "Saving…"; result verbs only after a result. `test/i18n-leak.test.ts` (or a new `i18n-copy.test.ts`) flags
   a label ending in "." and a Title Case button in EN (VI is checked by eye: Vietnamese has no case rule).

## Acceptance

- [x] `05-ux-rubric.md` exists with 18 rules, each naming a file and a check. — round 1, `988a1c86`, merged `0ed1c582`
- [x] The budgets table has Today → Target for ≥ 7 rows, measured (the probe script kept under
      `herdview_v2/test/ui/_probe-budgets.mjs`). — 8 rows, `budgets.json` at 4 viewports
- [x] Findings: ≥ 10 named across the three screens, each with the shot file; the three per screen that are
      not fixed here are tickets or `wontfix` with a reason.
- [x] The copy test runs in `npm test` and passes after the pass (count the strings changed in Comments).
- [x] `npm test` green (1588 / 0 / 1 at `cf4d228a`).

## Open

- Whether the rubric should become a lint (Orca enforces its chat type scale with `ast-grep`) — after the
  findings show which rule drifts most.

## Comments

- 2026-12-14 — claimed by the parent Pi on the owner's word ("cho các subagent chạy task, bạn review"). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-11-ux-rubric` from `herdview-v2-learn`; brief `/tmp/hv-learn/brief-11.md`. **Round 1 is research only**: the rubric file, the measured budgets table and the findings with shots (steps 1–3). No copy pass, no component fix in this round — the parent turns the top findings into fixes after review. The research round is not blocked by 01 / 09 (the fixes are).
- 2026-12-14 — dispatched: worker `026ce136` (Space `w0`), checkout `~/.herdr/worktrees/herdgate/learn-11-ux-rubric`, base `herdview-v2-learn` @ `ebf7be7a`; policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback.
- 2026-12-14 — **round 1 accepted** (parent review): worker `026ce136` commit `988a1c86` on `learn-11-ux-rubric`,
  merged into `herdview-v2-learn` as `0ed1c582` + parent fix commit (R3/R9/R16 re-worded — three rule sentences
  still carried Orca's wording; F2 re-anchored to the Terminal frame — the chat view has no key row, the probe
  measured the hidden terminal composer; the worker's model cannot open images, the parent opened three shots:
  `chat-1440-dark`, `settings-layer-390-dark`, `needs-you-390-dark` — F1, F4, F9–F13 confirmed as written).
  Measured and kept: sidebar 264 / right bar 340 / centre 836–420–428 / settings column 760–489–714–352 /
  headers 44–48–48 (82 on Activity's phone); phone breakpoint 560 (`use-phone.ts:7`), not 640; reduced-motion
  CSS in 3 files; `frame_too_large` copy says "256 KB" against Law 8's 262 144 B. Not verified: the 2 `npm test`
  failures (`ws` missing in the worker's root — the worktree was auto-retired before the parent could re-run
  them; the change is docs + a `_probe` file only), the other nine shots, the 768 overlay intent.
  **Round 2 (step 4 + ★ → tickets after 12 or one-line fixes) awaits the owner's model/level choice**; it starts
  on a fresh worker (this one ended at 206 k of 260 k context) with the micro-step brief law.
- 2026-12-15 — owner: "làm liên tiếp toàn bộ ticket luôn, dùng subagent chiase/deepseek-4.1-flash max" → the round-2 model/level is settled: `chiase/deepseek-v4.1-flash`, thinking max. Dispatched as a handoff worker on branch `learn-11-r2-rubric` from `herdview-v2-learn` @ `6fda939b`; brief `~/.cache/hv-learn/brief-11-r2.md` (re-shoot on the current build; ≥ 10 findings; top three per screen → tickets from 13 or one-line fixes; copy pass + `test/i18n-copy.test.ts`; the worker may edit `05-ux-rubric.md` and create ticket files only). Waiting for the callback.
- 2026-12-15 — `b46fc7e1` was **interrupted by the owner** after it ran `node --test --test-name-pattern="typing while the lease is still opening" test/*.test.ts` for **61 minutes with no timeout** (the pattern still loads every file; the box was at load ~90 with three other workers building). Its uncommitted work — the copy pass over 56 strings (EN + VI) and `test/i18n-copy.test.ts` — was committed by the parent as `698b3d74` (`wip`, **untested**); its probes and `budgets.json` are under `/tmp/hv-learn-11/`. Rule added to the worker agreement §4 (one file or `npm test`, never a pattern across files; every waiting command under `timeout`). Takeover dispatched below.
- 2026-12-15 — takeover `1ed72bcf` (brief `~/.cache/hv-learn/brief-11-r2-continue.md`): test the wip's copy pass and `i18n-copy.test.ts`, finish § Findings / tickets, gates and suites — all under `timeout`.

## Comments

- 2026-12-15 — round 2 by `b46fc7e1` (interrupted by the owner after a 61-minute unfiltered test run; its copy pass kept as `698b3d74`) and `1ed72bcf` (takeover: the copy test, the findings, the tickets, the gates). Cherry-picked as `2b74843b` / `77a11a38` / `cf4d228a`. **Copy pass: 28 EN + 28 VI strings** over Chat, Settings, Needs you (sentence case, no trailing period on labels, imperative buttons); `test/i18n-copy.test.ts` (3 tests: a one-clause label ending in "." and a Title Case EN button are flagged, with an allow-list as entries) — proven to fail on a bad value then reverted. **§ Findings round 2**: 21 alive findings (F1–F11, F13–F16 re-shot and still holding; F12 struck — fixed by ticket 09; F17–F22 new), each `shot · element · rule · line`; the top three per screen became **tickets 13–21** (13 palette chip on Linux · 14 key row clips · 15 tools-bar wrap · 16 settings layer touch targets · 17 settings page long · 18 settings layer nav fade · 19 needs-you filter touch · 20 needs-you primary action · 21 needs-you touch targets); F15/F16 `wontfix` — ticket 08's `PageFrame` owns them. § Budgets: Today column updated where 09 and the copy pass moved a number (tools-bar history rows at 1408–1160 → 800 → 536 → 472); tickets 04/05/07/12 changed no table number.
- Gates at `cf4d228a` [Đ]: `typecheck` 0; `typecheck:test` 75 = base; `npm test` **1588 / 0 fail / 1 skipped** (+3); kit-usage PASSED (134 files, 20 244 / 20 650); worker's `verify --only workbench-chat,s4-agents,tools` 3 / 3 (re-run in the final full verify). Shots: 12 in `tickets/11-shots/`; eye-checked by the parent [Đ]: `needs-you-390-dark` — phone header (badge 0, Delegate…, ⋯), lane tabs, search, the empty-state card with one action, "FINISHED · 1"; the 11 others not eye-checked (the workers' model cannot render images — the findings cite probe numbers).
- Not verified: the look of 11 shots; the VI copy by eye; tickets 13–21 are the worker's reading of the rubric — the owner triages them (wave 4).
- 2026-12-15 — **round 3** (the parent, by eye, on `5266ed93` → `653d4871`): all 37 shots of tickets 08–11 opened; F23 (Activity's Worth a look line at 80 px on the phone) → ticket 22, F24 (Machines' chevron-only sort) → ticket 23, F25 (the "0" badge) → ticket 20; one fix on the spot (ticket 10's Back button, `653d4871`); three suspicious-looking things measured clean. Section "Round 3" in [05-ux-rubric.md](../05-ux-rubric.md). Wave 4 is now tickets 13–23, all `needs-triage`.
