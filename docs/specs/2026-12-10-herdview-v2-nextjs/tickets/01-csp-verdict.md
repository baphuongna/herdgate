# 01 — CSP verdict

**Verdict: BLOCKED at `script-src 'self'`, HASHES WORK.** No route needs a nonce (the skeleton's one route is
static). No looser policy was used anywhere. Firefox 155.0.1, 10/12/2026, port 7475.

## What was run

`herdview_v2/scripts/csp-probe.mjs` (Firefox over the existing WebDriver BiDi harness, 1440 and 390 viewports;
console `error` entries captured). Variants go through a rewriting proxy; the server itself is never loosened.

| # | Variant | Policy `script-src` | Hydrated | Console errors |
|---|---|---|---|---|
| 1 | `--variant base` (hashes stripped) | `'self'` | no | **6 CSP violations**, one per inline script, each naming its `sha256-…` |
| 2 | as served by `herdview_v2/server/main.ts` | `'self' 'sha256-…' ×6` | yes | **0** |
| 3 | `--variant tamper` (one byte added to the first inline script, hashes kept) | `'self' 'sha256-…' ×6` | no | CSP violation on the changed script + `self.__next_f is undefined` + React #412 — the hash is real |

Row 1 console line (x6, different hash each):
`Content-Security-Policy: The page's settings blocked an inline script (script-src-elem) from being executed because it violates the following directive: "script-src 'self'". Consider using a hash ('sha256-wS7UXbi6x4/WKo4d9WVf6fvipu1ErfQK0bib7uFx8sw=') or a nonce.`

Header row 2 (`curl -si http://127.0.0.1:7475/`): the operator policy, copied from `herdview/server/operator.ts:111`
into `server/csp-base.ts` by `sed` (never retyped; `test/csp.test.ts` fails if the two drift), with the
document's hashes added to `script-src` only:
`default-src 'none'; script-src 'self' 'sha256-wS7U…' 'sha256-OBTN…' 'sha256-Lg5F…' 'sha256-Iu7t…' 'sha256-E7rC…' 'sha256-y5R5…'; worker-src 'self'; style-src 'self' 'unsafe-inline'; …`

Hashes come from `postbuild` (`scripts/postbuild.ts`) → `.next/csp-hashes.json`, per route; `/` has 6 inline
scripts (all `self.__next_f.push(...)` RSC payload).

## O7 — the Gateway's stricter policy (`script-src 'self'; style-src 'self'`)

`next build` with `HERDVIEW_V2_EXPORT=1` (`output: "export"`, `out-next/`), served by the real Gateway
(`startCloud({ webRoot })`, `scripts/gateway-serve.ts`).

**Deviation:** `localCloud(webRoot)` could not be used — it binds a unix socket for its fake herdr backend and
fails `EACCES` on this Windows host. It wraps the same `startCloud({ webRoot })` call; the static path under test
is identical.

- As served today (no hashes): 6 violations, **all inline scripts**, nothing else.
- Exported HTML contains **0 `style="…"` attributes and 0 `<style>` tags** (grep of `out-next/index.html`; Tailwind
  is a linked stylesheet). No `style-src` violation.
- Same document with its own hashes added to `script-src` (`--variant hash`, what ticket 11's `static.ts` edit
  would send): **0 errors, hydrated**.
- After hydration the DOM has 1 `style` attribute, set by script through CSSOM (not blocked by `style-src`;
  `style-src` only blocks parsed/`setAttribute` styles). Ticket 11's build check on exported HTML stays valid;
  views that call `setAttribute("style", …)` would still be blocked under the Gateway policy.

**O7 outcome: holds** — the Gateway can serve the export with a small `static.ts` hash edit; no change of shape.

## What the next tickets must know

- Ticket 02's handler: for a GET, look up `.next/csp-hashes.json[route]`, send `cspFor(hashes)` (`server/csp.ts`);
  `server/main.ts` already does this for exact routes, trailing slash stripped.
- Ticket 05 runs `postbuild` for every route (the script already walks `.next/server/app/**/*.html`).
- In `--dev` no CSP is sent (dev inline scripts change per request, so they cannot be hashed): the CSP is only
  verified on the production build.
- A route that becomes dynamic loses its entry in the hash file and falls back to bare `script-src 'self'`
  (which blocks Next): keep every route static (O9).
