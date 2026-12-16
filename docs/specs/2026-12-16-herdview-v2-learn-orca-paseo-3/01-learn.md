# 01 — Learn: the plan, the payload, the heartbeat; file links; the search session; the port model

Everything below is read at the two commits named in the header of each section and cited at
`<repo>/<path>:<line>`. herdgate's own files are cited at `975a9ce9` in [02-gap](02-gap-analysis.md).

## 0. Drift of the cited files

Both clones were updated on 2026-12-16 before this pass (`git pull --ff-only`): `orca` `a81335d0a48` →
`f97c5b1dac3` (+914 commits), `paseo` `9975a771f` → `24ca04fa4` (+87). Of the 23 paths the earlier specs cite
(`2026-12-14-herdview-v2-learn-orca-paseo`, `2026-12-15-herdview-v2-learn-usage`, `2026-12-16-herdview-v2-usage-quota`),
**8 changed**, none gone:

| Repo | Changed since the cite | What changed | A rule the specs rely on? |
|---|---|---|---|
| paseo | `plugins/claude-usage-source/server/usage.ts`, `plugins/codex-usage-source/server/usage.ts` | the credential lookup takes the launch's `env`/`HOME` into account (`claudeEnv`, `codexHome`) and no longer requires a model prefix | No. The quota read (`plugin/server/quota.mjs`) reads the user's own home on purpose (Q4) |
| paseo | `packages/app/src/agent-stream/history-start-pagination.ts` (+4) | additive | No |
| paseo | `packages/app/src/i18n/resources/en.ts` (+54/−2) | new strings | No |
| paseo | `packages/app/src/screens/settings-screen.tsx` (+91) | new sections | No (L6/L7 stand) |
| orca | `src/renderer/src/components/native-chat/composer/AGENTS.md` (6 lines) | wording | No |
| orca | `src/renderer/src/components/settings/search/settings-search-fuzzy.ts` (+23) | fuzzy scoring | No — ticket 09 is built on its own scorer |
| orca | `src/renderer/src/components/stats/UsageOverviewPane.tsx` (34 lines) | layout | No — the Usage tab (Q2) is built |

The cite commits in those specs stay as they are (the rule in `source-refs/README.md`); this pass cites the new
HEADs.

## 1. Notifications: a plan per edge — paseo @ `24ca04fa4`

**The edge.** A terminal has two attention reasons, `finished | needs_input`; "finished" is the activity's own
reason or the edge `working → idle`; "attention" means `needs_input`
(`paseo/packages/server/src/server/websocket-server.ts:315-327`). The titles are two words each: "Terminal
needs input" / "Terminal finished" (`:329-330`). For agents the reason set is `finished | error | permission`
(`packages/protocol/src/agent-attention-notification.ts:3`).

**The plan.** Every client the daemon can see has a presence state: `appVisible`, `lastActivityAtMs`,
`focusedAgentId`, `focusedTerminalId` (`packages/server/src/server/agent-attention-policy.ts:5-10`). The
daemon builds one from each connected client (`websocket-server.ts:3844-3860`: a client that never reported is
`appVisible: false, lastActivityAtMs: null`). Then `computeNotificationPlan` (`agent-attention-policy.ts:44-82`):

1. A client is **present** when `now − lastActivityAt ≤ 180 000 ms` (`:3`, `:56-57`); a `lastActivityAt` in the
   future is clamped to now (`:54-55`).
2. A present, **app-visible** client **focused on the target** returns at once:
   `{ inAppRecipientIndex: null, shouldPush: false, suppressedByFocus: true }` (`:63-65`). "The user is looking
   at the target. Having nobody to notify is not suppression." (`:17-18`).
3. Otherwise the **most recently present** client is the in-app recipient and nothing is pushed (`:67-78`).
4. **Nobody present** → push, if the reason is push-eligible (`:81`; every reason is, `:84-86`).

**Once per unread.** The daemon keeps, per agent, "the unread finish (by its attention timestamp) that a
notification was delivered for" in an LRU (`websocket-server.ts:821-824`); `planOncePerUnreadFinish` consults
it (`:3901-3909`). A second edge for the same unread finish is silent.

