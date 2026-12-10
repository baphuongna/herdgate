# 07 — Workbench and terminal

**Wave:** 4a — alone. **Blocked by:** 02, 05, 06. **Blocks:** 12.

The screen herdview exists for, and the one where a rebuild can quietly destroy the product. It gets
a wave to itself because its suites are load-sensitive and because it is where the WebSocket work from
02 meets a real UI.

## Jobs (from `05-screens.md` §1)

Twenty-four, including: attach, ordered input, local echo, Telex, OS IME, find, split H+V, dividers,
tabs, pane menu, key bar, reading tools, read-only scope, reconnect.

## The line that cannot move

Behaviour is prescribed by `lib/`, which is unchanged. So this ticket is **presentation only** — and
the acceptance is behavioural, not visual:

- input arrives **in order, exactly once**
- paste does **not** append Enter
- a composing IME key reaches the pane **once**
- first byte latency is **measured**, and the number is in the commit
- the key bar sends the same sequences as before (`client/keys.ts` is untouched)

## Acceptance

- [ ] attach a real pane, type, receive output; **record first-byte latency** (median of 10)
- [ ] split horizontal and vertical; drag a divider; the size floor from `client/read-options.ts`
      holds
- [ ] tabs: create, switch, close, per-tab live status; state survives reload
- [ ] pane menu, tool tabs, close — reachable by touch at 390 px
- [ ] key bar and every shortcut from `client/key-bindings.ts` behave as before
- [ ] Telex input correct (`test/telex.test.ts` green on the copy)
- [ ] IME on a real Chrome soft keyboard: one composing key, one arrival
- [ ] read-only scope: attached without send rights, typing does nothing and says why
- [ ] reconnect: kill the socket, the UI recovers the lease and the pane resumes
- [ ] the terminal does **not** remount on theme change, tab switch, or a sibling pane's update —
      assert the DOM node is the same object
- [ ] shots: 1440×900 and 390×844, before and after a split, key bar visible

## Matrix rows

`terminal-real`, `terminal-native`, `terminal-pi`, `terminal-input`, `terminal-find`, `ime`,
`s5-workbench`, `s3-input`, `workbench` — nine rows, all to `ok` or `dropped` with a reason.

`terminal-real`, `terminal-native`, `terminal-pi` and `ime` need a **real** herdr / hc / Chrome IME.
They run on the real machine with real fixtures, not a fake bridge. `s5-workbench` runs alone.

## Notes

- `@xterm/xterm` 6.0.0 stays. The new UI wraps it; it does not replace it.
- The old terminal CSS (`s5.css` 1 258 lines) dies with the old UI. xterm's own theming goes through
  its `theme` option fed from the eleven tokens — write that mapping down, because xterm's colour
  slots (`background`, `foreground`, `cursor`, `selectionBackground`, `ansi*`) do not map 1:1 onto
  tokens and someone will need to know which is which.
- If a matrix row cannot be met because the real fixture is unavailable at the time, mark it `todo`
  and say so — do not mark `ok` from a fake-bridge run.
