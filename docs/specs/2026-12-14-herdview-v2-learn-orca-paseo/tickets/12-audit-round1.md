# Ticket 12 — forms lifecycle audit (round 1: the table only, no source change)

Checkout `learn-12-forms-r1` @ `33b50d1e`. Read-only: `sed -n`, `grep -n`, `wc -l`. No build, no suite (no `node_modules` in
the checkout; none needed for reading). `git status` clean before and after.

**Verdicts.** `holds` = the rule's mechanism is present, so its failure mode cannot occur. `violates` = the mechanism is
absent; the cell names the user-visible symptom, or `latent` when the failure is reachable only through a condition I could
not produce by reading (the mechanism is still missing, which is what step 2 would fix). `n/a` = the dialog has no such
input at all.

**Paths.** All five names in the ticket exist. Two of them keep their state in a hook the ticket does not name, which is what
the brief's reopen condition covers: `components/machines/useMachineDialog.ts` (machine dialog) and
`components/machines/useConnectionPairing.ts` (pairing stepper). Both are audited below and named in the cells.

## The six rules, one line each (my words; the text stays in `paseo/docs/forms.md:31-58`)

- **R1 Fresh mount** — a closed form is not mounted; each open mounts it anew, keyed by mode plus the identity of the record
  it edits, so two different opens can never share one instance's state.
- **R2 Construct once** — the model instance is built by a lazy `useState` initialiser at mount time, never in a `useMemo`
  whose dependency is live data, because a live-data change would rebuild it and throw away typed input.
- **R3 Late data in, not rebuild** — a list that arrives after opening is fed into the model by an explicit `apply…`
  command; the form component itself runs no effect or ref that stages its own state.
- **R4 Resolution is state** — "still waiting for the list" is a value the model holds and the component renders, and
  explicit initial values plus what the user picked survive it.
- **R5 Displays are owned** — the human-readable label of a chosen option is recorded when the choice is made, so a later
  change to the option list cannot blank or swap the selection.
- **R6 Disclosure from intent** — which fields are on screen is computed from what the user has chosen so far, not from
  whether some background fetch has landed.

## The table — five dialogs × six rules (30 cells)

