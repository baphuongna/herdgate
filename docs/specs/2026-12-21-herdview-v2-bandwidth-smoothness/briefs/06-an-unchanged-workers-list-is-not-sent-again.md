# Brief 06 — An unchanged workers list is not sent again
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-06-list`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/06-an-unchanged-workers-list-is-not-sent-again.md`. The ticket's "Acceptance (done when)"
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

Your last message starts with exactly one line: `CANDIDATE bw-06-list <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

`agents.list` costs 295.6 KB raw (35.5 KB after deflate) every 5 s while a screen that shows workers is attached, and
between two reads 0 of 312 rows change. The first page of a read may carry `known`, the revision the client holds; an
equal list answers a few bytes.

Read first: `herdview_v2/adapter/subagents.ts` (`createListPager`, about lines 128–177: `cursor === ""` calls `read`
once and keeps a snapshot; later pages cut from it), `herdview_v2/src/lib/protocol/subagents.ts` (`parseSubagentCall`
near line 115, `readSubagentList` near line 585, the `SubagentCall` union near line 81), and
`herdview_v2/src/ui/agents/subagent-poller.ts` (`readWholeList`, the store).

## Protocol

- Request `agents.list`: `cursor` as today, plus optional `known` (16–64 lower-case hex). Unknown parameters are still
  ignored, so a bridge from before this change simply answers the whole list.
- `revision` of a list: the first 20 hex characters of sha1 over `JSON.stringify(workers)` followed by `|` and the
  `online` flag, computed once per read in the pager.
- Pages of a fresh read carry `revision`. An unchanged read answers `{ online, workers: [], unchanged: true }` with no
  `next`, and keeps no snapshot.

## Files

- `herdview_v2/adapter/subagents.ts`, `herdview_v2/src/lib/protocol/subagents.ts`, `herdview_v2/src/ui/agents/subagent-poller.ts`
- Tests: `test/subagents-adapter.test.ts`, `test/subagents-protocol.test.ts`, `test/subagent-poller.test.ts`
- Not the plugin (`plugin/agents/…`): it reaches live only after an install and a restart, and this needs none.

## Design to implement

1. `parseSubagentCall("agents.list")` reads `known` too: a string matching `/^[0-9a-f]{16,64}$/` or a
   `SubagentParamError`. The call carries it.
2. `createListPager().page({ cursor, known }, read)`: on `cursor === ""`, after `read()`, compute the revision; when
   `known` is defined and equals it, return the unchanged answer without storing a snapshot. Otherwise as today, and
   every page it cuts from the snapshot carries `revision`.
3. `readSubagentList` accepts `unchanged: true` (then `workers` is empty or absent, `next` absent) and a `revision`
   string; both optional. `dispatch` passes `known` through.
4. Client: `readWholeList(rpc, known)` sends `known` on the first page and returns either the list with its `revision`
   or an "unchanged" verdict. The store keeps the last list and its revision: on unchanged it does not replace its
   state and does not notify its screens; on a changed list it stores both, and the next read sends the new revision.
   A failed read sends no `known` next time (a full read re-establishes it).

## Tests to write and run

- adapter: the same list twice → the second first-page answer is the unchanged one and the pager holds no snapshot for
  it; one worker changed → full pages, each with the new revision; no `known` → today's behaviour, with `revision`.
- protocol: `known` validated; an unknown extra parameter ignored; `readSubagentList` on an unchanged answer.
- poller: `readWholeList` sends the `known` of the previous read; the store keeps its list and does not call its
  listeners on unchanged; after a change the next read carries the new revision; after a failure the next read has no
  `known`.
- State the size of the unchanged answer in your answer (JSON bytes; expected under 200).
Run the three test files; then `npm run typecheck`.