**The payload.** `{ title, body, data }` (`packages/protocol/src/agent-attention-notification.ts:13-17`). The
title is fixed per reason: "Agent needs permission" / "Agent needs attention" / "Agent finished" (`:181-185`).
The body is a **preview**: for `finished`, the latest assistant message (`websocket-server.ts:3889-3892` fetches
it by the finished turn's id) with fenced markers, heading/list/quote prefixes and inline markers stripped
(`:53-86`), whitespace folded (`:43`), cut at **220** characters with "..." (`:1`, `:45-51`, `:88-99`); for
`permission`, the request's title/description/input (`:109-146`). No preview → a fixed body: "Finished
working." / "Permission requested." / "Encountered an error." (`:199-203`). `data` names `serverId`,
`workspaceId`, `agentId`, `reason` (`:215-220`) — a tap resolves the agent **from the host, now**, because "the
agent can move after a notification is sent" (`docs/notifications.md:9-12`).

**Delivery.** One plan, two channels (`websocket-server.ts:3910-3920`): `shouldPush` → the push sender; every
connected client receives the attention event with `shouldNotify` true for exactly one of them (the in-app
recipient). Desktop and web clients "filter in-app OS notifications locally before calling
`sendOsNotification`" (`docs/notifications.md:21-26`); "Notification generation and presence remain daemon
concerns" (`:26`). Foreground pushes stay in the notification centre without a banner (`:63`).

**The heartbeat.** The client reports `{ deviceType, focusedAgentId, focusedTerminalId, lastActivityAt,
appVisible, appVisibilityChangedAt }` every **15 s**, immediately on activity but throttled to **5 s**, and on
every focus or visibility change (`packages/app/src/hooks/client-activity-tracker.ts:1-11`, `:45-65`); desktop
adds a system-idle poll every 5 s (`:3`). Presence on native comes from touches and edits because "native
clients have no DOM events" (`docs/notifications.md:66`).

**The knobs.** Per device: `enabled`; events `agentPermission`, `agentError`, `agentFinished`,
`terminalNeedsInput`, `terminalFinished`; plugins `enabled` + `muted[]` (`packages/protocol/src/notification-preferences.ts:3-16`).
Defaults: permission, error and needs-input **on**; agent-finished and terminal-finished **off** (`:39-52`).
`shouldDeliverNotification` is a pure table lookup (`:133-166`). The knobs travel with the push token so "the
daemon filters Expo pushes per token" (`docs/notifications.md:21-24`).

**Taps.** `notification-open` owns "delivery, parsing, process-local deduplication, startup readiness, and
native acknowledgement" (`docs/notifications.md:3-4`); it waits for the router and the host registry before
handing off a cold-launch tap (`:70-72`); handled ids are process-local and are **not** persisted (`:40-43`);
"Verify warm and cold taps, stale and missing workspace hints, two distinct taps" (`:74-76`).

**Push on the web.** `startPushNotifications` is a no-op on web: "Push notifications are native-only"
(`packages/app/src/push-notifications/index.web.ts:3-9`). Web clients post in-app OS notifications after
`ensureOsNotificationPermission` (`packages/app/src/utils/os-notifications.ts:91`, `:147`). So the transport
for a web app is herdgate's to build (N2); the plan, the payload, the heartbeat and the knobs transfer as they
are.

## 2. Notifications: the settings side — orca @ `f97c5b1dac3`

Orca's notification settings carry three things herdview lacks: a **test delivery** from the settings page
(`orca/src/renderer/src/components/notifications/notification-test-delivery.ts:50`,
`sendNotificationSettingsTestNotification`), **sound options** (`notification-sound-options.ts`, 102 lines) and
a **permission card** for the platform whose permission is asked separately (`mac-notification-permission-card.tsx`).
In-app, notifications stack as cards that scroll only when overflowing (`NotificationCardStack.tsx:11-17`).

## 3. Chat: file links and streaming markdown — paseo @ `24ca04fa4`

**File links.** An assistant's prose can name a file three ways: a `#L12C5-L20` fragment, a `path:12:5-20`
colon suffix, or a `path(12,5-20)` paren suffix
(`packages/app/src/assistant-file-links/parse.ts:21-23`); the target is `{ path, lineStart?, lineEnd? }`
(`:13-17`). Links resolve through one opener the surface supplies once (`index.ts:20`,
`createInlinePathOpener`); which extensions count as a file is a set (`extensions.ts:1`).

**Markdown.** One renderer for chat, previews, plans and changelogs (`docs/markdown-renderer.md:3`); an
assistant message stays **one row** so selection crosses paragraphs (`:5`); every block is separated by **one
gap** — 12 compact, 16 wide — and the gap after the last block is trimmed (`:9-11`). Code blocks and quotes
have a **copy control in the top trailing corner**; a quote copies its body without `>` markers and reads the
content at press time (`:65-67`). While streaming, `stabilizeStreamingMarkdown` "closes unfinished inline
constructs (code spans, emphasis, strikethrough, links) and withholds incomplete" fences (`:77`); the splitter
closes a block only at a completed line (`components/markdown/streaming.ts:53-58`). Links: right-click on web
opens **one menu per rendered part**, not per link (`:17`); destinations can be restricted to `https://`
per surface (`:21`).

## 4. Search: a session with sources — paseo @ `24ca04fa4`

A search is a **session** over sources. A hit has a stable `key` ("The same thing found twice has the same
key", `packages/app/src/search/index.ts:1-5`). A source answers in three parts: `now` (what it holds in
memory, placed with the keystroke), `later` (one batch per reply, appended), `older` (pages for `loadMore`;
"a page that failed … resumes at the page that failed", `:9-19`). A source is asked `stillMatches(query, hit)`
so "a late row placed under the previous query" is dropped only when it no longer belongs (`:25-28`); when a
source changes (a host comes online) the session asks again and "every placed row stays, and only what is new
lands below them" (`:31-35`). The snapshot's law: **"Empty `rows` is not 'no matches' until `pending` is
false"**; `landed` stays true across a re-ask; `errors` names the sources whose rows are missing
(`:52-67`).

Orca's cross-session search is an **index** with a status: a sweep polls every 2 s while files are due and
every 10 s once settled; "failures alone do not hold readiness back"
(`orca/src/renderer/src/components/session-search/session-search-status.ts:7-26`); the status line counts
sessions and, when the host is new enough, messages (`:34-40`). herdview takes Paseo's session law now and
Orca's index only if N9's measurement asks for it.

## 5. Ports: read, attribute, probe — orca @ `f97c5b1dac3`

The model (`orca/src/shared/workspace/ports/workspace-ports.ts`):

- A port has `bindHost` ("Address reported by the OS listener. May be a wildcard bind") and `connectHost`
  ("Address the renderer should copy/open. Wildcard binds are normalized to localhost"), `port`, `pid`,
  `processName`, `protocol: http | https | unknown` (`:18-28`).
- Three kinds: `workspace` (with an `owner` and an optional `advertisedUrl` — "when a workspace PTY printed a
  URL matching the listener's port. Excludes path, query, fragment"), `container`, `external` (`:30-42`).
- Attribution carries its **confidence**: `cwd | command | none` (`:8-16`).
- A page probe "Asks whether a scanned listener serves a web page. Loopback only" and answers a title and a
  favicon, or `not-page` (`:53-62`).
- A scan result is `{ platform, scannedAt, ports, unavailableReason? }` (`:77-82`); one per execution host
  (`:84-87`). Kill exists (`:64-75`) and is not taken (O14).

The scanner (`orca/src/renderer/src/components/ports/WorkspacePortScanner.tsx`): every **30 s** but only
while the window is visible (`:26`, `:40-43`); advertised URLs settle for **1 s** before they are trusted
(`:27`); "keep live ports through one dropped SSH/IPC scan while reachable empty scans clear now" — a failure
threshold of **2** (`:29-31`); an unavailable scan says why (`:34-38`); advertised-URL events come from "this
app's own processes" (`:32-33`).

## 6. herdgate's own observer — read at `975a9ce9`

Two facts make N3 cheap, measured in herdgate's own tree:

- `herdview_v2/adapter/hc-backend.ts:2-3`: the backend is "the vendored framed client over the core's socket,
  its methods as `rpc`, **one shared `events.subscribe` stream**". The stream is opened when a listener exists
  and reopened after herdr-core ends it only "while listeners" (`:130-144`, `:181`).
- `adapter/tui-backend.ts:53-60`: the events taken are `pane.created`, `pane.updated`, `pane.closed`,
  `pane.focused`, `pane.moved`, `pane.exited`, `pane.agent_detected`, `pane.agent_status_changed`.
- The host plugin's `herdr-plugin.toml:20-30` hooks the same event for another purpose (waking a parent agent,
  `plugin/server/wake-event.mjs:17`, payload in `HERDR_PLUGIN_EVENT_JSON` `:215` with `agent_status` and
  `revision` `:227`) — proof that the edge is real Herdr state, not a guess.

So a resident watcher in the v2 server (started in `server/main.ts:37-47` beside the bridge) only has to stay
subscribed.
