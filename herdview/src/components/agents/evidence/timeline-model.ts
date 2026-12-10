/*
 * Dòng thời gian lượt chạy của MỘT request (02-design-evidence.md §3.2, §5; hợp đồng O7-evidence-core.md
 * §3) — thuần, không React. Từ các trang `agents.timeline` đã tải (trang đầu, rồi các trang "Thêm" theo
 * `page.next`) dựng danh sách mốc: cha đứng ngay trước các con của nó (`parentEventId` theo nhài của Pi:
 * lượt assistant dưới lời prompt, lần gọi tool dưới lượt chứa nó), con trong cùng cha theo giờ rồi `eventId`;
 * gốc (cha không có trong các trang đã tải) theo giờ. Mốc không có giờ đi sau mốc có giờ, giữ thứ tự nguồn.
 *
 * Luật: `durationMs` null là "không biết", không vẽ 0; con trỏ chỉ đi tới (`page.next`), gắn với
 * (worker, request) — trang của request khác về muộn bị bỏ; `truncated` của nguồn và trần 500 mốc ở máy
 * đều được nói. Lý do dừng của nguồn (`reason`: no_proof, no_file, busy, …) đến kèm trang rỗng của BẤT KỲ
 * lần đọc nào, không chỉ trang đầu: mốc đã có vẫn vẽ và `reason` mang lý do của trang có lý do cuối cùng —
 * không nuốt. Mốc `tool` mà cha không có trong các trang đã tải là "chưa được ràng buộc" (vẫn vẽ); mốc
 * `message`/`compaction`/`model_change`/`thinking_change` có nhài đi trước request nên không bị đánh dấu.
 * Không parse `detailRef`, không chữ, không args, không kết quả.
 */
import type { SubagentRunEvent, SubagentRunTrace } from "@/lib/protocol/subagents";

export type TimelineStatus = "loading" | "noSource" | "inFlight" | "empty" | "ready";

export interface TimelineNode {
  event: SubagentRunEvent;
  /** 0: gốc; 1: con của một mốc đang hiện; 2: con của con (tool dưới lượt dưới prompt) — UI thụt một cấp. */
  depth: number;
  /** `eventId` của cha nếu cha có trong các trang đã tải; null khi là gốc. */
  parentId: string | null;
  /** Mốc `tool` mà cha không có trong các trang đã tải: đánh dấu chưa ràng buộc, vẫn vẽ. */
  unbound: boolean;
}

export interface TimelineState {
  status: TimelineStatus;
  /** Mã lý do dừng của nguồn (no_proof, no_file, busy, …) của trang có lý do cuối cùng, dù mốc đã có hay chưa: dữ liệu, không dịch. */
  reason: string | null;
  nodes: TimelineNode[];
  /** Con trỏ trang kế theo nguồn; null khi hết. Chỉ đi tới. */
  next: string | null;
  /** Nguồn trả một phần (page.truncated của bất kỳ trang nào). */
  truncated: boolean;
  /** Trần 500 mốc ở máy đã chạm: mốc sau đó bị bỏ. */
  capped: boolean;
  /** Request chưa xong (dòng cuối đang viết dở) theo nguồn. */
  inFlight: boolean;
  /** Số mốc có cả `startAt` và `endAt` — chỉ chúng mới có thanh thời lượng. */
  spans: number;
  observedAt: string | null;
}

export const MAX_TIMELINE_EVENTS = 500;

/**
 * Còn trang kế để đọc hay không: nguồn còn `next`, máy chưa chạm trần 500 mốc (trang kế sẽ bị bỏ toàn bộ), và lần
 * đọc cuối không thất bại (lúc đó phải đọc lại từ trang đầu, không đọc tiếp).
 */
export function moreAvailable(state: TimelineState, failed: boolean): boolean {
  return state.next != null && !state.capped && !failed;
}

const time = (iso: string | null): number | null => (iso == null ? null : Date.parse(iso));
const startOf = (event: SubagentRunEvent): number | null => time(event.startAt) ?? time(event.endAt);

