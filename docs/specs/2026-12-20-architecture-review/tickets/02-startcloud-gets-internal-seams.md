# 02 — `startCloud` gets internal seams

**Status:** ready-for-agent
**Wave:** 2
**Blocked by:** —
**Blocks:** —

`startCloud` is 2,193 lines in one function (`src/cloud/gateway.ts:205–2397`); its interface is small
(`CloudConfig`, the `Cloud` handle) and stays. `CloudConfig` mixes product configuration with about ten
test seams and tunables.

- [ ] The HTTP routes, the agent leg, the device leg, pairing, the abuse limits and room-stream resume
      each live in a named module under `src/cloud/` behind a context object; no function in
      `src/cloud/gateway.ts` is longer than 300 lines.
- [ ] `CloudConfig` keeps its fields; the test seams and tunables are grouped in one nested object with a
      documented default, and `src/cloud/main.ts` maps the environment onto it in one place.
- [ ] The behaviour tests that exercise the cloud through `startCloud` are unchanged in what they assert
      and green; the root suite is 0 fail.
- [ ] Cold `npm run check` is 0 errors.

Not a change in behaviour: every wire-level test of the Gate stays as it is.

## Comments — 2026-12-21

Not started. Of the ten tickets this is the one that is a refactor of 2,193 lines inside one closure
(`src/cloud/gateway.ts:205–2397`) with ~40 configuration fields, and the cloud tests are the only net;
it was put last on purpose and the session ended before it. What the measurement for it already says:

- `startCloud` closes over the WebSocket servers for the two legs, the SSH leg, the pairing store, the
  admin page, the key store and the backup timer; the seams are where a `const` group ends and the next
  `ws.on("connection")` begins. The first cut proposed: `src/cloud/legs/agent.ts`, `legs/device.ts`,
  `legs/ssh.ts`, `pairing.ts`, `admin.ts`, each taking the `CloudConfig` fields it needs, with
  `startCloud` reduced to wiring (target: no function over 300 lines, `gateway.ts` split by leg).
- Gate for it: `npm run check`, the cloud tests (`test/cloud-*.test.ts`, `test/device-key.test.ts`,
  `test/web-admin.test.ts`), then the full root suite; and a byte-identical `cloud/main.js` build is
  *not* possible (the function boundaries move), so the proof is the suite plus the gate's own
  integration test (`test/cloud-gateway.test.ts`).
- Deploy is a separate word: the gate runs from `/home/bom/apps/herdgate-gate/herdgate-cloud-0.21.0/`,
  and only a release moves it.
- 2026-12-21, measured before the first cut (`evidence/startcloud-deps.mjs`, read-only; re-run it on the
  tip): `startCloud` is 2,193 lines (`gateway.ts:205–2397`), 112 top-level declarations, 5 `let`s — four belong
  to `refuse` alone (the log fold window) and `sshd` is used by 11. The hubs are `send` (used by 19
  declarations), `state` (18), `log` (17), `deviceConns` (12), `sshd` (11), `agentByRoom` (10). Four
  declarations are over 60 lines: `server` 470 (41 dependencies), `attachDevice` 441 (33), `attachAgent` 171
  (24), `attachBridge` 138 (11); the other 108 are under 60. So the context a leg needs is small (`send`,
  `state`, `log`, `deviceConns`, `agentByRoom`, an accessor for `sshd`), and the cut follows those four plus
  the pairing group (`offerCancelled` … `denyOffer`, `gateway.ts:1704–1851`) — but "no function over 300
  lines" means `startCloud` itself must shrink to wiring, so nearly all 112 move into factories that take the
  context. Not started; a session of its own, as the status says.
