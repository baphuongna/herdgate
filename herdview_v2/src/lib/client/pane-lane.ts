/*
 * Từ vựng trạng thái pane (D05, `docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md`): một bảng
 * thuần, không React, chạy được bằng node. Mọi bề mặt đọc trạng thái pane — Explorer, bảng Agents,
 * kit Row, tab, chi tiết — đi qua đây, nên một làn có đúng một tiếng Việt và một tiếng Anh.
 *
 * Năm làn: đang chạy · cần bạn · xong việc (Herdr báo `done`) · rảnh (`idle`) · chưa biết.
 * "Xong việc" và "rảnh" là hai làn riêng. Không có dữ liệu → "chưa biết", không suy.
 *
 * Ví dụ: {state: "blocked"} → "waiting" → "Cần bạn" / "Needs you"; status null → "unknown".
 */

import type { MessageKey } from "../i18n.ts";

export type PaneLane = "waiting" | "running" | "done" | "idle" | "unknown";

/** Thứ tự các làn trên bảng và trong bộ lọc: cái cần người trước, cái yên tĩnh sau. */
export const PANE_LANES: readonly PaneLane[] = ["waiting", "running", "done", "idle", "unknown"];

/** Một làn = một từ vi + một từ en; chữ này là nhãn trạng thái ở mọi bề mặt. */
export const LANE_WORD_KEY: Record<PaneLane, MessageKey> = {
  waiting: "pane.lane.waiting",
  running: "pane.lane.running",
  done: "pane.lane.done",
  idle: "pane.lane.idle",
  unknown: "pane.lane.unknown",
};

/**
 * Tín hiệu → làn. `state` là chữ cả hai backend dùng (`Status.state`: working | idle | blocked |
 * done | unknown); null/không có/chữ lạ đều là "chưa biết" — không pane nào bị suy thành "xong việc".
 */
export function laneOfState(state: string | null | undefined): PaneLane {
  if (state === "blocked") return "waiting";
  if (state === "working") return "running";
  if (state === "done") return "done";
  if (state === "idle") return "idle";
  return "unknown";
}

/** Từ điển của bảng: làn → chuỗi đã dịch. Truyền `translate` vào để file này không gọi i18n. */
export function laneWords(translate: (key: MessageKey) => string): Record<PaneLane, string> {
  return {
    waiting: translate(LANE_WORD_KEY.waiting),
    running: translate(LANE_WORD_KEY.running),
    done: translate(LANE_WORD_KEY.done),
    idle: translate(LANE_WORD_KEY.idle),
    unknown: translate(LANE_WORD_KEY.unknown),
  };
}