/**
 * `traces` theo thứ tự tải (trang đầu trước). Chỉ trang của đúng `requestId` (và đúng worker khi nguồn
 * ghi) được nhận; danh sách rỗng là "đang đọc". Cùng dữ liệu → cùng kết quả.
 */
export function timelineOf(traces: readonly SubagentRunTrace[], requestId: string, workerId: string | null): TimelineState {
  const empty: TimelineState = { status: "loading", reason: null, nodes: [], next: null, truncated: false, capped: false, inFlight: false, spans: 0, observedAt: null };
  const mine = traces.filter((trace) => trace.requestId === requestId && (trace.workerId == null || workerId == null || trace.workerId === workerId));
  if (mine.length === 0) return empty;

  // Gộp các trang theo thứ tự tải, bỏ mốc trùng `eventId` (trang sau không đè trang trước), rồi chặn ở 500.
  const seen = new Map<string, SubagentRunEvent>();
  for (const trace of mine) for (const event of trace.page.events) if (!seen.has(event.eventId)) seen.set(event.eventId, event);
  const all = [...seen.values()];
  const events = all.slice(0, MAX_TIMELINE_EVENTS);
  const first = mine[0]!;
  // Plugin trả `reason` kèm một trang rỗng cho mọi lần đọc nó dừng (run-trace.mjs `refused`), không chỉ trang đầu.
  const reason = mine.findLast((trace) => trace.reason != null)?.reason ?? null;
  if (events.length === 0) {
    return { ...empty, status: reason != null ? "noSource" : first.page.inFlight ? "inFlight" : "empty", reason, inFlight: first.page.inFlight, observedAt: first.usage?.observedAt ?? null };
  }

  const byId = new Map(events.map((event) => [event.eventId, event] as const));
  const parentOf = (event: SubagentRunEvent): SubagentRunEvent | null => (event.parentEventId != null && byId.has(event.parentEventId) ? byId.get(event.parentEventId) ?? null : null);
  const childrenOf = new Map<string, SubagentRunEvent[]>();
  const roots: SubagentRunEvent[] = [];
  for (const event of events) {
    const parent = parentOf(event);
    if (parent) childrenOf.set(parent.eventId, [...(childrenOf.get(parent.eventId) ?? []), event]);
    else roots.push(event);
  }
  // Theo giờ rồi `eventId` (cùng giờ không phụ thuộc thứ tự trang); mốc không giờ giữ thứ tự nguồn và đi sau mốc có giờ.
  const order = new Map(events.map((event, index) => [event.eventId, index] as const));
  const byTime = (a: SubagentRunEvent, b: SubagentRunEvent): number => {
    const ta = startOf(a), tb = startOf(b);
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb === null) return -1;
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    return ta === null ? order.get(a.eventId)! - order.get(b.eventId)! : a.eventId.localeCompare(b.eventId);
  };
  const sorted = (list: SubagentRunEvent[]): SubagentRunEvent[] => [...list].sort(byTime);
  const nodes: TimelineNode[] = [];
  const visited = new Set<string>();
  const visit = (event: SubagentRunEvent, depth: number, parentId: string | null): void => {
    if (visited.has(event.eventId)) return;
    visited.add(event.eventId);
    nodes.push({ event, depth, parentId, unbound: event.kind === "tool" && event.parentEventId != null && !byId.has(event.parentEventId) });
    for (const child of sorted(childrenOf.get(event.eventId) ?? [])) visit(child, depth + 1, event.eventId);
  };
  for (const root of sorted(roots)) visit(root, 0, null);
  for (const leftover of sorted(events)) if (!visited.has(leftover.eventId)) visit(leftover, 0, null); // nhài vòng: vẽ như gốc, không mất mốc
  const last = mine[mine.length - 1]!;
  return {
    status: "ready",
    reason,
    nodes,
    next: last.page.next,
    truncated: mine.some((trace) => trace.page.truncated),
    capped: all.length > MAX_TIMELINE_EVENTS,
    inFlight: last.page.inFlight,
    spans: events.filter((event) => event.startAt != null && event.endAt != null).length,
    observedAt: last.usage?.observedAt ?? first.usage?.observedAt ?? null,
  };
}

