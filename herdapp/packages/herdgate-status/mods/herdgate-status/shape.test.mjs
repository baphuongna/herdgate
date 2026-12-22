// node --test packages/herdgate-status/mods/herdgate-status/shape.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "./shape.js";

const now = 1_700_000_000_000;
const worker = (o = {}) => ({
  id: "abcdef12-3456-7890-abcd-ef1234567890",
  role: "advisor", mode: "advisor", status: "blocked", createdAt: now - 180_000,
  request: { id: "r1", phase: "replied", result: { status: "ok" } },
  ...o,
});

const herd = [
  worker(),
  worker({ id: "beef1234-1111", role: "critic", status: "working", createdAt: now - 7_200_000,
    request: { id: "r2", phase: "dispatched" } }),
  worker({ id: "cafe5678-2222", role: "handoff", status: "closed", createdAt: now - 86_400_000,
    request: { id: "r3", phase: "replied", result: { status: "ok" } } }),
  worker({ id: "dead0000-3333", role: "rca", status: "gone", createdAt: now - 3_600_000, request: null }),
];

test("a worker is banded by what it needs, not by the word its status happens to be", () => {
  assert.equal(S.band(worker()), "blocked");
  assert.equal(S.band(worker({ status: "launch_failed" })), "blocked");
  assert.equal(S.band(worker({ status: "working" })), "working");
  assert.equal(S.band(worker({ status: "starting" })), "working");
  assert.equal(S.band(worker({ status: "planned" })), "working");
  // A finished pane with an answer is done; a finished pane with none is closed.
  assert.equal(S.band(worker({ status: "closed" })), "done");
  assert.equal(S.band(worker({ status: "closed", request: null })), "closed");
  assert.equal(S.band(worker({ status: "gone", request: null })), "closed");
  assert.equal(S.band(worker({ status: "different_agent" })), "other");
  assert.equal(S.band(undefined), "other", "a record with nothing on it is not a crash");
});

test("the word on a row says what it is doing now", () => {
  assert.equal(S.word(worker()), "needs you");
  assert.equal(S.word(worker({ status: "launch_failed" })), "failed");
  assert.equal(S.word(worker({ status: "working" })), "working");
  assert.equal(S.word(worker({ status: "planned" })), "starting");
  assert.equal(S.word(worker({ status: "closed" })), "done");
  assert.equal(S.word(worker({ status: "gone", request: null })), "gone");
  assert.equal(S.word(worker({ status: "different_agent" })), "other");
});

test("an age is two characters wide and rounds as a person reads it", () => {
  assert.equal(S.age(now - 5_000, now), "now");
  assert.equal(S.age(now - 60_000, now), "1m");
  assert.equal(S.age(now - 59 * 60_000, now), "59m");
  assert.equal(S.age(now - 60 * 60_000, now), "1h");
  assert.equal(S.age(now - 23 * 3_600_000, now), "23h");
  assert.equal(S.age(now - 24 * 3_600_000, now), "1d");
  assert.equal(S.age(undefined, now), "", "no time is no age, not NaN");
});

test("a label is the role and the short id the CLI prints", () => {
  assert.equal(S.label(worker()), "advisor abcdef12");
  assert.equal(S.label(worker({ role: undefined })), "advisor abcdef12", "mode stands in for a role");
  assert.equal(S.label({ id: "x" }), "worker x");
});

test("the sections come in the order the panel reads: needs you first, closed last", () => {
  const names = S.sections(herd, { now }).map((s) => s.name);
  assert.deepEqual(names, ["blocked", "working", "done", "closed"]);
  const counts = S.sections(herd, { now }).map((s) => s.total);
  assert.deepEqual(counts, [1, 1, 1, 1]);
});

test("a section with nothing in it is not drawn at all", () => {
  const one = S.sections([worker()], { now });
  assert.equal(one.length, 1);
  assert.equal(one[0].label, "Needs you");
});

