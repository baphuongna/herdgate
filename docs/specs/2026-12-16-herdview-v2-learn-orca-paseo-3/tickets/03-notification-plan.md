# 03 — The plan: presence heartbeats, edges from Herdr events, the preview, once per unread

**Status:** needs-triage. **Wave:** 2. **Blocked by:** 02 (the sender). **Blocks:** –.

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
