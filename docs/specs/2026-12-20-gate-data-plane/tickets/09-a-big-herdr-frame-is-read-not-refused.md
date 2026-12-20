# 09 — A big Herdr frame is read, not refused

**Status:** done
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-20 [Đ]

F2's H2c, reproduced in isolation: Herdr 0.9.5 under its own server and home, one pane whose program repaints
every cell in its own truecolour foreground and background every 150 ms, the controller attached with `herdr
terminal session control <pane> --takeover --cols C --rows R`, every line of its stdout measured.

| geometry | lines in 3 s | largest `terminal.frame` line | past 1 MiB |
|---|---|---|---|
| 80×24 | 40 | 92,709 bytes | 0 |
| 300×100 | 61 | 1,442,220 bytes | 2 |

A frame is one JSON line, its `bytes` the paint in base64. `plugin/server/mobile-tui-stream.mjs:10` caps a line
at 1 MiB and `readFrames` throws `Herdr terminal frame too large` past it. In the core that throw either fails
the attach on its first frame (`openTerminal` rejects; the phone gets an RPC error) or ends the stream mid-TUI
(`pumpNative`'s empty `catch` closes the channel, and nothing is written anywhere). The same core asks for up to
500×300 (`mobile-tui-core.mjs:707`) — about 9.6 MB on the line in this worst case. A cell styled this way is 48
bytes of ANSI, 64 of base64, so the old cap was reached at about 22,000 styled cells: a dense truecolour TUI
(neovim, btop, lazygit, ANSI art) on a tablet, or a phone zoomed far out.

The reader also copied the line's parts again at every 64 KiB chunk (`Buffer.concat` per chunk): harmless at
1 MiB, seconds of a blocked core at the size the cap must allow.

H2b in the same session: a `read` device cannot reach the Herdr TUI at all. `herdr machine add` answers
"remote platform detection failed: exit status: 111; machine was not saved": the bridge answers Herdr's stdin
probe only for `act` (`plugin/server/ssh.mjs:560-568`). The `framed:true` downgrade for `read` is behind a door
that does not open; it is not F2 for the Herdr TUI. An `act` device runs the whole flow (machine add, workspace
list, pane read, the TUI client drawing the host's pane).

## Target

1. `plugin/server/mobile-tui-stream.mjs`: the cap is 32 MiB — thrice the worst frame the largest geometry can
   paint; past it the child is broken, not the terminal big — and the reader holds a line's chunks in a list and
   joins them once.
2. `plugin/server/mobile-tui-core.mjs`: `pumpNative` writes the reason a stream ended early to stderr — the
   bridge forwards it as the channel's error output — before it closes the stream.
3. `test/mobile-frame-size.test.ts`: the reader with a 1.44 MB line (whole, with the frame after it; no byte
   copied twice); 33 MiB without a newline still refused; through the core, a 1.4 MB first frame attaches and
   arrives whole in its 32 KiB pieces; a stream Herdr breaks off is closed and says why on stderr.

## Comments

**Done 2026-12-20.** Code and tests in the closing commit; `npm run check` clean.

- `node --test --test-force-exit test/mobile-frame-size.test.ts` → 5 pass, 0 fail. With the old reader in place,
  three are red (the 1.44 MB line, the copy count, the 1.4 MB first frame through the core); 33 MiB without a
  newline is refused by both, as meant.
- `node --test --test-force-exit test/mobile-frame-size.test.ts test/mobile-tui.test.ts test/mobile-transport.test.ts
  test/herdr-child-env.test.ts` → 23 pass, 0 fail.

Deviations from the target: none in behaviour. The cap's number is a judgment — 32 MiB is thrice the worst frame of
500×300 at 64 bytes a cell — not a measurement of Herdr's own ceiling, which showed none at 1000×300.

Not done here, on purpose: the credit window of the mobile transport (`windowBytes`, 64 KiB) is the next limiter
for big panes on a phone; it is a protocol number the phone app shares, so it is the owner's call.
