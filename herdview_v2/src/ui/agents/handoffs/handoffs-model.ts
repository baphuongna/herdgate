/*
 * Lanes bàn giao của MỘT worker đang xem (02-design-delegate.md §5; hợp đồng O7-evidence-core.md §4) — thuần,
 * không React. Chỉ vẽ từ `history.handoffs`: cạnh của request đang chọn + cạnh cấp worker (resumed, closed,
 * taken_over) chạm lane của worker; cạnh của request khác không vẽ. `agents.list` chỉ dùng để biết worker nào
 * còn tồn tại (`workerIds`): `taken_over` tới id lạ là "chưa đối chiếu được", không bịa lane.
 *
 * Cạnh không giờ (`at: null`) giữ thứ tự nguồn (đi sau cạnh có giờ) và được đánh dấu; không bịa giờ.
 * Cùng dữ liệu → cùng kết quả.
 */
import type { SubagentHandoff } from "@/lib/protocol/subagents";

export type LaneKind = "parent" | "worker" | "successor";
export type LanesStatus = "heldBy" | "awaitingParent" | "delivered" | "closed";

export interface Lane {
  /** `parent:<terminalId>` hoặc `worker:<workerId>` — dữ liệu, không dịch. */
  id: string;
  kind: LaneKind;
  edges: SubagentHandoff[];
  unknownTime: number;
}

export interface LanesInput {
  handoffs: readonly SubagentHandoff[];
  /** Request đang xem; null khi chưa chọn → chỉ lane, không trạng thái. */
  requestId: string | null;
  workerId: string;
  /** Id các worker còn tồn tại theo `agents.list` (chỉ để đối chiếu takeover). */
  workerIds: readonly string[];
  /** Request đã kết thúc mà không có cạnh `replied`: liên kết bàn giao chưa đối chiếu được. */
  settledWithoutReply: boolean;
}

export interface LanesState {
  /** Cha trước, rồi worker đang xem, rồi các worker nhận bàn giao (theo thứ tự xuất hiện). */
  lanes: Lane[];
  /** Trạng thái của request đang xem; null khi request không có cạnh nào. */
  status: LanesStatus | null;
  /** awaitingParent: mã `waiting` (parent_gone, parent_session) hoặc `delivery_uncertain`; ngoài ra null. */
  waiting: string | null;
  /** closed: mã lý do retire; ngoài ra null. */
  closedReason: string | null;
  /** Số cạnh không có giờ (mỗi cạnh được đánh dấu riêng). */
  unknownTime: number;
  /** `taken_over` tới worker không còn/không có trong `agents.list`: chưa đối chiếu được. */
  unlinked: SubagentHandoff[];
  /** Request đã kết thúc mà thiếu `replied`. */
  settledWithoutReply: boolean;
  /** Tổng số cạnh được vẽ. */
  edges: number;
}

const PARENT_PREFIX = "parent:", WORKER_PREFIX = "worker:";
const laneIdOfWorker = (workerId: string): string => WORKER_PREFIX + workerId;
const workerIdOfLane = (id: string): string | null => (id.startsWith(WORKER_PREFIX) ? id.slice(WORKER_PREFIX.length) : null);

export function lanesOf(input: LanesInput): LanesState {
  const self = laneIdOfWorker(input.workerId);
  const known = new Set(input.workerIds);
  const touches = (edge: SubagentHandoff, id: string): boolean => edge.fromId === id || edge.toId === id;

  // Cạnh của request đang chọn, hoặc cạnh cấp worker (`requestId: null`) chạm lane của worker này.
  const scoped = input.handoffs.filter((edge) => (edge.requestId != null ? edge.requestId === input.requestId : touches(edge, self)));
  // `taken_over` nhắc tới worker không có trong `agents.list`: vẫn vẽ trên lane của worker này, không bịa lane cho id lạ.
  const unknownWorker = (id: string): boolean => { const other = workerIdOfLane(id); return other !== null && other !== input.workerId && !known.has(other); };
  const unlinked = scoped.filter((edge) => edge.phase === "taken_over" && (unknownWorker(edge.fromId) || unknownWorker(edge.toId)));

  const order: string[] = [self];
  const buckets = new Map<string, SubagentHandoff[]>([[self, []]]);
  for (const edge of scoped) {
    for (const id of [edge.fromId, edge.toId]) {
      if (unknownWorker(id)) continue;
      if (!buckets.has(id)) { buckets.set(id, []); order.push(id); }
      buckets.get(id)!.push(edge);
    }
  }
  const kindOf = (id: string): LaneKind => (id === self ? "worker" : id.startsWith(PARENT_PREFIX) ? "parent" : "successor");
  const parents = order.filter((id) => kindOf(id) === "parent"), rest = order.filter((id) => kindOf(id) !== "parent");
  const lanes = [...parents, ...rest].map((id) => ({ id, kind: kindOf(id), edges: buckets.get(id)!, unknownTime: buckets.get(id)!.filter((edge) => edge.at === null).length }));

  const own = input.requestId == null ? [] : scoped.filter((edge) => edge.requestId === input.requestId);
  const has = (phase: SubagentHandoff["phase"]): boolean => own.some((edge) => edge.phase === phase);
  let status: LanesStatus | null = null, waiting: string | null = null, closedReason: string | null = null;
  if (own.length > 0) {
    if (has("closed")) { status = "closed"; closedReason = own.find((edge) => edge.phase === "closed")?.reason ?? null; }
    else if (has("accepted")) status = "delivered";
    else if (has("delivery_waiting") || has("delivery_uncertain")) {
      status = "awaitingParent";
      const edge = own.find((e) => e.phase === "delivery_waiting" || e.phase === "delivery_uncertain")!;
      waiting = edge.phase === "delivery_waiting" ? edge.waiting ?? "delivery_waiting" : "delivery_uncertain";
    } else status = "heldBy";
  }

  return {
    lanes,
    status,
    waiting,
    closedReason,
    unknownTime: scoped.filter((edge) => edge.at === null).length,
    unlinked,
    settledWithoutReply: input.settledWithoutReply,
    edges: scoped.length,
  };
}

/** Id ngắn để đọc trên UI: 8 ký tự đầu của phần sau tiền số (`term_…`, worker id). */
export function shortLane(id: string): string {
  const body = id.startsWith(PARENT_PREFIX) || id.startsWith(WORKER_PREFIX) ? id.slice(id.indexOf(":") + 1) : id;
  return body.slice(0, 8);
}
