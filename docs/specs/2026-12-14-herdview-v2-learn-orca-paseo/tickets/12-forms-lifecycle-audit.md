# 12 — Forms: lifecycle audit of the dialogs

**Status:** claimed. **Wave:** 3. **Blocked by:** –. **Blocks:** –. **Type:** audit + fixes.

From Paseo's form law (`paseo/docs/forms.md`): a plain TypeScript model per form with commands and derived
state (`:16-29`), six lifecycle rules *each one killed a real shipped bug* (`:31-58`), the form kit and data
gating (`:60-111`), and the anti-patterns to reject on sight (`:113-120`). Spec: [04-spec.md](../04-spec.md).

## Today (measured on `537b26f8`, `herdview_v2/src/`)

The dialogs, with where their state lives:

| Dialog | File | State |
|---|---|---|
| New terminal / pane | `components/shell/NewDialog.tsx` | React state in the component |
| Rename pane / space | `components/workbench/RenameDialog.tsx` | React state |
| Add / rename / remove machine | `components/machines/MachineDialog.tsx:31` (`request` is one value owned by the caller) | React state; the comment at `:11-12` records a bug this shape fixed (a menu pick that opened remove right after a rename closed) |
| Pairing (bridge / Gate) | `components/machines/ConnectionDialog.tsx`, `ConnectionPanes.tsx`, the `stepper-form` | step state in the component |
| Delegate | `components/agents/DelegateDialog.tsx` | React state; worktree choice |
| Composer quick replies / roles | `components/workbench/ComposerExtras.tsx` | prefs |