| Dialog | R1 fresh mount | R2 construct once | R3 late data | R4 resolution | R5 displays | R6 disclosure |
|---|---|---|---|---|---|---|
| **New terminal / pane** `components/shell/NewDialog.tsx` (state in `useNewDialogForm`, `:73-115`) | **violates** — `ShellFrame.tsx:397` mounts `NewDialog` once for the app's life and the dialog renders `Dialog open={open}` (`:122-124`) with no key, so `kind/label/cwd/branch/base/busy/error` (`:79-85`) outlive a close. Symptom: `latent` cross-open carry, made visible by the R3 flash below. | **violates** — no model; the constructor is a passive effect that recomputes `defaultKind({…})` (`:92-98`) instead of a mount-time initialiser. Symptom: `latent` (the effect's deps are `[open]`, so live churn cannot rebuild it — the shape is wrong, the wipe is not reachable). | **violates** — `useEffect` (`:92-98`, passive) resets `kind/label/cwd/branch/base/error/busy` after the commit that sets `open`, and the opened host id is parked in `useRef` (`:78`, re-captured `:94`). Symptom: reopening paints one frame with the previous session's kind and text before the effect lands; Enter in that frame submits the old values. | **violates** — the lists are read live and ungated: `state.workspaces.length` feeds `defaultKind` (`:95`), `state.hello?.backends` feeds `tuiOnline/hcOnline` (`:88-89`), and emptiness is discovered *at submit* (`:53` `explorer.emptyNothingBody`, `:57` `status.noPane`). Symptom: open New… on an idle/connecting host (`Session` starts `status:"idle", workspaces:[], hello:null`, `session.ts:242-252`) and the dialog opens on **Space** with only that kind offered; when hello lands the other kinds appear but the kind stays Space. | **violates** — the option list is filtered live (`:100`) and the control is `value={kind}` (`:139`), so the chosen kind is not captured with its option. Symptom: `latent` — if the focused pane or an hc/tui backend changes behind the modal, the selected segment leaves the list while `kind` keeps its value and its fields stay drawn. | **holds** — the four field sets are chosen from `kind` alone (`:140-152`), a user choice, not from data timing. Caveat: which *kinds exist* is live (`:100`), which is the R5 cell, not this one. |
| **Rename pane / tab / space** `components/workbench/RenameDialog.tsx` | **violates** — the instance outlives the dialog (`WorkbenchScreen.tsx:481`, `ExplorerPanel.tsx:72`, `ShellSidebar.tsx:618` all render it unconditionally) and there is no key; instead `shownFor` compares the request object and resets `value/error` during render (`:41`, `:45-49`). Symptom: `latent` — the identity reset reproduces the key for `value`/`error`, but `busy` (`:39`) and `inFlight` (`:40`) are outside it, so a request that arrives while a write hangs starts in a disabled state. | **violates** — no model; seeding is the render-phase compare at `:45-49` against `request.current` (`:47`) rather than a constructor. Symptom: `latent` — the callers build one stable request object per click (`WorkbenchScreen.tsx:325`, `:350-354`; `useExplorerActions.ts:95,107`), so the reseed fires exactly once per open. | **holds** — no effect and no state-orchestrating ref (`inFlight` at `:40` is a submit lock, not state plumbing); the request is a finished value handed in, not a list that arrives late. | **n/a** — the form reads no list and waits for nothing; `request.current` is present before the dialog opens. | **holds** — the label drawn (`:98` hint, `:55` empty-name reason) comes from the request captured at click time by the caller, not from a live list. | **n/a** — nothing in the dialog depends on another field; title and hint are fixed by `request.kind` (`:27-31`, `:80`). |
| **Add / rename / remove machine** `components/machines/MachineDialog.tsx` (state in `components/machines/useMachineDialog.ts`, unnamed by the ticket) | **violates** — one instance serves all three modes, keyed only by the derived `open` boolean (`useMachineDialog.ts:76`, `:79-85`), owned by `MachinesScreen.tsx:168,316` (and a second add-only instance at `ShellSidebar.tsx:629`). Symptom: `latent` — a mode change while `open` stays true carries `draft/newName/added/error` across; after a successful add `added` is set (`:90`) and it outranks the mode in the body (`MachineDialogBody.tsx:62`) and the footer (`:81`), so a rename picked in that window would draw the identity panel and its Confirm button instead of the rename field. | **violates** — no model: `draft` is seeded from a module constant (`useMachineDialog.ts:18`, `:73`) and reset on the *close* edge (`:79-85`), and `newName` is never seeded from `request.machine.name` (`:74`, drawn as a placeholder at `MachineDialogBody.tsx:44`). Symptom: `latent` — there is no mount to construct on, so nothing is rebuilt under the user today. | **violates** — `useEffect` at `useMachineDialog.ts:79-85` resets `draft/newName/error/added` from the `open` prop, plus `inFlight` ref (`:28`) used as a write lock. Symptom: `latent` — resetting on close rather than on open means a close→open pair that React commits in one pass skips the reset entirely (the `added` leak above is what that produces). | **n/a** — the form reads no list; the fleet list lives in the panel that opened it (`MachineRightPanel.tsx:505,513`). Note: `host.canAct` is checked inside the writes (`useMachineDialog.ts:56,99,107`), not in the button state — an empty-target submit is refused with a reason, which is the R4 spirit without the union. | **n/a** — no option list and no selected label; the machine's name is drawn straight from the request (`MachineDialogBody.tsx:44,55,112`). | **holds** — the body is picked from `request.mode` (`MachineDialogBody.tsx:63-68`), i.e. from what the caller asked for. Exception, and it is the R1 cell: `state.added` (`:62`) is an outcome flag that overrides the mode. |
| **Pairing (bridge / Gate)** `components/machines/ConnectionDialog.tsx` + `ConnectionPanes.tsx` + `components/machines/useConnectionPairing.ts` (the stepper's state; unnamed by the ticket) | **violates** — `MachinesScreen.tsx:315` renders it once; state lives in `ConnectionDialog.tsx:55-58` and `usePairForm` (`useConnectionPairing.ts:35-44`) with no key. Only `bridge` is re-read on open (`:62-64`); `preset` (`:55`) and `gate` (`:57`) keep the last open's values. Symptom: reopening after using Bridge opens on the **Bridge** tab, not the declared default Gate. | **violates** — no model; `useState(initialBridgeUrl)` (`:56`) is a lazy initialiser but only once per component mount, then the URL is re-derived on every open from live store state by an effect (`:62-64`, reads `hosts.local.getState().url` at `:31`). Symptom: `latent` — the effect runs only on the open edge, so typed text is not wiped today. | **violates** — same effect (`:62-64`), plus DOM-held state: the owner token is read out of an input ref once (`useConnectionPairing.ts:105`) and cleared by writing the DOM node (`:80`), never held in the form. Symptom: the secret exists only while that input is in the DOM — see the R6 cell. | **holds** — resolution is explicit and renderable: `PairState` is a union (`cloudPairing.ts:6-9`) and the stage is drawn on the stepper (`ConnectionPanes.tsx:42` `data-stage`, `useConnectionPairing.ts:19-20`, `:132` `busy`); `idle`=`pair===null`, `pending`=`connecting/waiting`, `complete`=`choose`. Caveat: `applyPairState` reseeds `roomId` on every `choose` (`:81`), so a repeated `choose` would drop a user's pick. This answers the ticket's Open question: the pairing dialog already has the per-stage union; what it lacks is R5's owned display. | **violates** — the chosen host is not owned: `rooms`/`room` are `pair.rooms` and `rooms.find(...)` (`:90-91`), the `Select` renders `value={roomId}` against live `options` (`ConnectionPanes.tsx:72-74`), and `room` also gates the submit (`:90`). Symptom: `latent` — `rooms` is a one-shot snapshot from the owner hello (`cloudPairing.ts:74-81`) and only empties on `stop()` (`useConnectionPairing.ts:93`), which leaves `roomId` set (`:81` is the only writer); any future re-send of the list, or a `stop()` without unmount, blanks the selected host's label while `roomId` still holds it. | **violates** — disclosure is driven by the socket, not the user: `showTokenForm` keys off `pair === null \|\| pair.stage === "error"` (`ConnectionPanes.tsx:104`), so the owner-token field (`:118-121`) leaves the tree the moment the socket reports `connecting`. Symptom: the typed token lives only in that DOM node, so an error→Try again can have nothing to resend (`machines.pairErrorKeep` at `:57` promises "Your code is kept"). **Unverified** — `s6d-connection-firefox.mjs:86` asserts the opposite and I could not run it (see Risks). |
| **Delegate** `components/agents/DelegateDialog.tsx` | **violates** — one instance (`NeedsYouScreen.tsx:500`, `open={delegateOpen}`), no key, and no reset on open or close: only `setBrief("")` after a *successful* send (`:73`). Symptom: reopening shows the previous mode, model, thinking, branch worktree/space/keep (`:39-47`); and `parent` is re-derived live (`:50-51`, `:61`), so the pane the form will delegate from is not the pane captured when it opened (the label does follow, `:95`). | **violates** — no model and no snapshot input: ten `useState` calls with literal defaults (`:39-48`) and three derived consts (`:50-53`) recomputed every render. Symptom: `latent` — nothing reconstructs, so no input is wiped today. | **holds** — grep for `useEffect\|useRef\|useMemo` in the file returns nothing; the dialog reads no late-arriving data at all. | **n/a** — it reads no list; `ready` (`:51`) plus `disabled` on submit (`:138`) is the gate, and the pre-submit guard (`:57`) repeats it. | **n/a** — there is no option list; the branch and base are free text (`:115-118`) and the "worktree choice" is a checkbox (`:112`). Note: `parent.label` is drawn live (`:95`), which is the R1 carry above. | **holds** — branch/base appear iff the worktree box is ticked (`:113-120`), i.e. from user intent. |

**Counts: 17 `violates`, 7 `holds`, 6 `n/a` (30 cells, none empty).**

## The `violates` cells, smallest fix and the suite that would prove it

Smallest fix = the state that moves, the plain function it moves to, and the mount change. Model files follow the ticket's
`src/lib/client/<form>-model.ts`; each is zero-React, `subscribe`/`getState` like the rest of `lib/client`.

1. **New · R1** — move `kind/label/cwd/branch/base/busy/error` out of `NewDialog` into `src/lib/client/new-model.ts`
   (`openNewForm({view, hostId, spaces, canSplit, tuiOnline, hcOnline})`), and have `ShellFrame` mount the body as
   `<NewDialogBody key={hostId + ":" + view} />` so each open is a new instance. Suite: `test/ui/terminal-real-firefox.mjs:91-100`
   (asserts `data-kind` and drives `shell-new` + `shell-new-submit`) — **none of the six suites named in the brief touch
   `shell-new`**; `shell-firefox.mjs` only has the opener.
2. **New · R2** — the same model, constructed by `useState(() => openNewForm(snapshot))`; `defaultKind` becomes a
   constructor input rather than an effect body. Suite: `terminal-real-firefox.mjs:93`.
3. **New · R3** — delete `useEffect` `:92-98` and the `openedHost` ref `:78`; the open is the constructor, late host data
   is `applyHostState({spaces, canSplit, tuiOnline, hcOnline})`, and the model holds `openedHost` so `createTargetAllowed`
   reads model state. Suite: `terminal-real-firefox.mjs` (reopen step: open→cancel→reopen must show the default kind on the
   first frame).
4. **New · R4** — `resolution: "idle" | "pending" | "complete"` on the model per host, set by `applyHostState`, rendered as
   a disabled Create button while `pending`; `canSubmit` false when `complete` and `spaces === 0` for `tab`, or no focused
   pane for `pane`, replacing the throws at `:53`/`:57`. Suite: `terminal-real-firefox.mjs` (new step: open while the host is
   idle, expect Space-only and a disabled Create).
5. **New · R5** — `setKind(value, label)` recorded on the model (`kinds` becomes the model's snapshot of allowed options plus
   their labels), so the segmented control renders from model state and a vanished option cannot orphan the selection.
   Suite: `terminal-real-firefox.mjs:92-93`.
6. **Rename · R1** — move `value/error/busy/inFlight` into `src/lib/client/rename-model.ts` (`openRenameForm({kind, current,
   submit})`), mount the body as `<RenameDialogBody key={request.kind + "\u0000" + request.current + "\u0000" + (request.targetId ?? "")} />`,
   and delete the `shownFor` block `:41-49` (the key does that job and resets `busy` too). Suite: `test/ui/rename-firefox.mjs`
   (`R.dialog`, `R.field`, `R.save`, `R.error`, `R.cancel`; steps at `:97-190`).
7. **Rename · R2** — `openRenameForm` seeds `value = request.current` and the display in the constructor instead of
   `:45-49`. Suite: `rename-firefox.mjs` (open, type, Escape, reopen must start on the current name — `:104-125` covers
   Escape/Cancel, the reopen step needs adding).
8. **Machine · R1** — `src/lib/client/machine-model.ts` (`openMachineForm({mode, machine})`) and
   `<MachineDialogBody key={request.mode + ":" + (request.machine?.name ?? "")} />` in `MachineDialog.tsx:54`, with the footer
   keyed the same way, so `added/draft/newName/error` cannot cross modes. Suite: **none of the six** — the machine dialog is
   driven by `test/ui/s6c-machines-firefox.mjs` and `test/ui/explorer-firefox.mjs` (`machines-dialog`); `fleet-firefox.mjs`
   only touches the pairing dialog (`M.loadHosts`, `M.pairSubmit`, `M.pairDone`).
9. **Machine · R2** — the same constructor seeds `draft` (add) or `newName = ""` with `machine.name` as the display
   (rename), and `close()` destroys; `useMachineDialog.ts:18,73-75` go away. Suite: `s6c-machines-firefox.mjs`.
10. **Machine · R3** — delete `useEffect` `useMachineDialog.ts:79-85`; the model's `close()` (called from `onClose`, not
    from a prop-watching effect) owns the reset, and `write()` returns `{ ok: true } | { ok: false; message }` instead of the
    `inFlight` ref (`:28`). Suite: `s6c-machines-firefox.mjs` (add → identity → Confirm → reopen rename shows the rename form).
