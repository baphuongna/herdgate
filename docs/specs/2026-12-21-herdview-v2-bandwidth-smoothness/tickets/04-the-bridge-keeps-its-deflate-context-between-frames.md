# 04 — The bridge keeps its deflate context between frames

**Status:** claimed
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

## Acceptance (done when)

- [ ] A client connected to the bridge negotiates `permessage-deflate` without `server_no_context_takeover`; `client_no_context_takeover` still present.
- [ ] Measured in a test or a script, with the same sequence of replies on one connection — ten answers that each differ a little from the one before: bytes on the wire with the old option and with the new, and the ratio, in the answer. The decision is reopened if the ratio is under 1.2.
- [ ] The inbound limit after inflation is unchanged (`maxPayload`); a client that offers no compression still connects.
- [ ] `test/bridge-transport.test.ts`, `test/bridge-server.test.ts` green; `npm run typecheck` clean.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `ca214e07` on branch `bw-04-deflate`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/04-the-bridge-keeps-its-deflate-context-between-frames.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.
