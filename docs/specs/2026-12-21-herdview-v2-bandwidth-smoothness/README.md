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

- `01-a-hashed-asset-may-outlive-the-session.md` — built on `bw-01-cache` (`d0e9f65b`, merged in `ed2d2bce`): operator: hashed assets cacheable, all else `no-store`, errors never.
- `02-the-packaged-app-answers-compressed-when-asked.md` — built on `bw-02-compress` (`6e1ec467`, merged in `ed2d2bce`): brotli/gzip on demand in `static-app.ts`.
- `03-a-dropped-connection-is-announced-only-when-it-stays-dropped.md` — built on `bw-03-announce` (`35d0d049`, merged in `ed2d2bce`): the OS note waits 5 s.
- `04-the-bridge-keeps-its-deflate-context-between-frames.md` — **wontfix**, measured: built both ways, ratio 1.00 on a
  190 KB reply; the reason is deflate's 32 KB window.
- `05-a-dead-path-is-noticed-in-seconds-and-the-first-retry-comes-at-once.md` — built on `bw-05-liveness` (`1e8e9fc0`,
  merged in `ed2d2bce`, with the Gate transport's `drop` and `extensions` added by the lead): client
  liveness, the retry schedule, and the negotiated extension in Diagnostics.
- `06-an-unchanged-workers-list-is-not-sent-again.md` — built on `bw-06-list` (`64226162`,
  merged in `ed2d2bce`): `agents.list` with a `known` revision.
- `07-the-first-load-carries-only-the-css-the-app-uses.md` — built on `bw-07-css` (`ea9fed0b`,
  merged in `ed2d2bce`): measured, then Tailwind's sources restricted; the check stays as a script and a test.
- `08-the-bridge-says-why-a-connection-closed.md` — opened 2026-12-22, after 0.23.2 shipped (wave 2, `ready-for-agent`):
  the bridge's journal says one word, `left`, for every ending a socket can have; on the public path it cannot say which.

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
and merges that branch into `main` with `--no-ff` on the owner's word. The word came on 2026-12-22, before 0.23.2
was tagged: the merge is `ed2d2bce`, its closing commit `5721c110`; the seven `bw-*` branches and the integration
worktree are deleted; `bandwidth-smoothness` stayed until 0.23.2 was cut from `main` at `c32c6820`, and was deleted
on the owner's word after the release (the last section).

## What the integration branch measures (2026-12-22) [Đ]

The six accepted branches and two commits of the lead's were merged into `main` as `ed2d2bce` on the owner's word
(2026-12-22). "Before" is the deployed 0.23.0 package, "after" is that branch's clean build, both on this machine.

| | Before | After | How |
|---|---|---|---|
| A reload through the operator (the public site's path) | 52 files from the network again, 3,057,107 B (about 560 KB after Cloudflare) | 3 files, **6,407 B**; 0 of 49 static files | Firefox signs in to a test operator behind a local TLS front that adds the tunnel's headers |
| A hashed script through the operator | `private, no-store`, no `vary`, no `content-encoding` | `public, max-age=31536000, immutable`, `vary: accept-encoding`, `content-encoding: br` | a fetch from the signed-in page |
| First load of `/w` where nothing compresses for the origin (loopback bridge) | 3,056,991 B on the wire | 669,246 B | Firefox resource timings |
| The stylesheets of `/` | 19 files, 1,071,433 B raw, 140,764 B brotli; largest 908,037 B, 8,829 rules | 19 files, 219,946 B raw, 49,001 B brotli; largest 56,550 B, 764 rules | `scripts/css-report.mjs` on both packages |
| First load of `/` as the files are | 49 files, 2,735,336 B raw, 689,765 B brotli | 49 files, 1,886,693 B raw, 598,833 B brotli | the same report |
| Scripts and stylesheets of `/` as the origin now answers `accept-encoding: br` | 2,651,972 B, uncompressed | 1,802,858 B → 515,916 B (3.5×); first pass over all 46 files 1.30 s, slowest 65 ms, second pass 0.04 s | `measure-compress.mjs` (the lead's) |
| The workers-list poll while the Workbench is open | 2 pages, 313,835 B, about 37.8 KB on the wire, every 5 s | first poll the same; **134 B** for each poll while the list is unchanged | a tap between Firefox and the bridge |
| A bridge that stops answering | nothing on the client notices | "Reconnecting" 30.2 s after the freeze; "Connected" 0.8 s after it answers again | Firefox on `/w`, SIGSTOP and SIGCONT |
| The first retry after a close | 1 s | 150 ms | the table, in unit tests |

The gate on `bandwidth-smoothness` at `71ad4cec` (every later commit is tests or docs under `herdview_v2/`, or `main`'s
plugin work): cold typecheck 0 errors; root `tsc` 0; `herdview_v2` unit suite 2,051 tests, 2,050 pass, 1 skipped, with
a fresh server build; the bridge, operator and CSP-hash tests 33/33 on a server build; a clean package build whose CSP
record matches all 296 documents; browser gates 7 of 7 (`kit`, `s6d-connection`, `workbench`, `agents-poll`, `shell`,
`away`, `attention-notify`), report `sha256:5eb35688…`; root suite 1,170 tests, 1,151 pass, 18 skipped and one that
needs `dist/` from `build:view` (8/8 once it is there); `npm-pack-boot` failed once on a race between two log lines of
`herdgate view` and passed alone.

Not seen on this branch: the public site itself (Cloudflare in front of a compressed origin, and whether the edge
negotiates `permessage-deflate`), the OS note's 5 s wait in a real notification, the Gate path with a real Gate, the
Diagnostics line in the dialog, and the 55 browser suites not selected.

## Shipped as 0.23.2 (2026-12-22) [Đ]

0.23.2 was cut from `main` at `c32c6820` — this branch merged, the `bw-*` branches and the integration worktree gone —
on the owner's words "chỉ lên 0.23.2 cho toàn bộ commit" and then "chạy cả 4"; the 0.23.2 prepared at `f49e193a`
(15,756,416 B) was never tagged. Tag `v0.23.2`; package `@bom0792/herdgate@0.23.2` built from a clean export of that
commit: 4,129 files, 15,664,160 B, shasum `596a9878…`, integrity `sha512-Khb3eIeK…`; npm's `latest` pointed at it
within eleven minutes of the publish. The gate on that commit: root `npm run check` 0 errors; root suite 1,170 tests,
1,150 pass, 19 skipped and one failure that is a 1 ms clock race inside `test/pi-receipt-watch.test.ts` (it sweeps
at `createdAt + 2` and expects a 1 ms intent gone: 40 of 40 alone, 1 fail in 105 with four cores busy; fixed after
the tag in `a60a1ffb`, 150 of 150 under the same load); `herdview_v2` typecheck 0; its suite 2,052 tests, 2,035 pass,
0 fail, 17 skipped without a build. The release suites, recorded one at a time after a first run of the three
together (load 5 to 6) failed — two release tests of the root suite, one i18n test, and the browser gates stopped
after 30 s; none failed again alone: root 1,170 (1,151 pass, 0 fail), `herdview_v2` 2,052 (2,035 pass, 0 fail),
browser gates 62 jobs (58 pass, 4 skipped, none timed out or refused).

The tarball, unpacked and run the way the units run it (bridge on 17475, operator on 17476 with the tunnel's
headers), answered 20 of 20 checks: a hashed script `public, max-age=31536000, immutable`, 3,643 B on the wire for
13,802 B when `br` is asked for, `vary: accept-encoding`; a missing asset 404 (`private, no-store` behind the
operator); `agents.list` with `known` the 45 B unchanged answer; `tui` `ping` and `hc` `server.status` answered.
Deployed at 07:22 to 07:24 to the five units (`herdview-v2`, its operator, `herdgate-home-tui`,
`herdgate-mobile-tui-control`, the gate): the loopback bridge serves shell `2b7d32f7d777` from the package's build,
the operator's password page is 200 and a build asset before the sign-in is 401, the gate logs
`gate started (v0.23.2)` (its runtime is byte for byte 0.23.0's except `herdgate-host.zip`), every device and agent
came back, 0 error lines in the five journals. Record `rel_c32c682_0.23.2`: serving, checked.

Still not seen: the public site itself. From this machine `herdview.phuongnb.io.vn` answers with Cloudflare Access's
sign-in, a layer in front of the tunnel, so a reload through the real edge and whether Cloudflare negotiates
`permessage-deflate` on `/ws` are left to the Diagnostics line in a signed-in browser.
