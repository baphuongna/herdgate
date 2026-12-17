# 09 — A charter can be closed without a merge

**Status:** needs-triage
**Wave:** —
**Blocked by:** —
**Blocks:** any charter whose scope touches `docs/agents/real-pane-trial.md` or `plugin/agents/server/herdr.d.mts`

Found on 2026-12-17, closing ticket 08. The charter `hc-haiku-08-604725c8` (team `haiku-08`, the Claude round that
cannot run on this host) is still `active`. `createCharter` refuses a different charter for the same team while the
current one is not `merged` — "close it first" — and `overlapping()` refuses a charter from another team whose scope
intersects an `active` or `accepted` one. But nothing closes a charter: `setCharterState` accepts `closed`, and its
only callers set `accepted` (an approval) and `merged` (`merge-main`). A workstream abandoned before its merge keeps
its charter `active` for good, and the paths in its scope stay closed to every other team.

## Acceptance

- [ ] Red test first: a charter that is `active` with its Lead gone; a new charter over the same scope from another
  team is refused, is allowed once the first is closed.
- [ ] The owner can close a workstream's `active` charter with a reason; the reason is kept on the charter and the
  closing is in the history. A `merged` charter is not closable; closing twice is the same closed charter.
- [ ] A closed charter does not count in `overlapping()`, and its team may be given a new charter.
- [ ] On the real registry: `hc-haiku-08-604725c8` is closed, with the reason that the round cannot run on this host
  (ticket 08), by the owner's own command.

## Open for triage

- Whether a Lead may close the charter it holds, or only the owner may.

## Out of scope

- A Lead's retire closing its charter on its own: an accidental retire would then read as an abandoned workstream.
