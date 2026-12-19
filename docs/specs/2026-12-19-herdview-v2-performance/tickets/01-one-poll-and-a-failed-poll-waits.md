# 01 — One poll for the workers list, and a failed poll waits longer

**Status:** done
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

- [x] With two consumers mounted, one window of `POLL_MS` holds one `agents.list` on the wire.
- [x] After a failure the next ask is not before `POLL_MS × 2`; the fifth failure waits `MAX_POLL_MS`.
- [x] A success after failures asks again after `POLL_MS`.
- [x] The Agents page and the Workbench show the same states as before (`agents`, `s4-agents` suites pass).
- [x] Cold typecheck 0 / 75; unit suite green.

## Comments

### 2026-12-19 — done on `herdview-v2-performance` (`f906a5a1`; `4f6c9520` before it carries the reader's pages) [Đ]

- `herdview_v2/src/ui/agents/subagent-poller.ts`: `createSubagentListStore(read, timers, visible, watch)` — one list per host
  session (`listStoreOf`, a WeakMap), one ask per `POLL_MS`, an ask in flight shared, a hidden tab stops, a screen that goes
  away stops nothing another needs; `backoffMs(failures)` = `POLL_MS × 2^failures` capped at `MAX_POLL_MS`. `useSubagents.ts`
  is a wrapper over it and keeps `loading` / `ready` / `unavailable` / `error` and `act`.
- `test/subagent-poller.test.ts` 11/11: one ask per tick however many screens; an in-flight ask shared; waits 10 / 20 / 40 / 60 / 60 s;
  a success back to 5 s; `act` once; a screen away; a hidden tab; the paged read (ticket 02) whole, failed, refused, never-ending.
- `test/ui/agents-poll-firefox.mjs` (manifest `agents-poll`), two screens on `/w` over the real `/ws`, the fake Herdr counting:
  - on a copy of the deployed build (`HV_APP_DIR=…/live-0.19.0`): red — `a poll every 5000 ms (got 2 ms)`: asks come in pairs
    2 ms apart, one per consumer;
  - on the branch: `three polls, three asks: gaps 5053, 5006, 5004 ms`; `after the failing ask: asked again 10004 ms later`;
    `after the success: asked again 5004 ms later`.
- Gates on the branch: cold typecheck 0 / 75 (baseline); unit 1983 tests, 1982 pass / 0 fail / 1 skipped;
  `npm run verify -- --only agents-poll,attach-chunk,s4-agents,shell,workbench,workbench-chat,observed-pane,whole-screen,layers,
  attention-notify,quick-commands,machine-cli,chat-sync` — 13 / 13 pass, report sha256 `9bbbd42435e77e11…`.
- Not on live yet: the owner's word for merge, release and deploy. The comment that records the deploy goes here.

### 2026-12-19 — deployed: `main` `9b5db571`, release 0.19.1 [Đ]

On the owner's word; the release, the plugin's install and the deploy are in the README's "Deployed". On the deployed
build (2026-12-20): `/activity#subagents` against the live unit 7475 draws 311 worker rows (0.19.0: the error state),
and the client it serves carries this ticket's poller — "the workers list did not end" in 1 served chunk, in 0 of the
old build. The cadence was not re-timed in a browser on live: the `agents-poll` lane ran on the branch, whose build is
the deployed one (the same shell `5569afad6785`).
