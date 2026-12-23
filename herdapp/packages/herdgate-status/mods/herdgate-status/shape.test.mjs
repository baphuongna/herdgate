// node --test packages/herdgate-status/mods/herdgate-status/shape.test.mjs
//
// The fixtures are the records `herdgate agents ls --json` really prints, not a guess: a worker's
// request carries `outcome` (the result's status) and never `result`, which `publicWorker()` in
// plugin/agents/server/control.mjs takes out. A few cases use the `results --json` shape, where the
// whole `result` is there, because `shape.js` reads both.
import test from "node:test";
import assert from "node:assert/strict";
import * as S from "./shape.js";

const now = 1_700_000_000_000;
const worker = (o = {}) => ({
  id: "abcdef12-3456-7890-abcd-ef1234567890",
  role: "advisor", mode: "advisor", status: "blocked", createdAt: now - 180_000,
  request: { id: "r1", phase: "submitted" },
  ...o,
});
// A request that came back with a reply, in `ls`'s shape: `outcome`, no `result`.
const answered = (o = {}) => worker({ status: "done", request: { id: "r1", phase: "settled", outcome: "reply" }, ...o });
// ...and in `results`'s shape, where `result` is the whole record.
const withResult = (status = "reply") => worker({ status: "done", request: { id: "r1", phase: "settled", result: { status } } });

const herd = [
  worker(),
  worker({ id: "beef1234-1111", role: "critic", status: "working", createdAt: now - 7_200_000,
    request: { id: "r2", phase: "working" } }),
  answered({ id: "cafe5678-2222", role: "handoff", createdAt: now - 86_400_000,
    request: { id: "r3", phase: "settled", outcome: "reply" } }),
  worker({ id: "dead0000-3333", role: "rca", status: "gone", createdAt: now - 3_600_000, request: null }),
];

test("a worker is banded by what it needs, not by the word its status happens to be", () => {
  assert.equal(S.band(worker()), "blocked");
  assert.equal(S.band(worker({ status: "launch_failed", request: null })), "blocked");
  assert.equal(S.band(worker({ status: "launch_uncertain", request: null })), "blocked");
  assert.equal(S.band(worker({ status: "working" })), "working");
  assert.equal(S.band(worker({ status: "starting" })), "working");
  assert.equal(S.band(worker({ status: "planned" })), "working");
  assert.equal(S.band(worker({ status: "different_agent" })), "other");
  assert.equal(S.band(undefined), "other", "a record with nothing on it is not a crash");
});

test("a pane that is ready or over is done when its request answered, closed when it did not", () => {
  // Herdr's own words for a pane that is not busy: `idle` and `done`. Both are history once the
  // turn is over, and it is the request — `outcome` — that says whether there is anything to read.
  for (const status of ["idle", "done", "closed", "exited", "gone"]) {
    assert.equal(S.band(worker({ status, request: { id: "r", phase: "settled", outcome: "reply" } })), "done", status + " with an answer");
    assert.equal(S.band(worker({ status, request: { id: "r", phase: "settled", outcome: "provider_error" } })), "closed", status + " with none");
    assert.equal(S.band(worker({ status, request: null })), "closed", status + " with no request");
  }
  // `results --json` keeps the whole result: the same answer, read from `status`.
  assert.equal(S.band(withResult("reply")), "done");
  assert.equal(S.band(withResult("provider_error")), "closed");
});

test("the word on a row says what it is doing now", () => {
  assert.equal(S.word(worker()), "needs you");
  assert.equal(S.word(worker({ status: "launch_failed", request: null })), "failed");
  assert.equal(S.word(worker({ status: "launch_uncertain", request: null })), "unknown");
  assert.equal(S.word(worker({ status: "working" })), "working");
  assert.equal(S.word(worker({ status: "planned" })), "starting");
  assert.equal(S.word(answered()), "done");
  assert.equal(S.word(worker({ status: "gone", request: null })), "gone");
  assert.equal(S.word(worker({ status: "exited", request: { id: "r", phase: "unverified", outcome: "unverified_reply" } })), "exited");
  assert.equal(S.word(worker({ status: "different_agent" })), "other");
});

