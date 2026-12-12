# 08 — Kit-usage gate, the 46 suites, and the owner's look

**Status:** ready-for-agent. **Wave:** 5. **Blocked by:** 02–07. **Blocks:** –.

## Acceptance

- [ ] `scripts/kit-usage.mjs` (K5) reports per view: kit components (and any blocks) used, and hand-written lines. Under K12 kit SaaS screens are not imported, so the gate measures components and the forked app-shell, not screens; thresholds set from this run and checked by `npm test`
- [ ] `verify --real`: all suites pass; v2 `npm test`, typecheck, root tests clean (in the worktree, install the root `node_modules` with `npm ci` so `cloud-gateway.test.ts` runs; if `--real` needs a live herdr/hc the worktree cannot reach, say which suites and why)
- [ ] heap and first-load JS measured against ticket 12 of the previous batch (3.69 MB, 296.6 KB); a rise is written down, not hidden
- [ ] the owner's pass on a desktop and a phone

## Comments
