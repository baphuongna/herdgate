# 01 — One poll for the workers list, and a failed poll waits longer

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** 02

## Today, measured 2026-12-19 [Đ]

`herdview_v2/src/ui/agents/useSubagents.ts` reads `agents.list` every `POLL_MS` (5 s, `:12`) while a screen shows it
(`:57`) and reads again after every control action (`act`). A failed read only sets the state (`:38–48`); the next
tick asks again. Each mounted consumer starts its own poll: on the Workbench `ShellFrame.tsx:191` and one of
`AgentSidePanel.tsx:61` / `WorkbenchChatView.tsx:133` — and the answer is `frame_too_large` since Dec 16 19:54.

- One tab on `/w`, 50 s: **20 asks**, 20 answers `frame_too_large`, two sources about 4.9 s apart (4 per 10 s).
- Each ask costs the bridge 1.36–1.57 s of one thread (ticket 03): ping stalls of ~1.45 s, two per cycle, about half
  of the bridge's time while the tab is open.
- After the tab closes the longest ping is 81 ms.

## Target

1. **One list per host session**, whatever is mounted. The four consumers read the same list; the session asks the
   backend once per `POLL_MS`; an ask already in flight is shared, not repeated. A refresh after a control action
   re-reads once for all of them.
2. **A failed poll waits.** After a failure the next automatic ask waits `POLL_MS`, then twice, four times… up to
   `MAX_POLL_MS`; a success puts the cadence back. A reply that says the answer is too big is not asked for again
   five seconds later.
3. The states a screen sees do not change: `loading`, `ready`, `unavailable`, `error` (with its message), and `act`
   still reads the list again after a write.

## Words

- **Poll** — one read of the list asked for by the cadence, not by a person.
- **Backoff** — the wait after a failed poll, `POLL_MS × 2^failures`, capped at `MAX_POLL_MS`.

## Tests

- `herdview_v2/test/subagent-poller.test.ts` — the cadence as a pure scheduler (injected clock and timers, a counting
  `rpc`): one ask per tick however many screens ask; an in-flight ask is shared; the waits after failures are
  5, 10, 20, 40, 60, 60 s; a success returns to 5 s; `act` re-reads once; a screen that goes away stops nothing
  another screen still needs.
- `herdview_v2/test/ui/agents-poll-firefox.mjs` — two screens mounted on the Workbench against the fake Herdr: the
  fake counts `agents.list`; in a window of three polls the count is three, not six; a failing list is asked for
  again after 10 s, not 5.

## Acceptance

- [ ] With two consumers mounted, one window of `POLL_MS` holds one `agents.list` on the wire.
- [ ] After a failure the next ask is not before `POLL_MS × 2`; the fifth failure waits `MAX_POLL_MS`.
- [ ] A success after failures asks again after `POLL_MS`.
- [ ] The Agents page and the Workbench show the same states as before (`agents`, `s4-agents` suites pass).
- [ ] Cold typecheck 0 / 75; unit suite green.
