/*
 * LoopSnapshot (D13): trạng thái vòng lặp của plugin `dev.herdgate.loop` đọc RIÊNG cho Herdview — chỉ
 * những trường `state.json` thật có, KHÔNG có `logTail` (đuôi log có thể chứa dữ liệu riêng).
 *
 * Đường đi: thiết bị gọi RPC đọc `loop.status` (backend `tui`, scope `read`) → adapter trả lời bằng cách
 * đọc `state.json` trên máy của host (adapter/loop-status.ts) — qua relay của publisher thì là máy của
 * publisher, cùng file mà op `loop.status` của Gate PWA đọc (plugin/server/index.mjs), không sửa `plugin/**`.
 * Một state thiếu/không đọc được là `unknown`, không đổ vỡ, không bịa số.
 */

export const LOOP_STATUS_METHOD = "loop.status";

/** Những gì `state.json` thật có (plugin/loop/server/index.mjs: saveState / cmdStatus). */
export interface LoopSnapshot {
  ok: true;
  paneId: string | null;
  workspaceId: string | null;
  /** Chữ của plugin: running · done · chain-broke · idle (mặc định khi chưa chạy) … giữ nguyên, không dịch ở đây. */
  status: string;
  paused: boolean;
  /** `owner` | `auto` | chữ khác plugin ghi; null khi không tạm dừng. */
  pausedBy: string | null;
  pausedAt: number | null;
  cycles: number;
  lastNudgeAt: number | null;
  /** Khi nudge bị hoãn sẽ tới (epoch ms); null khi không có. */
  deferredUntil: number | null;
  /** Lần audit XÁC NHẬN cuối (chỉ ghi khi audit `ok`); null = chưa có kết quả audit đáng tin. */
  lastAuditAt: number | null;
  /** Một vi phạm thật được giữ tới khi chủ resume: luật vi phạm và lúc giữ; null khi không có. */
  auditHold: { rules: string[]; at: number | null } | null;
  /** Khi adapter đọc file (epoch ms). */
  observedAt: number;
}

export type LoopStatusResult = LoopSnapshot | { ok: false; error: string };

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);

/**
 * Đọc lại câu trả lời của adapter/publisher theo kiểu trên: bỏ `logTail` nếu có, bỏ trường lạ, một bản
 * không phải object là `unknown`. Không tin `cycles` âm hay NaN. publisher trả `pane: {id, alive}` — map
 * vào `paneId`; `alive` không có trong state nên không lấy.
 */
export function readLoopStatus(raw: unknown, observedAt: number): LoopStatusResult {
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "unknown" };
  const value = raw as Record<string, unknown>;
  if (value["ok"] !== true) return { ok: false, error: typeof value["error"] === "string" ? value["error"] : "unknown" };
  const pane = typeof value["pane"] === "object" && value["pane"] !== null ? (value["pane"] as Record<string, unknown>) : null;
  const hold = typeof value["auditHold"] === "object" && value["auditHold"] !== null ? (value["auditHold"] as Record<string, unknown>) : null;
  const rules = Array.isArray(hold?.["rules"]) ? hold["rules"].filter((rule): rule is string => typeof rule === "string") : [];
  return {
    ok: true,
    paneId: text(value["paneId"]) ?? text(pane?.["id"]),
    workspaceId: text(value["workspaceId"]),
    status: text(value["status"]) ?? "unknown",
    paused: value["paused"] === true,
    pausedBy: text(value["pausedBy"]),
    pausedAt: num(value["pausedAt"]),
    cycles: typeof value["cycles"] === "number" && Number.isFinite(value["cycles"]) ? Math.max(0, Math.floor(value["cycles"])) : 0,
    lastNudgeAt: num(value["lastNudgeAt"]),
    deferredUntil: num(value["deferredUntil"]),
    lastAuditAt: num(value["lastAuditAt"]),
    auditHold: hold ? { rules, at: num(hold["at"]) } : null,
    observedAt,
  };
}

/** Từ hiển thị của vòng lặp: chạy · tạm dừng · xong · đứt chuỗi · chưa biết. */
export type LoopPhase = "running" | "paused" | "done" | "broken" | "unknown";

/** Tạm dừng thắng mọi status khác (plugin giữ `status: running` khi auto-pause). Không suy từ chữ lạ. */
export function loopPhase(snapshot: LoopSnapshot | null): LoopPhase {
  if (!snapshot) return "unknown";
  if (snapshot.paused) return "paused";
  if (snapshot.status === "running") return "running";
  if (snapshot.status === "done") return "done";
  if (snapshot.status === "chain-broke") return "broken";
  return "unknown";
}

/** Kết quả audit để hiện: một vi phạm được giữ, một lần xác nhận, hoặc chưa có gì đáng tin. */
export type LoopAudit = { kind: "hold"; rules: string[]; at: number | null } | { kind: "confirmed"; at: number } | { kind: "unknown" };

export function loopAudit(snapshot: LoopSnapshot | null): LoopAudit {
  if (!snapshot) return { kind: "unknown" };
  if (snapshot.auditHold) return { kind: "hold", rules: snapshot.auditHold.rules, at: snapshot.auditHold.at };
  if (snapshot.lastAuditAt !== null) return { kind: "confirmed", at: snapshot.lastAuditAt };
  return { kind: "unknown" };
}
