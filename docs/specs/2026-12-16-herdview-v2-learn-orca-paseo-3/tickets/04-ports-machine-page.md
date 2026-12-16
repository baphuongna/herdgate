# 04 — Ports on the machine page: read, attribute, probe, open

**Status:** needs-triage. **Wave:** 3. **Blocked by:** –. **Blocks:** –.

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
