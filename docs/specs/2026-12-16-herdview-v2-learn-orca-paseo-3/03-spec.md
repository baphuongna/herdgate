# 03 — Spec: the contracts the tickets share

Measured at `975a9ce9`. Paths relative to `herdview_v2/` unless they start with `plugin/`. Every new RPC is
served by the v2 server the way `usage.quota` is (the adapter, beside the bridge; `adapter/quota.ts`), reached
over the bridge WebSocket, refused for a remote host in words until it runs on that machine (Q4).

## 1. RPC names

| Method | Params | Reply | Ticket |
|---|---|---|---|
| `push.keys` | `{}` | `{ publicKey }` — the machine's VAPID public key, 65 bytes uncompressed, base64url; generated on first call and kept | 02 |
| `push.subscribe` | `{ endpoint, keys: { p256dh, auth }, device, lang, prefs: NotifyPrefs }` | `{ ok: true, id }` | 02 |
| `push.unsubscribe` | `{ endpoint }` | `{ ok: true }` | 02 |
| `push.test` | `{ id? }` | `{ ok: true, sent, failed: [{ id, status }] }` — one test push to every subscription, or to one | 02 |
| `presence.heartbeat` | `{ lastActivityAt, appVisible, focus: { hostId, paneKey } \| null }` | `{ ok: true }` — bound to the calling WebSocket; dropped when it closes | 03 |
| `ports.list` | `{}` | `PortsResult` (§4) | 04 |
| `transcript.search` | `{ q, limit? }` | `{ hits: SearchHit[], files, ms, truncated, roots: string[] }` | 05 |

Server → browser, over the same socket: `attention.notify { hostId, paneKey, reason, at, entry, title, body,
shouldNotify }` (ticket 03). `shouldNotify` is the plan's in-app verdict for **this** client; every client gets
the event (the badge updates everywhere), one shows it.

Law 8 holds: every reply ≤ 200 KiB of JSON; a longer list is cut and says `truncated`.

## 2. The service worker (`public/sw.js`, 264 lines today, fetch + install only)

- `push`: parse `event.data.json()` → `{ title, body, tag, data }`; `event.waitUntil(registration.showNotification(title, { body, tag, icon: icon-192, data, renotify: true }))`. A payload that does not parse shows one line: "Open herdview" with no body (never an exception).
- `notificationclick`: close the notification; `clients.matchAll({ type: "window", includeUncontrolled: true })` → a client on the origin gets `client.focus()` + `client.postMessage({ type: "herdview:notification-open", data })`; none → `clients.openWindow("/" + deepLink)`.
- `message` of type `herdview:show` with the same shape → the same `showNotification`: this is how the **page** posts in-app OS notifications from now on (`useNotifier.ts:94` keeps `new Notification` where it works and falls back to the worker where it does not — Android Chrome, `:101-103`).
- `message` of type `herdview:test-push` → shows a fixed test notification; the Firefox suite observes it through `registration.getNotifications()`.

## 3. Web Push — the sender (`server/push-send.mjs`, Node `crypto` only, no dependency)

- **Keys**: `server/push-store.ts` keeps `{ publicKey, privateKey, createdAt }` at
  `${XDG_STATE_HOME:-~/.local/state}/herdview/push/vapid.json` (0600; `server/device-store.ts:47` names the same
  root), generated with `generateKeyPairSync("ec", "prime256v1")`; the public key exported raw (65 bytes).
- **Message encryption** (RFC 8291, `aes128gcm` content coding RFC 8188): `ecdh.computeSecret(ua_public)` on a
  fresh P-256 pair (`as`); `PRK = HKDF-SHA256(salt = 0¹⁶… 32 zero bytes, ikm = auth, info = "WebPush: info" ‖
  ua_public ‖ as_public)`; `CEK ‖ NONCE = HKDF-SHA256(salt = 32 zero bytes, ikm = PRK, info = "Content-Encoding:
  aes128gcm" ‖ 0x00)`; record = `plaintext ‖ 0x02 ‖ padding`, `rs = 4096`; header = `salt(16) ‖ rs(4) ‖
  idlen(1)=65 ‖ keyid(65)`; `aes-128-gcm` with the header as AAD; body = header ‖ ciphertext ‖ tag(16).
- **VAPID** (RFC 8292): JWT ES256 `{ aud: origin(endpoint), exp: now + 12 h, sub }`, `sub` = `HERDVIEW_PUSH_SUBJECT`
  or `mailto:herdview@<hostname>`; header `Authorization: vapid t=<jwt>, k=<as_public base64url>`.
