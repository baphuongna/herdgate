# 03 — The plan: presence heartbeats, edges from Herdr events, the preview, once per unread

**Status:** ready-for-human — built on `herdview-v2-learn-3` (`314c56d9`, round 3 of the plan); not deployed; the one real edge the acceptance asks for is checkpoint 1. **Wave:** 2. **Blocked by:** 02 (the sender). **Blocks:** –.

Spec: [03-spec §1, §6, §7–§9](../03-spec.md). Decisions: N1 (a plan, not an edge), N3 (the server is the
observer), N4 (what a notification says), N5 (once per unread), O11 (finished off).

## Today, measured at `975a9ce9`

- `herdview_v2/src/lib/client/notifier.ts:4-12`: the watch runs in the page over snapshots the page receives;
  with no page, no watch. `watchStep` `:60-80` emits `waiting` on every becoming-blocked edge; `deliverable`
  `:83-87` filters by the device's knobs and quiet hours.
- `herdview_v2/src/ui/useNotifier.ts:88-90`: the body is a template; `:94-99` the page posts and opens the pane
  on click.
- `herdview_v2/src/lib/client/attention.ts:9, 34-38`: the reasons `waiting | finished | bell`, `finished` from
  the edge `isFinishEdge` (`:20`); `attention-store.ts:121` `viewed(...)` clears a reason when the pane is seen;
  `:65` `isMuted`.
- `herdview_v2/adapter/hc-backend.ts:2-3` — one shared `events.subscribe`; `:130-144` ensured and reopened;
  `:181` only while listeners exist. `adapter/tui-backend.ts:53-60` — the events taken, among them
  `pane.agent_status_changed` (`:60`) and `pane.exited` (`:58`).
- `herdview_v2/server/main.ts:37-47` — the bridge is created and listened here: the resident process.
- `herdview_v2/src/lib/client/back-layers.ts:8` — deep links `#pane=`, `#host=&pane=`.

## Target

1. `server/attention-plan.ts` (pure): `plan(clients, target, now, pushEligible)` — the four cases with the
   3-minute presence and the future-activity clamp (`01-learn §1`); `oncePerUnread(journal, key, at)`; the
   edge table `edgeOf(event, prevStatus) → { reason: "waiting" | "finished" | null, words? }`.
2. `adapter/presence.ts`: `presence.heartbeat` bound to the WebSocket; the server keeps
   `{ lastActivityAt, appVisible, focus, seen[] }` per connection and forgets it on close. Heartbeat cadence
   on the client: every 15 s, immediately on activity (throttled to 5 s) and on `visibilitychange`
   (`paseo/packages/app/src/hooks/client-activity-tracker.ts:1-11, 45-65`) — `src/lib/client/presence-tracker.ts`
   (pure) + `usePresence.ts`.
