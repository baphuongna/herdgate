# Brief 04 — The bridge keeps its deflate context between frames
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-04-deflate`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/04-the-bridge-keeps-its-deflate-context-between-frames.md`. The ticket's "Acceptance (done when)"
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

Your last message starts with exactly one line: `CANDIDATE bw-04-deflate <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

`herdview_v2/server/bridge.ts` (near line 240) creates its `WebSocketServer` with
`perMessageDeflate: { threshold: 1024, concurrencyLimit: 2, clientNoContextTakeover: true, serverNoContextTakeover: true }`
and a comment that says why the dictionaries are kept per message. Change `serverNoContextTakeover` to `false`, keep the
other three, and rewrite the comment: the bridge keeps its own compressor per connection (so a repeated reply — the
workers list every 5 s — compresses against what it sent before), while a client's inbound context stays per message
because that bounds what a client can make the bridge hold. Each connection owns its compressor; nothing crosses
between two devices; the bridge admits at most 8 sockets (line 276).

## Files

- `herdview_v2/server/bridge.ts` (the options and the comment only)
- Tests: `herdview_v2/test/bridge-transport.test.ts` (it starts the real bridge in a process and connects a real `ws`
  client — read its setup), `herdview_v2/test/bridge-server.test.ts` if it asserts the negotiated extensions.

## Measure (it is the deliverable, not only the option)

In a test (or a script under `herdview_v2/test/` that you do not commit if it cannot be a test), on one connection, send
ten requests whose answers differ a little each time — the simplest stand-in is a route or an RPC whose reply the test
controls, e.g. a fake backend answering `session.snapshot` with a 200 KB JSON of 312 rows of which three change per
answer — and count the bytes the client's socket receives (`ws._socket.on("data")` after open). Do the same against a
bare `WebSocketServer` with the old option (`serverNoContextTakeover: true`) fed the same ten messages. Report both
totals and the ratio. If the ratio is under 1.2, say so: the lead reopens the decision.

## Tests to write and run

- `test/bridge-transport.test.ts`: after the handshake the client's `ws.extensions` contains `permessage-deflate` and
  `client_no_context_takeover` and does not contain `server_no_context_takeover`. A client that offers no compression
  still connects and receives plain frames.
- The inbound limit after inflation is still `MAX_FRAME_BYTES` (an existing test may already cover it; if so name it).
- The measurement above, with its numbers printed by the test or reported in your answer.
Run `test/bridge-transport.test.ts`, `test/bridge-server.test.ts`, `test/bridge-app.test.ts` (skipped without a
build); then `npm run typecheck`.
