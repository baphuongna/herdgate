# 07 — Workbench, terminal, and the composer

**Status:** done (rows `terminal-real`, `terminal-native`, `terminal-pi` deferred to ticket 12 on Linux). **Wave:** 4a — alone. **Blocked by:** 02, 05, 06. **Blocks:** 12.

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

- [x] attach a real pane, type, receive output; **record first-byte latency** (median of 10): 5 to 7 ms over fake backends (4 runs). Against a real herdr: row `terminal-real`, ticket 12
- [x] split horizontal and vertical; drag a divider; the size floor from `client/read-options.ts` holds
- [x] tabs: create (`tab.create`), switch, close (`tab.close`), per-tab status drawn; reload lands on the same pane (`workbench-chat-firefox.mjs`, `workbench-firefox.mjs`)
- [x] pane menu, tool tabs, close, reachable at 390 px (pane menu 27x24 on a fine pointer, 44 px minimum on a coarse one; chat row 390x28). The tool-tab **slot** is built with the terminal as its only tool
- [x] key bar and the shortcuts from `client/key-bindings.ts`: Ctrl+B then N/P moves the pane and is not typed; `keys.ts` untouched, `test/key-bindings.test.ts` and `keys.test.ts` green. Bindings recorder UI is not in the Workbench (the lib's `s3.bindings` pref is read)
- [x] Telex input correct: `test/telex.test.ts` green (10/10 with keys and key-bindings), plus `chaof` -> `chao` DEL DEL `ao` in Chrome and the pane-menu switch
- [x] IME in Chrome through CDP (the real input pipeline, not a physical device): one composing key, one arrival (`workbench-ime-chrome.mjs`). A physical phone is not available
- [x] read-only scope: typing does nothing and says why
- [x] reconnect: every socket cut, the client re-attaches and the pane repaints (`dropConnections` seam). Lease takeover against a second real client is a real-fixture case (ticket 12)
- [x] the terminal does **not** remount on theme change, tab switch, or a sibling pane's update
- [x] shots: 1440x900 and 390x844, before and after a split, key bar visible
- [x] chat sheet opens and closes back to the pane; shell, key and agent modes send once through the right method, no appended Enter on paste
- [x] shots: chat sheet and composer, 1440x900 and 390x844, dark and light
- [x] new session, agent manifests, terminal peek, quick replies, command menu (roles and `@` file mention) and outcome row reachable from the sheet. Dictation is built but not exercised (no Web Speech in Firefox or headless Chrome): its button is asserted absent where unsupported
- [x] **reload mid-attach lands on the same pane**
- [x] legacy `#pane=<key>` opens that pane
- [x] **the frozen frame (Q6):** `workbench-frame-firefox.mjs` against a build of `herdview/`: xterm font, size, colour, background and cell height identical at 390 and 1440; the phone key row has the same keys, 44 px cell, 18 px pill face, 0.7rem text, 4 px gap (a first run showed v2 drew 30 px chips with 12.5px text; fixed to the v1 numbers). Shots `frame-v1-*`, `frame-v2-*`. Differences kept on purpose: fitted grid height (v2's own shell), letter-spacing follows the fitted width, "Inter" in the font stack, and v2 draws the key row on a wide fine-pointer screen where v1 shows none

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

Closing commit: the last commit on branch `ticket/07-workbench-terminal` (integration tip `herdview-v2-nextjs` is an ancestor, nothing to merge).

Commands and results (Windows, `FIREFOX_BIN` and `CHROME_BIN` set):
- `npx tsc --noEmit -p tsconfig.json` clean; `next build` ok (`/` and `/w` static).
- Unit `node --test "test/*.test.ts"`: 1273 tests, 1229 pass, 40 fail, identical to the base (all environmental: missing `vite`, unix-socket EACCES, native-terminal fixtures). Workbench model 11/11.
- `node test/ui/workbench-firefox.mjs`: ok. First-byte latency median of 10: 5 to 7 ms.
- `node test/ui/workbench-chat-firefox.mjs`: ok (secret mask, attach, roles, @ mention, reading tools, key and agent modes, tab create/close, Ctrl+B N, reconnect, no console errors). Contrast: chat sheet 15.67 dark / 20.47 light over 38 text nodes, screen 17.01 / 19.61 over 16, none under 11 px.
- `node test/ui/workbench-ime-chrome.mjs`: PASS.
- `node test/ui/workbench-frame-firefox.mjs`: ok (needs `npm ci && npm run build` in `herdview/`).
- Shots in `07-shots/`.

Deferred to ticket 12 (Linux, real Herdr): `terminal-real`, `terminal-native`, `terminal-pi` (rows say the exact command). `verify --real` needs `/proc`.

Findings for others: (1) Chrome blocks `/manifest.webmanifest` with the app CSP (`default-src 'none'`, no `manifest-src`): a console error on every page, filtered in my Chrome suite; the CSP belongs to ticket 02. (2) Shared seams added: `FakeBackend.nativeTerminal`, `StartedApp.hc/tui/dropConnections` in `test/helpers.ts`, `bridge.dropConnections()`. (3) Telex toggle and Reading tools live in the Workbench pane menu; `TESTID.workbench` grew keys.
