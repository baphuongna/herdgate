# 08 — F2 re-evaluated: "the terminal must carry enough data, and show images" (2026-12-20, on 0.21.0)

The owner's two conditions for the terminal on the phone, asked for again after 0.21.0 was deployed: **đủ nhiều data** and
**hiển thị được ảnh**. This is the answer by measurement, in the order the bytes travel. Every number here was taken
on this machine on 2026-12-20 after 23:30, with the two tools now in the tree — `test/tools/herdr-image-paint.mjs` (an
isolated Herdr server, built and stopped through `test/herdr-isolated.helper.ts`) and `test/tools/mobile-credit-bench.mjs`
(the real adapter, a stand-in herdr, a viewer that credits late) — or with `curl` and `ethtool`. What was estimated and
not measured is listed in §7.

## 1. Three ways a terminal reaches a phone, and what each can carry

| Path | What the phone runs | What rides herdgate's wire | Who renders | Images |
|---|---|---|---|---|
| **Herdr Mobile, TUI adapter** (`herdr-mobile-home-act`) | Herdr Mobile, a Core client | `mobile-tui-core.mjs --interactive connect` speaks Core to the phone and `herdr terminal session control <pane> --takeover` to Herdr; a `terminal.frame` (ANSI) becomes DATA frames on a credit window | Herdr Mobile's terminal | **No — by Herdr's design** (§3) |
| **Herdr Mobile, Core** (`app mobile`) | Herdr Mobile, a Core client | `hc connect`: the real `herdr-core`; `terminal.attach` is "first paint, then live bytes" (`hc schema`). Byte-transparent for `act` | Herdr Mobile's terminal | Yes, when Herdr sends them: Kitty APC in the live bytes |
| **`herdr --remote`** (a laptop) | the Herdr TUI client, in an outer terminal | `hc connect` / `herdr --remote` over the SSH leg, byte-transparent for `act` | the outer terminal | Yes, in a Kitty-capable outer terminal with `terminal.kitty_graphics = true` on the client (Herdr's config reference) |
| **Herdview** (the web terminal) | xterm.js 6.0.0 + fit, search, web-links | the bridge socket | xterm.js | No — no image protocol is loaded |

Herdgate owns the wire in all four. It can decide how *much* and how *fast*; it cannot decide what Herdr puts on the
stream in the first two rows.

## 2. The TUI adapter's credit window — measured

`plugin/server/mobile-tui-core.mjs:46` — `windowBytes = 64 * 1024`. The adapter gives a stream 64 KiB of credit of
its own, sends a paint in pieces of 32 KiB, and waits for the phone's CREDIT frames once the credit is spent; a credit
is capped back to 64 KiB. So at most 64 KiB are in flight per stream, and the phone's credit for the first piece
returns one round trip later: **the stream moves at most `window / RTT` bytes a second**, whatever the link can do.

`node test/tools/mobile-credit-bench.mjs` — the real adapter (and copies of it with only the two numbers changed),
a paint of the asked size, a viewer that credits every DATA frame `RTT` ms after it arrived. Time from the attach
request to the last byte of the paint on the wire, min of 2 runs:

| paint | RTT | **64 KiB (today)** | 256 KiB | 1 MiB | 4 MiB |
|---|---|---|---|---|---|
| 92,709 B — a full 80×24 truecolour repaint | 40 ms | 88 ms | 66 ms | 49 ms | 53 ms |
| | 100 ms | 147 ms | 51 ms | 50 ms | 53 ms |
| | 200 ms | 253 ms | 51 ms | 49 ms | 45 ms |
| 1,442,220 B — 300×100 | 40 ms | **962 ms** | 271 ms | 106 ms | 73 ms |
| | 100 ms | **2,294 ms** | 573 ms | 174 ms | 75 ms |
| | 200 ms | **4,491 ms** | 1,069 ms | 274 ms | 75 ms |
| 4 MiB | 40 ms | 2,677 ms | 705 ms | 217 ms | 100 ms |
| | 100 ms | 6,468 ms | 1,613 ms | 395 ms | 102 ms |
| | 200 ms | 12,772 ms | 3,105 ms | 691 ms | 105 ms |
| 12.8 MB — the worst frame the largest geometry paints (09) | 40 ms | 8,160 ms | 2,123 ms | 668 ms | 296 ms |
| | 100 ms | 19,883 ms | 5,007 ms | 1,386 ms | 470 ms |
| | 200 ms | 39,356 ms | 9,822 ms | 2,592 ms | 776 ms |

Read it as `pieces × RTT / pieces per window`: 1.44 MB is 45 pieces; today's window holds two, so 22 round trips.

- The window, not the wire, is the adapter's limiter: today 64 KiB / 100 ms = **0.6 MiB/s**, 0.3 MiB/s at 200 ms.
- 256 KiB is what the real `herdr-core` holds: Herdview's Core client grants `ATTACH_CREDIT_BYTES = 256 * 1024` and
  notes "hc holds a stream at 256 KiB unacknowledged" (`herdview_v2/adapter/hc-backend.ts:15`, `connection.ts:377`).
  A phone that talks to a real core already receives that much uncredited; asking it for no more than it gets from
  core is parity, not a new demand. At 256 KiB the 300×100 repaint takes 0.27–1.07 s instead of 1.0–4.5 s.
- Pieces of 64 KiB instead of 32 KiB change nothing measurable at 256 KiB (289 vs 272 ms at 40 ms RTT); they only
  halve the message count on the agent leg. Not worth a change the phone has to prove it accepts.
- Most frames are not like these. In §3's live run the controller sent 487, 53 and 104 bytes around an image:
  typing and small deltas never meet the window. The window is met by a scroll, a `clear`, a fullscreen TUI's
  redraw — a page at a time, every frame of it.

## 3. Images on the controller's wire: none

`node test/tools/herdr-image-paint.mjs 2400000 both` — Herdr 0.9.5, its own server in `/tmp/hg-img-*` (socket seen
inside it before anything else was asked; live server untouched, 7 workspaces before and after), one pane at 120×45.

| What was done | What came back |
|---|---|
| The pane's program asks Herdr's terminal `\x1b_Gi=31,s=1,v=1,a=q,t=d,f=24;AAAA\x1b\\` (Kitty: do you show graphics?) | `\x1b_Gi=31;OK\x1b\\` on its stdin — **yes**, Herdr's pane terminal supports Kitty graphics |
| The program transmits a 2,400,000-byte PNG (3,200,000 base64 characters in 4096-character APC chunks, `a=T,f=100,c=40,r=30`) | no error reply (the protocol answers `a=T` only on failure) — the image was accepted and placed |
| The controller attaches **after** the image is on screen | one `terminal.frame`, 5,779 bytes of ANSI: "before the image", then blank rows where the image sits. **0 APC, 0 image bytes, 0 Unicode placeholders** |
| The controller attaches **before**, the image arrives live | 4 frames: 5,777 B (first paint), 487 B, 53 B, 104 B — the text lines before and after the image; the image itself produces **no frame at all** |
| `herdr pane read <pane> --format ansi --raw` (what the adapter seeds history with) | 109–115 bytes, no APC |

Herdr's own words (herdr.dev, Socket API → Pane graphics; the config reference says the same): *"Applications and
plugins should emit the standard Kitty graphics protocol through their pane's terminal output. Herdr manages image
placement, clipping, and visibility in compatible outer terminals. The external socket pane-overlay API has been
removed: `pane.graphics.info`, `pane.graphics.set`, `pane.graphics.clear`, and `pane.graphics.stream` are no longer
available. **There is no replacement socket image API.**"* And `herdr terminal session control` has three options:
`--takeover`, `--cols`, `--rows`; `herdr pane` has no command that returns an image.

So: **no image can be shown through the TUI adapter**, and no change on herdgate's side — window, budget, wire —
changes that. The pane's program is told "graphics supported" by Herdr's terminal, sends the image, Herdr keeps it for
its own window and its own clients, and the controller stream carries the text around it. On the phone the image is
a blank rectangle. Images reach a phone only where Herdr itself carries them: the Core path (`hc connect` to a real
`herdr-core`) and `herdr --remote` in a Kitty-capable terminal — and in both, herdgate's leg is byte-transparent and
the question is only §4–§5.

## 4. What limits every byte to the phone: the home link

| Measurement | Result |
|---|---|
| `ethtool enp4s0` (the default route's interface) | **Speed 10Mb/s, Full**. The NIC advertises 10/100/1000, the link partner advertises up to 100baseT/Full, and the link came up at **10** — the signature of a cable with two good pairs or a failing port (`driver r8169`, RTL8168g) |
| `ip route get 1.1.1.1` | via `enp4s0` — every byte to Cloudflare and the phones leaves through the 10 Mb/s link |
| `wlp5s0` (5 GHz, signal −36 dBm) | rx 390 / tx 433 Mbit/s, **idle** (1 KiB sent during the upload below) |
| POST 4 MiB to `speed.cloudflare.com/__up` ×2 | 3.95 s, 4.00 s → **8.4–8.5 Mbps** |
| POST 8 MiB ×2 | 8.62 s, 9.92 s → 6.8–7.8 Mbps |
| one SSH round trip on an established `/v1/ssh/ws` socket (version string → KEXINIT; the way the phones reach the sshd, DEPLOY.md): home → Cloudflare edge → cloudflared → gate → back, 8 samples | **122–158 ms, median 140 ms** (the WSS handshake itself: 330–430 ms) |

So the phone's terminal gets about **1 MiB/s** from this house, whichever path it uses:

| Payload | On the wire at 1 MiB/s |
|---|---|
| 92 KB (80×24 full repaint) | 0.09 s |
| 1.44 MB (300×100 full repaint) | 1.4 s |
| a 1 MB screenshot as Kitty PNG (1.33 MB of base64) | 1.3 s |
| a 10 MiB image (13.3 MB of base64) | 13 s |

And the phone's round trip to the gate is its own hop to the Cloudflare edge (15–50 ms on 4G or Wi-Fi) plus the 140 ms
measured above: **about 155–190 ms** — the 200 ms column of §2. At that round trip today's window allows **0.33 MiB/s**
(64 KiB per 190 ms) and the link allows 1 MiB/s: **the window is the tighter of the two, by three times**, and it is
one constant (ticket 10). With the window at 256 KiB the two are equal (1.4 against 1.0 MiB/s) and the link decides:
a cable or a port — and until it is 100 Mb/s or better, the Wi-Fi (433 Mbit/s, idle) would do as the default route.

## 5. The byte-transparent path's budgets — not binding

The Core and `herdr --remote` rows of §1 put their bytes through `plugin/server/ssh.mjs` → the agent socket → the gate's
SSH channel → the phone. On 0.21.0 each hop's ceiling, from the code and `01-measurements.md`:

| Hop | Ceiling | A 10 MiB image (13.3 MB) against it |
|---|---|---|
| publisher → gate, messages (`SSH_STREAM_LIMITS` × 0.9) | 540/s, 1,080 in a burst | 213 messages of 64 KiB — inside one burst |
| publisher → gate, bytes | 14.4 MiB/s, 57.6 MiB in a burst | 17.7 MB charged (a binary frame is charged as the base64 it would replace) — a third of the burst |
| one `ssh.data` | 192 KiB binary / 400,000 chars of base64 | 64 KiB pieces (`FLUSH_BYTES`), ≤ 20 ms apart (`FLUSH_MS`) |
| gate frame | 256 KiB (`MAX_FRAME_BYTES`) | under it |
| gate → phone | the phone's SSH window; the gate pauses the channel at 1 MiB held (`SEND_PAUSE_BYTES`), closes at 30 s without progress (`STALL_MS`) | backpressure end to end; nothing lost, nothing cut |
| compression | **none anywhere**: ssh2's default at the gate is `compress: 'none'` (`src/cloud/sshd.ts:269`); cloudflared compresses no stream; the framed Core protocol is opaque to herdgate | ANSI and text travel 5–20× larger than they need to |

Nothing in this table stops an image or a repaint. The link (§4) and — on the adapter only — the window (§2) do.

## 6. Verdict, and the order of work

1. **Ticket 10 — the adapter offers the core's window** (64 → 256 KiB). One constant, and the tighter of today's
   two limits: at the phone's ~180 ms a 300×100 repaint takes 4.5 s through the adapter and would take 1.07 s —
   the link's 1.4 s then decides. 4.2× on that repaint, for parity with what a phone already receives from a real core.
2. **The link.** 10 Mb/s negotiated on a cable that should give 100 or 1000: the next limit, and the only one that is
   not code. Owner's hand: the cable, the router port, or the default route to the Wi-Fi.
3. **The round trip.** 140 ms of it is the Cloudflare Tunnel (home → edge → home). The tokenless TCP edge the README
   describes for Herdr Mobile on cellular would take the phone → VPS → gate instead: tens of milliseconds, not 140,
   and the same 256 KiB window worth several MiB/s. Not deployed here today (no bridge connects to this gate); an
   evaluation of its own, not a ticket here.
4. **Ticket 11 — the gate offers SSH compression to a device that asks** (`zlib@openssh.com`, `zlib`, `none`). Today
   even an OpenSSH client's `-C` has nothing to negotiate. Whether Herdr Mobile asks is not known (needs-info); an
   OpenSSH client with `Compression yes` for the gate host would compress ANSI 5–20× on the same 10 Mb/s link.
5. **Ticket 12 — images, the truth where users look.** The TUI adapter cannot show them; the Core path and
   `herdr --remote` can. README says so, with the measurement and Herdr's sentence. And an ask upstream: image
   placements on `terminal session control` — that is the one change that would put images on the adapter's wire.
6. **Not worth doing:** bigger pieces (no gain measured); a window larger than core's as a default (1 MiB is 3.8×
   better again at 180 ms — 2.6 s against 9.8 s on the worst frame — but asks the phone for more than a real core
   ever did: an experiment for a day the owner can watch the phone).

## 7. What was estimated, and what was not measured

- **The phones' RTT.** The tunnel's 140 ms is measured from this house; the phone's own hop to the Cloudflare edge is
  not (15–50 ms assumed). The table in §2 gives 40, 100 and 200; 200 is the honest column today.
- **How Herdr Mobile credits.** The bench credits on arrival, as Herdview's "auto" does. If the phone credits only
   after rendering, the adapter's stream is slower than §2 by the render time per piece — for core as well.
- **The real core's own first window.** Herdview's comment is the source for 256 KiB; the core was not probed here.
- **What Herdr Mobile negotiates** for SSH compression. Unknown (ticket 11).
- **Herdview's terminal.** From its `package.json` (xterm.js 6.0.0, three addons, no image protocol); not tried.
- **The image probe's size.** 2.4 MB (and 0.3 MB once). Herdr's own ceiling ("image data too large max_size=") was
  not sought; the question was whether any image crosses the controller's wire, and none did.

## 8. Measured 2026-12-21 — the order of work, done as far as code goes

The owner's "làm luôn 1 2 3 4 5". What each step found:

1. **The window (ticket 10) — done.** `windowBytes` 64 → 256 KiB; the clock-free test shows eight pieces before
   any credit where two went before. The phone's own repaint time is measured when a release with it is deployed.
2. **The link (§4) — the owner's hand, and nothing here can apply it.** Read-only diagnosis: the default route
   prefers the wired NIC (`enp4s0`, metric 100) over the Wi-Fi (`wlp5s0`, metric 600); both reach 1.1.1.1 with 0 %
   loss; two 4 MiB uploads bound to each interface — **Wi-Fi 39 and 70 Mbps, wired 7.9 and 8.7 Mbps**. NetworkManager
   has `802-3-ethernet.auto-negotiate: no` on "Wired connection 1" (driver r8169). Every change needs polkit auth
   (`nmcli general permissions`: `network-control`, `reload`, `settings.modify.system` = `auth`) and there is no
   passwordless sudo — so from a pane, nothing. For the owner, in order of likelihood:

   ```sh
   # 1. the cable or the router port: 10 Mb/s on a NIC that advertises 10/100/1000, with a partner that offers
   #    up to 100baseT/Full, is a link that fell back — two good pairs out of four. Swap the cable first.
   # 2. let the NIC negotiate again, if NetworkManager pinned it:
   nmcli connection modify "Wired connection 1" 802-3-ethernet.auto-negotiate yes
   nmcli connection up "Wired connection 1"
   ethtool enp4s0 | grep -E "Speed|Auto-negotiation"      # want 100Mb/s or 1000Mb/s, Auto-negotiation: on
   # 3. until then, prefer the Wi-Fi for the default route:
   nmcli connection modify "Wired connection 1" ipv4.route-metric 600
   nmcli connection modify "<the Wi-Fi connection>" ipv4.route-metric 100
   nmcli connection up "Wired connection 1"
   ```

   The tunnel's own round trip (140 ms, §4) stays whatever the link does.
3. **Compression (ticket 11) — the gate needed no change; it offered zlib all along.** The 2026-12-20 text was
   wrong (corrected in the ticket). A client listing only `zlib@openssh.com` negotiates it against the unmodified
   gate; 16 MiB of repaint cross at **0.46 %** of their bytes for **no measurable CPU**; data that merely halves
   costs about 43 ms of CPU per MiB, both ends together. The gate now writes one journal line when a device
   negotiated something other than `none` — the owner's phone answers "does Herdr Mobile ask?" on its next
   connection after deploy (`journalctl --user -u herdgate.service | grep "ssh: compression"`). Until then the
   phone's SSH client's list is Herdr's to change, not herdgate's.
4. **Images (ticket 12) — README says so** (the ways-in table, the SSH leg's **Images** bullet, the `--mobile-act`
   paragraph). The upstream ask is the owner's to send.
5. **The cost of the morning, recorded** in the spec README's release record: the first run of the compression
   test compared two unequal 4 MiB buffers with `deepEqual`, Node's diff took 8.2 GiB, the kernel's OOM killer took
   the test, and `gotty-tmux.service`'s `OOMPolicy=stop` took the owner's Herdr with it (07:01–07:13). Rules since:
   big buffers compare by length and `equals`; on this machine a test that moves megabytes runs under
   `systemd-run --user --scope -p MemoryMax=…`. The unit's policy and the missing swap are the owner's to change.

**Upstream ask, in the owner's name (draft):** *"Herdr 0.9.5: `terminal session control` carries text only — a Kitty
image placed in a pane is blank rows on the controller's wire, and the Socket API page says there is no replacement
socket image API. Would you consider image placements on the controller stream (the same APC/Kitty escapes the pane
received, or an equivalent), so a remote controller built on it — Herdr Mobile through herdgate's TUI adapter — can
show what the pane shows?"* The measurement to quote is §3.
