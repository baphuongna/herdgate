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