- **Request**: `POST endpoint`, `TTL`: 3600 for `waiting`, 86400 for `finished`; `Urgency: high` for `waiting`,
  `normal` otherwise; `Topic: <hostId>|<paneKey>|<reason>` (≤ 32 chars after hashing — a topic replaces the
  previous notification of the same pane and reason, RFC 8030 §5.4; N5 on the device side).
- **Answers**: 201 → sent; 404/410 → the subscription is gone, delete it; 429 → `Retry-After`, back off like
  the quota read (`plugin/server/quota-backoff.mjs`); anything else → `failed` with the status, in words.
- **Tests**: encrypt with the module, **decrypt with Node's WebCrypto** in the test (`subtle.importKey` raw,
  `deriveKey` ECDH, `importKey` HKDF, `decrypt` AES-GCM) — the same maths through an independent implementation;
  the JWT's claims and the headers asserted; a fake endpoint server for the answers.

## 4. Ports — the model (`adapter/ports.ts`)

```ts
type PortKind = "workspace" | "container" | "external";
type Confidence = "cwd" | "command" | "none";
type Port = {
  port: number; bindHost: string; connectHost: string; protocol: "http" | "https" | "unknown";
  pid?: number; processName?: string; kind: PortKind;
  owner?: { hostId: string; paneKey: string; title: string; confidence: Confidence };
  advertisedUrl?: string;
};
type PortsResult = { platform: string; scannedAt: number; ports: Port[]; unavailableReason?: string };
```

- Listeners: `/proc/net/tcp` and `/proc/net/tcp6` (st = `0A`), local address `HEX:HEX` decoded; when `ss -ltnpH`
  reads, its `users:(("name",pid=N,fd=M))` fills `pid`/`processName`. No `/proc` → `unavailableReason`.
- `connectHost`: `0.0.0.0` and `::` → `localhost`; `127.0.0.1`/`::1` stay.
- Attribution: a pane whose `cwd` (from herdr-core — the ticket measures which method carries it,
  `adapter/hc/hc-api.generated.ts:74, 123, 167, 241`) is the process's cwd (`/proc/<pid>/cwd`) → `cwd`; else a
  process name that matches the pane's program → `command`; else none. The kind: `container` when the pid lives
  in a container's cgroup, `external` when the bind is not loopback and nothing owns it.
- `advertisedUrl`: the latest URL a pane printed with this port (the transcript tail and the terminal snapshot
  are searched on demand, 1 s settle as Orca) — optional, measured in the ticket; without it the row still
  opens `http://connectHost:port`.
- Page probe on demand (`ports.probe { host, port, protocol }`): loopback only, `GET /` with a 3 s timeout,
  `<title>` and favicon link, or `not-page`. Never from a remote machine.

## 5. Search — the core (`adapter/transcript-search.ts`)

- Roots: the transcript adapter's (`adapter/transcript.ts:37-38`): `~/.pi/agent/sessions`, `~/.claude/projects`,
  `~/.codex/sessions`, `~/.config/opencode`; files modified in the last 90 days first.
- Query: a case-folded (NFKC + lowercase) **substring** of ≥ 2 characters; `limit` ≤ 200; the walk stops at
  2 s and says `truncated: true` with the files it did not open.
- A hit: `{ file, agent, pane: { hostId, paneKey, title } | null, line, snippet, at }` — `line` is the JSONL
  line number, `snippet` the matched text ± 80 characters with the match kept whole, `at` the entry's timestamp
  when the format has one; `pane` comes from `sessionFilesOf` (`adapter/transcript.ts:59`).
- Only the local host. No snippet ever leaves the machine through the gate (the receipt search's rule,
  `plugin/server/pi-receipt-search.mjs:1-6`); the Search page runs on the machine it searches.

## 6. The plan (`server/attention-plan.ts`, pure) and the watcher (`server/attention-watch.ts`)

```ts
type Presence = { lastActivityAt: number | null; appVisible: boolean; focus: { hostId: string; paneKey: string } | null };
type Plan = { inApp: string | null /* client id */; push: boolean; suppressedByFocus: boolean };
function plan(clients: Record<string, Presence>, target: { hostId; paneKey }, now: number, pushEligible: boolean): Plan
```

- Present: `now − min(lastActivityAt, now) ≤ 180_000` (`agent-attention-policy.ts:3, 54-57`).
- Focused + visible → `{ null, false, true }`; else the most recently present client → `{ id, false, false }`;
  nobody → `{ null, pushEligible, false }` (`:63-81`).
- The watcher: registers on the `HcBackend` at boot (`server/main.ts:37-47`) and never unregisters, so the
  events stream stays open (`adapter/hc-backend.ts:181`); edges from `pane.agent_status_changed` —
  `blocked` → `waiting`; `working → idle | done` → `finished`; `pane.exited` of a pane that was `working` →
  `finished` with the words "ended" (the Alerts row already knows `ended`, `src/lib/client/alerts.ts:18`).
