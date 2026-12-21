# Herdview v2 — bandwidth and smoothness on the public path

Asked for on 2026-12-21, after the disconnect-and-delay diagnosis of that evening: *"đánh giá herdview/herdview v2
theo hướng tiết kiệm và tối ưu băng thông, hướng mượt mà hơn, phía nhà mạng không tính"*, then *"làm cả 7"*. The
network itself (the VIETTEL → Cloudflare SIN path, the default-route flaps on this machine) is out of scope here;
those stay with the diagnosis. Everything below was measured that evening on the deployed 0.23.0 (`89607008`): the
release payload under `~/apps/herdgate-release/v0.23.0/herdview_v2/out-pkg`, the live bridge on `127.0.0.1:7475` through
a probe of its WebSocket (scripts and logs in `~/.cache/hv-net-probe/`), and the code at `f49e193a`. Sizes only — no
pane text was read or kept. A number without a probe behind it is left out.

## What crosses the wire today [Đ]

| | Measured | Where it comes from |
|---|---|---|
| One opening of the public site | 48 files: 27 JS (1.54 MB raw), 19 CSS (1.05 MB raw), 2 fonts (80 KB) = 2.67 MB raw, about 0.56 MB brotli — **fetched again every time** | `bridge.ts:230` passes `private, no-store` as the access layer's override and `pinCacheControl` (`bridge.ts:114`) makes it win over whatever the handler writes; the shell worker passes through when the manifest is `no-store` (`sw.js:36`) |
| The largest stylesheet | 887 KB raw, 8,942 rules, 100 KB brotli | `src/app/globals.css` is one `@import "tailwindcss"` with no `@source`, and the build's root is the repository root (`next.config.ts`, `turbopack.root`) |
| The origin's answer | 780,997 B for one JS file, no `content-encoding`, for a request carrying `Accept-Encoding: br, gzip` | `server/static-app.ts` streams the file; nothing compresses on the way to Cloudflare, so the tunnel leg carries the raw bytes |
| The workers list | `agents.list` is 2 pages, 295.6 KB raw, **35.5 KB on the wire**, read every 5 s while a screen that shows workers is attached: **7.1 KB/s**. Between two reads 5 s apart, 0 of 312 rows changed (283 closed, 24 gone, 4 failed to launch, 1 idle) | `src/ui/agents/subagent-poller.ts` (`POLL_MS`), `adapter/subagents.ts` (the pager) |
| The other polls | `session.snapshot` 13.2 KB raw → 1.8 KB wire; `pane.list` 5.2 → 1.0; `ports.list` 4.5 → 0.5; `team.board` 4.1 → 1.2 | small |
| A pane's viewport | one `pane.read` (ANSI): 29.2 KB raw → 1.7 KB wire; its only consumer (`use-waiting-choices.ts`) reads on pane events and sets no timer | nothing to save |
| After a close | first retry 1 s later, then 2, 4 … 30 s (`transport.ts:127`). Nothing on the client notices a socket that goes silent: only the server's 25 s heartbeat or an RPC's 15 s deadline does | `src/lib/client/transport.ts`, `session.ts:149` |
| The OS note "Mất kết nối" | posted the moment the status leaves `online`, while the tab is hidden | `src/lib/client/notifier.ts:76`, `src/ui/useNotifier.ts:81` |
| What a reconnect already keeps | the inventory stays as stale data (`disconnectedInventory`), every open terminal re-attaches on the new hello: no reload | `session.ts:339–346`, `use-terminal-mount.ts:188` |

What a reconnect costs on the public path was not measured: no browser was run on the real link.

## What was not measured

- **Whether Cloudflare negotiates `permessage-deflate` on the proxied `/ws`.** The bridge offers it
  (`bridge.ts:245`: threshold 1024, no context takeover either way) and on loopback it gives the 8.3× above. A quick
  tunnel set up to see what the edge answers returned 404 for everything, and the operator's `/ws` needs a session the
  lead may not create. Ticket 05 makes the negotiated extension visible in Diagnostics, so the owner can read it off.
