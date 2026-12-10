# 06 — Machines: the first screen, and the pattern

**Status:** ready-for-agent. **Wave:** 3 — alone. **Blocked by:** 02 (rows arrive over `/ws`), 04 (the kit), 05. **Blocks:** 07–11.

## Why this screen first

Smallest screen with a real data type and no terminal: `client/machines.ts` (573),
`client/machines-table.ts`, `protocol/health.ts`, `adapter/herdr-machines.ts`, and from `src/ui/`
`useHostHealth`, `health-model`, `useGateRoster`. It is **live**, not static: a row is a connected
host's own session (over `/ws`, some through the Cloud Gate), a saved host's cached last-known
state, or a Gate roster entry (`machines.ts:1-14`). If the "screen built on
the base" pattern is wrong, finding out here costs one screen, not ten.

## What it also produces

**`docs/specs/…/09-screen-pattern.md`** — a short note the next four tickets read. It answers, with
this screen as the example:

1. how a screen declares which tokens and which kit components it uses (D18)
2. how it binds testids from `scripts/testids.ts` (D24)
3. how its suite is shaped, and where its shots live
4. what was borrowed from which T3 screen, and what was deliberately different
5. what the screen shows before live data: a skeleton, then cached last-known rows marked stale —
   never "Online" from a cache (D14; `machines.ts` trust rule)

## Jobs (from `05-screens.md` §3)

Thirteen: list with health, machine detail, add/rename/remove (removal asks twice), fleet board, host
picker, pairing, remembered pairings, roster, host health, host search, offline staleness, backend
failure naming its cause, and the connection dialog (bridge URL, cloud sign-in, pair, retry).

## Acceptance

- [ ] every job in the list is reachable in the new UI; a job that was cut says so with a reason
- [ ] data comes from the real `adapter/`, never a fixture
- [ ] borrowed layout credited in a comment: which T3 screen, which parts kept, which dropped
- [ ] testids come from the one vocabulary module
- [ ] `s6-machines` suite green (**run alone**, load-sensitive)
- [ ] `s6c-machines` green, and it **includes the `2f471ce5` regression**: the removal dialog must
      not close before its menu does
- [ ] `herdr-machines`, `roster`, `fleet-health`, `credentials` green (`fleet-health` run alone)
- [ ] the connection dialog: each step reachable by keyboard and at 390 px; a failed pair says why
- [ ] shots 1440×900 and 390×844, dark and light
- [ ] `09-screen-pattern.md` written and committed

## Matrix rows this ticket turns

`s6-machines`, `s6c-machines`, `herdr-machines`, `roster`, `fleet-health`, `credentials`. (`fleet` moved
to 08: it needs the Workbench and the Agents board.) Each to `ok` with
command + shots, or `dropped` with a specific reason.

## Notes

- Removal asking twice is a real behaviour (`MachineDialog` in the old UI), not a nicety. Assert it.
- Offline is a state, not an error page: what is known stays readable and is marked stale.
- The fleet board is on the same screen as the table in the old UI. Decide with the base's own
  layouts whether that stays one screen or becomes two routes — but decide it here and write it in the
  pattern note, because 07–11 will follow precedent.
