// S3e (§8.10): the pure half of Diagnostics' "Copy report" — the shape node:test can prove
// without a browser: version and backend are always present, exactly the last 20 events ride
// along, and no credential-shaped word (password, cookie, secret) can appear in the blob.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildReport, REPORT_EVENT_LIMIT, type ReportEvent, type ReportInput } from "../src/lib/client/diagnostics-report.ts";

const events = (count: number, from = 0): ReportEvent[] =>
  Array.from({ length: count }, (_, index) => ({
    at: Date.UTC(2026, 11, 1, 12, 0, 0) + (from + index) * 1000,
    backend: "tui",
    type: `event.${from + index}`,
    target: `wR:p${(from + index) % 3}`,
    summary: `summary ${from + index}`,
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
  assert.equal((report.match(/^- 12:00:0\d tui event\.\d+ wR:p\d summary \d+$/gm) ?? []).length, 3);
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

test("exactly the last 20 events ride along, oldest first", () => {
  const report = buildReport(input({ events: events(25) }));
  const lines = report.match(/^- 12:00:\d\d tui event\.(\d+) /gm) ?? [];
  assert.equal(lines.length, REPORT_EVENT_LIMIT);
  assert.match(lines[0]!, / event\.5 /);
  assert.match(lines.at(-1)!, / event\.24 /);
  assert.doesNotMatch(report, / event\.0 /);
});

test("no credential-shaped word appears: the builder has no field that could carry one", () => {
  const report = buildReport(input({
    events: [{ at: Date.UTC(2026, 11, 1, 12, 0, 0), backend: "tui", type: "pane.focus", target: "wR:p1", summary: "renamed pane" }],
  }));
  for (const word of ["password", "cookie", "secret", "token"]) {
    assert.equal(report.toLowerCase().includes(word), false, `${word} leaked into the report`);
  }
});