3. `server/attention-watch.ts`: subscribes to the `HcBackend` at boot and never unsubscribes (the stream stays
   open, N3); keeps `prevStatus` per pane; on an edge asks `plan`; builds the payload (title by reason, body =
   the 220-character preview of the last assistant entry read through the transcript adapter, `data` = the
   deep link's three parts); `push` → `push-send` to the subscriptions whose `prefs` allow the reason and are
   outside quiet hours (`isQuietNow`, one function on both sides); `inApp` → `attention.notify` with
   `shouldNotify` for that client id only; `oncePerUnread` keys on `hostId|paneKey|reason` and clears when a
   heartbeat's `seen[]` names the pane or `viewed` ran on any client.
4. The client: `useNotifier` keeps its in-app path for **its own** snapshots (a pane seen waiting by this page
   still chips and chimes as today) but the OS notification now comes from `attention.notify` with
   `shouldNotify: true` — shown through the worker (`herdview:show`, ticket 02). The focus state the heartbeat
   reports = the selected pane on screen (`ShellFrame`), `appVisible` = `document.visibilityState`.
5. Knobs: `s9.notify.finished` (default off, O11) in Settings › Notifications; the subscription carries it.
   A muted pane or machine (ticket 07) asks nothing — the watcher reads the mute the clients report in the
   heartbeat (`muted: { hostId, paneKey }[]`), since the mute lives on the device today.
6. Deep link `&entry=<id>`: `back-layers.ts` reads it; the boot waits for the session, opens the pane and calls
   `revealEntry` (ticket 01).

## Words (EN + VI)

Titles: "Waiting for you" / "Cần bạn" (waiting); "Finished" / "Đã xong" (finished); "Ended" / "Đã kết thúc" (a
working pane that exited). Fallback bodies: "Open the pane to answer." / "Mở pane để trả lời."; "Finished
working." / "Đã làm xong."; "The pane closed while working." / "Pane đã đóng khi đang chạy." On the body, the
pane's name and the machine when the fleet has more than one: "«title» · «machine»".

## Tests

- `test/attention-plan.test.ts`: present ≤ 3 min; a future `lastActivityAt` clamped; focused + visible
  suppresses; the most recently present wins; nobody → push when eligible; once-per-unread clears on `seen`.
- `test/attention-edges.test.ts`: `blocked` → waiting; `working → idle` / `→ done` → finished; `idle → working`
  → nothing; `pane.exited` while working → finished (ended); a muted pane → nothing; quiet hours → no push.
- `test/notify-preview.test.ts`: markdown stripped (fence, heading, list, quote, bold, link), whitespace folded,
  220 + "..."; an empty message → the fallback body.
- `test/presence-tracker.test.ts`: 15 s cadence, 5 s throttle, visibility change sends at once, no send while
  disconnected.
- `test/ui/push-firefox.mjs` (continued from 02): two pages (two clients) in the harness; page A focused on the
  pane, page B elsewhere; a fake status edge → B's `attention.notify` has `shouldNotify: true`, A's `false`; the
  worker shows one notification with the deep link; a click opens the pane at the entry.

## Acceptance

The suites pass; the `notifier.test.ts` cases that describe the page-only watch stay green (the chip and the
chime are unchanged); **one real edge** observed by the owner: a pane that starts waiting while the phone's
browser is closed shows a push with the pane's name, and the tap opens that pane's chat at the waiting line.

## Built, measured (2026-12-17, round 3 — the parent)

Commit `314c56d9` on `herdview-v2-learn-3` (after N1 `5cb9161a`, target 7 `a9287824`).

- **Target 1** `server/attention-plan.ts` (pure): `plan(clients, target, now, pushEligible)` — the four cases;
  presence = the last **heartbeat** within `PRESENT_MS` (3 min; a page open but never touched is present — it
  beats a push), `lastActivityAt` only breaks the tie (the client that touched the page last); a future stamp is
  clamped to now at arrival (`adapter/presence.ts`); `edgeOf(next, prev, exited)`; `unreadKey`/`markUnread`/
  `clearSeen`; `mutedBy` (a mute without a host covers the pane on any host).
- **Target 2** `adapter/presence.ts`: the table behind **`presence.heartbeat`** — answered by the core for any
  backend, bound to the calling socket (`state.device`), validated field by field (`lastActivityAt` number|null,
  `appVisible` boolean, `focus {paneKey[, hostId]}|null`, `seen[]`, `muted[]` ≤ 200), forgotten on `dropDevice`.
  Client: `src/lib/client/presence-tracker.ts` (pure: 15 s, activity throttled 5 s, visibility at once, nothing
  while disconnected) + `src/ui/usePresence.ts` (mounted beside `usePush` in `ShellFrame`; sent only while
  `hello.attention === true`; **the pane on screen counts as `seen` on every beat** — a mark that arrived since
  the last beat must go while the owner is looking).
- **Target 3** `adapter/attention-watch.ts`: subscribes on **every** backend as device `@attention` (tui
  `pane.agent_status_changed`/`pane.exited`, hc `status`/`finished`/`removed`) at `buildCore`, never unsubscribes
  until `close()`; `prevStatus` per pane; on an edge reads the pane's title (`session.snapshot`) and the agent's
  last words (`transcript.read` tail → `notifyBody`, 220 chars, markdown stripped — `lib/client/notify-preview.ts`),
  asks the plan, sends **`attention.notify`** `{ hostId, paneKey, reason, words, at, entry, title, body,
  shouldNotify }` to every client (`shouldNotify` true only for the chosen in-app client and never for a client
  that muted the pane), pushes through ticket 02's pipe to the subscriptions whose prefs allow the reason outside
  quiet hours (`isQuietNow`, one function both sides); **any present client's mute blocks the push**. Push URL
  `/#pane=<key>&entry=<id>` (+ `entry` in the payload). `adapter/index.ts` `buildCore` wires it (off with
  `attention: false`); the hello says `attention: true`; `core.notifyDevice()`.
- **Target 4** `src/ui/useNotifier.ts`: the chip/chime path is unchanged; on a host with `hello.attention` the page
  posts **no** OS note of its own — it comes from `attention.notify` with `shouldNotify: true`: the worker first
  (`showFromWorker`, Android-capable), the page's `Notification` as the fallback; title "Waiting for you · <pane>"
  / "Agent finished · <pane>" (`shell4.notify.finished` EN+VI), body = the agent's words; a click opens the pane
  and reveals the entry.
- **Target 5** one switch for finishes: ticket 02's **`s12.push.finished`** ("Also push when an agent finishes")
  governs the finish note both ways; `s9.notify.finished` was **not** added (two switches for one fact would
  confuse). The mute the clients report in the heartbeat is what the watcher reads (ticket 07's lists).
- **Target 6** deep links: `&entry=<id>` on both pane forms (`back-layers.ts`; an empty or >256-char entry is not
  a link); `src/ui/chat/reveal-request.ts` — the store a deep link, a clicked push (`hv-push-open` now carries
  `entry`) or a clicked note writes (`{ id, pane, seq }`); the workbench opens the chat for it (and its
  "terminal by default on selection" effect no longer overrides it — found by the suite); the chat view **of that
  pane** serves it once its transcript is read (a request for another pane than the one shown is dropped).
- Bug found on the way: the worker's `notificationclick` and `noteTarget` built `#host=local&pane=…`, which the
  parser refuses (a host must be a fingerprint) — a cold open went to `/`. Now a non-fingerprint host is left out
  of the link (the pane-only form resolves by the pane).
- Tests [Đ]: `attention-plan` 5, `attention-watch` 9 (edges, once-per-unread, push eligibility, quiet hours,
  mute, focus, hc events, a failing pipe), `presence` 3, `presence-tracker`, `notify-preview`,
  `attention-notify` 2, `deep-link-entry` 2, `reveal-request` 1; `push-client`/`sw-push`/`worker-note` updated.
  `test/ui/attention-notify-firefox.mjs` + manifest row: two pages over the real bridge (fake Herdr) — A's
  heartbeat says focus `tui:w1:p1`, visible, touched, `seen` ∋ the pane, `muted` []; B on Needs you, no focus;
  A's tab goes hidden when B opens [Đ]; the edge → **one** OS note in the fleet, on B (`Waiting for you · deploy`
  / `Deploy needs your approval.` / tag `<fingerprint>|tui:w1:p1`), none on A, journal 1, no push; A's next beat
  clears the mark; blocked-again without a change is no edge; working → blocked is news again (B told twice, A
  never); both closed → one push to the device that allowed waiting with
  `/#pane=tui%3Aw1%3Ap1&entry=a%3A1752`; the link opened cold reveals `a:1752` in the chat view (shot
  `~/.cache/hv-learn/shots/learn3-03/attention-notify-1440-dark.png`, read).
- Gates at `314c56d9` [Đ]: typecheck 0; typecheck:test 75 (baseline); v2 `npm test` **1742 / 1741 pass / 0 fail /
  1 skip**; shingles: new files TOTAL 0, changed = main (`core.ts` 35, `back-layers.ts` 25, `session.ts` 74 <
  75, `WorkbenchChatView.tsx` 67, `WorkbenchScreen.tsx` 15, `sw.js` 1, `hv.ts` 27, `attention-store.ts` 13,
  `use-workbench-effects.ts` 3, `ShellFrame.tsx` 4, `useNotifier.ts` 0; `usePush.ts` 2 and `helpers.ts` 32
  unchanged from before); `verify --only attention-notify,chat-prose,chat-sync` → pass / pass / pass (22 s /
  14 s / 45 s; log `/tmp/hv-learn-3-logs/verify-attention-1.log`), build `ANiNh8rwVAb5XI1QPImRA`.

**Not verified:** the one real edge of the acceptance (checkpoint 1: a pane that starts waiting while the
phone's browser is closed → a push with the pane's name → the tap opens that pane's chat at the waiting line);
the OS note's look on Android; a fleet with two hosts (each adapter knows only its own clients — "a focused
visible client suppresses for all" is per host); the other browser suites on the branch (round 6).
