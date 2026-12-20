# 01 — The tunnel harnesses live in the tree, and the photo that never crossed stays red

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** 03, 04, 05, 07

## Today, measured 2026-12-20 [Đ]

The loops that found the two data-plane defects are outside the repo:

- `/tmp/hg-tunnel/upload-frame.test.ts` (36 lines) — a device socket through a real gate sends a 300 KiB photo as
  one `attachment.upload`; asserts the socket was not closed. **Red, deterministic**: 1009.
- `/tmp/hg-tunnel/slow-reader.test.ts` (86 lines) — 12 MiB through the SSH leg with the reader paused 2 s and
  `SO_RCVBUF` 16 KiB; `VIA_EDGE=1` runs it through the TCP edge. Green.
- `/tmp/hg-tunnel/fake-hc-burst.mjs` (10 lines) — a `hc` stand-in that writes a burst.
- `/tmp/hg-tunnel/run.sh` — copies them into `test/_tmp-*` so `ssh2`/`ws` resolve from the repo, runs `node --test`,
  deletes them. Nothing in `test/` covers the gate's 256 KiB frame cap against the host's 4 MiB attachment cap;
  `test/attachments.test.ts` is green because it calls the plugin handler directly.
- `/tmp/hg-bench/bench.mjs` — the data-path bench of `01-measurements.md` §1, importing `ws` by absolute path.

## Target

1. The two harnesses are tests of the repo, run by `npm test` (`node --test test/*.test.ts`) with no copying:
   - `test/tunnel-upload-frame.test.ts`
   - `test/tunnel-slow-reader.test.ts` (keep `VIA_EDGE=1` and `BURST_BYTES` switches)
   - `test/fake-hc-burst.helper.mjs` beside the existing `test/fake-hc.helper.mjs`
   Relative imports (`ssh2`, `ws` from `node_modules`), `import.meta.dirname` for paths, the house test style
   (`node:test`, `node:assert/strict`).
2. `test/tunnel-upload-frame.test.ts` is kept as `{ todo: "gate-data-plane #03" }` until ticket 03 lands, so
   `npm test` is green while the red loop stays visible in the output as `# TODO`. Ticket 03 removes the flag.
3. The bench is a script, not a test: `test/tools/gate-data-bench.mjs [json|bin|all]`, printing the table of
   `01-measurements.md` §1; `npm run bench:gate` runs it. `01-measurements.md` names it as its source.
4. Both tests start a gate the way `test/ssh-ws.test.ts` and `test/edge.test.ts` do (same helper, same ports
   discipline), and clean up on exit.

## Words

- **Harness** — a test that drives a real gate in a child process with a real `ssh2` client.
- **Red loop** — a failing test kept in the tree on purpose, as a `todo`, until its ticket turns it green.

## Tests

- `test/tunnel-upload-frame.test.ts` — fails today under the `todo` flag; passes after 03 without it.
- `test/tunnel-slow-reader.test.ts` — green now; 04 adds a 10 s pause variant and a stalled-reader variant.
- `npm test` — green with the `todo`.
- `node test/tools/gate-data-bench.mjs all` — prints five rows within ±20% of `01-measurements.md` §1 on this box.

## Acceptance

- [ ] The three files and the tool are in the tree; `/tmp/hg-tunnel/run.sh` is no longer needed.
- [ ] `npm test` is green; the upload test shows as `# TODO` with the ticket named.
- [ ] `npm run bench:gate all` reproduces the §1 table on this machine (±20%).
- [ ] Commit on `gate-data-plane`: `test: the tunnel harnesses move into the tree; the photo stays red until #03`.

## Comments
- Closing commits: `175df401` (the harnesses, the photo as a `todo`), `736ee25b` (#03 turns it green and drops the `todo`).
- Files: `test/tunnel.helper.ts` (a cloud + agent + real bridge over `test/fake-hc-burst.helper.mjs`, one `act`
  device paired), `test/tunnel-upload-frame.test.ts`, `test/tunnel-slow-reader.test.ts` (both roads by default;
  `VIA_EDGE=0|1`, `BURST_BYTES`, `PAUSE_MS`), `test/tools/gate-data-bench.mjs`, `npm run bench:gate`.
- Commands: `node --test test/tunnel-upload-frame.test.ts test/tunnel-slow-reader.test.ts` → green (after #03/#04);
  `npm run bench:gate` → §1 of `01-measurements.md` within ±10% on throughput, binary rows identical (second run
  recorded there).
- Note: #01, #03 and #04 were done in one sitting, so the `todo` form of the upload test existed in one commit
  only; the acceptance box about `npm test` green with the `todo` was met at `175df401` for these files.
