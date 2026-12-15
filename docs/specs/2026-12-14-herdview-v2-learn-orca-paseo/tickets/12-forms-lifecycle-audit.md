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
