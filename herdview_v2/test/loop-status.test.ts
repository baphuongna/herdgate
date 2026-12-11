/*
 * D13 LoopSnapshot — adapter đọc `state.json` đúng cách plugin đọc (adapter/loop-status.ts); thiết bị
 * đọc lại câu trả lời theo kiểu, không logTail (protocol/loop.ts); câu trả lời thành "đang đọc gì"
 * (client/loop-status.ts). Không mạng, không Herdr, không plugin/ — file tạm trong tmpdir.
 */
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createLoopStatus, loopStateCandidates, readLoopStateFile } from "../adapter/loop-status.ts";
import { loopAudit, loopPhase, LOOP_STATUS_METHOD, readLoopStatus } from "../src/lib/protocol/loop.ts";
import { loopReadingOf, loopRows, loopSourceLine, type LoopReading } from "../src/lib/client/loop-status.ts";
import { TUI_READ_METHODS, classify } from "../src/lib/protocol/hv.ts";
import { loadLang, translate } from "../src/lib/i18n.ts";
// O8-3c: Vietnamese is its own chunk now — bring it in before the tests read it.
await loadLang("vi");

const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("vi", key, vars);
const te = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate("en", key, vars);
/** A read answer as a snapshot (the test wants one), or a thrown assertion. */
const snapOf = (raw: unknown, at = 1) => { const result = readLoopStatus(raw, at); assert.equal(result.ok, true, "the fixture reads as a snapshot"); return result as Extract<typeof result, { ok: true }>; };

const REAL = { paneId: "w8:p2", workspaceId: "w8", status: "running", paused: true, armed: true, cycles: 7, noopStreak: 0, workStreak: 3,
  lastNudgeAt: 1_700_000_000_000, startedAt: 1_699_000_000_000, lastAuditAt: 1_700_000_100_000, pausedAt: 1_700_000_200_000, pausedBy: "auto" };

test("loop.status is a read on the tui backend — a `read` device may ask it, and it changes nothing", () => {
  assert.ok(TUI_READ_METHODS.includes(LOOP_STATUS_METHOD));
  assert.equal(classify("tui", LOOP_STATUS_METHOD), "read");
  assert.equal(classify("hc", LOOP_STATUS_METHOD), "unknown", "the loop plugin lives in the Herdr home, not on herdr-core");
});