- Once per unread: `Map<hostId|paneKey|reason, at>`; cleared when the client reports the pane **seen** (ticket 07's
  `viewed`, `src/lib/client/attention-store.ts:121`) — the heartbeat carries `seen: { hostId, paneKey }[]`.
- The preview: the last `assistant` entry of the pane's transcript (the adapter's own reader, ≤ 64 KiB tail),
  markdown stripped by the rules of `agent-attention-notification.ts:53-86`, folded, cut at 220.
- Delivery: `push` → `push-send` to every subscription whose `prefs` allow the reason and are outside quiet
  hours; `inApp` → `attention.notify` with `shouldNotify: true` to that client id, `false` to the others.
- A pane that is muted (ticket 07's mute, per machine or space) asks nothing.

## 7. Deep link

`#host=<fingerprint>&pane=<key>&entry=<id>` — `src/lib/client/back-layers.ts:8` already parses the first two;
`entry` is new: after the pane opens, the chat view loads earlier pages until the entry is on screen and
scrolls to it (ticket 01's jump). The worker's `notificationclick` and the page's in-app click use the same
link. A cold launch reads it after the session is up (`use-session-guard`), never before.

## 8. Prefs, i18n, testids

- Prefs (`src/lib/client/settings-data.ts:30-38`, keys `s9.notify.*`): `s9.notify.push` (default `true` once
  subscribed), `s9.notify.finished` (default `false`). The subscription record carries the device's prefs.
- i18n: `notify.push.*` (state words: not-asked / granted / denied / unsupported; "Send a test push", "Sent to
  2 devices", "No device subscribed yet"), `notify.finished`, `notify.test.*`; `chat.copy` / `chat.copied`;
  `ports.*` (section, columns, "Probe", "Copy URL", "Open", "No listener", "Not readable: …"); `search.*`
  (placeholder, "Searching…", "{n} matches in {files} files", "No matches yet — still searching", "No matches",
  "Stopped at 2 s — {n} files not opened"). EN + VI in the same commit (K7).
- Testids (`scripts/testids.ts`, once each): `settings.notify.pushState`, `settings.notify.testPush`,
  `settings.notify.pushToggle`, `settings.notify.finishedToggle`, `chat.copyBlock`, `chat.fileLink`,
  `machine.ports`, `machine.portsRow`, `machine.portsCopy`, `machine.portsOpen`, `machine.portsProbe`,
  `search.input`, `search.status`, `search.row`, `search.hit`.

## 9. Test plan

| Ticket | node:test | Firefox suite | Live at accept |
|---|---|---|---|
| 01 | `markdown-prose.test.ts` (blocks from the model, stabilize cases), `file-links.test.ts` (the three forms, bad paths, `..`) | `chat-prose-firefox.mjs` — a fixture transcript with a table, a quote, a fence, `src/x.ts:12`; copy button copies; the link opens the Files tool at line 12 | the owner reads one real transcript |
| 02 | `push-send.test.ts` (RFC 8291 round trip through WebCrypto, the JWT, the answers), `push-store.test.ts` | `push-firefox.mjs` — `herdview:test-push` shows a notification (`getNotifications()`); `notificationclick` focuses the open client | a test push to the owner's desktop Firefox and Android phone |
| 03 | `attention-plan.test.ts` (four cases, future `lastActivityAt`, once-per-unread, mute), `presence-tracker.test.ts` (15 s / 5 s throttle), `notify-preview.test.ts` (220, markdown stripped), edge mapping | `push-firefox.mjs` (cont.) — a fake status edge → `attention.notify` with `shouldNotify` for the focused client false, for the other true | one real edge (a pane that starts waiting) while the owner's phone has no tab open |
| 04 | `ports.test.ts` (`/proc/net/tcp` fixture, `ss` fixture, connectHost, attribution confidence) | `ports-firefox.mjs` — a fixture list on the machine page; copy; open in a new tab; probe title | `ports.list` on this machine beside `ss -ltnH` |
| 05 | `transcript-search.test.ts` (fixtures of the three formats, caps, folding), `search-session.test.ts` (pending/landed, stillMatches, errors) | `search-firefox.mjs` — fixture roots; a hit opens the pane and jumps | one real query over this machine's sessions |

Budgets: the page frame's bands (ticket 08) for Search; the machine page's section rhythm for Ports; the
kit-usage ceilings (`scripts/kit-usage.mjs`) unchanged or lower.

## 10. Not built here

A kill from the port list (O14); an index for search (N9); remote machines for push, ports and search (served
by their own herdgate, Q4); native push; plugin notifications; "What's new" (no changelog to read).
