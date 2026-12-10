# 02 — The bridge and the socket, through Next

**Wave:** 1 — parallel with 03, 05. **Blocked by:** 01. **Blocks:** 07.

## What to build

The existing `createBridge()` running behind the Next handler, with `/ws` alive and authenticated
exactly as today. This is the highest-risk *architectural* ticket: Next has no first-class WebSocket
API, and herdview's whole value is a long-lived authenticated socket.

## The seam

`herdview/server/operator.ts:186-196` already exposes the two hooks this needs:

```ts
access.http(req, res, serve)   // v1: serve(pathname) reads dist/
access.upgrade(req)            // host, url === "/ws", origin, secure(req), then the lease
```

v2 changes **one** thing: `access.http` calls the Next handler instead of the static reader.
`access.upgrade` is copied unchanged. If a line in `access.upgrade` changes, that is a defect in this
ticket.

## Acceptance

- [ ] `herdview_v2/server/` holds a copy of `herdview/server/**`; `createBridge()` is unchanged
      (verify with a diff, and put the diff in the commit message — expected: empty)
- [ ] HTTP and upgrade are both served by the same process on the ticket-01 port
- [ ] `/ws` upgrade succeeds with a valid session cookie; **count one `hello` → first byte
      round-trip** and record the milliseconds
- [ ] Upgrade is **refused** when: `Host` does not match, `req.url` is not `/ws`, `Origin` does not
      match, `secure` is wrong, or the lease is not held. Five negative cases, each asserted.
- [ ] Operator login flow unchanged: `POST /__operator/login`, `GET /__operator/session`, cookie
      `__Host-herdview_operator`, rate limit. Same requests, same responses.
- [ ] `next build` output is served **without** the Next dev server in production mode
- [ ] A reload mid-attach returns to the same pane (the client-side half is 05's; this ticket proves
      the socket survives the page load it triggers)
- [ ] If ticket 01 said a CSP nonce is needed: the nonce is minted per response in `access.http` and
      appears in both the header and the document

## Notes

- `server/static.ts` (121 lines, three cache tiers: `.html` no-cache, hashed assets immutable 1 y,
  rest 3600 s) is replaced by Next's own static serving. **Check the cache headers on a hashed asset
  and on an HTML document** and write both into the commit — a cache-tier regression is invisible
  until it burns someone.
- The device store (`server/device-store.ts`, 162 lines) and the operator password path are untouched.
- Do not "improve" the upgrade gate while copying it. Copy, then measure.
