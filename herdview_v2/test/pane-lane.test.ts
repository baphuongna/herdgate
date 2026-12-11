/*
 * D05 — bảng từ trạng thái pane (`pane-lane.ts`): một làn một từ vi + một từ en; mọi bề mặt đọc cùng
 * bảng. Không DOM, không React.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LANE_WORD_KEY, laneOfState, laneWords, PANE_LANES } from "../src/lib/client/pane-lane.ts";
import { loadLang, translate, type MessageKey } from "../src/lib/i18n.ts";
// O8-3c: Vietnamese is its own chunk now — bring it in before the tests read it.
await loadLang("vi");

const t = (key: MessageKey, vars?: Record<string, string | number>) => translate("en", key, vars);
const tv = (key: MessageKey, vars?: Record<string, string | number>) => translate("vi", key, vars);

test("mỗi tín hiệu rơi đúng một làn; không có dữ liệu là chưa biết, không suy", () => {
  assert.equal(laneOfState("blocked"), "waiting");
  assert.equal(laneOfState("working"), "running");
  assert.equal(laneOfState("done"), "done");
  assert.equal(laneOfState("idle"), "idle");
  assert.equal(laneOfState("unknown"), "unknown");
  assert.equal(laneOfState(null), "unknown");
  assert.equal(laneOfState(undefined), "unknown");
  assert.equal(laneOfState(""), "unknown");
  assert.equal(laneOfState("finished"), "unknown", "a word no backend sends is not guessed into done");
});

test("năm làn, mỗi làn đúng một từ tiêng Việt và một từ tiếng Anh — xong việc và rảnh là hai làn", () => {
  assert.deepEqual(PANE_LANES, ["waiting", "running", "done", "idle", "unknown"]);
  const en = laneWords(t);
  const vi = laneWords(tv);
  assert.deepEqual(en, { waiting: "Needs you", running: "Running", done: "Finished", idle: "Idle", unknown: "Unknown" });
  assert.deepEqual(vi, { waiting: "Cần bạn", running: "Đang chạy", done: "Xong việc", idle: "Rảnh", unknown: "Chưa biết" });
  // One word per lane: no lane's word is another lane's word, in either language.
  assert.equal(new Set(Object.values(en)).size, 5);
  assert.equal(new Set(Object.values(vi)).size, 5);
  for (const lane of PANE_LANES) {
    assert.ok(vi[lane] !== en[lane], `${lane} reads Vietnamese`);
  }
});

test("mọi bề mặt đọc cùng bảng: đồng hồ agent và bảng Agents cho cùng tín hiệu cùng làn, cùng khoá từ", async () => {
  const { STATE_WORD_KEY, STATE_ORDER } = await import("../src/lib/client/agent-clock.ts");
  const { boardStateOfConfirmed, laneOf, LANES } = await import("../src/lib/client/agents-board.ts");
  for (const state of STATE_ORDER) {
    assert.equal(STATE_WORD_KEY[state], LANE_WORD_KEY[laneOfState(state)], `agent-clock: ${state}`);
    assert.equal(laneOf(boardStateOfConfirmed(state)), laneOfState(state), `agents-board: ${state}`);
  }
  assert.deepEqual(LANES, PANE_LANES, "the board's lanes are the table's, in its order");
});
