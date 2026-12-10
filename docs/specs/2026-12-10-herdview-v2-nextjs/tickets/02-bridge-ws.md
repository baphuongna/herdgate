# 02 — The bridge and the socket, through Next

**Status:** ready-for-agent. **Wave:** 1 — parallel with 03, starts after 05's first commit (the verbatim `src/lib` copy: `server/bridge.ts:6` and `adapter/core.ts:16-19` import `../src/lib/protocol/`). **Blocked by:** 01, 05 (first commit). **Blocks:** 06, 07.

## What to build

The existing `createBridge()` running behind the Next handler, with `/ws` alive and authenticated
exactly as today. This is the highest-risk *architectural* ticket: Next has no first-class WebSocket
API, and herdview's whole value is a long-lived authenticated socket.

## The seam

`access.http` never reads files: it is handed `serve`, a closure built inside `createBridge`
(`herdview/server/bridge.ts:160-193`) that answers health, credentials and `/__operator/*`, then calls
`serveStatic` (`:185`) with the operator's `cacheOverride`. The plain bridge (`main.ts:40`) has no
`access`. So the seam is **one new option, `handler`, on `createBridge`** (D9), called where
`serveStatic` is called. `access.http` and `access.upgrade` are copied unchanged; a changed line in
either is a defect in this ticket.

## Acceptance

- [ ] `herdview_v2/server/` holds a copy of `herdview/server/**`; the diff is exactly: the `handler`
      option in `bridge.ts` (and the `cacheOverride` re-applied over Next's headers), `main.ts` and
      `operator-main.ts` building the handler instead of requiring `dist/index.html`
      (`operator-main.ts:20`). Put the diff in the commit
- [ ] `access.http` and `access.upgrade` in `operator.ts`: diff empty
- [ ] `/herdview/health`, `/herdview/credentials`, `/__operator/session` answered by the bridge, not
      Next — same status and headers as v1
- [ ] **`no-store` survives:** on the operator origin a hashed `/_next/static/` asset, `shell.json`
      and a document all carry `private, no-store`; on the plain bridge they carry the three tiers
      v1 had (`.html` no-cache, hashed immutable, rest 3600 s) or the difference is written down
- [ ] **dev mode:** `next({ dev: true })` behind the plain bridge — an edit hot-reloads; the bridge
      passes non-`/ws` upgrades to Next's upgrade handler in dev only; the operator refuses dev mode
      (user story 29)
- [ ] HTTP and upgrade are both served by the same process on the ticket-01 port
- [ ] `/ws` upgrade succeeds with a valid session cookie; **count one `hello` → first byte
      round-trip** and record the milliseconds
- [ ] Upgrade is **refused** when: `Host` does not match, `req.url` is not `/ws`, `Origin` does not
      match, `secure` is wrong, or the lease is not held. Five negative cases, each asserted.
- [ ] Operator login flow unchanged: `POST /__operator/login`, `GET /__operator/session`, cookie
      `__Host-herdview_operator`, rate limit. Same requests, same responses.
- [ ] `next build` output is served **without** the Next dev server in production mode
- [ ] A reload mid-attach: the socket closes cleanly and a new one attaches (this ticket); the page
      returning to the same pane is 07's acceptance (user story 3)
- [ ] the handler sends each prerendered document with its own `script-src 'self' 'sha256-…'`, read
      from the hash file ticket 05's `postbuild` writes (O9); a test changes one hash → the page
      reports a violation
- [ ] Only if ticket 01 named a route that cannot be static, for that route: minted per request, written into the **request's**
      `content-security-policy` header before the handler runs (Next reads the nonce from the request,
      not the response) and into the response header; it appears in the document

## Notes

- `server/static.ts` (121 lines, three cache tiers: `.html` no-cache, hashed assets immutable 1 y,
  rest 3600 s) is replaced by Next's own static serving. **Check the cache headers on a hashed asset
  and on an HTML document** and write both into the commit — a cache-tier regression is invisible
  until it burns someone.
- The device store (`server/device-store.ts`, 162 lines) and the operator password path are untouched.
- Do not "improve" the upgrade gate while copying it. Copy, then measure.