11. **Pairing · R1** — `src/lib/client/pair-model.ts` (`openPairForm({preset, bridgeUrl, gateUrl, memory})`) and
    `<PairBody key={preset} />` in `ConnectionDialog.tsx:88-99`; `preset`/`gate` become constructor inputs so each open starts
    on the declared default. Suite: `s6d-connection-firefox.mjs` (opens the dialog twice, `:51-65`).
12. **Pairing · R2** — construct once per mount and delete `useEffect` `ConnectionDialog.tsx:62-64`; `initialBridgeUrl()`
    (`:30-32`) becomes a constructor argument read by the caller at open time. Suite: `s6d-connection-firefox.mjs:68-70`
    (`M.bridgeUrl`).
13. **Pairing · R3** — the token moves from the DOM into the model: `setOwnerToken(text)` and
    `applyPairState(state)` as the one input, replacing the ref read at `useConnectionPairing.ts:105` and the DOM clear at
    `:80`; the field becomes controlled from model state. Suite: `s6d-connection-firefox.mjs:82-88` plus `fleet-firefox.mjs:139-141`.
14. **Pairing · R5** — `setRoom(roomId, label)` captures the label when the host is picked; `rooms` enters the model once via
    `applyPairState` and is not re-read at render; `ChooseHostForm` (`ConnectionPanes.tsx:63-91`) renders the model's captured
    `{roomId, label}[]`, and `room`/submit gating reads model state. Suite: `fleet-firefox.mjs:141-147` (choose stage,
    `M.stepper` `data-stage="approve"`, `M.pairSubmit`, `M.pairDone`).
