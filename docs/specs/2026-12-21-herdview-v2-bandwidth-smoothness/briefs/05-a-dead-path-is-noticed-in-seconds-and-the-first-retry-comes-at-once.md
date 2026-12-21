# Brief 05 — A dead path is noticed in seconds, and the first retry comes at once
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-05-liveness`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/05-a-dead-path-is-noticed-in-seconds-and-the-first-retry-comes-at-once.md`. The ticket's "Acceptance (done when)"
  list is your definition of done. Do not edit anything under `docs/`: the lead closes the ticket.
- Node is at `/home/bom/.nvm/versions/node/v22.23.5/bin`. If `node` is not found, run
  `export PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH` first and say so in your answer.
- Read the header comment of every file you change and keep its voice; code comments say *why*, in English.
  The red-green-refactor loop is described in `/home/bom/.agents/skills/tdd/SKILL.md` if you want it.

## Rules (binding)

1. Stay in your checkout. Never touch `/home/bom/source/herdgate` (the live checkout), `main`, another branch, the
   deployed app under `~/apps`, systemd units, Herdr panes or another worker's checkout. Never run `herdgate agents`,
   `herdr`, `systemctl` or `git worktree` commands.
2. Change only the files named under "Files", plus test files under `herdview_v2/test/` (new ones welcome). If the
   change cannot fit those, stop and answer `QUESTION` with what you would need.
3. Never run `npm install`, `npm ci`, `npm update`, `git push`, `git merge`, `git rebase`, `git reset --hard`,
   `git stash`, or a checkout of another branch. Nothing may write outside your checkout.
4. This machine has 4 cores, 16 GB, no swap, and six other workers on it. Run only the test files named here, and
   `npm run typecheck` (in `herdview_v2`) once at the end. Wrap every heavy command exactly like this:
   `flock -w 3600 /home/bom/.cache/hv-bw/heavy.lock nice -n 10 <command>` (typecheck, a run of five or more test
   files, any build). Do not run the whole test suite, `npm run verify`, `next build`, `build:package` or a browser
   suite: the lead runs those on integration.
5. Tests: `cd herdview_v2 && node --import ./test/loader/register.mjs --test test/<file>.test.ts`. Root tests, when
   named: `node --test test/<file>.test.ts` from the checkout root.
6. Test first: a failing test that states the behaviour, the smallest change that passes it, then tidy. Every
   behaviour change has a test.
7. Commit on your branch as `pwa2 <pwa2@test>` (set it with `git config user.name` / `user.email` in your checkout),
   an English message written in a file and used with `git commit -F <file>`; one to three commits.
8. No secrets, tokens, passwords or terminal pane text in code, tests, commit messages or your answer. Do not read
   `~/.pi`, `~/.config/herdr`, `.env` files or another user's files.
9. The numbers below are the lead's measurements of 2026-12-21 and your ticket's decisions are settled. Reopen one
   only with evidence (a failing test or a measurement) and say so in your answer.

## How to answer

Your last message starts with exactly one line: `CANDIDATE bw-05-liveness <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

Three changes on the client's connection, in `herdview_v2/src/lib/client/transport.ts` (150 lines) and
`herdview_v2/src/lib/client/session.ts` (1,426 lines; read the header, `connect`, `#acceptHello`, `#invalidateConnection`
and `#receive` before touching it):

1. **Retry schedule.** `retryLater` waits `Math.min(30_000, 500 * 2 ** min(attempts, 6))` today: 1 s first. Replace it
   with an exported table `RETRY_DELAYS_MS = [150, 500, 1000, 2000, 4000, 8000, 16_000]` and 30,000 after it.
2. **Liveness.** While the session is online with a hello, when no payload has arrived for `LIVENESS_IDLE_MS = 10_000`
   the session sends one RPC `ping` (backend: the first of `tui`, then `hc`, that the hello reports online; params `{}`)
   and waits `LIVENESS_DEADLINE_MS = 5_000` for its answer. No answer is a miss; two misses in a row drop the
   connection and reconnect now. Any inbound payload proves the path and resets the idle clock. The watch stops in
   `#invalidateConnection` and starts again in `#acceptHello`. Export both constants.
   - The transport gets an optional method `drop(reason: string)`: it closes the socket as if the server had closed it
     and takes the `reconnecting` path at once (the same `retryLater`, so the first retry follows 150 ms later).
     `Transport.drop?` is optional so the test openers in `test/session.test.ts` need no change; the session calls it
     with `this.#transport?.drop?.(reason)`.
   - Why an RPC and not the envelope `{t: "ping"}` the bridge answers with `{t: "pong"}` (`server/bridge.ts:346`): the
     Gate routes `frame.payload` and never parses it (`src/cloud/gateway.ts:23`), and has no answer for that envelope,
     so on the Gate path the envelope would report a live path as dead. The RPC `ping` was measured on the live bridge:
     2.4 ms, 221 B on `tui`; 1.8 ms, 115 B on `hc`.
   - Check that `ping` is not refused behind the operator (method policy in `server/bridge.ts` and `adapter/core.ts`;
     `grep -n "act_required\|denied\|scope" herdview_v2/server/bridge.ts herdview_v2/adapter/core.ts`). If it is
     refused, stop and answer `QUESTION`.
   - Keep the probe out of the health rings if that is a one-line choice; if it lands in them, say so.
3. **Diagnostics.** `openTransport` returns `extensions` (the socket's `extensions` string after the handshake; `""`
   when none). The session exposes it on its state (or a getter the dialog can read), `ReportInput` in
   `herdview_v2/src/lib/client/diagnostics-report.ts` gains it, and `buildReport` prints one line:
   `WebSocket extensions: permessage-deflate …` / `none` / `unknown` (an injected opener without the field).
   `herdview_v2/src/components/settings/DiagnosticsDialog.tsx` passes it in and shows it next to the transport line.
   No new translated strings are needed if the line is a label the report already has room for; if you must add one,
   add it to both `src/lib/i18n.ts` and `src/lib/i18n.vi.ts` (Vietnamese: "Nén WebSocket").

## Files

- `src/lib/client/transport.ts`, `src/lib/client/session.ts`, `src/lib/client/diagnostics-report.ts`,
  `src/components/settings/DiagnosticsDialog.tsx`, the two `src/lib/i18n*.ts` only if a string is unavoidable
- Tests: `test/bridge-transport.test.ts` (a fake `globalThis.WebSocket` and `t.mock.timers` — read its `Socket` class),
  `test/session.test.ts` (an injected opener — read its `link` helper), `test/diagnostics-report.test.ts`.

## Tests to write and run

- transport: the delays are the table (first retry at 150 ms, then 500, 1,000 …; 30,000 from the eighth on); the
  existing test that ticks 1000 ms for the first retry is updated; `drop("x")` gives `reconnecting`, then a new
  `WebSocket` is constructed after 150 ms; `extensions` is what the fake socket reports.
- session: no payload for 10 s → exactly one `ping` sent; the opener answers it → nothing else; two pings unanswered
  (the opener never answers; tick 10,000 + 5,000 + 10,000 + 5,000) → `drop` called once with a reason naming the pings,
  and the status is `reconnecting`; a payload inside 10 s → no ping; after a new hello the watch starts again.
- diagnostics: the report line for each of the three values.
Run `test/bridge-transport.test.ts`, `test/session.test.ts`, `test/diagnostics-report.test.ts`,
`test/health-gate-hello.test.ts`, `test/session-expiry.test.ts`; then `npm run typecheck`.
