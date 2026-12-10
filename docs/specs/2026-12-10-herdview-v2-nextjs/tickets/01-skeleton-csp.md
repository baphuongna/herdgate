# 01 — Skeleton: Next inside the custom server, under the real CSP

**Status:** ready-for-agent. **Wave:** 0 — alone. **Blocked by:** nothing. **Blocks:** everything.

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

- [ ] `npm view next dist-tags` and `npm view react dist-tags` run the day this ticket starts; the
      output goes into the commit. `herdview_v2/package.json` pins the `latest` of each exactly (16.5.1
      and 19.3.1 on 10/12 — D12), never `canary`/`rc`/`preview`;
      build-only `tailwindcss`, `@tailwindcss/turbopack`, `typescript`, `@types/node`,
      `@types/react`, `@types/react-dom`. **Nothing else** — the skeleton needs no more (D26).
- [ ] `herdview_v2/server/main.ts` starts an HTTP server on a port that is **not** 7474 and **not**
      7847, and delegates every request to the Next handler.
- [ ] The response carries the CSP the operator build serves today, copied — never retyped — from
      `herdview/server/operator.ts:111`. **[M]** that line is the only CSP herdview's server sets:
      the plain bridge (`server/main.ts`, `server/static.ts`) sends none. The Gateway's policy
      (`src/cloud/static.ts:37`) also applies to herdview when `HERDGATE_WEB_ROOT` points at a build.
- [ ] **O7 measured:** an `output: "export"` build of the skeleton served by the Gateway
      (`test/fixtures/cloud-local.ts` `localCloud(webRoot)`) under its own CSP — zero violations, or
      the violations listed with their cause (`style=` attributes, inline `<style>`, inline script)
- [ ] **D12/D13 read, not assumed:** upstream TavrixUI's `package.json` and `next.config.ts` at
      `PIN_SHA` (`vendor/tavrix/UPSTREAM.md:3`) — the versions and CSS pipeline written into the
      commit, and the pins follow them
- [ ] `turbopack.root` set to the repo root, and a module under `src/lib/protocol/` that imports
      `../../../../src/protocol/envelope.ts` compiles (D6)
- [ ] Firefox opens `/`, the DOM contains `herdview_v2`, and **the console has zero CSP violations
      and zero errors**.
- [ ] `shots/1440.png` and `shots/390.png`.
- [ ] `npm run build` completes; record **wall-clock build time** and **output size** (`du -sh
      .next`) in the commit message.
- [ ] `npm run dev` starts; edit the page text, HMR lands, record the observed latency.
- [ ] Measure process memory after 60 s idle: `ps -o rss=` for the server. Record the number.
- [ ] the root layout loads `/lang-boot.js` (empty is enough) by a plain `<script src>` in `<head>` —
      not `next/script` (O6, decided)
- [ ] **O9 proved:** the page is prerendered; `postbuild` writes the sha256 of each inline script per
      route; the server sends `script-src 'self' 'sha256-…'` for that document; Firefox shows zero CSP
      violations. Change one byte of an inline script by hand → the violation appears (the hash is real)
- [ ] **O2 baseline:** v1's per-route first-load JS (gzip), LCP, INP and heap measured and written
      into `tickets/01-budget.md` — the numbers every later ticket must not exceed
- [ ] `tickets/01-csp-verdict.md` written: **not blocked / blocked, hashes work / a route needs a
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
