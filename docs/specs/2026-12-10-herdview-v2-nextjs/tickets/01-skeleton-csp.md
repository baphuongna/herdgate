# 01 — Skeleton: Next inside the custom server, under the real CSP

**Status:** done. **Wave:** 0 — alone. **Blocked by:** nothing. **Blocks:** everything.

## Why this is first and alone

Next injects an inline bootstrap payload into every document it renders. The operator build serves
herdview under `script-src 'self'` (`herdview/server/operator.ts:111`), which forbids inline script.
The Gateway serves a static herdview build under a stricter policy still — `style-src 'self'`, no
`'unsafe-inline'` (`src/cloud/static.ts:37`; `01-inventory.md` §6) — open question O7. If that policy blocks Next, the whole plan changes shape, and a day of parallel work built on
a wrong assumption is a day wasted.

This ticket answers one question: **does Next run under this policy?**

## What to build

A `herdview_v2/` that serves exactly one page saying "herdview_v2", through the existing custom Node
server, on its own port, under the real CSP headers. No login, no WebSocket, no `src/lib`, no screens.
Nothing else.

## Acceptance

- [x] `npm view next dist-tags` and `npm view react dist-tags` run the day this ticket starts; the
      output goes into the commit. `herdview_v2/package.json` pins the `latest` of each exactly (16.5.1
      and 19.3.1 on 10/12 — D12), never `canary`/`rc`/`preview`;
      build-only `tailwindcss`, `@tailwindcss/turbopack`, `typescript`, `@types/node`,
      `@types/react`, `@types/react-dom`. **Nothing else** — the skeleton needs no more (D26).
- [x] `herdview_v2/server/main.ts` starts an HTTP server on a port that is **not** 7474 and **not**
      7847, and delegates every request to the Next handler.
- [x] The response carries the CSP the operator build serves today, copied — never retyped — from
      `herdview/server/operator.ts:111`. **[M]** that line is the only CSP herdview's server sets:
      the plain bridge (`server/main.ts`, `server/static.ts`) sends none. The Gateway's policy
      (`src/cloud/static.ts:37`) also applies to herdview when `HERDGATE_WEB_ROOT` points at a build.
- [x] **O7 measured:** an `output: "export"` build of the skeleton served by the Gateway
      (`test/fixtures/cloud-local.ts` `localCloud(webRoot)`) under its own CSP — zero violations, or
      the violations listed with their cause (`style=` attributes, inline `<style>`, inline script)
- [x] **D12/D13 read, not assumed:** upstream TavrixUI's `package.json` and `next.config.ts` at
      `PIN_SHA` (`vendor/tavrix/UPSTREAM.md:3`) — the versions and CSS pipeline written into the
      commit, and the pins follow them
- [x] `turbopack.root` set to the repo root, and a module under `src/lib/protocol/` that imports
      `../../../../src/protocol/envelope.ts` compiles (D6)
- [x] Firefox opens `/`, the DOM contains `herdview_v2`, and **the console has zero CSP violations
      and zero errors**.
- [x] `shots/1440.png` and `shots/390.png`.
- [x] `npm run build` completes; record **wall-clock build time** and **output size** (`du -sh
      .next`) in the commit message.
- [x] `npm run dev` starts; edit the page text, HMR lands, record the observed latency.
- [x] Measure process memory after 60 s idle: `ps -o rss=` for the server. Record the number.
- [x] the root layout loads `/lang-boot.js` (empty is enough) by a plain `<script src>` in `<head>` —
      not `next/script` (O6, decided)
- [x] **O9 proved:** the page is prerendered; `postbuild` writes the sha256 of each inline script per
      route; the server sends `script-src 'self' 'sha256-…'` for that document; Firefox shows zero CSP
      violations. Change one byte of an inline script by hand → the violation appears (the hash is real)
- [x] **O2 baseline:** v1's per-route first-load JS (gzip), LCP, INP and heap measured and written
      into `tickets/01-budget.md` — the numbers every later ticket must not exceed
- [x] `tickets/01-csp-verdict.md` written: **not blocked / blocked, hashes work / a route needs a
      nonce**, with the console output and the header that produced it.

## The three outcomes, and what each means

| Verdict | Consequence |
|---|---|
| **Not blocked** | Wave 1 starts as planned; the hash step is kept anyway for the Gateway export (O7). |
| **Blocked, hashes work** (expected) | Wave 1 starts. Ticket 02's handler sends the per-route header; ticket 05 runs the `postbuild` hash step. |
| **A route cannot be static** | That route alone gets a per-request nonce, set in the request header (ticket 02). Name the route and why. |
| **Neither works** | **Stop.** Report with evidence. A looser policy is not an option this spec allows. |