15. **Pairing · R6** — disclosure moves off the socket: the model keeps `tokenForm: "shown" | "spent"` and only a `spent`
    transition hides the token, so an error can retry without retyping; `ConnectionPanes.tsx:104` reads model state instead of
    `pair.stage`. Suite: `s6d-connection-firefox.mjs:77-88` (that step is exactly this claim) — see the risk below.
16. **Delegate · R1** — `src/lib/client/delegate-model.ts` (`openDelegateForm({parent, defaults})`) and
    `<DelegateDialogBody key={parent.key} />` at `NeedsYouScreen.tsx:500`, so the parent pane, mode, brief and toggles are
    captured at open and none of it crosses an open. Suite: **none exists** — no `test/ui/*.mjs` mentions
    `agents-delegate-dialog` (`TESTID.agents.delegateDialog`, `scripts/testids.ts:599`); `s4-agents-firefox.mjs` drives only
    `A.*` inbox ids. The proof is the model test step 4 asks for: `test/delegate-model.test.ts`.
17. **Delegate · R2** — the same constructor seeds the ten values (`:39-48`) and `close()` destroys them; delete the literal
    `useState` defaults. Suite: `test/delegate-model.test.ts` (construct, type, `close()`, reconstruct — nothing survives).

## What I did not check, and residual risk