- Pre-compressed files at build time were costed and dropped: 2,062 text files, 59.1 MB raw, would add 13.0 MB of
  brotli and 15.0 MB of gzip to a package that unpacks to 76 MB. Ticket 02 compresses on demand instead.

## Decisions

1. **A hashed asset may outlive the session in a cache; nothing else may.** `/_next/static/…` carries public code and a
   content-hashed name. Behind the operator it now keeps the plain bridge's tier (`public, max-age=31536000,
   immutable`); documents, RSC payloads, `shell.json`, `sw.js`, the manifest, API answers and every answer of status
   400 or more stay `private, no-store`. Consequence accepted: Cloudflare's edge may cache hashed assets too.
2. **Compress when asked, once per file per process**, in the threadpool; the package does not grow.
3. **A dropped connection is news after 5 s**, not at once. The in-app chips do not change.
4. ~~The bridge keeps its deflate context per connection.~~ **Dropped after measuring:** deflate's window is 32 KB, so a
   reply larger than that — a page of the workers list — gains nothing (ratio 1.00); replies inside it gain 1.2–5× by
   content and are 1–2 KB on the wire already.
5. **The client notices a dead path itself:** when nothing has arrived for 10 s it asks the adapter one cheap read —
   `ping` on `tui` (2.4 ms, 221 B on loopback), `server.status` on `hc` (about 430 B; `ping` is not one of hc's
   methods: the first version of this decision said it was, and worker `f03ee7bd` showed it wrong) — on the first
   backend the hello reports online, which also works through the Gate, where a frame is routed and never parsed; no
   answer to two probes in a row, 5 s apart each, is a drop, and the first retry comes after 150 ms. An envelope-level
   `{t:"ping"}` was rejected for this: the Gate has no answer for it.
6. **An unchanged workers list is not sent again:** the first page names the revision the client holds, and an equal
   list answers a few bytes.
7. **Tailwind scans only what ships**, if the measurement bears it out; otherwise ticket 07 reports and reverts.

## The tickets

Each is independent of the others (wave 1). Titles are what is true when the ticket is done.

- `01-a-hashed-asset-may-outlive-the-session.md` — built on `bw-01-cache` (`d0e9f65b`, accepted; not merged yet): operator: hashed assets cacheable, all else `no-store`, errors never.
- `02-the-packaged-app-answers-compressed-when-asked.md` — brotli/gzip on demand in `static-app.ts`.
- `03-a-dropped-connection-is-announced-only-when-it-stays-dropped.md` — built on `bw-03-announce` (`35d0d049`, accepted; not merged yet): the OS note waits 5 s.
- `04-the-bridge-keeps-its-deflate-context-between-frames.md` — **wontfix**, measured: built both ways, ratio 1.00 on a
  190 KB reply; the reason is deflate's 32 KB window.
- `05-a-dead-path-is-noticed-in-seconds-and-the-first-retry-comes-at-once.md` — client liveness, the retry schedule,
  and the negotiated extension in Diagnostics.
- `06-an-unchanged-workers-list-is-not-sent-again.md` — `agents.list` with a `known` revision.
- `07-the-first-load-carries-only-the-css-the-app-uses.md` — measure, then restrict Tailwind's sources.

The evaluation the owner chose from had a different ticket 05 ("keep the inventory and subscriptions across a
reconnect") and ticket 06 ("read a visible pane on events, poll every 15 s"). Reading the code showed the first is
already how the session behaves and the second is already how the one pane reader behaves; the two tickets above are
what the measurements put in their place.

## How the work is split

Seven workers, each in a worktree of its own on branch `bw-0N-…` from `main` as it stood when each was sent
(`2d120d4b` for 01–06, `d223ae29` for 07; the parent pane holds six workers at a time), model
`chiase/deepseek-v4.1-flash` with thinking at max, dispatched on 2026-12-21 through Herdgate Agents with the brief in
`briefs/0N-….md`. A worker changes only the files its brief names, runs only its named tests, and commits on its own
branch; it does not push or merge. The lead checks each answer against the brief on that commit, merges the branches
into `bandwidth-smoothness` one at a time, runs the gate there (cold typecheck, the unit suites, the browser gates),
and merges that branch into `main` with `--no-ff` on the owner's word — after 0.23.2 is out.
