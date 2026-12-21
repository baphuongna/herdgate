# Brief 02 — The packaged app answers compressed when asked
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-02-compress`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/02-the-packaged-app-answers-compressed-when-asked.md`. The ticket's "Acceptance (done when)"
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

Your last message starts with exactly one line: `CANDIDATE bw-02-compress <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

`herdview_v2/server/static-app.ts` — the app side `herdgate view` serves from an npm install — answers with brotli or
gzip when the request asks, compressing each file once per process. Today it streams the raw file: measured on the live
server, 780,997 B for one JS file requested with `Accept-Encoding: br, gzip`.

## Files

- `herdview_v2/server/static-app.ts`; a new `herdview_v2/server/compress-cache.ts` if that keeps `static-app.ts` short
  (preferred: one module that turns a file into compressed bytes and remembers them).
- Tests: `herdview_v2/test/static-app.test.ts` (it builds a temporary web root — read its helper), a new
  `test/compress-cache.test.ts` if you add the module.
- Read, do not change: `src/cloud/static.ts` (`resolveStatic`, `sendStatic`), `herdview_v2/server/app-policy.ts`.

## Design to implement

1. Compressible answers: content type `text/*`, `application/javascript` (also `application/x-javascript`,
   `text/javascript`), `application/json`, `application/manifest+json`, `image/svg+xml`; and the raw body is 1 KB or
   more. Everything else is sent as today.
2. Choice: `br` when the request's `Accept-Encoding` lists `br` with a q other than 0; else `gzip` when it lists
   `gzip` the same way; else the file as it is. Parse the header properly (comma-separated items, optional `;q=`),
   do not substring-match.
3. A compressed answer carries `content-encoding`, `vary: accept-encoding`, and a `content-length` equal to the
   compressed size. An identity answer for a compressible type also carries `vary: accept-encoding`. The cache tier
   (`staticCacheTier`) and the CSP (`staticCsp`) of every answer are exactly what they are today, including the 404
   document. `HEAD` answers with the same headers and no body.
4. The cache: keyed by file path and encoding; holds the mtime and size it was made from, and the compressed buffer.
   Brotli quality 9 (`BROTLI_PARAM_QUALITY: 9`), gzip level 9, through `zlib.brotliCompress` / `zlib.gzip` (the
   threadpool) — never a `*Sync` call on the bridge's thread. Concurrent first asks for one key share one promise.
   At most 64 MB of buffers, the least recently used evicted. A file over 8 MB streams as today. A changed mtime or
   size compresses again.
5. Let the compressor be injectable (an option of the cache with the zlib defaults) so the test can count calls.

## Tests to write and run

`test/static-app.test.ts` and `test/compress-cache.test.ts`:
- 50 KB of `.js`: with `br` → 200, `content-encoding: br`, the body inflates (`zlib.brotliDecompressSync`) to the
  file, `content-length` is the compressed size, `vary: accept-encoding`; the tier and the CSP equal the uncompressed
  answer's.
- `gzip` → gzip; `gzip, br` → br; `br;q=0` → gzip; no header → identity with `vary`; `identity` → identity.
- A 500-byte file and a `.woff2` → identity, no `content-encoding`.
- `HEAD` with `br` → same headers, empty body.
- The 404 document with `br` → compressed, `cache-control: no-cache`, the `_not-found` CSP.
- The cache: the compressor is called once for two asks of one file; two concurrent first asks share one call (a
  slow fake compressor and a promise); a changed mtime compresses again; the eviction keeps the total under the cap.
Run both files; then `npm run typecheck`.
