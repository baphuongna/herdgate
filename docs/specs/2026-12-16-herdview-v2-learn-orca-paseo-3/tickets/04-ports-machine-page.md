# 04 — Ports on the machine page: read, attribute, probe, open

**Status:** ready-for-human — built on `herdview-v2-learn-3` (`d6e38240` + `c213eba9` + `9d8fef6e` + `1c3827a8`, round 4 of the plan); not deployed.
**Wave:** 3. **Blocked by:** –. **Blocks:** –.

Spec: [03-spec §1, §4, §8–§9](../03-spec.md). Decisions: N8 (read, attribute, probe; no kill), O12 (the local
machine first), O14 (kill is not taken).

## Today, measured at `975a9ce9`

- Nothing in herdgate lists listeners (`grep -rniE 'ss -l|lsof -i|netstat|/proc/net/tcp' herdview_v2/adapter
  herdview_v2/server herdview_v2/src` → 0). A dev server started in a pane is known by the URL it prints.
- `herdview_v2/src/components/machines/MachineDetailScreen.tsx:52-56` — the page holds Backends, Devices and
  (live) Health; the page frame's bands are ticket 08's (L-series).
- The hc API carries `cwd` on four shapes (`herdview_v2/adapter/hc/hc-api.generated.ts:74, 123, 167, 241`); which
  call names a **pane's** cwd is measured first in this ticket.
- This machine: `ss -ltnpH` reads `users:(("Xtigervnc",pid=2122,fd=9))` lines (measured 2026-12-16).

## Target