test("an unverified reply is not an answer", () => {
  // The CLI is explicit about it: a reply it could not verify is `unverified_reply`, not `reply`.
  const w = worker({ status: "exited", request: { id: "r", phase: "unverified", outcome: "unverified_reply" } });
  assert.equal(S.answered(w), false);
  assert.equal(S.band(w), "closed");
  // A request with no outcome at all has not answered either.
  assert.equal(S.answered(worker()), false);
  assert.equal(S.answered({}), false);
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

test("the CLI's own attention verdict needs a person, whatever the pane says", () => {
  // `attention()` in control.mjs sets these; the panel draws them as the call they are.
  assert.equal(S.band({ status: "idle", attention: "parent_gone" }), "blocked");
  assert.equal(S.word({ status: "idle", attention: "parent_gone" }), "parent gone");
  assert.equal(S.band({ status: "working", attention: "request_too_long" }), "blocked");
  assert.equal(S.word({ status: "working", attention: "request_too_long" }), "long");
  assert.equal(S.band({ status: "blocked", attention: "blocked_too_long" }), "blocked");
  assert.equal(S.word({ status: "blocked", attention: "blocked_too_long" }), "needs you", "the pane's own word wins");
  // A warning about the pane is not a call for a person.
  assert.equal(S.band({ status: "done", request: { id: "r", outcome: "reply" }, warning: "pane_turn_untracked" }), "done");
  assert.equal(S.band({ status: "working", attention: "different_agent" }), "working");
});

test("an answer that could not be delivered needs a person, and says why", () => {
  // `delivery.waiting` in publicWorker(): the result is queued for a parent Pi conversation that is
  // gone or is on another conversation. The request still answered, so the pane word alone would
  // file it under Done and nobody would read the answer.
  const parentGone = { ...answered(), request: { id: "r1", phase: "settled", outcome: "reply", delivery: { phase: "pending", outcome: "reply", waiting: "parent_gone" } } };
  // With `now`, as the panel passes it: a day later the same answer is Missed (see the test for that).
  assert.equal(S.band(parentGone, now), "blocked");
  assert.equal(S.word(parentGone, now), "undelivered");
  const otherSession = { ...answered(), request: { id: "r1", phase: "settled", outcome: "reply", delivery: { phase: "pending", outcome: "reply", waiting: "parent_session" } } };
  assert.equal(S.band(otherSession, now), "blocked");
  assert.equal(S.word(otherSession, now), "undelivered");
  // A delivered result (`accepted`) is an ordinary done row.
  const delivered = { ...answered(), request: { id: "r1", phase: "settled", outcome: "reply", delivery: { phase: "accepted", outcome: "reply" } } };
  assert.equal(S.band(delivered), "done");
  // The row carries the waiting value, so the dialog can say which parent it is.
  const [section] = S.sections([parentGone], { now });
  assert.equal(section.rows[0].waiting, "parent_gone");
  assert.equal(section.rows[0].held, false);
  assert.equal(section.rows[0].kept, false);
});

test("a kept checkout needs a person: the worker is over but its work is still on disk", () => {
  const kept = { ...answered(), status: "closed", worktree: { state: "kept", reason: "dirty", path: "/tmp/wt" } };
  assert.equal(S.band(kept), "blocked");
  assert.equal(S.word(kept), "worktree kept");
  const [section] = S.sections([kept], { now });
  assert.equal(section.rows[0].kept, true);
  assert.equal(section.rows[0].keptReason, "dirty");
  // A removed checkout is history like the closed worker it belongs to.
  const removed = { ...answered(), status: "closed", worktree: { state: "removed" } };
  assert.equal(S.band(removed), "done");
  assert.equal(S.word(removed), "done");
});

test("a live hold keeps the row where it is and marks it held; an expired one holds nothing", () => {
  const held = { ...answered(), status: "idle", hold: { mode: "until", until: now + 60_000, by: "parent" } };
  assert.equal(S.band(held), "done");
  assert.equal(S.word(held), "done");
  const [section] = S.sections([held], { now });
  assert.equal(section.rows[0].held, true);
  const expired = { ...answered(), status: "idle", hold: { mode: "until", until: now - 60_000, expired: true, by: "parent" } };
  assert.equal(S.sections([expired], { now })[0].rows[0].held, false, "an expired hold is not a hold");
  assert.equal(S.band(expired), "done", "and does not change the band");
});

test("the filter finds a worker by the facts the row draws", () => {
  const waiting = { ...answered(), id: "wait0001", request: { id: "r", phase: "settled", outcome: "reply", delivery: { phase: "pending", waiting: "parent_session" } } };
  assert.equal(S.sections([waiting], { query: "parent_session", now })[0].rows[0].id, "wait0001");
  assert.equal(S.sections([waiting], { query: "undelivered", now })[0].rows[0].id, "wait0001");
  const kept = { ...answered(), id: "kept0001", status: "closed", worktree: { state: "kept", reason: "dirty" } };
  assert.equal(S.sections([kept], { query: "dirty", now })[0].rows[0].id, "kept0001");
  assert.equal(S.sections([kept], { query: "worktree", now })[0].rows[0].id, "kept0001");
  const gone = { ...answered(), id: "gone0001", status: "idle", attention: "parent_gone" };
  assert.equal(S.sections([gone], { query: "parent gone", now })[0].rows[0].id, "gone0001");
});

test("a row carries the model the worker runs on, when the CLI names one", () => {
  const [section] = S.sections([{ ...worker(), status: "closed", sessionModel: { model: "chiase/deepseek-v4.1-flash" } }], { now });
  assert.equal(section.rows[0].model, "chiase/deepseek-v4.1-flash");
  const [profile] = S.sections([{ ...worker(), status: "closed", profile: { model: "pi/opus" } }], { now });
  assert.equal(profile.rows[0].model, "pi/opus", "the profile stands in before the session has one");
  assert.equal(S.sections([{ ...worker(), status: "closed" }], { now })[0].rows[0].model, null);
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
  const byPhase = S.sections(herd, { query: "working", now });
  assert.ok(byPhase.some((s) => s.rows.some((r) => r.id === "beef1234-1111")));
  // And the outcome `ls` keeps, so `reply` finds what came back with one.
  const byOutcome = S.sections(herd, { query: "reply", now });
  assert.equal(byOutcome.length, 1);
  assert.equal(byOutcome[0].rows[0].id, "cafe5678-2222");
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
  assert.equal(S.summary([]).words, "no workers yet");
  // A record that is none of the four bands is still named, so the line adds up.
  assert.equal(S.summary([worker({ status: "idle", request: null })]).words, "1 closed");
  assert.equal(S.summary([worker({ status: "different_agent", request: null })]).words, "1 other");
});

// A need that is only a lost parent's: the CLI says `parent_gone`, or the answer is waiting for a
// parent that is not there. The fixtures are what this machine really carries — starts that failed
// weeks ago with nobody left to tell, answers that settled days ago for a pane since closed.
const day = S.FRESH_FOR;
const stranded = (o = {}) => answered({ status: "idle", attention: "parent_gone", request: { id: "r1", phase: "settled", outcome: "reply", delivery: { waiting: "parent_gone" } }, ...o });
const failedStart = (o = {}) => worker({ status: "launch_failed", request: null, attention: "parent_gone", ...o });

test("a need that is only a lost parent's is needs you for a day, then missed", () => {
  const fresh = stranded({ createdAt: now - 2 * 3_600_000, statusSince: now - 3_600_000 });
  const old = stranded({ createdAt: now - 6 * day, statusSince: now - 5 * day });
  assert.equal(S.band(fresh, now), "blocked", "a person still has the day to pick the answer up");
  assert.equal(S.band(old, now), "missed", "after that it waited for nobody");
  assert.equal(S.word(old, now), "missed");
  assert.equal(S.band(failedStart({ createdAt: now - 22 * day, statusSince: now - 22 * day }), now), "missed");
  assert.equal(S.band(failedStart({ createdAt: now - 3_600_000 }), now), "blocked", "a start that failed today is still news");
  // The day counts from when the worker came to rest, not from when it was made.
  assert.equal(S.band(stranded({ createdAt: now - 10 * day, statusSince: now - 2 * 3_600_000 }), now), "blocked");
  assert.equal(S.band(stranded({ createdAt: now - 10 * day }), now), "missed", "no `statusSince`: from when it was made");
  // A blocked pane is alive and asking: a person can answer it whenever, so it never ages out.
  assert.equal(S.band(worker({ attention: "parent_gone", createdAt: now - 9 * day, statusSince: now - 9 * day }), now), "blocked");
  // A checkout with work in it waits as long as the files do.
  assert.equal(S.band(worker({ status: "closed", request: null, worktree: { state: "kept" }, createdAt: now - 9 * day }), now), "blocked");
  // A need with a parent still there is not a lost parent's, however old.
  assert.equal(S.band(worker({ status: "launch_failed", request: null, createdAt: now - 9 * day }), now), "blocked");
  assert.equal(S.band(worker({ status: "working", attention: "request_too_long", createdAt: now - 9 * day }), now), "blocked");
});

test("missed is its own section, after Done, and is counted apart from needs you", () => {
  const old = stranded({ id: "dead0000-4444", createdAt: now - 5 * day, statusSince: now - 4 * day });
  const list = [worker(), old, answered()];
  const sections = S.sections(list, { now });
  assert.deepEqual(sections.map((x) => x.name), ["blocked", "done", "missed"]);
  assert.deepEqual(sections[2].rows.map((r) => [r.label, r.word]), [["advisor dead0000", "missed"]]);
  assert.equal(S.summary(list, now).waiting, 1, "the one blocked pane");
  assert.equal(S.summary(list, now).missed, 1);
  assert.deepEqual(S.summary(list, now).words, "1 needs you · 1 done · 1 missed");
  // The views: a filter for `missed` finds it, as every word a row draws does.
  assert.equal(S.sections(list, { query: "missed", now }).length, 1);
  assert.equal(S.sections(list, { query: "parent gone", now }).length, 1, "the fact is still on the row");
});