test("the adapter reads the plugin's state.json like the plugin does: BOM stripped, every real field, no log, a number for cycles", () => {
  const dir = mkdtempSync(join(tmpdir(), "loop-status-"));
  try {
    writeFileSync(join(dir, "state.json"), "\uFEFF" + JSON.stringify(REAL), "utf8");
    writeFileSync(join(dir, "loop.log"), "secret-looking log line\n", "utf8");
    const result = createLoopStatus({ env: { HERDGATE_LOOP_STATE_DIR: dir }, home: dir, now: () => 1_700_000_300_000 }).call();
    assert.deepEqual(result, {
      ok: true, paneId: "w8:p2", workspaceId: "w8", status: "running", paused: true, pausedBy: "auto", pausedAt: 1_700_000_200_000,
      cycles: 7, lastNudgeAt: 1_700_000_000_000, deferredUntil: null, lastAuditAt: 1_700_000_100_000, auditHold: null, observedAt: 1_700_000_300_000,
    });
    assert.equal("logTail" in result, false, "the log tail never travels");
    assert.equal(JSON.stringify(result).includes("secret-looking"), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const missing = createLoopStatus({ env: {}, home: join(tmpdir(), "no-such-home-" + Date.now()) }).call();
  assert.deepEqual(missing, { ok: false, error: "unknown" });
});

test("a state that is not the plugin's — missing, broken, an array, a huge file — is unknown, never a throw and never a guess", () => {
  const dir = mkdtempSync(join(tmpdir(), "loop-bad-"));
  try {
    assert.deepEqual(readLoopStateFile(join(dir, "state.json"), 1), { ok: false, error: "unknown" }, "missing");
    writeFileSync(join(dir, "state.json"), "{not json", "utf8");
    assert.deepEqual(readLoopStateFile(join(dir, "state.json"), 1), { ok: false, error: "unknown" }, "broken");
    writeFileSync(join(dir, "state.json"), "[1,2]", "utf8");
    assert.deepEqual(readLoopStateFile(join(dir, "state.json"), 1), { ok: false, error: "unknown" }, "an array is not a state");
    writeFileSync(join(dir, "state.json"), JSON.stringify({ ...REAL, pad: "x".repeat(70 * 1024) }), "utf8");
    assert.deepEqual(readLoopStateFile(join(dir, "state.json"), 1), { ok: false, error: "unknown" }, "a file past the cap is not read");
    // A state with nothing but a status still reads: absent fields are null / 0, not invented.
    writeFileSync(join(dir, "state.json"), JSON.stringify({ status: "idle" }), "utf8");
    const sparse = readLoopStateFile(join(dir, "state.json"), 5);
    assert.equal(sparse.ok, true);
    if (sparse.ok) {
      assert.deepEqual([sparse.paneId, sparse.pausedBy, sparse.lastAuditAt, sparse.cycles, sparse.deferredUntil, sparse.observedAt], [null, null, null, 0, null, 5]);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the state directory is found by the plugin's own rules, in order, and the first state.json wins", () => {
  const home = mkdtempSync(join(tmpdir(), "loop-home-"));
  try {
    mkdirSync(join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.host"), { recursive: true });
    mkdirSync(join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.loop"), { recursive: true });
    writeFileSync(join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.loop", "state.json"), JSON.stringify({ status: "done", cycles: 2 }), "utf8");
    // 4: the publisher's rule — a sibling dev.herdgate.loop of HERDR_PLUGIN_STATE_DIR.
    const viaSibling = createLoopStatus({ env: { HERDR_PLUGIN_STATE_DIR: join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.host") }, home }).call();
    assert.equal(viaSibling.ok && viaSibling.status, "done");
    // 6: Herdr's own layout under the home dir, with no env at all.
    const viaHome = createLoopStatus({ env: {}, home }).call();
    assert.equal(viaHome.ok && viaHome.cycles, 2);
    // 3: HERDR_PLUGIN_STATE_DIR pointing straight at the loop plugin's dir (the plugin's own rule).
    const direct = createLoopStatus({ env: { HERDR_PLUGIN_STATE_DIR: join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.loop") }, home }).call();
    assert.equal(direct.ok && direct.status, "done");
    // 1: the probe/test override wins over everything, even when it holds nothing.
    const override = join(home, "override");
    mkdirSync(override);
    const none = createLoopStatus({ env: { HERDGATE_LOOP_STATE_DIR: override, HERDR_PLUGIN_STATE_DIR: join(home, ".local", "state", "herdr", "plugins", "dev.herdgate.loop") }, home }).call();
    assert.equal(none.ok && none.cycles, 2, "an empty override dir falls through to the next candidate; the first state.json that exists wins");
    // The order itself, deduped, no empty entries.
    const files = loopStateCandidates({ HERDGATE_LOOP_STATE_DIR: "/a", HERDR_LOOP_STATE_DIR: "/a", HERDR_PLUGIN_STATE_DIR: "/p/dev.herdgate.host" }, "/home/u");
    assert.deepEqual(files, [
    "/a/state.json", "/p/dev.herdgate.host/state.json", "/p/dev.herdgate.loop/state.json",
    "/home/u/.local/state/herdgate-loop/state.json", "/home/u/.local/state/herdr/plugins/dev.herdgate.loop/state.json",
  ]);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("readLoopStatus types the answer, maps the publisher's `pane.id`, and drops a logTail if one ever arrives", () => {
  const fromPublisher = { ok: true, pane: { id: "w1:p1", alive: null }, status: "running", paused: false, pausedBy: null, cycles: 3, lastNudgeAt: 10, deferredUntil: null, logTail: ["line"] };
  const typed = readLoopStatus(fromPublisher, 99);
  assert.equal(typed.ok, true);
  if (typed.ok) {
    assert.equal(typed.paneId, "w1:p1");
    assert.equal(typed.cycles, 3);
    assert.equal(typed.observedAt, 99);
    assert.equal("logTail" in typed, false);
  }
  assert.deepEqual(readLoopStatus({ ok: false, error: "unknown" }, 1), { ok: false, error: "unknown" });
  assert.deepEqual(readLoopStatus(null, 1), { ok: false, error: "unknown" });
  assert.deepEqual(readLoopStatus({ ok: 1 }, 1), { ok: false, error: "unknown" }, "only a true `ok` is ok");
  const negative = readLoopStatus({ ok: true, status: "running", cycles: -4, lastAuditAt: Number.NaN }, 1);
  assert.equal(negative.ok && negative.cycles, 0);
  assert.equal(negative.ok && negative.lastAuditAt, null);
  const hold = readLoopStatus({ ok: true, status: "running", auditHold: { rules: ["no-force", 7], at: 5 } }, 1);
  assert.deepEqual(hold.ok && hold.auditHold, { rules: ["no-force"], at: 5 });
});

test("phase: paused wins (the plugin keeps status running on auto-pause); unknown words are not guessed", () => {
  const base = snapOf({ ok: true, status: "running" }, 1);
  assert.equal(base.ok && loopPhase(base), "running");
  assert.equal(loopPhase(snapOf({ ok: true, status: "running", paused: true }, 1)), "paused");
  assert.equal(loopPhase(snapOf({ ok: true, status: "done" }, 1)), "done");
  assert.equal(loopPhase(snapOf({ ok: true, status: "chain-broke" }, 1)), "broken");
  assert.equal(loopPhase(snapOf({ ok: true, status: "idle" }, 1)), "unknown");
  assert.equal(loopPhase(snapOf({ ok: true, status: "something-new" }, 1)), "unknown");
  assert.equal(loopPhase(null), "unknown");
});

test("audit: a held violation is not a confirmed audit, and neither is invented when the state has none", () => {
  assert.deepEqual(loopAudit(snapOf({ ok: true, status: "running", auditHold: { rules: ["r1"], at: 5 }, lastAuditAt: 5 }, 1)), { kind: "hold", rules: ["r1"], at: 5 });
  assert.deepEqual(loopAudit(snapOf({ ok: true, status: "running", lastAuditAt: 5 }, 1)), { kind: "confirmed", at: 5 });
  assert.deepEqual(loopAudit(snapOf({ ok: true, status: "running" }, 1)), { kind: "unknown" }, "no lastAuditAt: no reliable result, not a pass");
  assert.deepEqual(loopAudit(null), { kind: "unknown" });
});

test("one answer beside the previous reading: ok · stale (kept, said old) · error · unknown (no source)", () => {
  const none: LoopReading = { snapshot: null, source: "unknown", error: null };
  const first = loopReadingOf({ ok: true, result: { ok: true, status: "running", cycles: 1 } }, none, 100);
  assert.equal(first.source, "ok");
  assert.equal(first.snapshot?.observedAt, 100);
  // The state file vanished after a good read: keep it, say it is old — never "unknown" as if nothing was read.
  const gone = loopReadingOf({ ok: true, result: { ok: false, error: "unknown" } }, first, 200);
  assert.equal(gone.source, "stale");
  assert.equal(gone.snapshot?.observedAt, 100, "the kept snapshot is the old one, not re-stamped");
  assert.equal(loopReadingOf({ ok: true, result: { ok: false } }, none, 200).source, "unknown", "nothing ever read: no source");
  // An adapter that does not know the method (older runtime) or has no tui backend: no source on this host.
  assert.equal(loopReadingOf({ ok: false, code: "unknown_method", message: "loop.status" }, none, 1).source, "unknown");
  assert.equal(loopReadingOf({ ok: false, code: "backend_unavailable", message: "" }, first, 1).source, "stale");
  // Any other failure is an error — or the old snapshot with the reason.
  const err = loopReadingOf({ ok: false, code: "socket", message: "no socket" }, none, 1);
  assert.deepEqual([err.source, err.error], ["error", "no socket"]);
  const kept = loopReadingOf({ ok: false, code: "timeout", message: "timed out" }, first, 300);
  assert.deepEqual([kept.source, kept.error, kept.snapshot?.observedAt], ["stale", "timed out", 100]);
});

test("the card's rows: only fields state.json really has, in both languages", () => {
  assert.deepEqual(loopRows(t, null), []);
  const sparse = snapOf({ ok: true, status: "running", cycles: 0 }, 1);
  assert.deepEqual(loopRows(t, sparse), [
    ["Số chu kỳ", "0"],
    ["Lần nhắc kế tiếp", "chưa hẹn"],
    ["Lần audit cuối", "Chưa có kết quả audit đáng tin cậy."],
  ], "no paused-by row while not paused, no next-nudge time when none is scheduled");
  const paused = snapOf({ ok: true, status: "running", paused: true, pausedBy: "auto", cycles: 12, deferredUntil: 1_700_000_000_000, lastAuditAt: 1_699_000_000_000 }, 1);
  const vi = loopRows(t, paused);
  assert.deepEqual(vi.map(([label]) => label), ["Số chu kỳ", "Tạm dừng bởi", "Lần nhắc kế tiếp", "Lần audit cuối"]);
  assert.equal(vi[1]?.[1], "auto", "the plugin's own word for who paused");
  assert.match(vi[3]?.[1] ?? "", /^xác nhận lúc /);
  const en = loopRows(te, paused);
  assert.equal(en[1]?.[0], "Paused by");
  assert.match(en[2]?.[1] ?? "", /^[A-Z][a-z]{2} \d+, \d/);
  const held = snapOf({ ok: true, status: "running", auditHold: { rules: ["no-force"], at: 1_699_000_000_000 } }, 1);
  assert.match(loopRows(t, held)[2]?.[1] ?? "", /^bị giữ — vi phạm no-force lúc /);
  assert.equal(loopRows(t, held).length, 3, "a hold replaces the last-audit line; it is not added to it");
});

test("the card's source line says what it is reading: when, how old, why it failed, or that there is no source", () => {
  const snapshot = snapOf({ ok: true, status: "running" }, 1_700_000_000_000);
  assert.equal(loopSourceLine(t, { snapshot: null, source: "unknown", error: null }), "Host chưa cung cấp nguồn đọc cho vòng cải tiến.");
  assert.equal(loopSourceLine(te, { snapshot: null, source: "unknown", error: null }), "This host provides no loop-status source.");
  assert.match(loopSourceLine(t, { snapshot, source: "ok", error: null }), /^Đọc lúc /);
  assert.match(loopSourceLine(te, { snapshot, source: "stale", error: null }), /^Last read; the host no longer answers — Read at /);
  assert.equal(loopSourceLine(t, { snapshot: null, source: "error", error: "no socket" }), "Không đọc được trạng thái vòng lặp: no socket");
  for (const key of ["ux.learn.loops", "ux.learn.paused", "ux.learn.running", "ux.learn.auditUnknown"] as const) {
    assert.notEqual(t(key), te(key), `${key} reads Vietnamese`);
  }
});