1. `adapter/ports.ts`: `ports.list {}` → `PortsResult` ([03-spec §4](../03-spec.md#4-ports--the-model-adapterportsts))
   — listeners from `/proc/net/tcp{,6}` (`st == 0A`), `pid`/`processName` from `ss -ltnpH` when it reads,
   `connectHost` (wildcard → `localhost`), the kind, the owner with a confidence (`cwd` via `/proc/<pid>/cwd`
   against the pane's cwd; `command` by the pane's program name; else `none`), `unavailableReason` when nothing
   reads. `ports.probe { host, port, protocol }` — loopback only, 3 s, `<title>` + favicon, or `not-page`.
2. The model `src/lib/protocol/ports.ts`: the types and `toPortsResult(raw)` (an unknown shape → `null`, never
   an empty list — the quota parser's rule).
3. `src/ui/machines/PortsSection.tsx`: a section on the machine page — rows (port, process, the pane when
   attributed — a link to the pane, protocol), **Copy URL**, **Open** (new tab, `noopener`), **Probe** (the title
   replaces "unknown" with `http`/`https` when the page answers). Scan cadence 30 s **while visible**
   (`document.visibilityState`), `scannedAt` shown as "read {ago}"; the list keeps the previous ports through
   one failed scan and clears on two (`orca/src/renderer/src/components/ports/WorkspacePortScanner.tsx:26-33`);
   `unavailableReason` in words. Sorted: owned ports first, then by port.
4. The pane's row menu (`components/workbench/pane-menu.ts`) gains "Open port…" only when the pane owns a port
   (one item, the lowest port); nothing else changes in the workbench.
5. Local machine only: a remote machine's page says "Ports are read on the machine — through its own herdgate"
   (Q4), in words, with no retry loop.

## Words (EN + VI, `ports.*`)

"Ports" / "Cổng"; "No listener" / "Không có cổng đang nghe"; "Not readable: {reason}" / "Không đọc được: {reason}";
"Copy URL" / "Sao chép URL"; "Open" / "Mở"; "Probe" / "Thử trang"; "read {ago}" / "đọc {ago}"; "{n} listeners" /
"{n} cổng"; kinds: "workspace" / "thư mục", "container" / "container", "external" / "ngoài"; confidence words
on the owner's title: "by folder" / "theo thư mục", "by command" / "theo lệnh".

## Tests

- `test/ports.test.ts`: a `/proc/net/tcp` fixture (IPv4 + IPv6, a wildcard, a loopback, an established socket
  that is not a listener), an `ss` fixture with two `users:` groups on one line, `connectHost`, the kind, the
  three confidences, `unavailableReason` when both sources fail, the 200 KiB law.
- `test/ports-adapter.test.ts`: the RPC registered; a remote host refused in words; `ports.probe` refuses a
  non-loopback host before any socket.
- `test/ui/ports-firefox.mjs`: a fixture `PortsResult` (6 rows) on the machine page; copy writes the URL; open
  posts a `window.open` the harness catches; probe swaps the protocol and shows the title; one failed scan keeps
  the rows, two clear them with the reason.

## Acceptance

The suite passes; `ports.list` on this machine beside `ss -ltnH` — the same listeners, the same count [Đ];
the machine page at 1440 and 390 shot before/after (the section's rhythm measured like ticket 17's rows).

## Built, measured (2026-12-17, round 4 — the lead)

**Server** (`d6e38240`): `adapter/ports.ts` answers two RPCs the tui backend routes to it before the socket
(`tui-backend.ts` `rpc()`, `hv.ts`: `ports.list` a read at any scope, `ports.probe` needs `act` — it opens a socket):
listeners from `/proc/net/tcp{,6}` (`st 0A`, the kernel's little-endian words decoded, IPv6 compressed), pid and
process name from `ss -ltnpH` when it reads, the owner from what Herdr names — `session.snapshot` (a pane's
`cwd`, `foreground_cwd`, `terminal_title_stripped`) then `pane.process_info { pane_id }` per pane (its foreground
pids) — **`pid` beats `cwd` beats `command`**; the kind from the pid's cgroup (`container`), a pane's process
(`workspace`), else `external`. `ports.probe`: one `GET /` to loopback for 3 s, a redirect followed once inside
loopback, `<title>` + icon or `not-page` / `refused` / `timeout` / `bad-response`. `src/lib/protocol/ports.ts`:
the model, `toPortsResult` (unknown shape → `null`, never an empty list; rows one by one; cut at 256 and says
`truncated`), `sortPorts`, `portUrl` (only an `http(s)` advertised URL is trusted), the param parsers — a remote
machine and a non-loopback host are refused in words before any socket.

**Changed from the spec, and why**: (1) a fourth confidence **`pid`** — the spec's three assumed only cwd and
command; Herdr 0.9.5 names a pane's foreground processes with pids, the strongest evidence, so it ranks first.
(2) `kind`: an unowned listener is `external` whatever its bind — the spec's rule would have called an unowned
loopback listener "workspace". (3) `advertisedUrl` (optional in the spec) is **not built** — the row opens
`http(s)://connectHost:port/`. (4) The list's "keep through one failed scan, clear on two" lives in the client
store (`src/ui/machines/ports-store.ts`, `nextState` pure). (5) Testids are `machines.ports*` (the group is
plural). (6) The pane menu's items moved out of `WorkbenchScreen.tsx` into `src/ui/workbench/pane-menu-items.ts`
(the screen's kit-usage ceiling was 8700; the move keeps it under).

**Client** (`c213eba9`): the store (one per app, a scan shared in flight, `scanIfStale` 30 s for whatever asks),
`usePorts` (30 s while visible, a 10 s tick for "read {ago}", nothing while hidden or away), `PortsSection`
after Health (`MachineDetailScreen.tsx:57–59`): rows (port · process · kind · confidence · bind), the owner as a link into the
Workbench at the pane (`paneLink`), Copy URL, Open (new tab, `noopener,noreferrer`; a conditional hint if no tab appeared), Probe
with the refused/timeout/not-page words; a remote host's page says ports are read on that machine through its own
herdgate. `pane-menu.ts` gains "Open port {n}…" only when the pane owns a port (its lowest): `useOwnedPort` asks
the store 1.5 s after a selection settles.

**Measured [Đ]**: on this machine `ports.list` → **41 listeners, `ss -ltnH` → 41 lines**; the operator's own 7475
is `external` (started by systemd, not a pane); pane titles come out as Herdr's (`bom@…: ~/source/my_pi`).

**Review fixes** (`1c3827a8`): `adapter/ports.ts:256–273,349–377` caps the page prefix at 8 KiB and cancels
the remaining stream. A redirect shares the same 3 s deadline and keeps the final scheme. The pane menu and store
skip cloud hosts (`useOwnedPort.ts:19–30`, `ports-store.ts:125,154`). A failed scan is not a measured zero
(`PortsSection.tsx:80,105,112`).

Tests [Đ]: `test/ports.test.ts` 10, `test/ports-adapter.test.ts` 7 (the RPC classified, a remote machine and a
non-loopback host refused before any socket, `paneFacts` with a failing `process_info`), `test/ports-store.test.ts`
5; suite `test/ui/ports-firefox.mjs` + manifest row `ports` (desktop + phone): owned rows first by strength then by
port; the pane link's href; Copy writes the URL and says "Copied"; Open calls `window.open` with
`noopener,noreferrer` (the advertised URL when there is one); Probe's RPC `{ host, port, protocol }` and the row's
title/scheme, a refused probe in words; one failed scan keeps the rows and says why, two clear them, a good one
brings them back. The link switches from the focused `api` to `web`: the active row and the menu's sole
"Open port 8080…" are both checked (`test/ui/ports-firefox.mjs:143–151`). No sideways scroll at 390. Shots:
`~/.cache/hv-learn/shots/learn3-04/ports-{1440,390}-dark.png` (dimensions verified, not visually reviewed after this fix).

Gates [Đ] on the code committed as `69d72f0c`: typecheck 0; typecheck:test 75 errors (unchanged); `npm test`
1772 / 1771 pass / 0 fail / 1 skip; kit-usage PASSED. Review diff shingles: 0 outside the dictionaries; the
same 3 in English as on `main`. `verify --only ports,indicators,layers,attention-notify,chat-prose,chat-sync,push,workbench-chat,explorer`
→ 9 pass / 0 fail after the [Push fix](02-push-end-to-end.md#round-4-regression-an-on-tap-during-an-off-read).

**Not verified:** a real Probe against a live dev server (the suite's is a fixture); a machine with more than 256
listeners (`truncated` is unit-tested only); the owner's phone (390 is the harness); the "Open port…" item on a
real pane (the suite's is the fake Herdr's); a remote host's sentence in a browser (no cloud host in the harness —
the adapter's refusal is unit-tested).