/** Cửa sổ thời lượng của các mốc có đủ giờ: [min startAt, max endAt]; null khi không có mốc nào đủ giờ. */
export function windowOf(nodes: readonly TimelineNode[]): { start: number; end: number } | null {
  let start: number | null = null, end: number | null = null;
  for (const { event } of nodes) {
    const a = time(event.startAt), b = time(event.endAt);
    if (a === null || b === null) continue;
    start = start === null ? a : Math.min(start, a);
    end = end === null ? b : Math.max(end, b);
  }
  return start === null || end === null ? null : { start, end };
}

/** Vị trí thanh thời lượng (phần trăm của cửa sổ) cho một mốc đủ giờ; null khi thiếu một trong hai giờ — không vẽ 0. */
export function spanOf(node: TimelineNode, window: { start: number; end: number } | null): { offset: number; width: number } | null {
  const a = time(node.event.startAt), b = time(node.event.endAt);
  if (a === null || b === null || window === null) return null;
  const total = Math.max(1, window.end - window.start);
  const offset = Math.max(0, Math.min(100, ((a - window.start) / total) * 100));
  const width = Math.max(0, Math.min(100 - offset, ((Math.max(a, b) - a) / total) * 100));
  return { offset, width };
}

/** Thời lượng để đọc: null → "không biết"; 0 đã đo → "0 ms". `durationMs` của nguồn trước, thiếu thì trừ giờ. */
export function durationText(durationMs: number | null, startAt: string | null, endAt: string | null): string | null {
  const ms = durationMs ?? (() => { const a = time(startAt), b = time(endAt); return a === null || b === null ? null : b - a; })();
  if (ms === null) return null;
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;
}

/**
 * Sự kiện của MỘT mốc thành các dòng "nhãn: giá trị" để panel chi tiết in ra — đúng những trường
 * `agents.timeline` mang (id, loại, vai, tên tool, trạng thái, giờ, thời lượng, cha, tokens, model,
 * thinking, `detailRef`), không suy thêm gì. `detailRef` là `<file>#<entry id>`: chỗ đọc lại mục này,
 * không phải nội dung của nó — nên nó hiện như một chỗ để mở, không bao giờ được parse thành chữ.
 * Thứ tự cố định để hai lần đọc cùng dữ liệu ra cùng bảng.
 */
export const STORY_FIELDS = ["eventId", "kind", "role", "toolName", "status", "startAt", "endAt", "durationMs", "tokensBefore", "model", "thinking", "parentEventId", "detailRef"] as const;
export type StoryField = (typeof STORY_FIELDS)[number];

/** Những trường mốc này thật sự có; `compaction`/`model_change`/`thinking_change` chỉ có trường riêng của chúng. */
export function storyOf(event: SubagentRunEvent): { field: StoryField; value: string | number }[] {
  const out: { field: StoryField; value: string | number }[] = [];
  const put = (field: StoryField, value: string | number | null | undefined): void => {
    if (value == null || value === "") return;
    out.push({ field, value });
  };
  put("eventId", event.eventId);
  put("kind", event.kind);
  put("role", event.role);
  put("toolName", event.toolName);
  put("status", event.status);
  put("startAt", event.startAt);
  put("endAt", event.endAt);
  put("durationMs", event.durationMs);
  if (event.kind === "compaction") put("tokensBefore", event.tokensBefore);
  if (event.kind === "model_change") put("model", event.model);
  if (event.kind === "thinking_change") put("thinking", event.thinking);
  put("parentEventId", event.parentEventId);
  put("detailRef", event.detailRef);
  return out;
}

/** Bản chép của một mốc, để dán ra ngoài: mỗi trường một dòng `field: value`, không thêm chữ của giao diện. */
export function storyText(event: SubagentRunEvent): string {
  return storyOf(event).map((line) => `${line.field}: ${line.value}`).join("\n");
}
