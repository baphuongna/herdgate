# The Rust relay — when it is worth building, and how it would ship

Written 2026-12-20 after the question *"nếu lấy RustDesk làm core thì hiệu năng và bảo mật tốt hơn không"* and
*"nếu có exe vậy thì lên npm được không"*. Nothing here is scheduled; it is the answer to read when a threshold is
met.

## 1. Rust is native — there is no fourth option

| Form | Build | Fits herdgate? |
|---|---|---|
| A standalone exe (the `hbbs`/`hbbr` shape) | none if the released binaries are used: `rustdesk-server 1.1.16` ships deb/zip for linux amd64/arm64/armv7/i386 and a Windows zip; own code: `cargo build --release`, ~1 GB toolchain | only for a pump on the gate's VPS (linux amd64 + arm64) |
| A `.node` N-API addon loaded by Node | yes, per OS × arch; prebuilts, signing on two platforms, a CI matrix to keep | no hot path needs it: crypto is already OpenSSL through WebCrypto and `ssh2` |
| WASM | yes | no: `hbb_common` pulls `tokio` full, `socket2`, `rustls`, `tokio-tungstenite` — sockets and async runtimes do not compile to wasm |

The RustDesk *client* (Flutter + Rust) is not a core for anything here; only `hbb_common` and `rustdesk-server`
are relevant, and both are AGPL-3.0 (D7).

## 2. Running hbbs/hbbr as they are does not fit

Their protocol is protobuf over NaCl on TCP 21115–21119 with a `Key` pinned out of band and `licence_key` as the
relay's admission. Herdr TUI, the native app and the PWA speak SSH over WebSocket envelopes with pairing, scopes and
`hc`. Adopting the servers as they are means rewriting every client and losing sshd, pairing, `read`/`act` and
push — and `licence_key` is a shared secret on the wire, the shape of M-4.

## 3. Performance — the ceiling moves, the user does not

Measured here (`01-measurements.md` §1): the gate's text path is 0.61–0.99 Gbps with loop blocks of 9–18 ms;
binary frames are 1.4 Gbps with 0.02 ms blocks. A Rust pump is estimated at 5–10 Gbps per core (tokio
`copy_bidirectional`; not measured on this box). Herdgate's traffic is 1–5 Mbps.

Thresholds at which the ceiling is the problem:

| Signal | Today | Build when |
|---|---|---|
| Bytes relayed by one gate, sustained | 1–5 Mbps | **> ~2 Gbps** (the Node text path on one modern core; binary frames roughly double it; several edge processes scale it further first) |
| Concurrent SSH sessions | ≤ 5 | **> ~200–500** — one event loop per process, every session's frames in one queue |
| Tenants | one owner | **multi-tenant**: per-tenant byte budgets and fair queuing between tenants are a language-independent feature, but the accounting wants a typed budget per connection |
| Payload class | text, photos ≤ 4 MiB | **video or bulk binary** — the RustDesk domain |

Before any of them: finish 03–07 and measure again with the same bench.

## 4. Security — what moves and what does not

| Finding of the review | A Rust pump changes it? |
|---|---|
| CRITICAL-1 `hc` verbs for `read` | no — control plane, ticket 02 |
| HIGH-1 plaintext alongside E2E | no — policy |
| M-2 upload without `act`/quota | no — ticket 08 |
| M-3 limits void behind a proxy | no |
| M-4 bridge token, shared strike key | no; cloning hbbr's `licence_key` would re-create it |
| M-5 SSH terminates at the gate | a blind relay with sshd on the host fixes it — **in Node too** (`injectSocket` is already used) |
| L-6 TOFU, L-7 localStorage key, L-8 non-constant-time lookup, L-9 status polling | no |

What Rust does better, and the Node price of the same thing:

| Rust gives | Node equivalent | Cost in Node |
|---|---|---|
| Wire parsing by construction (serde, `deny_unknown_fields`, verbs as enums) | one shape table (ticket 07) | an afternoon |
| Backpressure by default (bounded channels) | `pause()` + `drain` + a deadline (ticket 04) | a day |
| Memory safety | V8 for JavaScript — equal | — |
| A smaller runtime CVE surface (static binary, rustls) | — but the gate stays Node, so **two** runtimes to patch; the Node tree is 19 packages | worse |
| A separate hardened unit for the exposed pump | `ssh-tcp-edge.service` already is one | none |

What Rust makes worse: a new IPC boundary (gate ↔ pump) that must be authenticated (`SO_PEERCRED` on a unix
socket) and bounded; drift between two implementations unless the Node one is deleted; a build matrix whose
compromise lands a binary on every gate; binaries a user cannot read the way they read `.mjs`.

## 5. If built: it replaces the pump

The pump is the thing that moves bytes between a device socket and the host leg: today that is the gate's device
leg plus `ssh-tcp-edge`. A Rust pump stands exactly there, with the same harnesses (`tunnel-slow-reader`,
`tunnel-upload-frame`, the bench) run against it before the Node pump is removed in the same change. Never a third
implementation beside the fallback — that is where behaviour drifts.

## 6. Packaging — npm, model ①

```
@bom0792/herdgate-pump                wrapper (bin/herdgate-pump.mjs): resolves the platform binary, or exits 3
@bom0792/herdgate-pump-linux-x64      { os: ["linux"], cpu: ["x64"], bin: { "herdgate-pump": "pump" } }
@bom0792/herdgate-pump-linux-arm64
(@bom0792/herdgate-pump-darwin-arm64, -win32-x64 — only if a pump ever runs on a client machine)
```

- `@bom0792/herdgate` lists them under `optionalDependencies`; npm ≥ 7 installs only the matching `os`/`cpu` and
  does not fail when none matches. No lifecycle script — the owner's own deploy runs
  `npm ci --omit=dev --ignore-scripts` (`pin.conf:5`), which kills a postinstall download.
- The gate treats a missing binary as "Node pump", never as an install error.
- Size: a stripped LTO build of a pump is ~3–6 MB (`hbbr` is 1.4 MB); esbuild ships ~10 MB per platform this way.
- Release: GitHub Actions matrix (`ubuntu-24.04`, `ubuntu-24.04-arm`, optional `macos`/`windows`), `strip`,
  `SHA256SUMS`, `npm publish --provenance`; Windows code signing and macOS notarisation when a client machine
  ever runs it.
- `package.json → files` of `@bom0792/herdgate` is a whitelist of `.mjs/.ts/.js`; binaries live only in the
  platform packages.

## 7. License boundary

RustDesk client, `rustdesk-server`, `hbb_common`: AGPL-3.0. Linking, deriving, or translating their code into
herdgate makes the npm package AGPL — source offer to every recipient, §13 for a gate run as a service. Running
their binaries beside herdgate is at arm's length but §2 says it does not fit anyway. The pump, if it is ever
written, is new code under herdgate's own license — which the owner has to pick first: there is no `LICENSE` file
today and `package.json` declares none.
