# 24 — "Reconnect automatically" is a switch that changes nothing

**Status:** needs-triage. **Wave:** 4. **Blocked by:** –. **Blocks:** –. **Type:** fix or remove.

Found by the parent while closing the carried "not verified" list (2026-12-15): the pref `s9.machines.autoReconnect`
is written by the Machines settings switch and **read by nothing**. Spec: [04-spec.md §4](../04-spec.md).

## Today (measured on `c134c60a`, `herdview_v2/src/`)

- `components/settings/MachinesKeysRepliesSections.tsx:62-63` — the `PrefSwitch prefKey={SETTINGS_KEYS.autoReconnect}`
  writes the pref and toast "Saved: Reconnect automatically".
- `lib/client/settings-data.ts:61` (`autoReconnect: "s9.machines.autoReconnect"`) and `lib/client/settings-meta.ts:244-248`
  (search/deep-link row) are the only other mentions in the tree (`git grep autoReconnect herdview_v2/src`).
- The transport retries regardless: `lib/client/transport.ts:122-127` (`retryLater` → `setTimeout(connect, …)` on every
  `onclose` that is not a refusal), `hosts.ts:172-196` counts the trying streak from the same status stream. Neither
  consults the pref. So switching it off does not stop reconnects and switching it on does not cause them.
- v1 is the same: `herdview/src/components/settings/MachinesSection.tsx:31` reads the pref into local state for the
  Switch only (`usePrefState`), nothing else in `herdview/src` mentions it (`git grep autoReconnect herdview/src`: 3
  lines, all the switch). So the gap came over with the copy in ticket 05 and is **not** a regression of any ticket here.

## Target (pick one, owner's call)

1. **Wire it**: `transport.ts` gets one input — the pref (read at call time, like `fleet-boot.ts` does for its prefs)
   — and `retryLater` returns without scheduling when it is off; the switch's hint says what it does. A pref
   change mid-session applies to the next `onclose` (no reload).
2. **Remove it**: delete the row, its `settings-meta` entry, the `SETTINGS_KEYS` line and the two i18n strings
   (`set4.machines.reconnect`, `set4.machines.reconnectHint`) — the setting does not exist then.

Either way the `settings-meta` registry test (`alive-keys`) and the search results must be re-measured.

## Acceptance

- [ ] Option 1: a unit test on `transport` with the pref off shows no retry scheduled after a non-refusal close and
      one with it on; a step in `s6d-connection` or `tools` flips the switch and sees `reconnecting` not appear
      after the link drops.
- [ ] Option 2: the row is gone from Settings (search "reconnect" no longer lists it) and the i18n parity test
      stays green.
- [ ] `npm test` green; kit-usage PASSED.

## Comments

- 2026-12-15 — created from the carried "not verified" item ("`s9.machines.autoReconnect` pref written but read by
  nothing"), measured again at `c134c60a` and confirmed in v1 as well. Owner's call whether wave 4 runs it.
