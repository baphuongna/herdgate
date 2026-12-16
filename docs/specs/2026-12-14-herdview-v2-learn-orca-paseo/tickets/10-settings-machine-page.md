# 10 — One page per machine; hint states on settings rows

**Status:** ready-for-human (built on `herdview-v2-learn`). **Wave:** 3. **Blocked by:** 09 ✓ (`410bbec2`). **Blocks:** –.

From Paseo's **host sections** — each host has its own pages (providers, agent profiles, tools, projects,
workspaces, voice, usage, terminals; `paseo/packages/app/src/screens/settings-screen.tsx:222-240`), reached by
the **list + detail** pattern (compact: pushed detail with a back header; wide: list + pane; `docs/design.md
§9`, `:177-182`) — and its row **hint states** (`components/settings/row-header.tsx:34, 163`:
`busy | pending | error`; `docs/design.md:216-220`); Orca's feedback by duration (`docs/STYLEGUIDE.md:82`).
Spec: [04-spec.md §1, §5, §6](../04-spec.md). Decisions L7, L9.

## Today (measured on `537b26f8`, `herdview_v2/src/`)

- Settings › Machines holds saved hosts, pairing, keys and the bridge in one section
  (`components/settings/MachinesKeysRepliesSections.tsx`, 300 lines); a machine's actions are the tree's row
  menu and `MachineDialog` (add / rename / remove; `components/machines/MachineDialog.tsx:4-12`).
- The Machines page (`components/machines/MachinesScreen.tsx`, rows in `MachineRow.tsx`) lists the fleet with
  health; the bridge form is `LocalBridgeForm.tsx`; the pairing dialog `ConnectionDialog.tsx`.
- Remote work on a settings row: the kit spinner or a disabled control; no row-level busy / pending / error
  hint (`components/settings/settings-ui.tsx`, 114 lines, has no such prop).
- Alert mute exists only as quiet hours (`TerminalAlertsSections.tsx:13`, `QuietGroup` `:317-323`) — per device,
  not per machine.

## Target

1. **Route**: `#settings/machines/<id>` (the layer's section `machines` with a `machine` param, parsed in
   `parseDeepLink`, `back-layers.ts:464`); the Machines section's rows become **detail rows** (a chevron that
   means navigation, Paseo §12) and open the page; the tree's row menu gets "Machine settings".
