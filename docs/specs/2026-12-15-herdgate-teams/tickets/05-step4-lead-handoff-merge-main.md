# 05 · step4-lead-handoff-merge-main

**Status:** done · **Wave:** 05 · **Blocked by:** 04 · **Blocks:** 06

Bước 4: `herdgate agents lead` mọi loại có driver; bàn giao phiên (04 §5); `merge-main` và chính sách checkout production (02 §7.4–7.5).

## Acceptance

- [x] Bàn giao: kích 65%, khoá `handoff:`, gói do code dựng đủ mục, cùng pane, chứng minh bằng prompt đầu.
- [x] `merge-main`: kiểm thứ tự `after`, snapshot, merge; hook Lead thấy `main` đổi.
- [x] Q1 chưa được chủ dự án chọn: mặc định **chỉ báo** (không đụng checkout production), có cấu hình `live_checkouts.<path>.policy = notify|ff-if-clean`.

## Comments

### 2026-12-15 — agent (worktree `herdgate-teams`, branch `herdgate-teams`)

Commits: `9143a67a` (handoff registry), `d0e57399` (handoff through the controller, `handoff-fill`, `recall --generation`), `75736fa7` (Claude stopped signal), `b0420fae` (Lead hook, main moved), `6285c711` (hook chain fix), plus this ticket's close. Everything stays behind `teams.enabled` (the pump does nothing when it is off).

What exists:
- **`lead --kind pi|claude`**: already worked end to end; verified with the fakes (Pi by default, Claude on request, any other kind refused before a pane opens), now with the Lead hook installed at launch.
- **Session handoff** (`session-handoff.mjs`, controller `stepHandoff`/`relaunchForHandoff`, once per pump after routing), for Leads and `--keep` Peers (`worker.keepRequested`), never task Peers:
  - Trigger at 65% of `driver.contextUse`. Pi's estimate is the last assistant row's `usage` (input + cacheRead + cacheWrite + output) over the window from Pi's models store, else 200k (`estimated: true`).
  - The `handoff:<member>` lock is taken **at the trigger**; `nextDelivery` returns nothing for a member whose lock is held, so messages queue and are delivered after the proof.
  - Busy or a blocking `ask --wait` (`blocking_until` in the future): wait; at 75% (+10%) the turn is interrupted once (`unproveAfterInterrupt`).
  - Idle: a fill prompt asks for `next_steps` through `handoff-fill` (CLI, MCP `herdgate_handoff_fill`, Pi tool; only the member itself; ≤ 600 characters; scanned by `clean`). After 2 minutes it fails open: a fill turn still running is interrupted and the package says "not filled".
  - The package is built by code with all of 04 §5.2 (`PACKAGE_KEYS`, every item present, "(none)" when empty, labelled as data). It is saved to `<state>/handoff/<member>/<gen>.md` with its sha256, and goes into the new session's pack.
  - Relaunch in the same pane: snapshot of the checkout, then the driver's quit command through `herdr agent prompt` (Pi `/quit`, Claude `/exit`), then a wait for the agent to leave, then `agent start` in the same pane under the same name. Claude gets a new `--session-id`. Pi keeps its session id, and its old file moves to `<state>/pi-generations/<id>/<gen>/`.
  - Proof: the first prompt carries the hash prefix and is proven by `promptRecorded`. Then `migrateHandoff` runs in one transaction:
    - the member's sent messages move to proven (the package carried them);
    - deadlines of open questions to it get back the handoff's duration;
    - its own pending asks lose `blocking_until`, so their answer arrives as a message;
    - the generation row closes and a new one opens, and `team_members.generation` goes up;
    - the handoff is marked done and the lock released.
  - No proof in 5 minutes: one relaunch. A retry stops the unproven new session by interrupt plus quit. A second failure pauses the member, alerts the owner once and releases the lock.
  - `recall <member> --generation <n>` reads an earlier session (`member_generations`).
