# 09 — The operator window can run from the package

**Status:** needs-triage
**Wave:** —
**Blocked by:** —
**Blocks:** —

Found while doing ticket 01: `tsconfig.view.json` compiles `herdview_v2/server/main.ts` only, so the npm
package carries the local bridge but not the operator window — the public share behind a Cloudflare
Tunnel — which is why that unit has to run from a checkout. Ticket 01 pins it to a clean build of the tag
instead; this ticket is the step after.

- [ ] `herdview_v2/server/operator-main.ts` is compiled into `dist/view-v2/` and serves the static build
      (the password gate, the resident window and the expiry unchanged).
- [ ] `windows/install-cli.mjs` stages it with the rest; the release-shape tests say so.
- [ ] The operator unit on this machine runs it from a pinned release.

Needs the owner's triage: it changes the package again (a release).

## Comments — 2026-12-21

Not done; two facts measured while ticket 01 was prepared, so the next estimate is shorter:

- `herdview_v2/server/operator.ts:58` — `createOperator({ core, handler, … })` already takes the Next
  `handler` as a parameter, and `operator-main.ts:30` builds it with `app.handler` from the same
  `buildCore()` the main server uses. Packaging the operator is therefore an entry-point and staging
  change, not a redesign.
- `tsconfig.view.json` compiles `herdview_v2/server/main.ts` only; `windows/install-cli.mjs` `inputs()`
  stages `dist/view-v2/herdview_v2/server/main.js` only. The path: add `operator-main.ts` to that
  tsconfig and to the staging manifest (with the main.js the operator imports beside it), extend the
  release-shape test, and repoint the operator unit as ticket 01 did for the main one. Half a day with
  its gate; it changes the Windows staging list, so it gets its own full run.
- Until then the operator unit runs the tag's TypeScript from the worktree (ticket 01).
