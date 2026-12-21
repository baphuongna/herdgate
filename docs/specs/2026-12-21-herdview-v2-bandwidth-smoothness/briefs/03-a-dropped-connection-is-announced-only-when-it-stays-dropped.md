# Brief 03 — A dropped connection is announced only when it stays dropped
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-03-announce`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/03-a-dropped-connection-is-announced-only-when-it-stays-dropped.md`. The ticket's "Acceptance (done when)"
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

Your last message starts with exactly one line: `CANDIDATE bw-03-announce <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

The OS note "disconnected" waits five seconds. Today `watchStep` in `herdview_v2/src/lib/client/notifier.ts`
(125 lines) emits `disconnected` the moment a host's status goes from `online` to `reconnecting` or `offline`
(lines 76–78), and `useNotifier` (`herdview_v2/src/ui/useNotifier.ts`, lines 81–85) posts it at once.

## Files

- `herdview_v2/src/lib/client/notifier.ts`, `herdview_v2/src/ui/useNotifier.ts`
- Tests: `herdview_v2/test/notifier.test.ts`, `herdview_v2/test/batch1-wiring.test.ts` if it asserts on the watch's
  shape.
- No new UI strings: nothing changes in `src/lib/i18n*.ts`.

## Design to implement

1. `export const DISCONNECTED_GRACE_MS = 5_000;` in `notifier.ts`.
2. `Watch` gains `downSince: number | null` and `downAnnounced: boolean`; `emptyWatch()` sets them to `null`/`false`.
3. `watchStep(prev, input, now = Date.now())` returns `{ watch, events, retryIn }`:
   - the status leaving `online` for a dropped one sets `downSince = now` and emits nothing;
   - on a later step still down, with `downSince !== null`, `now - downSince >= DISCONNECTED_GRACE_MS` and not yet
     announced, it emits one `disconnected` event and sets `downAnnounced = true`;
   - status `online` resets both;
   - `retryIn` is `DISCONNECTED_GRACE_MS - (now - downSince)` while down and not announced (never negative), else
     `undefined`.
   The first step after `emptyWatch()` (`primed: false`) stays silent, as today. Waiting and ended events do not change.
4. `useNotifier`: after the loop that steps every host, take the smallest `retryIn`; when there is one, set a
   `window.setTimeout` for it that bumps a `tick` state, and put `tick` in the effect's dependency list so the step
   runs again. Clear the timer in the effect's cleanup. Nothing else in the hook changes (prefs are still read at
   delivery time, the OS note still needs the tab hidden and the permission).

## Tests to write and run

`test/notifier.test.ts`, with `now` passed explicitly:
- online → reconnecting at t0: no event, `retryIn` 5000; at t0+4999 no event, `retryIn` 1; at t0+5000 one
  `disconnected`; at t0+9000 no second event, `retryIn` undefined.
- reconnecting at t0, online at t0+3000: no event; down again at t1: announced at t1+5000, once.
- `deliverable` still drops the event when `prefs.disconnected` is false and inside quiet hours.
- A reconnecting → offline change inside the grace keeps the first `downSince`.
For the hook: if the existing tests have no React harness, do not build one — say in the answer that the timer is
covered by reading, and the lead's browser gate (`s6d-connection`, `feedback`) covers it on integration.
Run `test/notifier.test.ts` and `test/batch1-wiring.test.ts`; then `npm run typecheck`.
