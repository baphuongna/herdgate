# Herdview v2 — an observed Herdr pane shows all of its rows

A bug fix cut on 2026-12-18 from the owner's report on the live site: *"một số terminal không hiển thị hết được
trong pane, bị mất 1 phần dưới không hiển thị được, phần mất nó có cả phần nhập input, tuy vẫn sử dụng được nhưng
không xem được."* Measured, reproduced and explained the same day; the record of the measurements is in learn-4's
plan (`2026-12-16-herdview-v2-learn-orca-paseo-4/04-plan.md`, "After round 6").

- `01-observed-pane-keeps-its-rows.md` — the fix: an unfocused pane is drawn at its own rows, the box scrolls
  pinned to the bottom, a lease goes on as before. Done, merged and deployed 2026-12-19 (`main` `0a1a5edd`, 0.19.0).
- `02-bridge-without-herdr-bin-shows-no-pane.md` — found on the way: a bridge that was not told where `herdr` is (the
  local review bridge on 7475, a bridge started from an agent's shell) shows no pane at all. Done 2026-12-20: 7475's
  unit carries the variable (a drop-in, restarted — its panes show); a bridge given no Herdr terminal binary says so
  once at start and on the pane (`a910b80a`, `a5491a2e` on the branch; on live after the merge and the deploy).
- `03-should-a-bridge-find-herdr-by-itself.md` — for the owner's decision: ticket 02's first target, which would end
  the opt-in recorded in `62cf3c2a` and `DEPLOY.md`. One question; the agent's reading is to keep the opt-in.
- Not in this spec, found on the way and written down for triage: `agents.list` on live is refused as
  `frame_too_large` (300,035 bytes) since Dec 16 19:54.