- **Lead hook** (`team-git.mjs` `installLeadHooks`, `<state>/git-hooks/lead`, bound to the Lead worktree only via `--worktree` config, chained to the repository's own hooks). It is log-only and never refuses. In the `committed` phase it appends `{old,new,ref,at}` for `refs/heads/main` to `<state>/team-hooks/lead/<member>.jsonl`. `sweepMainMoves` (each pump) takes the log and handles each move once (event `main_moved`, `old..new`):
  1. keeps the old `main` at `refs/herdgate/premerge/<team>/<at>.<new8>` (artifact `snap_ref`);
  2. applies the live-checkout policy at once. `notify` (the default) tells the owner `git -C <path> read-tree -m -u <old> <new>`. `ff-if-clean` runs exactly that when the tree's index and files equal the old `main`; otherwise it says why;
  3. tells `levelAbove(lead)`;
  4. alerts the owner (`main-order:<team>`) with the undo command when the charter's `after` is not in `main`.
  Tested on real temp repos (`agents-team-flow.test.ts`) and through the launch (`agents-team-cli.test.ts`).
- **Stopped signal** (`team-watch.mjs` `memberLive`): Herdr 0.9.5 has no "stopped" status. A Claude member counts as stopped when its pane is empty (`exited`), the pane is gone or closed, or the pane holds another agent or another Claude session (`different_agent`). An empty pane is never counted as stopped while the member's own handoff is launching or proving. Documented as assumption 05 §5 S1 item 5; the quit commands are item 6.

Deviations / interpretations:
- The lock is taken at the trigger, not once the member is idle. So nothing new is delivered into a context that is already past 65%.
- Migration happens only after the proof (02 §6: the old session's rows stay until the new session is proven), so a crash mid-handoff changes no message row.
- The fill turn and the proof turn are never routed as results.
- In the hook path, `ff-if-clean` uses `read-tree -m -u` (02 §7.5), because `main` has already moved under the tree. `merge-main` keeps `merge --ff-only`. When the Lead moves `main` itself, the charter is not marked merged; a later `merge-main` records it (noop).
- Hook chain fix (`6285c711`): `git worktree add` (git 2.43) copies the source worktree's `config.worktree`, so a Peer worktree made from the Lead's started with the Lead's `core.hooksPath`; taken as `origHooks`, the Lead hook exec'd itself forever (`post-index-change` on `git add`). `bindHooks` now never records a herdgate hook directory as the original and drops the other role's keys; the scripts skip a chain target that is their own directory or a herdgate script, and `HERDGATE_HOOK_DEPTH` stops a second hop. Every hook name stays installed (chained), because `core.hooksPath` replaces the whole directory and the repository's own hooks must keep running in the Lead's worktree. The same applies to the Peer hooks from 03(b).
- Not covered: a Lead that updates `main` through `git push . X:main`. That runs receive-pack, whose hook config may not be the worktree's.
- `[CHƯA KIỂM]`, needs a real pane: `/quit` and `/exit` through `herdr agent prompt`, and the stopped signal (05 §5 S1 items 5–6).

Notes for step 5 (Supervisor):
- `handsOff(member, worker)` knows `lead` and `--keep` peers. A Supervisor needs adding, and its package needs its Leads where a Lead's has its Peers (`buildPackage` items `peers` and `results`).
- A main move from a Lead's worktree informs `levelAbove(lead)`, which becomes the Supervisor once one exists. The owner still gets the production notice and the out-of-order alert. The Supervisor may want to own `after`.
- The trigger runs per pump for every eligible row (one transcript read each). Handoff state is in `session_handoffs`, generations in `member_generations`, and the lock name is `handoff:<member>`.

Tests: `test/agents-session-handoff.test.ts` (11, registry), and in `test/agents-team-cli.test.ts`: Pi Lead full handoff, busy wait then interrupt, blocking ask, fail-open fill and proof retry/pause, `--keep` Peer, Claude Lead, stopped signal, `lead --kind`, and Lead hook at launch. `test/agents-team-flow.test.ts` covers the Lead hook and main moves (4). `test/agents-team-git.test.ts` has a regression test: hooks installed twice, a Peer worktree made from the Lead's, and a self-pointing `origHooks`; `git add` and `git commit` must finish within 10 s. Agents suite 423/0/2 (425 tests, `timeout 1500`, about 10 min); tsc 278 errors, as before.
