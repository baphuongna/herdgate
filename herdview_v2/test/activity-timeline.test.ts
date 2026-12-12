// Kit-first ticket 03: pure unit tests for the Activity timeline model.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildActivityRows,
  countActivityToday,
  filterActivityRows,
  formatClockTime,
  groupActivityByDay,
  localDayKey,
} from "../src/lib/client/activity-timeline.ts";
import type { MilestoneLine } from "../src/lib/client/insights-milestones.ts";
import type { Terminal } from "../src/lib/model.ts";

const WORDS = {
  asked: "asked",
  answered: "answered",
  finished: "finished",
  failed: "failed",
  waiting: "Needs you",
  done: "Done",
  offline: "offline",
  release: "release",
  verified: "verified",
  event: "event",
  askFallback: "Waiting for your answer",
  doneFallback: "Finished",
  offlineDetail: "Machine unreachable",
};

const NOW = new Date(2026, 11, 12, 14, 30, 0).getTime();
const YESTERDAY = new Date(2026, 11, 11, 18, 15, 0).getTime();

const term = (key: string, label: string, state: string, msg?: string): Terminal => ({
  key,
  id: key,
  backend: "tui",
  label,
  title: label,
  cwd: "/work/app",
  status: { state, app: "claude", ...(msg ? { msg } : {}) },
});

test("buildActivityRows merges waiting/done panes, events, offline machines, and milestones newest first", () => {
  const milestones: MilestoneLine[] = [
    {
      id: "verdict:req1",
      copyId: "req1",
      shortId: "req1",
      kind: "verdict",
      group: "verdict",
      at: new Date(NOW - 10 * 60_000).toISOString(),
      atMs: NOW - 10 * 60_000,
      status: "accept",
      label: "review-worker",
      environment: null,
      sourceRef: null,
      workflowId: null,
      workerId: "w1",
      requestId: "req1",
      releaseId: null,
      hostId: "1234567890abcdef",
    },
    {
      id: "release.deploy:rel1:prod@100",
      copyId: "rel1",
      shortId: "rel1",
      kind: "release.deploy",
      group: "release",
      at: new Date(YESTERDAY).toISOString(),
      atMs: YESTERDAY,
      status: "ok",
      label: "v2.4.0",
      environment: "prod",
      sourceRef: null,
      workflowId: null,
      workerId: null,
      requestId: null,
      releaseId: "rel1",
      hostId: "1234567890abcdef",
    },
  ];

  const rows = buildActivityRows({
    terminals: [
      term("tui:1", "auth-refactor", "blocked", "Run migration?"),
      term("tui:2", "tests-runner", "done", "All 48 tests passed"),
      term("tui:3", "idle-shell", "working"),
    ],
    metaByKey: {
      "tui:1": { workspaceLabel: "api" },
      "tui:2": { workspaceLabel: "web" },
    },
    events: [
      { id: 1, at: NOW - 5 * 60_000, backend: "hc", type: "pane.exit_failed", target: "build-pane", summary: "Exited with code 1" },
      { id: 2, at: NOW - 2 * 60_000, backend: "hc", type: "machine.disconnected", target: "mac-studio", summary: "Lost SSH" },
    ],
    machines: [
      { id: "m1", name: "mac-studio", state: "offline" },
      { id: "m2", name: "build-02", state: "online" },
    ],
    milestones,
    clock: {
      at: NOW,
      rows: {
        "tui:1": { state: "blocked", since: NOW - 60_000, workingMs: 0, turns: 0, current: true, confirmedState: "blocked" },
        "tui:2": { state: "done", since: NOW - 15 * 60_000, workingMs: 0, turns: 1, current: true, confirmedState: "done" },
      },
    },
    openedAt: NOW - 30 * 60_000,
    now: NOW,
    words: WORDS,
  });

  // Working pane is not a timeline event; online machine is not offline.
  assert.equal(rows.length, 7);
  // Newest first.
  for (let i = 1; i < rows.length; i++) {
    assert.ok(rows[i - 1]!.at >= rows[i]!.at, "sorted newest first");
  }
  assert.equal(rows[0]!.kind, "machine-offline");
  assert.equal(rows[1]!.kind, "agent-asked");
  assert.equal(rows[1]!.paneKey, "tui:1");
  assert.equal(rows[1]!.where, "api");

  // Filtering
  assert.equal(filterActivityRows(rows, "all").length, 7);
  assert.equal(filterActivityRows(rows, "agents").length, 4);
  assert.equal(filterActivityRows(rows, "commits").length, 1);
  assert.equal(filterActivityRows(rows, "machines").length, 2);
});

test("groupActivityByDay splits Today and Yesterday in local time and countActivityToday counts today only", () => {
  const rows = buildActivityRows({
    terminals: [
      term("tui:1", "worker-a", "done", "Finished task"),
      term("tui:2", "worker-b", "blocked", "Need approval"),
    ],
    metaByKey: {},
    events: [
      { id: 10, at: NOW - 120_000, backend: "tui", type: "pane.failed", target: "worker-c", summary: "Test failed" },
      { id: 11, at: YESTERDAY, backend: "tui", type: "pane.failed", target: "old-worker", summary: "Old failure" },
    ],
    machines: [],
    clock: {
      at: NOW,
      rows: {
        "tui:1": { state: "done", since: NOW - 60_000, workingMs: 0, turns: 1, current: true, confirmedState: "done" },
        "tui:2": { state: "blocked", since: NOW - 30_000, workingMs: 0, turns: 0, current: true, confirmedState: "blocked" },
      },
    },
    openedAt: NOW - 600_000,
    now: NOW,
    words: WORDS,
  });

  const groups = groupActivityByDay(rows, NOW);
  assert.equal(groups.length, 2);
  assert.equal(groups[0]!.labelKind, "today");
  assert.equal(groups[0]!.dayKey, localDayKey(NOW));
  assert.equal(groups[0]!.rows.length, 3);
  assert.equal(groups[1]!.labelKind, "yesterday");
  assert.equal(groups[1]!.rows.length, 1);

  const counts = countActivityToday(rows, NOW);
  assert.equal(counts.finished, 1);
  assert.equal(counts.failed, 1); // Yesterday's failure is NOT counted in Today
  assert.equal(counts.answered, null); // No answered source -> omitted rather than invented
  assert.equal(counts.commits, null);  // No commits source -> omitted rather than invented
  assert.equal(formatClockTime(NOW), "14:30");
});
