# 11 — The gate offers SSH compression to a device that asks

**Status:** ready-for-human
**Wave:** 3
**Blocked by:** —
**Blocks:** —

## Today, measured 2026-12-20 [Đ] (`../08-f2-reevaluation.md` §5)

Nothing on the phone's path compresses. cloudflared compresses no stream of ours. The framed Core protocol is opaque
to herdgate. *(Written 2026-12-20: "ssh2's default is `compress: 'none'`: the server offers no compression algorithm at
all" — wrong, corrected 2026-12-21: ssh2 1.17.0's server offers `none` and `zlib@openssh.com` by default,
`lib/utils.js` `DEFAULT_COMPRESSION`; what is true is that no default client asks — SSH takes the first algorithm of the
**client's** list, and every default OpenSSH and ssh2 client lists `none` first.)* And the most compressible bytes on the wire — a truecolour ANSI
repaint, a chat transcript, 5–20× by zlib for text built of repeated escape sequences — cross a 10 Mb/s link at full
size.

SSH picks the first algorithm in the **client's** list that the server also supports (RFC 4253 §6.2). A server that
adds `zlib@openssh.com` and `zlib` therefore changes nothing for a client that prefers `none` — every default OpenSSH
client — and gives a client that asks for zlib what it asked for.

## What is not known (hence ready-for-human)

- **Does Herdr Mobile's SSH client ask for zlib?** The gate now writes the answer itself (below), but only once a
  release with that line is deployed and the phone (`herdr-mobile-home-act`, `app mobile`) has connected once.

## Target

1. ~~`algorithms: { compress: […] }` in `src/cloud/sshd.ts`~~ — **not needed**: the gate already offers both
   (`zlib@openssh.com` negotiated against the unmodified gate, 2026-12-21). A client that lists `none` first still
   gets it.
2. `test/tunnel-compression.test.ts`: an ssh2 client listing only `zlib@openssh.com` negotiates it against the gate,
   and a 4 MiB truecolour repaint arrives byte-exact with under an eighth of its bytes on the socket; a client with
   the default list negotiates `none`, gets every byte uncompressed, and the gate logs nothing.
3. `src/cloud/sshd.ts`: on every `handshake` the gate writes
   `ssh: compression from <ip>: device→gate <alg>, gate→device <alg>` — only when something other than `none` was
   agreed, so the line's absence is the ordinary case.

## Comments

- **2026-12-21 — the code is in, the phone's answer waits for a deploy.** Branch `terminal-window`.

  ```sh
  node --test --test-force-exit test/tunnel-compression.test.ts test/tunnel-upload-frame.test.ts test/tunnel-slow-reader.test.ts
  # → # tests 10 / # pass 10 / # fail 0  (under systemd-run --user --scope -p MemoryMax=1G, peak 206 MiB)
  ```

  Measured on loopback, 16 MiB through `hc connect`, both ends in one process (gate's compressor and the client's
  decompressor together), min of 2 runs:

  | what crossed | `none` | `zlib@openssh.com` |
  |---|---|---|
  | ANSI repaint (a styled 37-byte cell repeated) — on the socket | 16.02 MiB | **0.07 MiB (0.46 %)** |
  | same — CPU, both ends | 714 ms | 711 ms |
  | offset-encoded words (compressible to 58 %) — on the socket | 16.02 MiB | 9.35 MiB |
  | same — CPU, both ends | 679 ms | 1,372 ms |

  So a repaint costs the gate no measurable CPU to compress — it is the best case zlib has — and the worst measured
  case (data that halves) costs about 43 ms of CPU per MiB, both ends together: about 62 ms for a 300×100 repaint.
  A device that asks pays nothing worth counting; a device that does not is untouched.

  **The owner's step:** after a release with `33473472..` is deployed, connect the phone once, then

  ```sh
  journalctl --user -u herdgate.service --since "-1h" | grep "ssh: compression"
  ```

  A line → the phone asks, and its repaints already cross at under a 200th of their bytes. Silence → it does not,
  and the gain is Herdr's to make (its SSH client's algorithm list), not herdgate's. The laptop's OpenSSH
  (`laptop-tui`) compresses today with `Compression yes` for the gate host — no gate change needed.