test("inside a section the newest worker is first", () => {
  const two = S.sections([
    worker({ id: "old00001", createdAt: now - 10_000 }),
    worker({ id: "new00001", createdAt: now - 1_000 }),
  ], { now });
  assert.deepEqual(two[0].rows.map((r) => r.id), ["new00001", "old00001"]);
});

test("a filter keeps a worker whose role, id or phase holds every word", () => {
  assert.equal(S.sections(herd, { query: "critic", now })[0].rows.length, 1);
  assert.equal(S.sections(herd, { query: "beef", now })[0].rows[0].id, "beef1234-1111");
  // The request's phase is searched too: filtering for what a worker is doing finds it.
  const byPhase = S.sections(herd, { query: "dispatched", now });
  assert.equal(byPhase.length, 1);
  assert.equal(byPhase[0].rows[0].id, "beef1234-1111");
  assert.equal(S.sections(herd, { query: "critic handoff", now }).length, 0, "words are all required, on one worker");
  assert.equal(S.sections(herd, { query: "", now }).length > 0, true);
});

test("a folded section keeps its header and hides its rows", () => {
  const folded = S.sections(herd, { now, fold: new Set(["working"]) });
  const flat = S.flat(folded);
  assert.ok(flat.some((r) => r.header && r.name === "working" && !r.open));
  assert.ok(!flat.some((r) => !r.header && r.band === "working"));
});

test("the arrow keys skip the headers and wrap at both ends", () => {
  const flat = S.flat(S.sections(herd, { now }));
  assert.equal(S.move(flat, "abcdef12-3456-7890-abcd-ef1234567890", 1).id, "beef1234-1111");
  assert.equal(S.move(flat, "beef1234-1111", -1).id, "abcdef12-3456-7890-abcd-ef1234567890");
  assert.equal(S.move(flat, "dead0000-3333", 1).id, "abcdef12-3456-7890-abcd-ef1234567890", "wraps to the top");
  assert.equal(S.move(flat, "abcdef12-3456-7890-abcd-ef1234567890", -1).id, "dead0000-3333", "and to the bottom");
  assert.equal(S.move(flat, "not-there", 1)?.id, "abcdef12-3456-7890-abcd-ef1234567890", "an unknown selection starts at the first row");
  assert.equal(S.move(flat, "not-there", -1)?.id, "dead0000-3333", "and the last, going up");
  assert.equal(S.move([], null, 1), null);
});

test("the summary says what the whole herd is, needs-you first", () => {
  assert.deepEqual(S.summary(herd).words, "1 needs you · 1 working · 1 done · 1 closed");
  assert.equal(S.summary(herd).total, 4, "every worker is counted once");
  assert.equal(S.summary(herd).closed, 1);
  // The card's own line drops history while anything is live, and says it when nothing is.
  assert.equal(S.summary(herd).live, "1 needs you · 1 working");
  assert.equal(S.summary([worker({ status: "closed" })]).live, "1 done");
  assert.equal(S.summary([]).words, "no workers yet");
  // A record that is none of the four bands is still named, so the line adds up.
  assert.equal(S.summary([worker({ status: "idle", request: null })]).words, "1 other");
});

test("the meter has one row per section that has workers, and a full bar for the biggest", () => {
  const rows = S.meter(herd);
  assert.deepEqual(rows.map((r) => r.id), ["blocked", "working", "done"]);
  assert.ok(rows.every((r) => r.pct === 100), "one of each: every bar is full");
  const lopsided = S.meter([worker(), worker({ id: "b1" }), worker({ id: "b2", status: "working" })]);
  assert.deepEqual(lopsided.map((r) => r.pct), [100, 50]);
  assert.deepEqual(S.meter([]), [], "no workers, no rows");
});

test("the meter's color says what needs a person first", () => {
  const t = { blocked: "#red", working: "#blue", dim: "#grey" };
  assert.equal(S.level("blocked", t), "#red");
  assert.equal(S.level("working", t), "#blue");
  assert.equal(S.level("done", t), "#grey");
});
