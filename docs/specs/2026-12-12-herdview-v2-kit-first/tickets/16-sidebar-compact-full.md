# 16 — The sidebar says everything and still fits the phone (sketch B)

**Status:** ready-for-human: built on branch (164c478f), deployed 2026-12-13 14:20 on main (e4f669ff, BUILD_ID lzabRJsJ); the owner reads the sidebar on the phone. **Wave:** 6. **Blocked by:** –. **Blocks:** –.

Owner, 2026-12-13: the sidebar is usable now; make it leaner but keep every piece of information. Of the three phone
frames (A — lean, B — full) the owner picked B.

## Finding

With the owner's real data (1 machine, 7 spaces, 8 panes) the list took 15 rows for 8 panes: 5 of the 7 spaces held one
pane whose name repeated the space (`my_pi › my_pi`, `bom › bom`…), and an agent title ("π - herdgate") said the
program and the space again. "Needs you · 0" took a row even when empty, the foot (Activity, Settings, Preferences)
took two, and at 44 px a row on a phone the list ran ~780 px — past the screen. The state was a dot with no word, and
the pane's folder, already in the data, was never shown.

## Fix

Sketch B. The wording rules are pure functions in `shell-format.ts` (unit-tested); `ShellSidebar.tsx` draws them.

- A lone pane is one row named after its space. A named pane keeps its title and gains a faint second line
  `program · title · folder · branch`; `paneLinesOf` drops any part the row already says, and a nameless shell in a
  busy space is numbered ("Shell 2").
- The state is a word with its age ("đang chạy 12m"), tinted per tone, instead of a dot.
- A machine's row sums itself up: "2 space · 3 pane · 1 đang chạy · 2 đang chờ".
- The git branch of a pane's folder comes from the new `branch-cache.ts`: one `worktree.list` read per folder per host
  per minute, only while a sidebar asks; a folder outside git is remembered as "no branch"; hosts never mix.
- "Needs you" is drawn only while an agent waits — an orange block with the agent's question above the list; the foot's
  Needs-you button reaches the view otherwise.
- The open sidebar's foot is one row (Activity · Needs you · Settings · the preferences menu as its avatar,
  `index.css`).
- `shell`'s kit-usage line budget 2900 → 3200 (measured 3033), the reason recorded beside the threshold.

## Acceptance

- [x] New unit tests: `paneLinesOf`/`paneStateOf` (a lone pane one row, nothing said twice, "Shell 2", a state word
      with an age) and `branch-cache.test.ts` (the 60 s TTL, one read in flight, a failed read is no branch, two hosts
      never mix).
- [x] UI suites follow the new rows: shell (a lone space is one row, "Shell 1/2", the `main` branch shown), explorer
      ("Pane 4" is now the second line of "Space 4"), first-run (the empty sidebar checks the Needs-you block; the
      foot's button stays).
- [x] `npm test` 1429 tests (1428 pass, 1 skipped, 0 fail); kit-usage PASSED.
- [x] `node scripts/verify.mjs --real` 41/41 suites pass; every ticket's shots refreshed from that final run.
- [ ] Owner reads the sidebar on the phone after deploy.

## Open

A branch read is cached for a minute: a branch switched mid-minute shows stale for up to 60 s. The read only happens
for `tui`-backend panes, so a plain `sh` pane never asks herdr.
