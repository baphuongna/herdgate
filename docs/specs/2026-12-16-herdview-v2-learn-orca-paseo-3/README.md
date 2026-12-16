# herdview v2: attention that reaches you, chat that reads well, the machine's ports, search across sessions

**Owner's request, 2026-12-16:** *"tiếp tục học hỏi paseo và orca để nâng cấp herdgate"* — a third pass over the
two reference repositories after `2026-12-14-herdview-v2-learn-orca-paseo` (layout, chat, settings) and
`2026-12-15/16` (usage, quota). Both clones were updated first (`orca` `a81335d0a48` → `f97c5b1dac3`, 914
commits; `paseo` `9975a771f` → `24ca04fa4`, 87 commits); the drift of the files the earlier specs cite is in
[01-learn §0](01-learn.md#0-drift-of-the-cited-files).

This pass reads four areas the earlier specs did not open, chosen by what herdgate measurably lacks today
([02-gap](02-gap-analysis.md)): **notifications that reach a phone with no tab open**, **chat prose** (and file
links that open the file at the line), **the ports a machine is listening on**, and **search across every
session on the machine**. The rules are the same as before: read, cite, rewrite from the description; never
copy code (`/home/bom/source/source-refs/README.md`).

## How to read this spec

| File | What it holds |
|---|---|
| [01-learn.md](01-learn.md) | The notification plan (presence, focus, once per unread), the payload, the heartbeat, Web Push's place, file links, streaming markdown, the search session, the port model — cited at `paseo/<path>:<line>` @ `24ca04fa4` and `orca/<path>:<line>` @ `f97c5b1dac3` |
| [02-gap-analysis.md](02-gap-analysis.md) | herdview v2 today, measured at `975a9ce9` with `herdview_v2/<path>:<line>`, beside each learning: keep, upgrade, add, or not taken — and why |
| [03-spec.md](03-spec.md) | The contracts the tickets share: RPC names, the service worker, state files, the deep link, prefs keys, i18n and testid registries, test plan, what is not built |
| `tickets/` | One file per ticket, numbered from `01` |
| [../2026-12-16-herdview-v2-learn-orca-paseo-4/04-plan.md](../2026-12-16-herdview-v2-learn-orca-paseo-4/04-plan.md) | **The implementation plan for this spec and pass 4 together** (six rounds, two deploy checkpoints), written 2026-12-16 |

Decisions here are **N**-numbered. They add to the K-series (kit-first), the L-series (learn-orca-paseo) and
Q-series (usage-quota), which stay in force: kit components only, testids once, EN + VI in one commit, the
suites as a floor, no runtime dependency without a decision, measured first.

## Decisions

| # | Decision |
|---|---|
| **N1** | **A notification is planned, not fired.** An edge (a pane starts waiting, a turn ends) only *asks*. The plan looks at every connected client's presence: a client is present when its last activity was ≤ 3 minutes ago; a present, app-visible client focused on that pane **suppresses** the notification; otherwise the most recently present client gets it **in-app**; when nobody is present it is **pushed** (`paseo/packages/server/src/server/agent-attention-policy.ts:3-82`). "Having nobody to notify is not suppression" (`:17-18`). |
| **N2** | **Push is Web Push** — the service worker already in `public/sw.js` gains `push` and `notificationclick`; the server holds VAPID keys per machine and encrypts with Node's `crypto` (RFC 8291 + RFC 8292, no runtime dependency). Paseo's push is native-only on the web (`paseo/packages/app/src/push-notifications/index.web.ts:3-9`); what transfers is its policy, not its transport. |
| **N3** | **The server is the observer.** herdview v2's resident `HcBackend` already holds one shared `events.subscribe` to herdr-core (`herdview_v2/adapter/hc-backend.ts:2-3`) and lists `pane.agent_status_changed` among the events it takes (`adapter/tui-backend.ts:60`). A watcher that never unregisters keeps the stream open with no browser attached, so the edges are **real Herdr state** (L5), seen on the machine where the panes run. Local machine first; a remote machine is served by its own herdgate, as the quota read is (Q4). |
| **N4** | **A notification says what happened.** Title by reason ("Waiting for you" / "Finished"); body = the last assistant message, markdown stripped, whitespace folded, cut at 220 characters (`paseo/packages/protocol/src/agent-attention-notification.ts:1, 53-99`); `data` names host, pane, reason and the entry, and a tap opens the pane's chat at that entry. |
| **N5** | **Once per unread.** A reason is notified once until viewing clears it (ticket 07's clearing rule); every later edge of the same reason is silent until then (`paseo/packages/server/src/server/websocket-server.ts:821`). |
| **N6** | **Test delivery is a setting** (Orca: `orca/src/renderer/src/components/notifications/notification-test-delivery.ts:50`): "Send a test push" in Settings › Notifications. A push path nobody can try is a push path nobody trusts. |
| **N7** | **Chat prose uses the parser the File preview already has** (`herdview_v2/src/lib/client/markdown-model.ts:51`: headings, quotes, lists, tables, safe links) — no second parser. Code blocks and quotes get a copy control in the top trailing corner (`paseo/docs/markdown-renderer.md:65-67`); the live turn's text is closed before it is parsed (`:77`). A path in an agent's prose (`src/x.ts:12`, `#L12-L20`, `x.ts(12,5-20)`) is a link that opens the Files tool **at the line** (`paseo/packages/app/src/assistant-file-links/parse.ts:13-23`). |
| **N8** | **Ports are read, attributed with a confidence, and probed on demand.** A listener is `workspace | container | external`, owned by a pane with confidence `cwd | command | none`; the address to open is `connectHost` (a wildcard bind becomes localhost); a page probe is loopback-only; the list keeps live ports through one failed scan (`orca/src/shared/workspace/ports/workspace-ports.ts:8-62`, `components/ports/WorkspacePortScanner.tsx:26-33`). **Nothing is killed from the list in this spec.** |
| **N9** | **Search is live, bounded and honest.** A case-folded substring over the session roots the transcript adapter already allows (`herdview_v2/adapter/transcript.ts:37-38`), ≤ 2 s and ≤ 200 hits per source; the page shows **pending** until every source answered and says "no matches" only after **landing** (`paseo/packages/app/src/search/index.ts:52-67`). No index until live search measurably fails (Orca's index: `orca/src/renderer/src/components/session-search/session-search-status.ts:7-27`). |

## Tickets

Waves are risk order: the chat ticket touches no server and is read daily; push and the plan are the new
ground (server, service worker, crypto) and come as two tickets — the pipe first, then the policy; ports and
search are new pages on the frame ticket 08 of the L-series built.

| # | Ticket | Wave | Blocked by |
|---|---|---|---|
| 01 | [Chat prose: headings, quotes, tables, links, a copy control, file links open at the line](tickets/01-chat-prose-file-links.md) | 1 | – |
| 02 | [Web Push end to end: the service worker, keys, the sender, a test button](tickets/02-push-end-to-end.md) | 2 | – |
| 03 | [The plan: presence heartbeats, edges from Herdr events, the preview, once per unread](tickets/03-notification-plan.md) | 2 | 02 |
| 04 | [Ports on the machine page: read, attribute, probe, open](tickets/04-ports-machine-page.md) | 3 | – |
| 05 | [Search across every session on the machine](tickets/05-search-across-sessions.md) | 3 | 01 (the jump to an entry) |

All tickets start as `needs-triage`: the owner picks the wave order. Code goes to one integration branch,
`herdview-v2-learn-3`, merged into `main` only on the owner's word.

## Open decisions for the owner

| # | Question | Recommendation |
|---|---|---|
| **O10** | Should herdgate notify a phone that has **no tab open** (Web Push, tickets 02–03)? Today an OS notification needs the page open, and on Android Chrome it fails altogether (`herdview_v2/src/ui/useNotifier.ts:101-103`). | **Yes.** It is the one thing "Needs you" cannot do today. iOS needs the PWA installed to the home screen (16.4+); Android Chrome works from the browser once the service worker shows it. |
| **O11** | "Finished" notifications: off by default (Paseo's default, `notification-preferences.ts:44, 46`) or on for you? | **Off by default, a knob per device.** The owner turns it on where wanted; "waiting" stays on. |
| **O12** | Ports for the local machine first, remote machines through their own herdgate later (as Q4)? | **Local first.** The scan is per machine by nature (`WorkspacePortHostScanResult`, `workspace-ports.ts:84-87`). |
| **O13** | Search: live now, an index later — or the index first, as Orca? | **Live now, measured.** The roots are a few thousand JSONL files at most on this machine; a 2 s cap tells the truth in the first week. |
| **O14** | Should the port list offer **Kill** (Orca does, `workspace-ports.ts:64-75`)? | **Not in this spec.** A kill from a phone needs a confirm gate (the kit's `ConfirmGate`) and a pane-ownership check; reopen after the list has been used for a while. |
