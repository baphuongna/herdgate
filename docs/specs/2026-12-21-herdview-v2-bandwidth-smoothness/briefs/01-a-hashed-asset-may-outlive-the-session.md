# Brief 01 — A hashed asset may outlive the session in a cache; nothing else may
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-01-cache`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/01-a-hashed-asset-may-outlive-the-session.md`. The ticket's "Acceptance (done when)"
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

Your last message starts with exactly one line: `CANDIDATE bw-01-cache <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

Behind the operator, an existing file under `/_next/static/` is answered with the plain bridge's tier
`public, max-age=31536000, immutable`; every other answer stays `private, no-store`, and no answer of status 400 or
more is ever cacheable. Today the access layer pins `private, no-store` for every request: `createBridge`'s
`access.http(req, res, (pathname) => serve(req, res, pathname, "private, no-store"))` at `herdview_v2/server/bridge.ts`
(about line 230), and `pinCacheControl` (about line 113) turns later writes of `cache-control` into no-ops. The three
tiers and the predicate for a hashed path are in `herdview_v2/server/app-policy.ts` (`CACHE_HASHED`, `cacheTier`).

## Files

- `herdview_v2/server/bridge.ts`, `herdview_v2/server/app-policy.ts`
- Tests: `herdview_v2/test/bridge-app.test.ts` (the operator test near line 147 and the four-way stub test near line
  227 assert the old rule), `herdview_v2/test/operator.test.ts` (near line 88), `herdview_v2/test/operator-main.test.ts`,
  `herdview_v2/test/bridge-server.test.ts` if it asserts the rule, and a new test file that needs no build.
- Do not change `operator.ts`, `static-app.ts`, `app-handler.ts`, `sw.js`, `src/`.

## Design to implement

1. In `app-policy.ts`, next to `cacheTier`, one exported pure predicate, `isHashedAsset(pathname)`, true when the path
   starts with `/_next/static/` and ends with a file extension, decided the way `cacheTier` decides. `cacheTier` uses it.
2. In `bridge.ts`, the access layer's override for an app request is `CACHE_HASHED` for a hashed asset (GET or HEAD)
   and `private, no-store` for everything else.
3. `pinCacheControl(res, value)` keeps its behaviour for answers under 400, and for a status of 400 or more the answer
   goes out with `private, no-store` whatever was pinned. Do it by wrapping `writeHead` as the function already wraps
   `setHeader`, `appendHeader` and `removeHeader`; the health and operator routes that write `no-store` themselves must
   keep doing exactly that.
4. Nothing else changes. The plain bridge (no access layer) keeps `cacheTier`.

## Tests to write and run

- New `test/access-cache.test.ts` (no build needed): `createOperator` from `server/operator.ts` with a stub `handler`
  that answers, from the request path: 200 for `/_next/static/chunks/a.js`, 404 for `/_next/static/nope.js`, 500 for
  `/_next/static/boom.js`, 200 for `/x` and `/manifest.webmanifest`. Log in as `test/bridge-app.test.ts` does (read its
  helper `loginCookie`/`fetcher` and copy the least you need), then assert the `cache-control` of each answer: the first
  is `public, max-age=31536000, immutable`, the others `private, no-store`; `HEAD` for the hashed asset gives the same
  header. Add a case where the stub tries to loosen the pinned header with `setHeader` after the fact: the answer still
  carries the pinned value.
- A unit test for `isHashedAsset` and `cacheTier` in `test/app-handler.test.ts` (they are exported there already).
- Update `bridge-app.test.ts` and `operator.test.ts` to the new rule (they skip in your checkout because there is no
  build; make them right anyway — the lead runs them on integration): in the operator test move the hashed asset out
  of the `no-store` list into its own assertion, and add `/_next/static/nope.js` as a 404 with
  `private, no-store`.

Run: `test/app-handler.test.ts`, `test/access-cache.test.ts`, `test/operator-credentials.test.ts`,
`test/static-app.test.ts`, `test/csp.test.ts`; then `npm run typecheck`.
