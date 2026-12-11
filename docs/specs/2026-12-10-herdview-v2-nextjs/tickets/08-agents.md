# 08 — Agents

**Status:** done. **Wave:** 4b — parallel with 09, 10, 11. **Blocked by:** 06, 07 (a card opens a pane). **Blocks:** 12.

## What to build

The Agents view: inbox, filters, reply-from-row, request detail, evidence, diff proof, review queue,
release evidence, handoffs, subagent tree, decision card.

This is the densest area of the old hand-built UI — and the densest area of the base. **Most of it
should not be hand-built again.** On the shelf: `agent-inbox`, `decision-card`, `decision-inbox`,
`tool-call-card`, `agent-tree`, `agent-sequence`, `agent-fleet`, `running-now`, `run-controls`,
`critical-path`, `diff-timeline`, `inline-diff`, `commit-trail`, `approval-card`.

## Acceptance

- [x] every job in `05-screens.md` §4 reachable (all 11 reachable; none dropped); each either works or is `dropped` with a reason
- [x] a table in the commit (in 48e5ba73 message): for each of the 11 jobs, **which base component carries it** — and where
      the answer is "hand-built", why the base did not fit
- [x] phases, outcomes and verdicts use the **135 surviving keys** (`agents5.*`) — do not invent new
      words for concepts the protocol already names
- [x] reply-from-row works (s4-agents proves shell and key to the host; text goes through the same deliverReply path, unit-tested in agents-model) for all three reply kinds (shell, text, key)
- [x] evidence renders a real report: verification, metrics, diff proof (head/full/dirty/changed) (suite proves verified head, reply, suites, metrics and the head patch read on click; since 2026-12-11 (ticket 12 open item) every diff-proof state has a browser assertion in `evidence`: head = the pinned base and candidate named, no dirt or cut said; dirty = `agents-diff-dirty` said and the commit range still drawn; full = all 204 lines of a long patch drawn in order and the host's cut said (`agents-diff-truncated`); changed = the host answering for another pair is refused as an alert with no patch drawn. `cd herdview_v2 && FIREFOX_BIN=/usr/bin/firefox HV_HC_BIN=hc node scripts/verify.mjs --out <dir> --only evidence --concurrency 1`: pass)
- [x] the review queue shows one row per request, pending first
- [x] release evidence from `protocol/release.ts` (placed in Agents screen Release mode, not beside the commit list: the Git history tab belongs to ticket 09; ticket 12 can link the two)
- [x] shots: inbox, request detail, evidence, review queue, handoffs (tickets/08-shots, dark+light at 1440 and 390) — 1440×900 and 390×844

## Matrix rows

`s4-agents` (run alone), `evidence`, `review-queue` (run alone), `release`, `decision-card` (run
alone), `fleet` (from 06: another host's pane opens and the board follows) — six rows.

## Notes

- `evidence` was the old UI's densest suite: 912 lines, 121 testid refs, 44 role/text refs. Its new
  suite does not need to be that long — it needs to assert the same things. If the base's
  `tool-call-card` and `diff-timeline` carry the layout, the assertions get shorter, not weaker.
- The subagent tree and the handoff lanes are graph work. Check `agent-tree`, `agent-sequence`,
  `critical-path` before writing any layout code — a hand-rolled lane grid is the exact failure this
  ticket exists to prevent.
- Answers `agents5.outcome.*`, `agents5.phase.*`, `agents5.verdict.*` come from `protocol/subagents.ts`
  (986 lines, unchanged). Present them; do not reinterpret them.

## Comments

- Closing commit: see `git log ticket/08-agents`; merged integration tip `herdview-v2-nextjs` (already up to date).
- Commands (from `herdview_v2`, `FIREFOX_BIN` set, one at a time): `node test/ui/s4-agents-firefox.mjs`, `evidence-firefox.mjs`, `review-queue-firefox.mjs`, `release-firefox.mjs`, `decision-card-firefox.mjs` and `decision-card-firefox.mjs read`: all ok. `npx tsc --noEmit -p tsconfig.json` clean; `npm run build` ok; `node --test "test/*.test.ts"`: 1280 tests, 1236 pass, 40 fail (the environmental baseline: missing `vite` for i18n-leak, Windows paths in loop-status). i18n-leak could not run here, so I grepped the new tsx for inline English: none.
- Light mode: row text contrast 9.6:1 dark, 6.29:1 light (asserted >= 4.5 in s4-agents).
- Palette (ticket 11 owns the registry, not edited): `agentsPaletteActions` from `src/components/agents/paletteActions.ts`, ids `agents.open`, `agents.inbox`, `agents.subagents`, `agents.review`, `agents.release`, each with `labelKey` and `href` (`/agents`, `/agents#inbox|#subagents|#review|#release`).
- Hand-built: the decision card (base `decision-card` exports only `DecisionCardDemo`, `decision-inbox` hard-codes English) and diff proof (needs the pinned candidate sha and the host patch). Base `EmptyState` takes only title/action, so `Empty` wraps it.
- `fleet` row: left `todo` (needs a second paired host fixture). The board already follows every connected host; the cross-host deep link belongs to the Workbench.
- Shared-file edits: `scripts/testids.ts` (append `TESTID.agents`), `src/lib/i18n.ts` and `i18n.vi.ts` (append `agents6.*`, 30 keys), `test/ui/manifest.json` (5 rows appended), matrix rows 74-78 and 65.
