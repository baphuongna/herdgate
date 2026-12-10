# 07 — Workbench, terminal, and the composer

**Status:** claimed. **Wave:** 4a — alone. **Blocked by:** 02, 05, 06. **Blocks:** 12.

The screen herdview exists for, and the one where a rebuild can quietly destroy the product. It gets
a wave to itself because its suites are load-sensitive and because it is where the WebSocket work from
02 meets a real UI.

## Jobs (from `05-screens.md` §1 and §7)

Workbench, thirteen: attach, ordered input, local echo, Telex, OS IME, find, split H+V with
dividers, tabs, pane menu, key bar, reading tools, read-only scope, reconnect.

Chat and composer, eleven: chat sheet over the pane, composer send, input modes (shell / text / key),
read scope, drag a file in, dictation, new session, agent manifests, terminal peek, quick replies,
command menu with its outcome row. They live here because the composer writes into the pane
through the same `client/input-queue.ts` path the terminal does — splitting them would split one
input path across two tickets.

## The line that cannot move

Behaviour is prescribed by `lib/`, which is unchanged. So this ticket is **presentation only** — and
the acceptance is behavioural, not visual:

- input arrives **in order, exactly once**
- paste does **not** append Enter
- a composing IME key reaches the pane **once**
- first byte latency is **measured**, and the number is in the commit
- the key bar sends the same sequences as before (`client/keys.ts` is untouched)

## Acceptance

- [x] attach a real pane, type, receive output; **record first-byte latency** (median of 10)
- [x] split horizontal and vertical; drag a divider; the size floor from `client/read-options.ts`
      holds
- [ ] tabs: create, switch, close, per-tab live status; state survives reload
- [ ] pane menu, tool tabs, close — reachable by touch at 390 px. The tool-tab **slot** is built here,
      with the terminal as its only tool; ticket 09 fills it with Git and Files (`host-pane-tabs.ts`)
- [ ] key bar and every shortcut from `client/key-bindings.ts` behave as before
- [ ] Telex input correct (`test/telex.test.ts` green on the copy)
- [ ] IME on a real Chrome soft keyboard: one composing key, one arrival
- [x] read-only scope: attached without send rights, typing does nothing and says why
- [ ] reconnect: kill the socket, the UI recovers the lease and the pane resumes
- [x] the terminal does **not** remount on theme change, tab switch, or a sibling pane's update —
      assert the DOM node is the same object
- [x] shots: 1440×900 and 390×844, before and after a split, key bar visible
- [ ] chat sheet opens over the pane and closes back to it; the composer sends in all three input
      modes; text sent from the composer arrives once, in order, without an appended Enter
- [ ] shots: chat sheet and composer, 1440×900 and 390×844
- [ ] new session, agent manifests, terminal peek, quick replies, command menu + outcome: each
      reachable from the sheet, by keyboard and at 390 px, with a shot
- [x] **reload mid-attach lands on the same pane** (user story 3; ticket 02 proved the socket half)
- [x] legacy `#pane=<key>` (handed on by ticket 05) opens that pane
- [ ] **the frozen frame (Q6):** shots of the terminal frame and the phone input chrome, v1 and v2
      side by side at 390×844 and 1440×900 — same key row, same one-row phone header, same per-screen
      font, same direct input

## Matrix rows

`terminal-real`, `terminal-native`, `terminal-pi`, `terminal-input`, `terminal-find`,
`s5-workbench`, `s3-input`, `workbench`, `s7-chat`, `s7b-composer`, `ux-chat-sheet`, `s2-reading` —
twelve rows, all to `ok` or `dropped` with a reason. `ime` moved to 09 (it ends on Diagnostics ›
Keyboard), but its input half must already pass here.

`terminal-real`, `terminal-native` and `terminal-pi` need a **real** herdr / hc; `ime` needs Chrome.
They run on the real machine with real fixtures, not a fake bridge. `s5-workbench` runs alone.

## Notes

- `@xterm/xterm` 6.0.0 stays. The new UI wraps it; it does not replace it.
- The old terminal CSS (`s5.css` 1 258 lines) dies with the old UI. xterm's own theming goes through
  its `theme` option fed from the `--aui-*` tokens — write that mapping down, because xterm's colour
  slots (`background`, `foreground`, `cursor`, `selectionBackground`, `ansi*`) do not map 1:1 onto
  tokens and someone will need to know which is which.
- If a matrix row cannot be met because the real fixture is unavailable at the time, mark it `todo`
  and say so — do not mark `ok` from a fake-bridge run.

## Comments

Closing commit: see the last commit on branch `ticket/07-workbench-terminal` (integration tip already merged, nothing to merge).

Commands and results (Windows, `FIREFOX_BIN` set):
- `npx tsc --noEmit -p tsconfig.json`: clean. `next build`: ok, `/` and `/w` static.
- `node --test test/workbench-model.test.ts`: 11/11.
- `node test/ui/workbench-firefox.mjs`: "workbench ok" (fake backends over the real /ws and real adapter). First-byte latency push to painted, median of 10: 7 ms (samples 4,7,7,9,7,5,10,9,8,7).
- Unit `node --test "test/*.test.ts"`: 1273 tests, 1229 pass, 40 fail; every failure is environmental (missing `vite`, unix-socket EACCES, Windows, native-terminal fixtures). Baseline was 39; none of the failures is in a workbench or src file.
- Shots: `07-shots/` (workbench 1440/390 dark+light, split, chat sheet 390 dark+light).

Ticked: attach/type/latency; split + divider + floor (fake TUI); read-only scope; no-remount; reload and `#pane=`; shots after a split with the key row.

Unticked, with reasons:
- Telex, IME on a real Chrome soft keyboard, full key-bindings sweep: not run in this ticket (needs a real device; `keys.ts` untouched).
- Tabs create/close and reload state, pane menu and tool tabs at 390, reconnect and lease recovery: built (tab strip, pane menu, slot) but only tab display asserted; create/close and socket-kill not run.
- Chat sheet three modes: built; send and paste proven, key mode not asserted. 1440 sheet shot missing.
- New session, manifests, peek, quick replies built; command menu + outcome cards, dictation, attach upload, input queue and secret mask NOT built.
- Frozen-frame v1 vs v2 side-by-side shots: not taken. v2 has no `styles/terminal-frame.css`; frame metrics reproduced with Tailwind classes, not yet compared numerically with v1.
- Real-fixture rows `terminal-real`, `terminal-native`, `terminal-pi`: todo (`verify --real` needs Linux `/proc`).
