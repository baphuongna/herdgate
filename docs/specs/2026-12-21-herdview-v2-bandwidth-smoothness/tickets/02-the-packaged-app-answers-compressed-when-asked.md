# 02 — The packaged app answers compressed when asked

**Status:** claimed
**Wave:** 1
**Blocked by:** —
**Blocks:** —

The origin does not compress: for one JS file requested with `Accept-Encoding: br, gzip` the live server answered
780,997 B with no `content-encoding` (measured 2026-12-21 on `127.0.0.1:7475`). Cloudflare compresses on the way to
the browser, but the leg from this machine to Cloudflare carries the raw bytes: 2.67 MB per first load, and the RSC
payloads of every in-app navigation (882 files, 21.7 MB raw in the payload) the same way.

## Decision

`server/static-app.ts` compresses on demand, once per file per process: brotli (quality 9) when the request's
`Accept-Encoding` names `br`, else gzip (level 9) when it names `gzip`, else the file as it is. Text types only
(`text/*`, JavaScript, JSON, `application/manifest+json`, `image/svg+xml`), bodies of 1 KB or more, compressed in the
threadpool (never a `*Sync` call on the bridge's thread), kept in a cache of at most 64 MB and compressed again when
the file's size or mtime changes. A compressed answer carries `content-encoding` and `vary: accept-encoding`; the
cache tier and the CSP of the answer do not change. The package does not grow: pre-compressed files were costed
(13.0 MB brotli + 15.0 MB gzip for 59.1 MB of text) and dropped.

## Acceptance (done when)

- [ ] `GET` a 50 KB `.js` with `accept-encoding: br`: 200, `content-encoding: br`, the body inflates to the file, `content-length` is the compressed size, `vary: accept-encoding`; the cache tier and the CSP are what they were.
- [ ] `gzip` → gzip; `gzip, br` → brotli; no header, or `identity` → the file as it is, with `vary: accept-encoding`.
- [ ] A file under 1 KB and a `.woff2` are never compressed.
- [ ] `HEAD` with `accept-encoding: br` answers the same headers and no body.
- [ ] The 404 document follows the same rule and keeps `no-cache` and the `_not-found` CSP.
- [ ] The second ask for a file is served from the cache (the compressor is called once: injected in the test); two concurrent first asks share one compression.
- [ ] No `*Sync` compression call on the serving path.
- [ ] `npm run typecheck` clean; `test/static-app.test.ts` green.

## Comments

- 2026-12-21 23:35 ICT — claimed: worker `1c390ef8` on branch `bw-02-compress`, model `chiase/deepseek-v4.1-flash`, thinking max (brief `briefs/02-the-packaged-app-answers-compressed-when-asked.md` beside this ticket). The lead verifies on that branch and closes the ticket at merge.

- 2026-12-22 00:40 ICT — accepted: worker `1c390ef8`, `6e1ec467` on `bw-02-compress`. The first run, at thinking max,
  ended in `response_limit` before touching a file; the lead reopened it at thinking `high` (told the owner). Four
  files as the brief (`server/compress-cache.ts`, `server/static-app.ts`, two tests). The lead re-ran both test files
  (20/20). On the integration build (`bandwidth-smoothness`), 46 scripts and stylesheets of `/`: 2,651,972 B raw →
  607,000 B brotli (4.4×) and 661,606 B gzip; the first pass over all 46 took 1.42 s, the slowest file 112 ms, the
  second pass 0.03 s; the documents and RSC payloads 100,206 → 15,926 B; cache tier and CSP equal to the plain answer.
  Merged into `bandwidth-smoothness` (`7ae826c4`).
