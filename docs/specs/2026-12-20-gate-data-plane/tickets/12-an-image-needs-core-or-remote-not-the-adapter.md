# 12 — An image needs Core or `herdr --remote`, not the adapter — README says so

**Status:** ready-for-human
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-20 [Đ] (`../08-f2-reevaluation.md` §3)

`test/tools/herdr-image-paint.mjs 2400000 both`, Herdr 0.9.5 under its own server: the pane's program asks Herdr's
terminal whether it shows Kitty graphics and gets `\x1b_Gi=31;OK`; it transmits a 2,400,000-byte PNG and no error
comes back — the image is placed. `herdr terminal session control <pane> --takeover --cols 120 --rows 45` then paints
5,779 bytes of ANSI: "before the image", blank rows where the image sits. No APC, no image bytes, no Unicode
placeholder — with the image already on screen when the controller attaches, and with it arriving after (four frames
of 5,777, 487, 53 and 104 bytes; the image itself produces none). `herdr pane read --format ansi` is 109 bytes of the
same. Herdr's Socket API page says why: *"The external socket pane-overlay API has been removed … There is no
replacement socket image API."* Images reach an outer terminal only through Herdr's own client.

The TUI adapter (`plugin/server/mobile-tui-core.mjs`, the `herdr-mobile-home-act` path) is built on that controller
stream, so it cannot show an image, and no change on herdgate's side — window, budget, wire — changes that. On the
phone the image is a blank rectangle. Images do reach a phone where Herdr carries them itself: Herdr Mobile in Core
mode (`hc connect` to a real `herdr-core`, live bytes) and `herdr --remote` in a Kitty-capable terminal with
`terminal.kitty_graphics = true` on the client. On both the SSH leg is byte-transparent for `act`, and what limits
them is the link (`08` §4). Herdview's terminal is xterm.js 6.0.0 with fit, search and web-links — no image protocol.

README does not say this. "Herdr Mobile (TUI adapter)" describes the adapter as forwarding "ANSI output, keys and
viewport resize" — true, and read as if the pane's picture followed.

## Target

1. README, "The SSH leg (the Herdr phone app)" and the Herdr Mobile section: one paragraph each — images are not on
   the TUI adapter's wire, because Herdr's controller stream carries text (Herdr's sentence quoted); they are on the
   Core path and on `herdr --remote` with `terminal.kitty_graphics = true` on the client; Herdview shows none either.
2. `README.md` of the spec: the F2 table gets H3a (the window — ticket 10), H3b (the link — the owner's hand),
   H3c (images — this ticket), and links `08-f2-reevaluation.md`.
3. An upstream request to Herdr — image placements on `terminal session control` — in the owner's name when the owner
   sends it. Not herdgate's to build; noted so it is not forgotten.

## Comments

- **2026-12-21 — targets 1 and 2 done.** Target 2 was in `328e3073` (the F2 table's H3a/H3b/H3c). Target 1 is in
  `README.md`: the "Herdr Mobile (TUI adapter)" row of the ways-in table says "text only"; "The SSH leg" has a
  **Images** bullet with Herdr's sentence and the two paths that carry one; the `--mobile-act` paragraph says the
  native session carries ANSI text, not graphics.
- Target 3 is the owner's: the request to Herdr for image placements on `terminal session control`, in the owner's
  name — the text is in `../08-f2-reevaluation.md` §3. Status stays `ready-for-human` until it is sent.
