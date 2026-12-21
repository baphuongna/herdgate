# 06 — An unchanged workers list is not sent again

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

`agents.list` is the largest thing that crosses the wire on its own: 2 pages, 295.6 KB raw, 35.5 KB after deflate,
read every 5 s while a screen that shows workers is attached (`src/ui/agents/subagent-poller.ts`), which is 7.1 KB/s
for as long as the Agents view is open. Between two reads 5 s apart, 0 of 312 rows changed: 283 of them were closed,
24 gone. The list is read whole each time because the pager must cut it into pages (`adapter/subagents.ts`,
`createListPager`).

## Decision

The first page of a read may carry `known`: the revision the client holds. The adapter reads the list as before,
takes sha1 of the serialized workers, and when it equals `known` answers `{ online, workers: [], unchanged: true }`
instead of a first page — no snapshot is kept for it. Otherwise every page of the read carries the new `revision`. A
bridge from before this change ignores `known` and answers the whole list; a client from before it sends no `known`.
The client keeps its list and its revision; an unchanged answer changes nothing and wakes no screen.

## Acceptance (done when)

- [x] Adapter: the same list read twice → the second first-page answer is the unchanged one; one worker changed → full pages, each carrying the new `revision`.
- [x] Adapter: no `known` → exactly today's behaviour.
- [x] Protocol: `known` is 16–64 hex characters or a `SubagentParamError`; other unknown parameters are still ignored; `readSubagentList` accepts `unchanged` and `revision`.
- [x] Poller: `readWholeList` sends the `known` of the previous read, returns the unchanged verdict, and the store then keeps its list and does not notify its screens; after a changed list the next read carries the new revision.
- [x] The unchanged answer's size is stated in the answer (expected under 200 B raw, against 295.6 KB).
- [x] `test/subagents-adapter.test.ts`, `test/subagents-protocol.test.ts`, `test/subagent-poller.test.ts` green; `npm run typecheck` clean.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `767381a5` on branch `bw-06-list`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/06-an-unchanged-workers-list-is-not-sent-again.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 01:20 ICT — accepted: `64226162` on `bw-06-list`. The worker's first answer was a question, and it was
  right: `useSubagents.ts:28` handed the store a closure that took no argument, so the live app would never send
  `known`. The lead allowed that one expression; seven files in all. The lead re-ran subagents-adapter 25,
  subagents-protocol 38, subagent-poller 13 = 76/76 and a cold typecheck (0). The unchanged answer is
  `{"online":true,"workers":[],"unchanged":true}`, 45 B. Not yet measured on a live bridge.

- 2026-12-22 02:20 ICT — measured on the live app: Firefox on `/w` against a bridge from the integration branch, with a
  tap between the two. The first poll took 2 pages, 313,835 B (about 37.8 KB on the wire), 454 ms; each of the next
  four polls, 5 s apart, carried `known` and got `unchanged: true` in 134 B, 292 to 489 ms. A wrong `known` gets the
  full list; a malformed one is `invalid_params`. The old no-cursor call is refused `frame_too_large` at this size, as
  before pagination. The adapter still calls the plugin on every poll: what is saved is the wire, not the host's work.

- 2026-12-22 02:50 ICT — done: worker commit `64226162` on `bw-06-list`, merged (`e58a2076`), then into `main` in the merge `ed2d2bce`. Commands and results: subagents-adapter 25, subagents-protocol 38, subagent-poller 13 = 76/76; typecheck 0; browser gate `agents-poll` passes. On the live app the unchanged answer is 134 B on the wire (45 B raw) against 313,835 B raw for the list.
