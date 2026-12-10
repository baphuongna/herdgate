# 01 — Skeleton: Next inside the custom server, under the real CSP

**Wave:** 0 — alone. **Blocked by:** nothing. **Blocks:** everything.

## Why this is first and alone

Next injects an inline bootstrap payload into every document it renders. The Gateway and the operator
both serve herdview under `script-src 'self'` (`herdview/index.html:26-31`), which forbids inline
script. If that policy blocks Next, the whole plan changes shape, and a day of parallel work built on
a wrong assumption is a day wasted.

This ticket answers one question: **does Next run under this policy?**

## What to build

A `herdview_v2/` that serves exactly one page saying "herdview_v2", through the existing custom Node
server, on its own port, under the real CSP headers. No login, no WebSocket, no `src/lib`, no screens.
Nothing else.

## Acceptance

- [ ] `herdview_v2/package.json` pins `next 16.4.6`, `react 19.3.0`, `react-dom 19.3.0`, and
      `@tailwindcss/turbopack`. **No other dependency** (D26).
- [ ] `herdview_v2/server/main.ts` starts an HTTP server on a port that is **not** 7474 and **not**
      7847, and delegates every request to the Next handler.
- [ ] The response carries the same CSP header the operator build serves today. Copy it from
      `herdview/server/operator.ts` — do not retype it from memory.
- [ ] Firefox opens `/`, the DOM contains `herdview_v2`, and **the console has zero CSP violations
      and zero errors**.
- [ ] `shots/1440.png` and `shots/390.png`.
- [ ] `npm run build` completes; record **wall-clock build time** and **output size** (`du -sh
      .next`) in the commit message.
- [ ] `npm run dev` starts; edit the page text, HMR lands, record the observed latency.
- [ ] Measure process memory after 60 s idle: `ps -o rss=` for the server. Record the number.
- [ ] `tickets/01-csp-verdict.md` written: **blocked / not blocked / blocked but a nonce works**, with the
      console output and the header that produced it.

## The three outcomes, and what each means

| Verdict | Consequence |
|---|---|
| **Not blocked** | Wave 1 starts as planned. |
| **Blocked, nonce works** | Ticket 02 threads a per-response nonce through `access.http`. Add that to 02's acceptance before it starts. |
| **Blocked, nonce insufficient** | **Stop.** Report with evidence. The options are a hash regenerated at `postbuild` or a loosened policy, and loosening is a decision the owner makes, not this ticket. |

## Notes

- Do not add a state library, a router, a CSS-in-JS, or a test framework. This ticket measures one
  thing.
- The port matters: `herdview` keeps serving on 7474 and 7847 untouched. Pick something like 7475 and
  write it in the ticket's commit message so later tickets use the same one.
- `next.config.ts`: Turbopack CSS rules as `vendor/tavrix/next.config.ts:22-28` does it. Leave
  `cacheComponents` off — ticket 09 turns it on only if it has numbers justifying it.
- If the build emits warnings about `output: standalone` or about running a custom server, quote them
  in the commit rather than suppressing them.
