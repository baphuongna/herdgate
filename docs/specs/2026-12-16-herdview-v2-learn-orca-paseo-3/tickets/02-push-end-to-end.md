# 02 — Web Push end to end: the service worker, keys, the sender, a test button

**Status:** ready-for-human — built on `herdview-v2-learn-3` (`a48c790f`…`662ce4b8`, round 1 of the plan), awaiting deploy checkpoint 1 (a real test push on the owner's desktop Firefox and Android phone). **Wave:** 2. **Blocked by:** –. **Blocks:** 03.

Spec: [03-spec §1–§3, §7–§9](../03-spec.md). Decisions: N2 (Web Push, Node `crypto` only), N6 (a test button),
O10.

## Today, measured at `975a9ce9`

- `herdview_v2/public/sw.js` (264 lines): an `install` handler (`:128`) and a fetch handler for the shell and
  App Router navigations; no `push`, no `notificationclick`, no `message` (`grep -nE
  'addEventListener\("(push|notificationclick|message)"' public/sw.js` → 0).
- `herdview_v2/src/ui/useNotifier.ts:94` posts from the page with `new Notification`; `:101-103` — "Android
  Chrome only posts from a service worker; the in-app chips still carry the event".
- No VAPID, no subscription store, no `web-push` anywhere (`grep -rniE 'vapid|pushManager|applicationServerKey'
  plugin herdview_v2/src herdview_v2/server herdview_v2/public src` → 0). The repo carries no runtime
  dependency beyond Next/React (`herdview_v2/package.json`).
- The state root the server already uses: `server/device-store.ts:47` (`XDG_STATE_HOME` or `~/.local/state`).
- Settings › Notifications edits `s9.notify.*` (`src/lib/client/settings-data.ts:30-38`); no permission row,
  no test.

## Target

1. `public/sw.js`: the four handlers of [03-spec §2](../03-spec.md#2-the-service-worker-publicswjs-264-lines-today-fetch--install-only)
   — `push`, `notificationclick`, `message` (`herdview:show`, `herdview:test-push`). A push payload is
   `{ title, body, tag, data }`; `data` carries the deep link's three parts. The worker never throws out of a
   handler (the file's own law, `:24-26`).
2. `server/push-store.ts`: VAPID keys (`vapid.json`, 0600, generated once) and subscriptions
   (`subscriptions.json`, 0600: `{ id, endpoint, keys, device, lang, prefs, createdAt, lastSuccessAt,
   lastStatus }`), written atomically (write + rename) — the pattern `plugin/server/quota-backoff.mjs` uses.
3. `server/push-send.mjs`: `encrypt(payload, { p256dh, auth })` → RFC 8291 / RFC 8188 bytes; `vapidJwt(origin)`;
   `send(subscription, payload, { ttl, urgency, topic })` → `201 | gone | retryAfter(ms) | failed(status)`.
   Pure of state; the fetch is injected for tests.
4. `adapter/push.ts`: the four RPCs — `push.keys`, `push.subscribe`, `push.unsubscribe`, `push.test`. A
   subscribe replaces the record with the same endpoint; a subscribe from a remote host is refused in words
   (Q4). Registered beside `usage.quota` (`adapter/tui-backend.ts`, the `QUOTA_METHOD` line) and in
   `TUI_READ_METHODS` where the frame budget counts reads.
5. `src/lib/client/push-subscription.ts` (new): asks `Notification.requestPermission()` **only** on the user's
   click (the Settings row's button), reads `push.keys`, `pushManager.subscribe({ userVisibleOnly: true,
   applicationServerKey })`, sends `push.subscribe` with the device's `prefs`; re-subscribes when the keys
   change (a new machine) and on `pushsubscriptionchange` (the worker messages the page).
6. Settings › Notifications: a **Push** row with the permission state in words (`notify.push.*`), a button
   "Turn on push" / "Send a test push" / "Turn off", and the result line ("Sent to 2 devices" / "No device
   subscribed yet" / "Refused: 410 — the device forgot us; turn push on again").
7. `useNotifier.ts`: `postOs` tries the page's `Notification`, and when it throws or the platform is known to
   refuse, messages the worker (`herdview:show`) — the Android Chrome case gets its notification.

## Words (EN + VI, `notify.push.*`)

"Push" / "Đẩy thông báo"; "Not asked yet" / "Chưa hỏi"; "Allowed" / "Đã cho phép"; "Blocked — allow
notifications for this site in the browser's settings" / "Bị chặn — hãy cho phép thông báo cho trang này trong
cài đặt của trình duyệt"; "This browser cannot receive push" / "Trình duyệt này không nhận được thông báo
đẩy"; "Turn on push" / "Bật đẩy thông báo"; "Send a test push" / "Gửi thông báo thử"; "Sent to {n} devices" /
"Đã gửi tới {n} thiết bị"; "No device subscribed yet" / "Chưa có thiết비 nào đăng ký"; test push title "herdview
test" / "Thử herdview", body "If you read this on the lock screen, push works." / "Nếu bạn đọc dòng này trên
màn hình khoá, đẩy thông báo đã chạy."

## Tests

- `test/push-send.test.ts`: encrypt → **decrypt with WebCrypto** (the independent implementation) for three
  keys; a payload of 3 900 bytes fits one record, 4 100 splits on `rs`; the JWT decodes to `{ aud, exp, sub }`
  with the right key; `send` answers 201/410/429/500 as specified.
- `test/push-store.test.ts`: keys generated once, file mode 0600, a subscribe replaces by endpoint, unsubscribe
  by endpoint.
- `test/push-adapter.test.ts`: the four RPCs; a remote host refused in words; `push.test` with one failing
  subscription reports it.
- `test/ui/push-firefox.mjs`: `herdview:test-push` → `registration.getNotifications()` has one with the tag;
  `notificationclick` (dispatched through the worker's `message` path in the harness) focuses the open client
  and posts `herdview:notification-open`; the Settings row says "Allowed" after a granted permission (the
  harness profile grants it) and "Sent to 1 devices" after `push.test`.

## Acceptance

The suite passes; `sw` suite unchanged (the fetch handler is the same code); the CSP report unchanged (the
worker's code adds no inline script); **a real test push reaches the owner's desktop Firefox and Android
phone** (O10) — the owner's word that both showed it, with the time.

## Not in this ticket

The plan (ticket 03): this ticket pushes only on request (`push.test`). The in-app `attention.notify` event
is ticket 03's.

## Built, measured (2026-12-16, round 1 — the parent, no worker)

Where the build differs from the target above, the reason is one sentence each:

- Files: the store and the sender are `adapter/push-store.ts` and `adapter/push-send.ts` (TypeScript, beside
  `adapter/quota.ts` — the adapter layer the v2 server already answers `usage.quota` from), not `server/*.mjs`.
  The page side is `src/lib/client/push-client.ts` (pure; node:test) + `src/ui/usePush.ts` (the hook), not one
  `push-subscription.ts`. The contract — `PushMethod`, `PushKeys`, `PushPrefs`, `PushSubscriptionRecord`,
  `PushPayload`, the parsers — is `src/lib/protocol/push.ts`.
- The payload on the wire is `PushPayload` `{ v: 1, title, body, url, host, pane, reason }` (the worker folds by
  `host:pane` and opens `url`, a same-origin D12 link); not `{ title, body, tag, data }`.
- The worker (`public/sw.js`, +65 lines) has `push`, `notificationclick` and `pushsubscriptionchange`; the
  `message` handler stays (`hv-skip-waiting`) and the worker → page message is `hv-push-open` (a click) and
  `hv-push-resubscribe`. **Target 1's `herdview:show` and target 7 (the page's `Notification` falling back to the
  worker on Android Chrome) are not built** — proposed for round 2 beside N1 (it changes `useNotifier.ts`, which
  has its own tests).
- Words live under `set4.push.*` (the Settings family the search registry and the i18n-leak scanner know), not
  `notify.push.*`; the test push's toast is "Sent {sent}, failed {failed}".
- The Settings group is "Push when closed": the switch, the opt-in "Also push when an agent finishes" (N2), the
  state badge (Off / Allow notifications first / Blocked / Registered · {device} / Not registered yet), the
  permission button only while unasked, and "Send a test push" (disabled until registered). Rows are in the
  search registry (`alerts.push`, `alerts.pushFinished`).
- Not built, by decision: a subscribe from a remote host refused in words (Q4 — after measurement, as the plan
  says); re-subscribe on a changed VAPID key (the server forgets a 410'd endpoint, the page re-registers on its
  next sync: host, switch or prefs change, boot).
- **Without the browser's permission the page asks the server nothing** (measured in Firefox: 0 `push.*` RPCs
  until the switch and the permission are both there).

Gates [Đ] at `662ce4b8`: `typecheck` 0; `typecheck:test` 75 (baseline); v2 `npm test` 1695 tests / 1694 pass /
0 fail / 1 skip (22 new: `push-send` 5 — the message decrypts with WebCrypto, the VAPID token verifies with
the public key, `send` maps 201/404/410/429/500; `push-adapter` 5; `push-client` 9; `sw-push` 3);
`node test/ui/push-firefox.mjs` **ok** at 1440 and 390 against build `beda57cb0e5c` (shots in
`~/.cache/hv-learn/shots/learn3-02/`); provenance law 0 shared 8-word runs across the 11 new/changed files.
Two bugs found by the Firefox suite and fixed before the commit: the in-flight slot of a sync (a flag now), and
the RPC before the permission.

**Not verified:** a real delivery (needs the public origin, a real browser profile and a phone — checkpoint 1);
`verify --only push` through the runner (run after the commit; see the plan's round-1 note).

### Target 7 built (2026-12-17, round 2 — the parent): the Android page-Notification fallback

Commit `a9287824`: `src/lib/client/worker-note.ts` (pure: `noteTarget`, `workerNote` → the options the worker
shows — the push's own icon, tag and `data`, so a click takes the push's door; `showFromWorker`, false when no
worker is registered — Firefox desktop); `src/ui/useNotifier.ts`'s `postOs` catch asks the worker with the same
note. `renotify` is in the spec, not yet in TypeScript's DOM library (`WorkerNoteOptions`). Tests:
`test/worker-note.test.ts` 3 (+2 for ticket 03's entry and the fingerprint rule). Round 3 changed the link the
note builds: a host that is not a fingerprint (the local host's browser id is `"local"`) is left out — the
parser refused it, so a cold open of that note went to `/` [Đ, fixed in `314c56d9`].

**Not verified (target 7):** on an Android device (checkpoint 1).

### Round 4 regression: an On tap during an Off read

Two nine-suite runs timed out at the permission label, though `push` passed by itself. The regression test now
holds `getSubscription()` during an Off sync, switches On, checks the saved preference, then releases the read
(`test/ui/push-firefox.mjs:63–80`). Before `69d72f0c` the label timed out even in isolation. `src/ui/usePush.ts:83–122`
now remembers pending changes, ignores stale status and runs again with current preferences after the read.
All nine selected suites passed together after the fix. This exercises the permission UI, not delivery to a phone.
