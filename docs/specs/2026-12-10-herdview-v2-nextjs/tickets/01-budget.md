# 01 — Budget (O2): v1 is the number to beat

Measured 10/12/2026 on the Windows host, Chrome via `herdview/test/perf/chrome.mjs` (CDP, 1440x900, median of 5
cold loads, `herdview_v2/scripts/budget.mjs`). v1 = `vite build` of `herdview/` at this branch's base, served by
`herdview/test/perf/serve-build.mjs` with `HERDVIEW_BACKENDS=""` (no backend, so the first screen only).

| Metric | v1 (budget) | v2 skeleton | Notes |
|---|---|---|---|
| First-load JS, gzip | **324.1 KB** (3 scripts, 1,061 KB raw) | 133.6 KB (6 scripts, 448 KB raw) | v1 is one SPA entry: `index` 333 kB gz in the build report. Lazy chunks (gz): Agents 17.3, Machines 16.4, Insights 54.7, Catalog 46.6, attach (terminal) 100.2, i18n.vi 32.5 |
| LCP | **196 ms** (first cold run 1024 ms) | 40 ms | |
| Click event duration (INP-shaped) | **16 ms** (browser floor) | n/a | v1: first visible button, no backend. The v2 skeleton has nothing clickable. The real INP (`test/perf/fleet-inp.mjs`) needs `localCloud`'s unix socket and `/proc`: **cannot run on this Windows host**, so the fleet INP (p75 ≤ 200 ms) is not measured here; ticket 12 must run it on Linux |
| Page heap after GC | **3.3 MB** | 1.8 MB | v1 first screen, no backend: a floor, not the loaded-app heap |
| Server RSS, 60 s idle | **80.0 MB** | 105.5 MB (1.32x) | Windows Working Set (`Get-Process`), not PSS (`/proc` absent). Under the 2x stop line |
| Build wall-clock | 8 s (`vite build`; 6.2 s reported) | **4.7 s** (`next build` + postbuild, `.next` removed first) | recorded, not gated |
| Output size | `dist/` not measured | `.next` 20 MB (`du -sh`) | |

Per-route (v1 has no routes): the later tickets compare each v2 route's first-load JS (gzip) with 324.1 KB
(shell) plus the matching lazy chunk above.

Dev: `node server/main.ts --dev` listens after 10.7 s, first request compiles in 2.1 s, **HMR 186-190 ms**
(5 edits, file write to DOM text in Firefox, 50 ms poll included; Next reports `Compiled in 16-33ms`).

**2026-12-11, Linux re-measure (ticket 12, O2 heap).** Same script (`scripts/budget.mjs`, median of 7, Chrome 150 headless),
v1 `dist` via `serve-build.mjs` and v2 `server/main.ts`, both with `HERDVIEW_BACKENDS=""`. Page heap after GC: v1 `/`
3.28 MB, v1 `/#/agents` 3.33 MB; v2 `/agents` 4.62 MB, `/insights` 4.55, `/catalog` 6.20, `/` 4.59. The median is a
repeat visit. On a first visit (run 1, `heapFirstMB`) v2 `/agents` is 3.65 MB (+0.32 MB, +10 % on v1's agents view).
The extra ~1 MB on repeat visits is V8 code: v2's service worker precaches its classic-script chunks during `install`,
and Chrome then keeps a full, eagerly compiled code cache for them. It is a speed trade, not a leak; detail and numbers
in ticket 12, comment "2026-12-11 — O2 page heap and prefetch cost measured". `budget.mjs` now passes
`--password-store=basic` (Linux desktop sessions otherwise stall each navigation 25 s on the keyring).
