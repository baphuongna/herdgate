# 02 — The bridge and the socket, through Next

**Status:** done. **Wave:** 1 — parallel with 03, starts after 05's first commit (the verbatim `src/lib` copy: `server/bridge.ts:6` and `adapter/core.ts:16-19` import `../src/lib/protocol/`). **Blocked by:** 01, 05 (first commit). **Blocks:** 06, 07.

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

- [x] `herdview_v2/server/` holds a copy of `herdview/server/**`; the diff is exactly: the `handler`
      option in `bridge.ts` (and the `cacheOverride` re-applied over Next's headers), `main.ts` and
      `operator-main.ts` building the handler instead of requiring `dist/index.html`
      (`operator-main.ts:20`). Put the diff in the commit
- [x] `access.http` and `access.upgrade` in `operator.ts`: diff empty
- [x] `/herdview/health`, `/herdview/credentials`, `/__operator/session` answered by the bridge, not
      Next — same status and headers as v1
- [x] **`no-store` survives:** on the operator origin a hashed `/_next/static/` asset, `shell.json`
      and a document all carry `private, no-store`; on the plain bridge they carry the three tiers
      v1 had (`.html` no-cache, hashed immutable, rest 3600 s) or the difference is written down
- [x] **dev mode:** `next({ dev: true })` behind the plain bridge — an edit hot-reloads; the bridge
      passes non-`/ws` upgrades to Next's upgrade handler in dev only; the operator refuses dev mode
      (user story 29)
- [x] HTTP and upgrade are both served by the same process on the ticket-01 port
- [x] `/ws` upgrade succeeds with a valid session cookie; **count one `hello` → first byte
      round-trip** and record the milliseconds
- [x] Upgrade is **refused** when: `Host` does not match, `req.url` is not `/ws`, `Origin` does not
      match, `secure` is wrong, or the lease is not held. Five negative cases, each asserted.
- [x] Operator login flow unchanged: `POST /__operator/login`, `GET /__operator/session`, cookie
      `__Host-herdview_operator`, rate limit. Same requests, same responses.
- [x] `next build` output is served **without** the Next dev server in production mode
- [x] A reload mid-attach: the socket closes cleanly and a new one attaches (this ticket); the page
      returning to the same pane is 07's acceptance (user story 3)
- [x] the handler sends each prerendered document with its own `script-src 'self' 'sha256-…'`, read
      from the hash file ticket 05's `postbuild` writes (O9); a test changes one hash → the page
      reports a violation
- [x] Only if ticket 01 named a route that cannot be static, for that route: minted per request, written into the **request's**
      `content-security-policy` header before the handler runs (Next reads the nonce from the request,
      not the response) and into the response header; it appears in the document

## Notes

- `server/static.ts` (121 lines, three cache tiers: `.html` no-cache, hashed assets immutable 1 y,
  rest 3600 s) is replaced by Next's own static serving. **Check the cache headers on a hashed asset
  and on an HTML document** and write both into the commit — a cache-tier regression is invisible
  until it burns someone.
- The device store (`server/device-store.ts`, 162 lines) and the operator password path are untouched.
- Do not "improve" the upgrade gate while copying it. Copy, then measure.

## Comments

**Closing commit:** the head of `ticket/02-bridge-ws` (see `git log`). Integration tip merged before closing: `fb81169c`.

**The diff against v1 (`git diff --no-index herdview/server herdview_v2/server`)**

- `bridge.ts`: `dist`/`vendor` options and the `staticFiles` import out; `handler: AppHandler` in (D9), called where `serveStatic` was; `cacheOverride` is re-applied over the handler's headers by `pinCacheControl` (it also swallows `setHeader`, `appendHeader`, `removeHeader` and a `writeHead` header object/array/pairs naming `cache-control`); new option `passUpgrades` (dev only: a non-`/ws` upgrade is left to Next's own listener); a handler failure is a 500 or a destroy, as `serveStatic`'s was.
- `operator.ts`: 4 hunks: the `OperatorOptions`/signature (`dist`, `vendor` -> `handler`), the `createBridge(...)` call, two imports. **`access.http` and `access.upgrade`: 0 changed lines** (checked on the `git diff -U0` output).
- `operator-main.ts`: no `dist`/`index.html`; builds the Next app with `createApp({ dir, dev: false })`; refuses `--dev` / `HERDVIEW_OPERATOR_DEV` before it reads anything; `HERDVIEW_OPERATOR_DIST` is replaced by the optional `HERDVIEW_OPERATOR_DIR` (default: the project); port `7475` is also refused (it is the plain bridge's).
- `main.ts`: v1's `main.ts` with `createApp` in place of `dist`; env `HERDVIEW_V2_HOST`/`HERDVIEW_V2_PORT` (7475) kept, `HERDVIEW_SCOPE/TOKEN/BACKENDS/DEV_ORIGIN` as v1; the non-loopback rule as v1; `--dev` sets `passUpgrades`.
- `static.ts`: **deleted** (Next serves). Its `/herdview/vendor/` route (catalog source, 410 text/plain) goes with it: ticket 10 re-homes it.
- **New, not carried:** `server/app-handler.ts` (`createApp`: `next({ dev, dir })`, the CSP from `.next/csp-hashes.json` incl. the `/machines/_` and `/_not-found` mappings, v1's three cache tiers; neither in dev). `server/csp.ts` and `csp-base.ts` are ticket 01's, untouched.
- `adapter/`: verbatim except `adapter/git-run.ts:46` and `adapter/tui-terminal.ts:31`, one line each: `{}` typed `NodeJS.ProcessEnv` -> `{} as NodeJS.ProcessEnv`, because Next's type shims make `NODE_ENV` required (`next build` type-checks `adapter/` through `server/`). No behaviour change.
- `package.json`: `ws` ^8.23.1 (runtime), `@types/ws` ^8.18.2 (dev): both D26-listed.
- Tests: `bridge-server`, `bridge-hardening`, `credentials-route`, `operator`, `operator-credentials`, `operator-resident` keep their assertions and take `handler: stubHandler` (`test/helpers.ts`, a handler that sets cache-control four ways) where v1 passed `dist`; `operator-resident`'s child-process test imports by file URL (a Windows path is not an ESM specifier). `server.test.ts` keeps only the layout-classification test; the static-file tests (gzip/brotli, MIME, tiers, SPA fallback, vendor) died with `static.ts`. `bridge-server`'s entry-point test now reads `HERDVIEW_V2_PORT`.
- New suites: `app-handler.test.ts` (4), `bridge-app.test.ts` (10, against the real build), `operator-main.test.ts` (1).

**Evidence** (Windows 11, Node 24.10, Firefox 155.0.1)

- `npm run typecheck` clean; `npm run build` green (8 static documents).
- `node --test test/start-app.test.ts`: 1 pass (ticket 05's box).
- Full unit run `node --test "test/*.test.ts"`: **1218 tests, 1173 pass, 41 fail, 4 skipped** (was 911 / 878 / 32 / 1). Of the 41, **none is the copy or the seam**; all are this host or another ticket: 23 `listen EACCES` on a Unix socket (Windows cannot bind the fake herdr/hc sockets: tui-backend, tui-lease, tui-robust, ndjson, transport, s6-rpc-count, cloud-gateway, hc-backend-robust, native-terminal, herdr-machines), POSIX-path assertions meeting `\` (device-store, loop-status, release-records), one symlink `EPERM`, one `spawn node.exe ENOENT` (`s6-rpc-count`, the nvm path), `i18n-lazy` (`tsc` without `.cmd`, ticket 05's note), `catalog-docs`/`catalog-imports`/`i18n-leak` import `vite` (10/12), `find` imports `@xterm` (07). They need a Linux/macOS run; do it before ticket 12's parity sign-off.
- `bridge-app.test.ts` 10/10:
  - **cache tiers, plain bridge:** document `no-cache`; `/_next/static/...` `public, max-age=31536000, immutable`; `/manifest.webmanifest` and `/lang-boot.js` `public, max-age=3600` (the three v1 tiers, same strings). Next alone would send the document `s-maxage=31536000`: that is why `createApp` re-tiers.
  - **operator:** `/`, a hashed asset, `/manifest.webmanifest`, `/sw.js`, `/shell.json` (a 404 until ticket 11 writes it), `/nope`, `/machines/abc`: every one `private, no-store`; the CSP still per-document.
  - **CSP:** `/`, `/agents`, `/w`, `/machines/host%201`, `/machines/abc?x=1` answer 200 and `/nope` 404, each with the hashes of its own inline scripts (checked by hashing the body that came back); never `unsafe-eval` or `unsafe-inline` in `script-src`.
  - **`hello` -> first byte**, 20 sockets, loopback, fake backend: min 0.31 ms, median 0.43 ms, max 2.60 ms.
  - **five negative upgrades, each alone against an all-right control (operator):** `Host` mismatch 403, url not `/ws` 400, `Origin` mismatch 403, not `secure` 403, no lease 403. Plain bridge: foreign `Origin` 403, `/other` 400, `/_next/hmr` 400 (no HMR socket in production).
  - **reload mid-attach:** socket terminated -> `core.dropDevice` once; a new socket completes `hello`; each dropped exactly once.
  - `/herdview/health` (200, `no-store`, no `x-powered-by`), `/herdview/credentials` (404 without a store), `/__operator/session` (204 plain, 401 gated) are answered by the bridge.
- Firefox through the real server (`node server/main.ts`, production): `/`, `/machines/abc`, `/nope` hydrate, 0 console errors. `scripts/csp-probe.mjs --variant tamper` (one byte changed in an inline script, hashes kept): CSP violation naming the script + `self.__next_f is undefined` + React #412, so the hash is what lets the page run.
- Dev (`node server/main.ts --dev`, plain bridge): `/` 200 with no CSP header; `/ws` `hello` answered in 10 ms; HMR through the bridge, 4 edits of `src/app/page.tsx`, Firefox DOM updated in **174-251 ms**, 0 errors (file restored, `git status` clean). The operator refuses `--dev` (`operator-main.test.ts`).

**Notes on boxes**

- "a test changes one hash -> the page reports a violation": proven in Firefox with `csp-probe --variant tamper` (above), **not** as a suite in the manifest: only a browser reports the violation. Ticket 12's parity run owns adding it.
- Nonce box: not applicable. Ticket 01 named no route that cannot be static; no nonce code was written.
- Next attaches its own `upgrade` listener on the first request (in production too; it ignores `/ws` because no output matches). In dev that listener serves HMR, so `passUpgrades` only stops the bridge from answering it with 400; `app.getUpgradeHandler()` is deliberately not called (two listeners would call `handleUpgrade` twice on one socket).

**What other tickets must know**

- Wire a server in a test with `startApp()` (it uses `createApp`, so CSP and tiers are real). Pure helpers: `documentRoute`, `cspForPath`, `cacheTier` in `server/app-handler.ts`.
- Ticket 10: `/herdview/vendor/` is gone with `static.ts`; the catalog source route comes back there.
- Ticket 11: `shell.json` and `sw.js` are plain files in `public/` for Next; on the operator they answer `private, no-store`, on the plain bridge `max-age=3600` (as v1 gave `sw.js`).
- Ticket 12: the Linux/macOS rerun of the 41 failures above.
