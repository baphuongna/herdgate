# 11 — The gate offers SSH compression to a device that asks

**Status:** needs-info
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-20 [Đ] (`../08-f2-reevaluation.md` §5)

Nothing on the phone's path compresses. The gate's sshd is `new Server({ hostKeys: [hostKey.private], … })`
(`src/cloud/sshd.ts:269`), and ssh2 1.17.0's default is `compress: 'none'`: the server offers no compression algorithm
at all, so an OpenSSH client's `-C` or `Compression yes` has nothing to negotiate. cloudflared compresses no stream of
ours. The framed Core protocol is opaque to herdgate. And the most compressible bytes on the wire — a truecolour ANSI
repaint, a chat transcript, 5–20× by zlib for text built of repeated escape sequences — cross a 10 Mb/s link at full
size.

SSH picks the first algorithm in the **client's** list that the server also supports (RFC 4253 §6.2). A server that
adds `zlib@openssh.com` and `zlib` therefore changes nothing for a client that prefers `none` — every default OpenSSH
client — and gives a client that asks for zlib what it asked for.

## What is not known (hence needs-info)

- **Does Herdr Mobile's SSH client ask for zlib?** Not measured: the gate does not log the negotiated algorithms, and
  no phone was available to the probe. `herdr-mobile-home-act` and `app mobile` are the two devices that matter.
- **The gate's CPU for zlib** on every packet to every device: not measured. The gate shares four cores with the
  agents and the publishers.

## Target, once the info is in

1. `src/cloud/sshd.ts`: `algorithms: { compress: ['zlib@openssh.com', 'zlib', 'none'] }` — `none` stays available, and
   a client that lists `none` first still gets it.
2. A test beside `test/ssh.test.ts`: an ssh2 client with `compress: ['zlib@openssh.com', 'none']` negotiates zlib
   against the gate and a 1 MiB truecolour frame arrives byte-exact, with fewer bytes on the socket than on the
   channel; a client with ssh2's default list still negotiates `none`.
3. Measured once, and written here: the gate's CPU for 10 MiB of ANSI through zlib; and one journal line at
   handshake naming the negotiated compression, so the owner's phone answers the first question on its next
   connection without a probe.

## Questions for the owner

- The laptop's `ssh -C` path is worth this on its own: the `laptop-tui` device is OpenSSH, and it compresses the day
  the gate offers zlib. Is that enough to do it before the phone's answer is in?
