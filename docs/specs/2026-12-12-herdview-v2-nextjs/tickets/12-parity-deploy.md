# 12 — Parity, gates, side-by-side deploy, and the decision

**Wave:** 5 — alone. **Blocked by:** 07, 08, 09, 10, 11. **Blocks:** nothing.

## What "parity" means here

Not "the old suites are green" — the old UI is gone and they cannot be. Parity is two measured
conditions, and nothing else counts:

1. **`07-behaviour-matrix.md` is 45/45** — every row `ok` with a command and shots, or `dropped` with
   a reason specific enough to argue with. No row left `todo`.
2. **A verify run at or better than the baseline.** Baseline is **43/0/0/0/3** at `2f471ce5`, 540 s on
   a quiet machine. Load-sensitive suites run alone first, and their solo results are the ones
   reported.

## Acceptance

### Matrix and suites

- [ ] 45/45 rows decided; count of `ok` and `dropped` stated with the dropped list
- [ ] every `ok` row has a rerunnable command in its commit
- [ ] the seven load-sensitive suites were each run **alone**, and those results are what is reported
- [ ] the five real-fixture suites ran against real herdr / hc / Chrome IME
- [ ] `verify` result printed with its duration; if any suite is red, it is named and explained, not
      averaged away

### Code health

- [ ] `tsc --noEmit` clean
- [ ] unit tests on the copied `lib/`: pass count, plus each failure named
- [ ] i18n parity: English and Vietnamese key sets equal
- [ ] `scripts/alive-keys.mjs` reports **zero** keys reachable from nowhere (the 168 dead ones are
      either used by a screen or deleted)
- [ ] no `--aui-`, no `#rrggbb` outside the base's token blocks, no `legacy/`, no commented-out old
      code anywhere under `herdview_v2/`
- [ ] dependency list is `next`, `react`, `react-dom`, `@tailwindcss/turbopack`, `ws`,
      `@xterm/*`, `lucide-react` — and nothing else (D26). Justify any addition.

### Performance, as a floor not a goal

- [ ] INP gate (`test/perf/fleet-inp.mjs`) run; numbers beside the v1 baseline
- [ ] heap/PSS gate (`test/perf/heap.mjs`) run; `next start`-equivalent memory written down [O2]
- [ ] initial JS transferred, ours vs theirs; a >15 % regression is a finding, not a rounding error
- [ ] build wall-clock, both bundlers, both numbers in the commit

### Deploy

- [ ] v2 deployed to **its own port and its own systemd unit** — not 7847, not the operator's port
- [ ] deployed with the same script the project already uses (`scripts/deploy.mjs --resident`), dry-run
      first, checkout by sha, never under `env -i`
- [ ] the old app still serves 7847 untouched, so the owner can flip back by changing one port
- [ ] a written rollback line: exact command, exact file
- [ ] `docs/` note: what changed, what to look at, how to go back

### The owner's pass

- [ ] the owner has used v2 on a real device — phone at 390, desktop at 1440
- [ ] their feedback is recorded verbatim in the commit or in a doc, not paraphrased into approval

### The decision

- [ ] a stated recommendation: keep both running, switch, or drop v2 — with the evidence that supports
      it
- [ ] **do not delete `herdview/` here.** That is a separate commit, made after the owner says switch.

## Notes

- The temptation at this stage is to report a number that looks like the baseline. The baseline was
  measured on a quiet machine; if this run is under load, rerun it and report the quiet number, saying
  so. A dishonest green here wastes the whole batch.
- Every `dropped` row is a small hole in the product. List them together, in one place, so the owner
  can see the price of Q4 in a single paragraph rather than scattered across twelve commits.
