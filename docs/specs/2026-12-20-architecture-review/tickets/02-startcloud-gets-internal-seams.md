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
