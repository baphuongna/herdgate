# 04 — The bridge keeps its deflate context between frames

**Status:** wontfix
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The bridge negotiates `permessage-deflate` with a dictionary per message in both directions (`server/bridge.ts:245`:
`clientNoContextTakeover: true`, `serverNoContextTakeover: true`). On loopback that turns a 295.6 KB workers list into
35.5 KB on the wire and a 29.2 KB viewport into 1.7 KB. A context kept across the messages of one connection should
compress the repeated list further: each read differs from the one five seconds before in a few rows.

## Decision

The server keeps its outbound context: `serverNoContextTakeover: false`. The client's inbound context stays per
message (`clientNoContextTakeover: true`: it bounds what a client can make the bridge hold), and `threshold: 1024`
and `concurrencyLimit: 2` stay. Each connection owns its compressor, so nothing crosses between two devices. The
bridge admits at most 8 sockets (`bridge.ts:276`); a context is some hundreds of KB each.

The gain on the public path depends on something not measured: whether Cloudflare negotiates the extension on the
proxied `/ws` (ticket 05 makes the answer visible in Diagnostics). If it does not, this ticket changes nothing there
and costs nothing.

## Comments

- 2026-12-22 00:40 ICT — **wontfix, on measurement.** Worker `ca214e07` built it both ways on branch `bw-04-deflate`
  (`4e255047`, not merged). Ten near-identical replies of 190,696 B on one connection: 732,959 B with a dictionary per
  message, 730,426 B with the context kept — ratio 1.00, under the 1.2 this ticket set. The reason is deflate's window:
  32 KB (`ws` passes `Z_DEFAULT_WINDOWBITS`, 15, and deflate has no larger one). A new message can only match the last
  32 KB of the message before it, so a reply larger than the window — a page of the workers list — gains nothing,
  however much it shares with the page before. Replies inside the window do gain, by how much entropy they carry: the
  worker's 30 KB reply 5.23× (40,311 → 7,701 B); the lead's own check with other content
  (`~/.cache/hv-bw/deflate-measure.mjs`): a large list 1.05×, a 29 KB viewport-like reply 1.16×, a 13 KB snapshot-like
  reply 1.93×. Those replies are 1–2 KB on the wire already, so what this saves is under a kilobyte a second, on traffic
  ticket 06 takes away altogether. The branch keeps the tests (negotiation, the inbound limit after inflation, the two
  measurements) for whoever revisits this.

- 2026-12-22 03:10 ICT — the branch is gone, on the owner's word: `bw-04-deflate` (`4e255047`, one commit on
  `2d120d4b`) was deleted with the six merged ones. Its commit is saved as a patch outside the repository,
  `~/.cache/hv-bw/bw-04-deflate-patches/`, for whoever revisits this; the numbers above are the measurement.