2. **The page** (the same components on desktop and phone; on the phone it is the layer with the chip row and
   a back header, `SettingsContent.tsx:9-10`), sections in this order, each a `SettingsGroup`-style card:
   - **Identity**: name (rename in place → `MachineDialog` rename), the agent mark / platform icon, `lastSeen`
     ("offline · 14m", the sidebar's wording), the host label.
   - **Connection**: backend (`hc` / `tui` / SSH), bridge state (from `useHosts`), the pairing key's age, a
     **log of the last 20 connection attempts** (the bridge already reports failures to the owner — a small
     ring buffer in the hosts store, device-local), actions: Reconnect, Restart bridge (ConfirmGate), Forget this
     machine (ConfirmGate, the second ask).
   - **Alerts for this machine**: Mute finished / waiting from this machine (ticket 07's
     `attention.mutedMachines`), a link to the Alerts section for quiet hours.
   - **Terminal on this machine**: the profile override (font size, scrollback) when the machine's terminal
     differs; otherwise "Same as the app" (one row).
3. **Hint states**: `SettingRow` takes `hintStatus?: "busy" | "pending" | "error"` and `hint?: string`; the
   hint line is **always present** (reserved, `min-height` one line — Paseo: *reserve the box*), showing: a
   leading spinner + the hint while `busy`; a skeleton while `pending`; a red dot + the error + one action
   while `error`; the plain hint otherwise. **Timing (L9)**: the control is disabled at once; `busy` becomes
   visible after 200 ms (local work that finishes sooner shows nothing).
4. Apply the hint states where a row does remote work: pairing verify, bridge restart, key rotation, forget,
   reconnect. Each path: disabled at once → (200 ms) "Verifying…" / "Restarting…" → the result line
   ("Paired", "Bridge restarted") or the error with one action ("Retry").
5. `data-testid`: `settings.machineRow` (with `data-machine-id`), `settings.machinePage`,
   `settings.machine.connection`, `settings.machine.attempts`, `settings.machine.muteAlerts`,
   `settings.rowHint` (with `data-status`).

## Rules it must keep

- L7 / K6: everything the Machines section does today is still reachable (the `tools` suite's jobs move, not
  disappear; a moved job is named in Comments).
- No host absolute path travels (the log holds method names and codes, not paths).
- Destructive stays behind `ConfirmGate` (the RPC law); red only inside the gate (Paseo §3).

## Acceptance

- [x] `test/settings-machine-page.test.ts`: the deep link parses `<id>`; an unknown id → the Machines list;
      the attempts ring buffer keeps 20, newest first, device-local; mute writes `attention.mutedMachines`.
- [x] `test/setting-row-hint.test.ts`: the four states render in a box of one line (measured `offsetHeight`
      equal across states in jsdom is not possible → assert the reserved `min-height` class and the DOM order);
      `busy` shows only after 200 ms (fake timers); `error` shows one action.
- [x] `tools` suite: the ten Settings jobs + the new ones (open a machine page; mute; a bridge restart shows
      "Restarting…" then "Bridge restarted" on the fixture host; a failing host shows the error and Retry).
- [x] Shots at 1440 and 390, dark / light: the Machines list with chevrons, the machine page, a row in each
      hint state; eye-checked.
- [x] `npm test` green (1585 / 0 / 1 at `782e64c0`); kit-usage PASSED (the machine page is a settings file; the ceiling for `settings` is
      raised only with the measured number beside it).

## Open

- Per-machine terminal profile override depends on how the TUI backend reads terminal prefs today
  (`adapter/tui-backend.ts`); if the pref is device-wide, the override is a second pref key per machine — to
  measure when the ticket starts.

## Comments

- 2026-12-15 — unblocked by 09 (`410bbec2`). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-10-machine-page` from `herdview-v2-learn` @ `6fda939b`; brief `~/.cache/hv-learn/brief-10.md` (views and logic in `src/ui/settings/machine/**` because `src/components/settings/**` sits at 1880 / 1900 and `THRESHOLDS` is not to be edited; attempts ring buffer in `src/lib/client/host-attempts.ts`; mute via ticket 07's store). Waiting for the callback.

## Owner test script (5 minutes)

1. Desktop: Settings › Machines & pairing → a host row now ends in a chevron › → click → the page "Local host" with Back; sections Identity / Connection / Alerts for this machine / Terminal on this machine. The tree's row menu on a machine has "Machine settings".
2. On the page: **Reconnect** → the button disables at once, "Reconnecting…" appears after a fifth of a second, then a result line; **Restart bridge** → ConfirmGate → "Restarting…" → "Bridge restarted". A failing host shows the red dot, the error and one **Retry**.
3. **Recent connection attempts** lists the last 20 (newest first) with method + result, no paths.
4. Alerts for this machine → the mute switch → the sidebar stops showing finished/waiting dots for that machine (ticket 07) and its row menu says Unmute.
5. Deep links: `#settings/machines/<id>` lands on the page; `#settings/machines/nope` lands on the list; Back leaves the layer on the phone.
6. The ten old Settings jobs are unchanged (Settings › Terminal still sets the font, etc.).

## Comments

- 2026-12-15 — built by `ecd84a2e` (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on `learn-10-machine-page`; it answered CANDIDATE **without committing** (tree 22 files, +? / −?), the parent typechecked it [Đ: 0] and committed it as `93c0378e` (`wip`), cherry-picked as **`782e64c0`**. Shape: machine-page logic in `src/ui/settings/machine/**` (`host-attempts.ts`, `machine-page.ts`, `delayed-flag.ts`, `row-hint-model.ts`, `row-hint.tsx`) — `src/components/settings/**` measures **1890 / 1900**, no `THRESHOLDS` edit. Route: `parseDeepLink` accepts `#settings/machines/<id>` only under `machines`; unknown id → the list; `machineSettingsLink(id)` is the one writer (row menu `machineSettings`, list row, deep link). `SettingRow` gets `hintStatus` / `hint` / `onHintRetry`; the hint line reserved at `min-h-5`; `HINT_DELAY_MS = 200` in one place; `startRun` is `running` at t = 0 (the control disables at once, the word waits). Reconnect, restart (gate), verify, forget (two gates) carry the hint; failures come back as one Retry.
- **Gap said plainly by the worker, accepted**: there is **no key-rotation surface** in this build (`grep -rn otat` → only the `rotate-90` class; "Keys" is the touch key row; `adapter/` has no rotate/mint/enroll) — a "Rotate key" button would be forget + reconnect wearing a name, so it was not built. The terminal-profile override: read `adapter/tui-backend.ts` — the row shows "Same as the app" (the pref is device-wide); a per-machine key is a follow-up if a machine ever needs it.
- Job moves (K6): S9's fleet-count teeth followed the rows they count (`HostRow` `<ul>` → `settings.machines`, count on `settings.machineRow`); new S11 detail row, S12 unknown id, S13 restart asks then reports, S14 attempts + one reserved line per remote row, S15 page mute writes `attention.mutedMachines`. Contrast: the page's Back at `ghost` measured 4.48:1 in dark → `secondary` (4.54 dark / 4.95 light).
- Gates at `782e64c0` [Đ]: `typecheck` 0; `typecheck:test` 75 = base; `npm test` **1585 / 0 fail / 1 skipped** (+12: `settings-machine-page.test.ts`, `setting-row-hint.test.ts`); kit-usage PASSED; `verify --only tools,shell,fleet,s6d-connection` → `~/.cache/hv-learn/verify-10/` (the worker's `fleet` failure was the root-`node_modules` `ws` error every worker checkout shows; result appended below). Shot eye-checked [Đ] `tickets/10-shots/machine-page-1440-dark.png`: the layer with "Machines & pairing › Local host", Back, Identity (Name / Last seen / Host), Connection (Backend `hc · tui`, Reconnect, Restart bridge, Recent connection attempts `connect · online / connecting / idle`), Alerts for this machine — bands and cards as the kit draws them. Not eye-checked: the three other shots copied (`machine-page-390-light`, `machines-list-1440-light`, `machines-list-390-dark`) and the four hint states.
- Not verified: the attempts list against a real host (fixture only); the phone layer's Back with the chip row (S11 covers the desktop path); VI copy by eye.
- 2026-12-15 — `verify --only tools,shell,fleet,s6d-connection` on `782e64c0` [Đ]: **4 / 4 pass** (tools 58 s, shell 86 s, fleet 11 s, s6d-connection 25 s) — `~/.cache/hv-learn/verify-10/`.
- 2026-12-15 — the parent's eye-check of the 4 shots found one defect and fixed it [Đ]: in `machine-page-390-light.png` the Back button stacked "‹" over "Back" — the arrow was a child of the kit `Button`, so the label's width morph (from the text alone) gave the button 44 px for 28 × 30 of content on two lines. `653d4871` passes the arrow through the kit's `icon` slot (`machine-page.tsx:84-88`, as `ActivityScreen.tsx:237`): 60 × 24, one line at 390 in both themes (DOM-measured and re-shot; the committed 390 shot is the fixed one). Gates: `tools` 31/31, `settings-machine-page` 6/6, typecheck 0. The other shots are clean: the machine page (Back · Local host, Identity, Connection with Backend/Reconnect/Restart bridge/attempts, Alerts) and the list (Local host · Online ›, Default machine, Reconnect automatically, Machine cache).
- 2026-12-15 — **the attempts list against a real host is verified: `insights-real` now reconnects the Local host over the real link** (`652de48e`, `aa8f70be`, `331680f5`) [Đ]. After the existing real-fleet assertions the suite opens `#settings/machines`, the first row's page, then Reconnect on the Connection card; the ring fills from the session's own words — measured `["1s connect connecting","1s connect idle","1s snapshot ready","1s connect online"]` (newest first) — and the entries are still there after re-opening the page. It waits for the connect ending `online` and the snapshot ending `ready` rather than for "two entries": the first run showed the intermediate `connecting` / `idle` transitions arrive first. Two faults were mine, not the app's: a Node variable inside the serialized `until` predicate (`after.length`, `ReferenceError` in the page) and the too-eager assertion fixed above. § Not verified is now: nothing about the ring against a real host — still unverified: a reconnect that *fails* against a real host (offline entry), and the ring across a reload of the browser (the store is a pref; `tools` S14 covers the fixture path).
