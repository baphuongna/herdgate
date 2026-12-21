// S3e (§8.10): the report includes build/connection facts and the last 20 event records, but
// not backend-supplied text or identifiers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport, REPORT_EVENT_LIMIT, type ReportEvent, type ReportHost, type ReportInput } from "../src/lib/client/diagnostics-report.ts";

const AT = Date.UTC(2026, 11, 1, 12, 0, 0);
const events = (count: number): ReportEvent[] =>
  Array.from({ length: count }, (_, index) => ({
    at: AT + index * 1000,
    backend: "tui",
    type: "pane.focused",
  }));

const input = (over: Partial<ReportInput> = {}): ReportInput => ({
  version: "0123456789ab",
  online: true,
  scope: "act",
  backends: ["tui"],
  expiresAt: "2026-12-01T14:00:00.000Z",
  panes: 2,
  events: events(3),
  userAgent: "Mozilla/5.0 (X11; Linux x86_64) test agent",
  viewport: { width: 1440, height: 900 },
  ...over,
});

test("the report carries version, backend, scope, expiry, panes, viewport and the event lines", () => {
  const report = buildReport(input());
  assert.match(report, /^# Herdview diagnostics report$/m);
  assert.match(report, /^- version: 0123456789ab$/m);
  assert.match(report, /^- backend: online, scope: act, \(tui\)$/m);
  assert.match(report, /^- expiresAt: 2026-12-01T14:00:00\.000Z$/m);
  assert.match(report, /^- panes: 2$/m);
  assert.match(report, /^- viewport: 1440x900$/m);
  assert.equal((report.match(/^- 12:00:0\d tui pane\.focused$/gm) ?? []).length, 3);
  assert.equal(report.endsWith("\n"), true);
});

test("offline without a scope, without an expiry and without events stays honest, not invented", () => {
  const report = buildReport(input({ online: false, scope: null, backends: [], expiresAt: null, events: [] }));
  assert.match(report, /^- backend: offline$/m);
  assert.match(report, /^- expiresAt: n\/a$/m);
  assert.match(report, /^\(none\)$/m);
  assert.match(report, /^- version: 0123456789ab$/m);
});

test("a null version never invents one", () => {
  assert.match(buildReport(input({ version: null })), /^- version: unknown$/m);
});

test("the report names the WebSocket extensions: negotiated, none, or unknown when the opener reports none", () => {
  const line = (extensions?: string): string | undefined =>
    buildReport(extensions === undefined ? input() : input({ extensions })).match(/^- WebSocket extensions: .*$/m)?.[0];
  assert.equal(line("permessage-deflate; client_max_window_bits"), "- WebSocket extensions: permessage-deflate; client_max_window_bits");
  assert.equal(line(""), "- WebSocket extensions: none");
  assert.equal(line(undefined), "- WebSocket extensions: unknown");
});

test("exactly the last 20 events ride along, oldest first", () => {
  const report = buildReport(input({ events: events(25) }));
  const lines = report.match(/^- 12:00:\d\d tui pane\.focused$/gm) ?? [];
  assert.equal(lines.length, REPORT_EVENT_LIMIT);
  assert.equal(lines[0], "- 12:00:05 tui pane.focused");
  assert.equal(lines.at(-1), "- 12:00:24 tui pane.focused");
});

test("event exports omit free text, target IDs and unknown type values", () => {
  const recent = [{
    at: AT, backend: "tui" as const, type: "subscribe_failed",
    target: "private-machine-42", summary: "Authorization failed for pair-demo-not-real",
  }, {
    at: AT + 1000, backend: "hc" as const, type: "pair-demo-not-real",
  }];
  const report = buildReport(input({ events: recent }));
  assert.doesNotMatch(report, /private-machine-42|Authorization|pair-demo-not-real/);
  assert.match(report, /^- 12:00:00 tui subscribe_failed$/m);
  assert.match(report, /^- 12:00:01 hc other$/m);
});

test("Đợt 5: the fleet section lists every host by kind and place — one host's \"offline\" above is not the fleet's", () => {
  const fleet: ReportHost[] = [
    { kind: "local", online: true, scope: "act", backends: ["tui", "hc"], panes: 4 },
    { kind: "cloud", online: true, scope: "read", backends: ["tui"], panes: 2 },
    { kind: "cloud", online: false, scope: null, backends: [], panes: 0 },
  ];
  const report = buildReport(input({ online: false, scope: null, backends: [], fleet }));
  assert.match(report, /^- backend: offline$/m);
  assert.match(report, /^## Fleet \(3\)$/m);
  // Backends in the protocol's order, as the line above lists them.
  assert.match(report, /^- local #1: online, scope: act, \(hc, tui\), 4 panes$/m);
  assert.match(report, /^- cloud #2: online, scope: read, \(tui\), 2 panes$/m);
  assert.match(report, /^- cloud #3: offline, 0 panes$/m);
  // The section sits between the facts and the events, and the events still end the report.
  assert.ok(report.indexOf("## Fleet") < report.indexOf("## Events"));
  assert.equal((report.match(/^- 12:00:0\d tui pane\.focused$/gm) ?? []).length, 3);
});

test("a report without a fleet (one host, or an older caller) has no fleet section", () => {
  assert.equal(buildReport(input()).includes("## Fleet"), false);
});
