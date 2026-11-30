# Herdview P1.5 — machine roster and trustworthy Needs You

Parent: [Ovis learning SDD](2026-11-30-herdview-ovis-learning-sdd.md). One active Herdview host, read-only inventory; no machine actions, SSH discovery, new RPCs, or expansion of public operator permissions.

| Source | What this slice can show | What it cannot infer |
|---|---|---|
| hc `terminal.list` on any existing Herdview connection | `machines[]` by ID, reported target/state and terminals whose `on` (or legacy `machine`) refers to that ID | An unassigned terminal's physical host, availability of an unrecognized report, or that a cached state is current |
| Herdr TUI `session.snapshot` and adapter hello | The attached Herdr session as a source, its pane keys and explicit blocked status | A physical machine ID for each TUI pane or a list of Herdr SSH sessions from the local snapshot |
| Cloud Gate paired host | The same inventory through that host; `read`/`act` unchanged | A merged fleet of paired hosts, a mapping from a Gate room to a physical machine, or authority to start SSH |
| Public operator | The already-allowed inventory; no `machine.list`, remote `terminal.run --on`, or management actions added | A separate provisioning or fleet-management endpoint |

**Contract.** Add a compact Machines section to Agents using existing free Badge/Button and semantic lists; keep Needs You first. Keep hc identity separate from display name, and TUI separate from hc. Unmatched machine references get an unverified group. Only explicit `connected`/`disconnected` (or `offline`) strings on current hc inventory become Online/Offline; everything else is Unverified. The vendored schema types the state as a string, not a closed enum. The TUI row describes backend reachability, not machine health. Do not display raw host/SSH endpoints. “Current” means the latest usable inventory has no known invalidation, not active probing or guaranteed real-time delivery.

**Freshness.** Track independently for hc and TUI: initial pending, current, stale, offline, unavailable. Mark stale on connection loss, relevant inventory invalidation, failed/malformed refresh; do not mark a backend current if another refresh of it is queued. `subscribe_failed` means no reliable watch until a new connection. Keep cached rows readable but visibly marked; they never count in the current queue or open from it. An empty queue must not say “no waiting panes” while a relevant source is uncertain. A healthy source remains useful if the other is stale. Re-check live state and exact terminal key at click; preserve existing reply rules and write gate. Manual host change clears old inventory. No timers, probes, or automatic sends introduced.

**Acceptance.** Unit checks for duplicates, unassigned IDs, stale vs current, one backend failing while another succeeds, queued events, reconnect, host switch, and malformed replies. Firefox with isolated read-scope backends tests roster, recovery and exact pane navigation on a phone viewport; no mutations or attach input/focus/resize. Existing Workbench/Cloud UI checks plus typecheck/test and regular/operator builds. Real SSH/Gate multi-host aggregation and device-native IME are separate.

## Evidence

- `npm run typecheck` clean; `npm test` **131/131** (`/tmp/hv-roster-test.ORqaAS`). Regular and operator builds pass (`/tmp/hv-roster-final.PRZq9q/{web,operator}`). No deployment.
- Firefox 152.0.3: `roster-firefox.mjs`, `workbench-firefox.mjs`, `terminal-input-firefox.mjs`, `cloud-firefox.mjs` pass. Roster fixture exercised same display name on two hc machines, same raw pane ID on hc/TUI, failure and recovery of each source, offline vs unverified, exact navigation and zero writes. Cloud test verified the paired host's Herdr session appears in Machines in read scope; this is one host, not a merged fleet.
- Inspect-only `hc ls --json` against the local disposable hc fixture returned an empty `machines` array; local/SSH machine state examples are synthetic. No outside host probed. No independent worker review in this turn.

## Independent review and fixes (01/12 00:05 +07)

Read in full: `session.ts`, `roster.ts`, `model.ts`, `AgentsView.tsx`, `App.tsx`, `CommandPalette.tsx`, `WorkspaceTree.tsx`, `hc-backend.ts`, `tui-backend.ts` and the slice's tests; re-ran typecheck, `npm test`, build and the four Firefox checks; probed `Session` with a fake link; captured real hc 0.1.21 events on the fixture.

- **HIGH, fixed** — `STRUCTURAL.hc` only matched `terminal.*`/`status`/`machine.*`; real hc sends bare `labels`, `removed`, `finished`, `turn`, `doc`, `ready`, so renames/removals from another client never invalidated the inventory (Needs You could show a removed pane as current). Regex extended; `session.test.ts` now drives all six real names plus `size` (not structural).
- **MEDIUM, fixed** — `roster-firefox.mjs` used a non-existent hc event (`machine.updated`); it now sends the real `labels` shape.
- **MEDIUM, fixed** — every structural event flipped the inventory to `stale` at once, so all waiting rows vanished for one RPC round trip. New `InventoryStatus` **`revalidating`**: the last confirmed rows stay visible with a *Re-checking* badge (`roster.recheckingKeys`), are never opened or counted; `stale` only on a failed/malformed re-read, `subscribe_failed`, `events_lost` or disconnect.
- **LOW, fixed** — tree badge *Not current* → *Re-checking*/*Unavailable*; Machines wording `reported`/`last reported`/`cached` and no "Unavailable panes" while re-checking; a refused Open at click time now raises a "Pane not confirmed" notice (`session.notify`); roster tests for `pending`/`offline`/`unavailable`/`revalidating`; sources the host lacks (`unavailable`) contribute no rows.
- **Info, unchanged** — a failed TUI snapshot still blocks hc writes through `canAct` (intentional, covered by "deadline releases a stalled refresh").

Evidence after the fixes: `npm test` 137/137, typecheck clean, web and operator builds, Firefox `roster`/`workbench`/`terminal-input`/`cloud` and the real-fixture `terminal-real-firefox.mjs` pass (`/tmp/hv-final-build-last`). Still no deployment.

Second review round (01/12 01:40 +07) found the same flicker in a narrower window: an event arriving *during* an in-flight read marked the backend `stale` for one RPC round trip (`#refreshBackends` tested it as intended). Fixed: a successful read with a queued invalidation is `revalidating` (confirmed rows, a moment old); only a failed/refused read is `stale`. After the round: `npm test` 140/140, all Firefox checks and the real fixture pass (`/tmp/hv-fix3-build-last`).
