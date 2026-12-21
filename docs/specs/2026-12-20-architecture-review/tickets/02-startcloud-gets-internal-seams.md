# 02 — `startCloud` gets internal seams

**Status:** done
**Wave:** 2
**Blocked by:** —
**Blocks:** —

`startCloud` is 2,193 lines in one function (`src/cloud/gateway.ts:205–2397`); its interface is small
(`CloudConfig`, the `Cloud` handle) and stays. `CloudConfig` mixes product configuration with about ten
test seams and tunables.

- [x] The HTTP routes, the agent leg, the device leg, pairing, the abuse limits and room-stream resume
      each live in a named module under `src/cloud/` behind a context object; no function in
      `src/cloud/gateway.ts` is longer than 300 lines.
- [x] `CloudConfig` keeps its fields; the test seams and tunables are grouped in one nested object with a
      documented default, and `src/cloud/main.ts` maps the environment onto it in one place.
- [x] The behaviour tests that exercise the cloud through `startCloud` are unchanged in what they assert
      and green; the root suite is 0 fail.
- [x] Cold `npm run check` is 0 errors.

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

## Closing — 2026-12-21

Branch `startcloud-seams`, commit `5cf4a30e` (then merged with origin/main's `47618038`, tip `ed16d888`).
No behaviour change: the cloud suite is 212 — 207 pass / 0 fail / 5 skipped (75 s baseline and again
after); the root suite 1,158 — 1,139 / 0 / 19 (770 s); herdview_v2 1,997 — 1,981 / 0 / 16; both cold
typechecks 0 errors.

- `src/cloud/gateway.ts` 2,400 → 256 lines: `startCloud` is 111 lines of wiring. `CloudConfig`, `Cloud`,
  `WakeNote` and `startCloud` are its exports, as before. Measured by the same AST measure that named the
  2,193 lines (`evidence/startcloud-deps.mjs`): no function in `gateway.ts` over 300; longest is
  `startCloud` 111 (`server` was 470 and `attachDevice` 441).
- The context: `src/cloud/context.ts` (`createCloudContext(cfg) -> CloudBase`, the tables, the `let`
  state as context properties, `CloudContext = CloudBase & …parts`); one factory per part, in its own
  module: `makeRefusals` (`refusals.ts`), `makeLimits` (`limits.ts`), `makeHold` (`hold.ts`),
  `makeStreams` (`streams.ts`), `makeViews` (`views.ts`), `makePairHost` (`pair-host.ts`),
  `makePairOffers` (`pair-offers.ts`), `makeWs` (`ws.ts`), `makeHttp` (`http.ts`), `makeAgentLeg`
  (`legs/agent.ts`), `makeBridgeLeg` (`legs/bridge.ts`), `makeSshWsLeg` (`legs/ssh-ws.ts`),
  `makeDeviceLeg` (`legs/device.ts`). A part reads another's function off `ctx` at call time.
- Inside the two biggest: `makeHttp` carries the handler's three route groups as functions
  (`agentRoutes` 72, `deviceRoutes` 140, `adminRoutes` 129 lines) plus `ownerWrite`/`roomOf`/`deviceOf` and
  the request helpers over `ctx`; `makeDeviceLeg` carries `proveHello`, `provePropose`, `admit`,
  `onDeviceFrame` and `attachDevice` (176), its socket's ten `let`s one `DeviceSocket`. Still over 300
  lines as one factory each (`makeHttp` 477, `makeDeviceLeg` 452 — the handler's blocks and the leg's
  helpers); they are one module per leg, and the ticket's measure is `gateway.ts`.
- The tunables: `src/cloud/tunables.ts` — `CloudTunables`, `CLOUD_TUNABLES` (the documented default, frozen,
  no environment), `resolveTunables(cfg)`. `CloudConfig` keeps every field and gains
  `tunables?: Partial<CloudTunables>`. A flat field still works and wins over the nested object when both
  set the same thing; `logBudget` and `sshTunnelLimits` keep their top-level place too, merged field by
  field. `startCloud` reads no environment variable: `src/cloud/main.ts` maps `HERDGATE_STALL_MS` onto
  `tunables.stallMs` (gateway.ts used `stallMsFromEnv()` before); every other tunable keeps its default.
  `test/cloud-tunables.test.ts` is new (4 / 4).
- The tests: the cloud behaviour tests (41 files through `startCloud`, 212 tests) are unchanged. Three
  source-text tests now read the modules the code moved to and assert the same things: `frame-shapes`
  (per-leg files, one message handler each), `web-devicekey` (the key codes in `legs/device.ts` + `keys.ts`),
  `web-pair-phone` (the proposal closes/failures in `pair-offers.ts` + `legs/device.ts`).
- How it was made: a TypeScript-checker codemod (scratch, not committed) moved each statement of
  `startCloud` to its module and rewrote only names that resolve to `startCloud`'s own declarations; the
  emitted modules are hand-checked, the codemod is gone. Gate at the tip `ed16d888` after merging
  origin/main: cold root check 0 errors, cloud suite 212 / 207 / 0 / 5, windows-cli 7 / 7.