- **Kit sources.** There is no `node_modules` in this checkout, so `@tavrix/components/dialog|text-field|segmented-control`
  could not be read. I did not verify whether a closed `Dialog` unmounts its children. None of the R1 verdicts depend on it:
  in all five dialogs the state lives in a component or hook that is mounted above the `Dialog` (`ShellFrame.tsx:397`,
  `WorkbenchScreen.tsx:481`, `ExplorerPanel.tsx:72`, `ShellSidebar.tsx:618,629`, `MachinesScreen.tsx:315-316`,
  `NeedsYouScreen.tsx:500`).
- **One contradiction I could not settle.** `ConnectionPanes.tsx:104,118-121` unmounts the owner-token input while
  `pair.stage === "connecting"`; the element is uncontrolled, so a remount at `error` starts empty. Reading says a retry has
  nothing to send. `test/ui/s6d-connection-firefox.mjs:86` asserts the value survives that same path. One command settles it —
  `FIREFOX_BIN=firefox node test/ui/s6d-connection-firefox.mjs` after a `next build`, which the brief rules out for this
  round. I have marked the R6 cell `violates` on the mechanism (disclosure keyed to socket timing) and left the runtime
  outcome unverified; the parent should run that one suite before accepting fix 15.
- **No suite run, no build, no typecheck** — by design. Every verdict is a reading of the files cited.
- **Sixth row of the ticket's Today table** (`components/workbench/ComposerExtras.tsx`, 338 lines) was not audited: the
  brief names five dialogs.
- **A seventh surface shares the pairing hook**: `components/workbench/FirstRunScreen.tsx:401` calls the same
  `useConnectionPairing` with `open: true` (`:403`) and re-implements the Gate pane with its own `first-run-*` testids
  (`:176-339`), including an owner-token field bound to the same ref (`:191`). Fixes 11-15 land in the hook and the model
  and therefore reach that screen too; it is not one of the five dialogs and was not audited.
- **Ticket premise that does not hold** (not a stop, an FYI for step 3): Target step 3 asks for load state "worktrees for
  delegate". `DelegateDialog` reads no worktree list at all — the worktree choice is a checkbox plus free-text branch/base
  (`DelegateDialog.tsx:112-120`), and `grep -rn worktrees src/lib/client/*.ts` finds only a path-parsing comment
  (`git.ts:46`). There is no list to gate; R4 is `n/a` there rather than a fix.
- **L9 (not a rule cell, worth a line):** `RenameDialog.tsx:51` refuses to close while `inFlight` and no timeout exists, so a
  hung SSH write traps the dialog; `NewDialog`/`MachineDialog`/`DelegateDialog` set `busy` before their first `await` as L9
  wants.
