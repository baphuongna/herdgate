# 08 — Agents

**Status:** ready-for-agent. **Wave:** 4b — parallel with 09, 10, 11. **Blocked by:** 06, 07 (a card opens a pane). **Blocks:** 12.

## What to build

The Agents view: inbox, filters, reply-from-row, request detail, evidence, diff proof, review queue,
release evidence, handoffs, subagent tree, decision card.

This is the densest area of the old hand-built UI — and the densest area of the base. **Most of it
should not be hand-built again.** On the shelf: `agent-inbox`, `decision-card`, `decision-inbox`,
`tool-call-card`, `agent-tree`, `agent-sequence`, `agent-fleet`, `running-now`, `run-controls`,
`critical-path`, `diff-timeline`, `inline-diff`, `commit-trail`, `approval-card`.

## Acceptance

- [ ] every job in `05-screens.md` §4 reachable; each either works or is `dropped` with a reason
- [ ] a table in the commit: for each of the 11 jobs, **which base component carries it** — and where
      the answer is "hand-built", why the base did not fit
- [ ] phases, outcomes and verdicts use the **135 surviving keys** (`agents5.*`) — do not invent new
      words for concepts the protocol already names
- [ ] reply-from-row works for all three reply kinds (shell, text, key)
- [ ] evidence renders a real report: verification, metrics, diff proof (head/full/dirty/changed)
- [ ] the review queue shows one row per request, pending first
- [ ] release evidence sits beside the commit list, from `protocol/release.ts`
- [ ] shots: inbox, request detail, evidence, review queue, handoffs — 1440×900 and 390×844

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
