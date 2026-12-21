# Brief 07 — The first load carries only the CSS the app uses
## Where you are

- Your checkout is a private worktree of the herdgate repository on branch `bw-07-css`, made from `main` at
  `f49e193a` (`f49e193a698bf2d2287f100bf9f50279a8576d70`), with its own `node_modules` at the root and in
  `herdview_v2/`, installed from the lockfiles. The app is `herdview_v2/`. If `herdview_v2/node_modules` is missing,
  stop and answer `BLOCKED` (never install anything).
- Read first: `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/README.md` and your ticket `docs/specs/2026-12-21-herdview-v2-bandwidth-smoothness/tickets/07-the-first-load-carries-only-the-css-the-app-uses.md`. The ticket's "Acceptance (done when)"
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
   suite (this brief allows the builds it names): the lead runs those on integration.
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

Your last message starts with exactly one line: `CANDIDATE bw-07-css <commit-sha>` (done and committed), `BLOCKED
<reason>`, or `QUESTION <one sentence>`. Then, briefly: the files you changed; each acceptance criterion with PASS or
FAIL and the test or command behind it; the commands you ran and their result lines; what you could not verify; any
decision you reopened and the evidence. Written 2026-12-21 23:20 ICT by the lead; every claim about state is true as of then, so
check `git status` and `git log -1 --oneline` before you start.


## Goal

Measure what the first load of `/` carries, then make the stylesheet smaller if — and only if — every class the app
uses is still in it. Measured today on the deployed build: 19 stylesheets, 1.05 MB raw; the largest 887 KB with 8,942
rules (100 KB brotli). `herdview_v2/src/app/globals.css` is one `@import "tailwindcss";` with no `@source`, and
`herdview_v2/next.config.ts` sets `turbopack.root` to the repository root, so Tailwind 4's automatic scan may cover
far more than the app. Scripts: 27 files, 1.54 MB raw; the largest holds react-dom (224 KB raw), one the English
dictionary (98 KB raw). Scripts are reported, not changed.

## Files

- New `herdview_v2/scripts/css-report.mjs`
- `herdview_v2/src/app/globals.css` (the `@source` lines), and `herdview_v2/next.config.ts` only if a rule must move
- Tests under `herdview_v2/test/` for the script's pure parts (skipped when no build is present, like
  `test/bridge-app.test.ts` does with `{ skip }`)
- Nothing under `src/` besides `globals.css`. No dependency changes.

## Builds (this brief allows them; nobody else's does)

At most three: `cd herdview_v2 && HERDVIEW_V2_PACKAGE=1 npm run build:package`, each wrapped in
`flock -w 3600 /home/bom/.cache/hv-bw/heavy.lock nice -n 10 …`. Each takes about a minute and writes `out-pkg/` and
`.next/`, both git-ignored: never commit them.

## Steps

1. `scripts/css-report.mjs <build dir>`: for every local file `/index.html` references (scripts, styles, fonts),
   count and bytes by type, raw and brotli (quality 9); the rule count of the largest stylesheet; the five largest
   scripts with their brotli sizes. Build once; record the baseline.
2. Find which trees' class names ship. Start from `src/` and the generated kit (`herdview_v2/.tavrix/`, written by
   `scripts/codegen-tavrix.mjs`); list any other directory whose files are imported by `src/` and contain class names.
   Then restrict: `@import "tailwindcss" source(none);` followed by one `@source "<path>";` per tree (paths relative to
   `globals.css`). Build again; run the report.
3. The check, in the same script (`--check <sources…>`): extract class tokens from the scanned trees (string literals
   in `className=`, `cn(`, `cva(`, `clsx(` calls and any quoted string made only of Tailwind-like tokens), and report
   those with no selector in the built stylesheets. Dynamic tokens that Tailwind cannot see are expected to be few:
   list them. Keep the restriction only if the stylesheet is smaller and the check prints none missing that matters;
   otherwise revert `globals.css` (keep the script) and report what was missing.
4. For the five largest scripts, say which library or dictionary each mostly holds, by searching for markers
   (`__reactFiber` → react-dom, `xterm-helper-textarea` → xterm, `cm-content` → CodeMirror, `katex`, `mermaid`,
   `framer`, a Vietnamese string from `src/lib/i18n.vi.ts`, an English one from `src/lib/i18n.ts`). Recommend; change
   nothing.

## Tests to run

`test/tokens.test.ts`, `test/kit-conventions.test.ts`, `test/kit-lint.test.ts`, `test/i18n-leak.test.ts`, your new
test; then `npm run typecheck`.

## In your answer

Baseline and final numbers (stylesheets: count, raw, brotli, rules of the largest; the ratio), the check's output,
the trees scanned, the script report, and whether the change is kept.
