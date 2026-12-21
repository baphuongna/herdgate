# 01 — A hashed asset may outlive the session in a cache; nothing else may

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

Opening the public site fetches 48 files (2.67 MB raw, about 0.56 MB brotli) every time, because behind the operator
every answer is `private, no-store`: the access layer passes that override for each request (`bridge.ts:230`) and
`pinCacheControl` (`bridge.ts:114`) turns every later write of `cache-control` into a no-op. The rule was written for
pages: a cached page could outlive a login (`test/operator.test.ts:88`, "cannot outlive the session in a cache"). A
file under `/_next/static/` is not a page: its name carries a content hash and its body is the build's public code,
the same bytes the npm package ships. The plain bridge already gives it `public, max-age=31536000, immutable`
(`app-policy.ts`, `CACHE_HASHED`).

## Decision

Behind the access layer, a `GET`/`HEAD` of `/_next/static/<file with an extension>` that exists keeps `CACHE_HASHED`.
Every other answer keeps `private, no-store`, and the pin no longer covers an error: an answer of status 400 or more
is `private, no-store` whatever was pinned. The plain bridge does not change. Cloudflare's edge may now cache hashed
assets (`cf-cache-status: HIT` on a repeat load): accepted, they are public code. The shell worker keeps passing
through, since `/shell.json` stays `no-store`.

## Acceptance (done when)

- [x] Operator, `GET` an existing `/_next/static/…` file: `cache-control: public, max-age=31536000, immutable`; `HEAD` the same.
- [x] Operator, `GET /_next/static/nope.js`: 404 with `cache-control: private, no-store`.
- [x] Operator, a handler that answers 500 for a hashed path: `cache-control: private, no-store`.
- [x] Operator: `/`, `/manifest.webmanifest`, `/sw.js`, `/shell.json`, `/nope`, `/machines/abc`: `private, no-store`, as today.
- [x] A handler that writes `cache-control` four ways behind the operator still cannot loosen a pinned answer.
- [x] The plain bridge's three tiers and the per-document CSP are unchanged.
- [x] The rule has tests that run without a build (the existing `bridge-app.test.ts` needs `.next/BUILD_ID` and is skipped in a fresh checkout): a new test file with a stub handler behind `createOperator`, plus a unit test of the predicate.
- [x] `npm run typecheck` clean; `test/bridge-app.test.ts`, `test/operator.test.ts`, `test/bridge-server.test.ts` updated to the new rule.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `7ad6b5fb` on branch `bw-01-cache`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/01-a-hashed-asset-may-outlive-the-session.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 02:20 ICT — measured through a real operator on the integration branch: two private operators started
  from this tree (after) and from the deployed 0.23.0 package (before), each behind a local TLS front that adds the
  tunnel's two headers, with passwords made for the test; Firefox signed in, loaded `/w`, reloaded. Before: a hashed
  script came `private, no-store`, and the reload took 52 files, 3,057,107 B, from the network again. After: the same
  script `public, max-age=31536000, immutable`, and the reload took 3 files, 6,407 B; the document stayed
  `private, no-store`. On the public site the before number is about 560 KB after Cloudflare. Not seen: the owner's
  own operator and the real tunnel (the lead may not use the owner's password).

- 2026-12-22 02:50 ICT — done: worker commit `d0e9f65b` on `bw-01-cache`, merged into `bandwidth-smoothness` (`528f59c8`) with the lead's `73846975` (the plain bridge keeps its hashed tier for any `/_next/static/` path), then into `main` in the merge `ed2d2bce`. Commands and results: `test/access-cache.test.ts` 7/7; the bridge, operator and CSP-hash tests 33/33 on a server build (the operator's hashed asset immutable, a document `private, no-store`, the CSP per document); in a browser through a test operator a reload took 6,407 B where 0.23.0 took 3,057,107 B.
