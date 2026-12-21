# 01 — A hashed asset may outlive the session in a cache; nothing else may

**Status:** claimed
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

- [ ] Operator, `GET` an existing `/_next/static/…` file: `cache-control: public, max-age=31536000, immutable`; `HEAD` the same.
- [ ] Operator, `GET /_next/static/nope.js`: 404 with `cache-control: private, no-store`.
- [ ] Operator, a handler that answers 500 for a hashed path: `cache-control: private, no-store`.
- [ ] Operator: `/`, `/manifest.webmanifest`, `/sw.js`, `/shell.json`, `/nope`, `/machines/abc`: `private, no-store`, as today.
- [ ] A handler that writes `cache-control` four ways behind the operator still cannot loosen a pinned answer.
- [ ] The plain bridge's three tiers and the per-document CSP are unchanged.
- [ ] The rule has tests that run without a build (the existing `bridge-app.test.ts` needs `.next/BUILD_ID` and is skipped in a fresh checkout): a new test file with a stub handler behind `createOperator`, plus a unit test of the predicate.
- [ ] `npm run typecheck` clean; `test/bridge-app.test.ts`, `test/operator.test.ts`, `test/bridge-server.test.ts` updated to the new rule.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `7ad6b5fb` on branch `bw-01-cache`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/01-a-hashed-asset-may-outlive-the-session.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 02:20 ICT — measured through a real operator on the integration branch: two private operators started
  from this tree (after) and from the deployed 0.23.0 package (before), each behind a local TLS front that adds the
  tunnel's two headers, with passwords made for the test; Firefox signed in, loaded `/w`, reloaded. Before: a hashed
  script came `private, no-store`, and the reload took 52 files, 3,057,107 B, from the network again. After: the same
  script `public, max-age=31536000, immutable`, and the reload took 3 files, 6,407 B; the document stayed
  `private, no-store`. On the public site the before number is about 560 KB after Cloudflare. Not seen: the owner's
  own operator and the real tunnel (the lead may not use the owner's password).