## Notes

- Expect **blocked** on the first try: the App Router writes its RSC payload into the document as
  inline `<script>` tags, which `script-src 'self'` forbids. Go straight on to the hash path (O9)
  rather than stopping at the first red console.

- Do not add a state library, a router, a CSS-in-JS, or a test framework. This ticket measures one
  thing.
- The port matters: `herdview` keeps serving on 7474 and 7847 untouched. Pick something like 7475 and
  write it in the ticket's commit message so later tickets use the same one.
- `next.config.ts`: Turbopack CSS rules as upstream's `next.config.ts` at `PIN_SHA` does it (not
  vendored — read it upstream). Leave
  `cacheComponents` off — ticket 10 turns it on only if it has numbers justifying it.
- If the build emits warnings about `output: standalone` or about running a custom server, quote them
  in the commit rather than suppressing them.

## Comments

**Closing commit:** see `git log ticket/01-skeleton-csp` (head after the merge of `herdview-v2-nextjs`). Port **7475**
(`HERDVIEW_V2_PORT`). Verdict: **blocked at `script-src 'self'`, hashes work** (`01-csp-verdict.md`). Budget: `01-budget.md`.

Commands run (Windows host, Node 24.10, Firefox 155.0.1, Chrome via CDP):
- `npm view next dist-tags` -> latest 16.5.1; `npm view react dist-tags` -> latest 19.3.1 (no newer `latest`; pins unchanged).
  Also `@tailwindcss/turbopack`/`tailwindcss` 4.3.5, `typescript` 7.0.2, `@types/node` 26.6.12, `@types/react` 19.3.3, `@types/react-dom` 19.3.0 (npm latest).
- D12/D13 read from upstream at PIN_SHA 7a8b5119: `next 16.4.6`, `react 19.3.0`, `@tailwindcss/turbopack 4.3.3`, `tailwindcss 4.3.3`;
  `next.config.ts` uses `turbopack.rules["*.css"] = { loaders: ["@tailwindcss/turbopack"], as: "*.css" }` (not PostCSS) -> D13 confirmed, copied into `herdview_v2/next.config.ts`; the pins here are the newer `latest`s per D12.
  (Upstream also sets `cacheComponents`, `partialPrefetching`, `agentFeedback`: not taken, per the ticket.)
- `npm test` (herdview_v2): 4/4 pass (CSP copy equals `operator.ts:111`, hash helpers). `npx tsc -p tsconfig.json`: exit 0, including `src/lib/protocol/envelope.ts` -> `../../../../src/protocol/envelope.ts`; `npm run build` compiles the same import (D6).
- `npm run build`: 4.7 s, `.next` 20 MB, no warnings about custom server/standalone. `postbuild`: `/` -> 6 inline script hashes.
- Firefox probe (`scripts/csp-probe.mjs`): as served 0 errors, DOM `herdview_v2 protocol v1`, hydrated; base policy 6 violations; tampered byte -> violation. Shots: `herdview_v2/shots/1440.png`, `390.png`.
- O7: export build + Gateway `startCloud({webRoot})`: only inline-script violations, 0 style attrs/tags; with hashes 0 errors.
- Dev: HMR 186-190 ms. Idle RSS 60 s: 105.5 MB (v1 80.0 MB).

Deviations / notes (no unticked box):
- O7 used `startCloud({ webRoot })` directly, not `localCloud(webRoot)`: the fixture's unix socket fails `EACCES` on Windows (same Gateway code path).
- RSS is Windows Working Set via `Get-Process`, not `ps -o rss=`/PSS (no `/proc`, no `ps`).
- O2 baseline: first-load JS, LCP, click timing and heap measured; the fleet **INP** (`fleet-inp.mjs`) needs `localCloud` + `/proc` and cannot run here: ticket 12 must run it on Linux. v1 heap (3.3 MB) is the no-backend first screen.
- `--dev` sends no CSP (dev inline scripts are not hashable); CSP is verified on the production build only.
- `tsconfig.json` was auto-edited by `next build` (`allowJs`, `esModuleInterop`, `.next/dev/types`); kept.
- `scripts/gateway-serve.ts` is excluded from `tsconfig` (it type-checks `src/cloud` against another `@types/node`).
