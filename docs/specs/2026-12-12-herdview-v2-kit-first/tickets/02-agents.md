# 02 — Needs you (phone tab and desktop page)

**Status:** ready-for-human: built on branch herdview-v2-kit-first (5a5e6bd2), owner review pending. **Wave:** 2. **Blocked by:** 01. **Blocks:** 08.

Re-cut on 2026-12-12 to sketch A (K10–K12); the owner approved the sketch and ticket 01. Same frame as 01: the left sidebar stays, the page fills the centre. Use the kit components and look already in place from 01; no kit SaaS screen; no kit sample data. Data herdview does not have is left out and listed under Comments, never invented. Shots at 1440 and 390, dark and light, under `01-shots/`-style folder `NN-shots/`; `npm test` and the page's verify suites pass.

## Acceptance

Picture: [`sketches/a-pn.jpg`](../sketches/a-pn.jpg).
- [ ] Phone tab **Needs you**: one card per waiting agent on any host (agent mark, pane name, host › space, age, the question), answered in place with large buttons that use the numbered-choice logic from 01 (number keys for numbered prompts, Quick Replies otherwise); tapping the card opens the pane. Below: **Running · N** rows.
- [ ] Desktop: the sidebar's "Needs you · N" header opens the same list in the centre.
- [ ] The old `/agents` page (`AgentsScreen`) is folded into this: what it showed that the sketch keeps (subagents, requests to review, release history) moves to Activity (03) or the agent panel; the route redirects. List what moved where.
- [ ] Empty state when nothing waits.

## Comments

- 2026-12-12, parent's check: matches `sketches/a-pn.jpg`; numbered prompts send number keys, others
  keep Quick Replies. Sidebar hint says "reply" even for a numbered y/n prompt (minor).