Not measured yet: whether any of them rebuilds its state from live data while open (Paseo's rule 2 and 3),
serves two modes with one instance (rule 1), or derives a selected label from a live list (rule 5).

## Target

1. **Audit table** in this ticket's Comments: each dialog × the six rules, with `file:line` for the evidence
   and a verdict (holds / violates / not applicable).
2. **Fix every violation** with the pattern, not a patch: the form's state moves to a plain model
   (`lib/client/<form>-model.ts`: `openXxxForm(snapshot)`, commands, `close()`), the component renders and
   dispatches; a late-arriving input (hosts, worktrees, spaces) is an explicit `apply…()` on the model, never a
   reconstruction; the dialog mounts the model **once per open** (`useState(() => open(...))`) with a key from
   mode + record.
3. **Load state** for the lists a form reads (hosts for pairing, worktrees for delegate): a discriminated
   `connecting | loading | loaded` so an empty state is typeable only inside `loaded` (Paseo's data gating).
4. **Tests**: for each fixed form, one test that constructs the model, applies late data, asserts the user's
   in-progress input and selection survived, and **fails if the fix is reverted** (K6's standard: the model
   test replaces a UI test).
5. Nothing user-visible changes in this ticket except where a violation produced a visible bug — those are
   named in Comments with before / after shots.

## Rules it must keep

- K2: the dialogs stay the kit `dialog` / `stepper-form`; only their state moves.
- L9: a submit disables at once; a slow remote (SSH) shows its loading after 200 ms.
- The 46 suites: `tools`, `s6d-connection`, `rename`, `fleet` stay green.

## Acceptance

- [ ] The audit table in Comments covers all five dialogs and the six rules (30 cells), each with evidence.
- [ ] Every "violates" cell has a commit that fixes it and a model test named beside it.
- [ ] `test/<form>-model.test.ts` for each fixed form; `npm test` green.
- [ ] `verify.mjs --only tools,cloud,rename` (the suites that drive these dialogs) green.
- [ ] kit-usage PASSED (models live in `lib/client`).

## Open

- Whether the pairing stepper should also adopt Paseo's "resolution is explicit per host" (`idle | pending |
  complete`) — it already shows a verifying step; the audit decides.

## Comments

- 2026-12-14 — claimed by the parent Pi on the owner's word ("cho các subagent chạy task, bạn review"). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-12-forms-audit` from `herdview-v2-learn`; brief `/tmp/hv-learn/brief-12.md`. **Round 1 is the audit table only** (step 1, 30 cells with `file:line`); fixes (steps 2–5) come as separate requests after the parent has checked the table.
- 2026-12-14 — dispatched: worker `48d1cdff` (Space `w11`), checkout `~/.herdr/worktrees/herdgate/learn-12-forms-audit`, base `herdview-v2-learn` @ `ebf7be7a`; policy `rate_limit:retry 3 in 3-5m; *:stop`. Waiting for the callback.
- 2026-12-15 — the earlier worker `48d1cdff` left only the table's header (`/tmp/hv-learn-12/audit.md`, 401 B) and is gone; re-dispatched round 1 as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-12-forms-r1` from `herdview-v2-learn` @ `33b50d1e`, brief `/tmp/hv-learn/brief-12-r1.md`, no `node_modules` (reading audit only). Waiting for the callback; round 2 (the fixes) follows the parent's check of the table.
- 2026-12-15 — **round 1 verdict: accept (FINDINGS).** `23d505d2` delivered 30 cells — 17 `violates` / 7 `holds` / 6 `n/a` — kept at `tickets/12-audit-round1.md` (to be pasted here at close). The parent checked cells 1–3, 6–11, 16 against the source at `33b50d1e` (`ShellFrame.tsx:397`, `NewDialog.tsx:73-98,122-124`, `useMachineDialog.ts:73-85`, `MachineDialogBody.tsx:62,81`, `ConnectionDialog.tsx:55-64`, `useConnectionPairing.ts:35-44`, `DelegateDialog.tsx:39-48,73,112-120`, `session.ts:242-252`): all as written. Cell 15 (the token field unmounting at `connecting`) is contradicted by the green `s6d-connection-firefox.mjs:86` ("the typed code is kept for Try again") — held as `holds` until a run says otherwise. Two hooks the ticket did not name carry the state of two dialogs (`useMachineDialog.ts`, `useConnectionPairing.ts`); `FirstRunScreen.tsx:401` shares the pairing hook. Premise corrected for step 3: Delegate has no worktree list to gate (a checkbox + free-text branch, `:112-120`).
- 2026-12-15 — **round 2 dispatched in two groups** on the owner's word: group A (New · cells 1–5, Machine · 8–10, Rename · 6–7) → worker `7a98a846`, branch `learn-12-forms-a`, brief `/tmp/hv-learn/brief-12a.md`; group B (Pairing · 11–14, Delegate · 16–17; cell 15 untouched) → worker `30a849a7` taking over `23d505d2` (retired by the parent after the accept), branch `learn-12-forms-r1` recreated, brief `/tmp/hv-learn/brief-12b.md`. Both `chiase/deepseek-v4.1-flash`, thinking max, `node_modules` copied from the learn worktree. Waiting for the callbacks.
- 2026-12-15 — **group A verdict: accept — merged.** `7a98a846` delivered `621a49fe` / `194f6ee4` / `0b4d985c` (941 + / 203 −, 17 files: three models in `src/lib/client/*-dialog-model.ts`, three model tests, the three dialogs, `ShellFrame.tsx` mounts `NewDialog` only while open and keyed by host + view, `MachineDialog` keyed by mode + machine, `RenameDialog` keyed by kind + current name; 2 i18n keys EN + VI; 1 testid `shell.new.refusal`; one `shell` step "learn-12"). Cherry-picked as `ad13e0f3` / `50e774f9` / `40a82bbc`. Gates in the learn worktree [Đ]: `typecheck` 0; `typecheck:test` **75 = base** (the worker's 108 was its checkout lacking the root `node_modules`); `npm test` **1544 / 0 fail / 1 skipped** (+16); kit-usage PASSED. `verify --only shell,rename,s6-machines,tools,fleet` on `40a82bbc` started (`/tmp/hv-learn-12a-verify`) — result recorded when it lands. Deviation accepted: `openRenameForm(request)` takes no `{ names }` — the dialog has no duplicate-across-siblings rule today (`RenameDialog.tsx:53-54`), so there was nothing to move. Recorded, not fixed: the kit dialog's 200 ms way-out is cut now that the bodies unmount on close; `resolution` has no timeout (Create stays disabled with its reason while a host never answers).
- 2026-12-15 — **`/tmp` was purged mid-run** (every `hv-*` evidence dir, the briefs, the shingle script, the running `verify` of group A — disk went 97 % → 76 %). Kept: every commit (group A cherry-picked on `herdview-v2-learn`; 09's `8eb75f68` and 12B's `7c51e6e3` on their branches), the audit table in this folder. The shingle check now lives in the repo: `docs/specs/tools/provenance-shingles.py` (`58510217`). Briefs for new workers go to `~/.cache/hv-learn/`. Group A's suite run restarted → `~/.cache/hv-learn/verify-12a/`.
- 2026-12-15 — **group B: `30a849a7` returned `different_agent`** (its Pi identity changed in the pane) right after it wrote "PASS — all four suites, including the new reopen step in s6d", before it committed. Its tree [Đ: `typecheck` 0 errors in its checkout] — `pairing-model.ts` + test, `delegate-model.ts` + test, `ConnectionDialog`/`ConnectionPanes`/`useConnectionPairing`, `DelegateDialog`, `FirstRunScreen`, a 4-line `src/lib/protocol/subagents.ts` change, +1 testid, the `s6d` reopen step — was committed by the parent as `7c51e6e3` (`wip`); its result forgotten by the parent (no reply in it); takeover `3494f8f7` (brief `~/.cache/hv-learn/brief-12b-finish.md`) re-measures everything, splits the commits and answers CANDIDATE. Verdict on `30a849a7`: **defer**.
- 2026-12-15 — **group B verdict: accept — merged.** `3494f8f7` delivered `1a81ff61` (pairing) + `14c1abb6` (delegate) on the wip: close edge calls `close(form)` for both; mount comments corrected to the measured kit behaviour (`dialog/index.tsx:230` `EXIT_MS = 200`, `:354` unmount after the way-out). Cherry-picked with the wip as `a8854741` / `02e80935` / `89328d8c`. Cells 11–14, 16–17 done with `file:line` in the reply; cell 15 verified unchanged: the disclosure rule is byte-identical (`ConnectionPanes.tsx:117`), the typed code survives because the value now lives in the model (`pairing-model.ts:186` keeps `ownerToken`; field `value={ownerToken}` `:136`) — which is why `s6d:86` passed all along. Gates on the merged HEAD `89328d8c` [Đ]: `typecheck` 0; `typecheck:test` **75 = base**; `npm test` **1558 / 0 fail / 14 skipped** (the 14 are "no production web build" — the in-tree `.next` was consumed by the running verify; an in-tree build before the final verify covers them); kit-usage PASSED (134 files, 20 182 hand-written lines / 20 650). `verify --only rename,s6d-connection,first-run,s4-agents,fleet` running → `~/.cache/hv-learn/verify-12b/`. Provenance: code files carry generic shared runs (Tailwind class runs, `node:assert/strict` import) — baseline 161 on the pre-wip files, 160 after; the only delta is `subagents.ts` +3, the thinking-level vocabulary both projects enumerate. Deviation accepted: neither dialog uses a literal keyed body — the kit `footer` prop renders beside the body, so each gets one form per open through a render-phase reset (`ConnectionDialog.tsx:68-73`, `DelegateDialog.tsx:51-56`). Gap recorded: **no browser suite opens the Delegate dialog** (`grep -rn delegate test/` → nothing; `s4-agents` does not drive it) — a Firefox step for it is a follow-up. Group A's suites [Đ]: shell, s6-machines, tools, fleet **pass**; `rename` **timeout 900 s** on "Firefox BiDi did not start" (the environmental hiccup seen before) — re-run in `verify-12b`.
- 2026-12-15 — **the recorded gap is closed: the Delegate dialog is under a browser suite, and opening it found two more defects** (`a031e226`) [Đ]. `s4-agents` step 3b now opens the dialog twice. (A) With no Herdr pane in the fleet the parent is the herdr-core pane "deploy": its inventory carries no Herdr terminal id (`model.ts:560` reads `terminal_id` off a Herdr pane only), so `ready()` never turns true — the form sat there with a dead submit button and **no word why**. Fixed: `holdUp(state)` in `delegate-model.ts` → `"no-parent" | "core-host" | "pending" | null`, drawn as a `role="status"` line (`agents7.delegate.{noParent,coreHost,pending}`, EN + VI); `delegate-model.test.ts` covers all four values. (B) The plugin's refusal `{ok: false, error}` was read by `readSubagentDelegated` as `{ok: false}` and then **ignored**: the dialog toasted "Workflow started: 0 worker(s)", closed and cleared the brief. Fixed: `!started.ok` throws (`errorTextOf` takes the plugin's own words, else `agents7.delegate.refused`), so the brief stays and the dialog stays open. The step asserts: the three modes, thinking Default + the seven levels incl. max, three boxes, branch/base hidden until ticked, submit disabled with no brief, on the herdr-core pane disabled whatever is typed, from the Herdr pane "kit-first" the request carries `{parent:{pane:p1,workspace:ws1,terminal:term-p1,tab:t1},mode:advisor,text}` and nothing unset, the started toast, the dialog closes, reopen empty, a refusal (`{ok:false,error:"rate limited: try later"}`) toast keeps the brief and the dialog, a bad branch disables submit, a good one re-enables, Escape unmounts, reopen empty. Suite `s4-agents` green; gates: `npm test` **1596 / 1595 / 0 / 1**, typecheck 0. Not verified: the pending line (a Herdr pane whose terminal id is still arriving) in a browser — the model test covers it; VI copy by eye.
- 2026-12-15 — the two recorded gaps: the **kit way-out is still cut** (dialogs unmount on close; deliberate, recorded in group A) and the **`resolution` wait now SAYS it is waiting** (`agents7.delegate.pending` when a Herdr pane's terminal id has not arrived) **but still has no timeout** — a host inventory that never answers leaves the line up. That stays open; the pref with no reader beside it went to ticket 24.
