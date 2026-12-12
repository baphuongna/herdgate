# 08 — Kit-usage gate, the 46 suites, and the owner's look

**Status:** needs-info: built on branch (e0736bbe..e333c351); owner decides on `decision-card`, then the owner's pass. **Wave:** 5. **Blocked by:** 02–07. **Blocks:** –.

## Acceptance

- [ ] `scripts/kit-usage.mjs` (K5) reports per view: kit components (and any blocks) used, and hand-written lines. Under K12 kit SaaS screens are not imported, so the gate measures components and the forked app-shell, not screens; thresholds set from this run and checked by `npm test`
- [ ] `verify --real`: all suites pass; v2 `npm test`, typecheck, root tests clean (in the worktree, install the root `node_modules` with `npm ci` so `cloud-gateway.test.ts` runs; if `--real` needs a live herdr/hc the worktree cannot reach, say which suites and why)
- [ ] heap and first-load JS measured against ticket 12 of the previous batch (3.69 MB, 296.6 KB); a rise is written down, not hidden
- [ ] the owner's pass on a desktop and a phone

## Comments

- 2026-12-13, worker kit-03 (zai/glm-5.4, max), checked by the parent on e333c351:
  - `kit-usage` passes: 25 distinct kit components, 0 blocks, 0 kit screens (K12); per-view floors
    and hand-written ceilings in `test/kit-usage.test.ts`.
  - typecheck clean; `npm test` 1421 pass, 0 fail (root `node_modules` installed in the worktree);
    root tests 845 pass, 0 fail (worker's run, with `HERDGATE_PUBLISHER_CHILD` unset).
  - `verify --real`: 40 pass, 1 fail, rerun by the parent with the same result. The fail is
    `decision-card`: ticket 02 removed `DecisionPanel` (free-text own answer and "Later"). Open: retire
    the suite and move its resync coverage to `s4-agents`, or add those two back to Needs you.
  - Bugs fixed on the way (e0736bbe): Agent panel opened on plain shells under real Herdr
    (`state: unknown`); a resize wrote the panel preference and threw in xterm at 390; sidebar row
    actions, rename and update row re-wired; Activity "More views" carries Subagents, Review, Releases.
  - Numbers (same method as the previous batch's ticket 12): `/needs-you` first-load JS 353.5 KB
    (+56.9 KB, +19%) and heap 3.86 MB (+0.17 MB) against `/agents` 296.6 KB / 3.69 MB. The rise is the
    forked app-shell chunk (54.2 KB gzip); trimming its unused demo views would win most of it back.
  - Not checked: pre-existing typecheck errors in root `npm run check` and `typecheck:test`; server
    PSS; touch latency on a real phone.
