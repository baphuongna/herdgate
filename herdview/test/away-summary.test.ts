// S3c — away-summary.ts: the lines a returning tab sees. Pure: the events in, the (at most three)
// lines plus "+N more" out, and the 5-minute gate that keeps a covered tab from claiming to be away.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AWAY_MAX_LINES,
  AWAY_MIN_MS,
  awayEventsFromAlerts,
  awayNoticeEvents,
  summarizeAway,
  type AwayEvent,
} from "../src/lib/client/away-summary.ts";
import { translate } from "../src/lib/i18n.ts";

const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);
const minute = 60_000;
const now = 10 * minute;
const waiting = (pane: string, atMinutes: number): AwayEvent => ({ kind: "waiting", pane, at: atMinutes * minute });
const done = (pane: string, atMinutes: number): AwayEvent => ({ kind: "done", pane, at: atMinutes * minute });
const notice = (text: string, atMinutes: number): AwayEvent => ({ kind: "notice", pane: text, at: atMinutes * minute });

test("nothing to say: not away long enough, or nothing waited", () => {
  assert.equal(summarizeAway([waiting("pi-worker", 0)], AWAY_MIN_MS, t, now), null, "exactly five minutes is not yet away");
  assert.equal(summarizeAway([], AWAY_MIN_MS + 1, t, now), null, "an empty tab has no summary");
  assert.equal(summarizeAway([waiting("pi-worker", 0)], AWAY_MIN_MS + 1, t, now)?.lines.length, 1, "one minute more is");
});

test("needs-you leads, each line says its own age, and three lines cap the card", () => {
  const events = [
    notice("Machines unreachable", 8),
    done("build", 9),
    waiting("pi-worker", 5),
    waiting("lint", 7),
    done("test", 8),
  ];
  const view = summarizeAway(events, AWAY_MIN_MS + minute, t, now);
  assert.ok(view !== null);
  assert.equal(view.lines.length, AWAY_MAX_LINES, "at most three lines");
  assert.deepEqual(view.lines, [
    "pi-worker has waited 5 min",
    "lint has waited 3 min",
    "build finished",
  ], "waiting lines lead — longest wait first — then finished");
  assert.equal(view.more, 2, "the rest is one count");
});

test("a waiting pane's age never reads as zero minutes", () => {
  const view = summarizeAway([waiting("fresh", now - 10_000)], AWAY_MIN_MS + 1, t, now);
  assert.deepEqual(view?.lines, ["fresh has waited 1 min"]);
});

test("an ended pane and a notice are their own kinds of line", () => {
  const view = summarizeAway([
    { kind: "ended", pane: "old shell", at: 9 * minute },
    notice("Machines unreachable", 8),
  ], AWAY_MIN_MS + minute, t, now);
  assert.deepEqual(view?.lines, ["old shell ended", "Machines unreachable"]);
});

test("alerts and notices map to away events with the pane's title", () => {
  assert.deepEqual(awayEventsFromAlerts([
    { id: "a", kind: "blocked", terminalKey: "hc:a", title: "pi-worker", at: 5 * minute },
    { id: "b", kind: "done", terminalKey: "hc:b", title: "build", at: 6 * minute },
    { id: "c", kind: "ended", terminalKey: "tui:c", title: "old shell", at: 7 * minute },
  ]), [
    { kind: "waiting", pane: "pi-worker", at: 5 * minute },
    { kind: "done", pane: "build", at: 6 * minute },
    { kind: "ended", pane: "old shell", at: 7 * minute },
  ]);
  assert.deepEqual(awayNoticeEvents([{ title: "Machines unreachable", at: 8 * minute }]), [
    { kind: "notice", pane: "Machines unreachable", at: 8 * minute },
  ]);
});

test("Đợt 5: with several hosts a line names the host the pane lives on; with one, it names none", () => {
  const events = [
    { kind: "waiting", pane: "pi-worker", at: 5 * minute, host: "Second TUI" },
    { kind: "waiting", pane: "pi-worker", at: 7 * minute, host: "This machine" },
    { kind: "done", pane: "build", at: 8 * minute, host: "Second TUI" },
    { kind: "notice", pane: "Reconnected", at: 9 * minute, host: "Second TUI" },
  ] as AwayEvent[];
  const view = summarizeAway(events, AWAY_MIN_MS + minute, t, now);
  assert.ok(view !== null);
  assert.deepEqual(view.lines, [
    "pi-worker (Second TUI) has waited 5 min",
    "pi-worker (This machine) has waited 3 min",
    "build (Second TUI) finished",
  ]);
  assert.equal(view.more, 1, "the notice is the one left out");
  const build = { id: "a1", kind: "done", terminalKey: "tui:build", title: "build", at: 8 * minute } as const;
  assert.deepEqual(awayEventsFromAlerts([build], "Second TUI"), [{ kind: "done", pane: "build", at: 8 * minute, host: "Second TUI" }]);
  assert.deepEqual(awayEventsFromAlerts([build]), [{ kind: "done", pane: "build", at: 8 * minute }]);
  assert.deepEqual(awayNoticeEvents([{ title: "Reconnected", at: 9 * minute }], "Second TUI"), [
    { kind: "notice", pane: "Reconnected", at: 9 * minute, host: "Second TUI" },
  ]);
});
