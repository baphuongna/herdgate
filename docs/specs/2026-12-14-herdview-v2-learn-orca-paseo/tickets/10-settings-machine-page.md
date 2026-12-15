# 10 — One page per machine; hint states on settings rows

**Status:** needs-triage. **Wave:** 3. **Blocked by:** 09. **Blocks:** –.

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

- [ ] `test/settings-machine-page.test.ts`: the deep link parses `<id>`; an unknown id → the Machines list;
      the attempts ring buffer keeps 20, newest first, device-local; mute writes `attention.mutedMachines`.
- [ ] `test/setting-row-hint.test.ts`: the four states render in a box of one line (measured `offsetHeight`
      equal across states in jsdom is not possible → assert the reserved `min-height` class and the DOM order);
      `busy` shows only after 200 ms (fake timers); `error` shows one action.
- [ ] `tools` suite: the ten Settings jobs + the new ones (open a machine page; mute; a bridge restart shows
      "Restarting…" then "Bridge restarted" on the fixture host; a failing host shows the error and Retry).
- [ ] Shots at 1440 and 390, dark / light: the Machines list with chevrons, the machine page, a row in each
      hint state; eye-checked.
- [ ] `npm test` green; kit-usage PASSED (the machine page is a settings file; the ceiling for `settings` is
      raised only with the measured number beside it).

## Open

- Per-machine terminal profile override depends on how the TUI backend reads terminal prefs today
  (`adapter/tui-backend.ts`); if the pref is device-wide, the override is a second pref key per machine — to
  measure when the ticket starts.

## Comments

- 2026-12-15 — unblocked by 09 (`410bbec2`). Dispatched as a handoff worker (Pi, `chiase/deepseek-v4.1-flash`, thinking max) on branch `learn-10-machine-page` from `herdview-v2-learn` @ `6fda939b`; brief `~/.cache/hv-learn/brief-10.md` (views and logic in `src/ui/settings/machine/**` because `src/components/settings/**` sits at 1880 / 1900 and `THRESHOLDS` is not to be edited; attempts ring buffer in `src/lib/client/host-attempts.ts`; mute via ticket 07's store). Waiting for the callback.
