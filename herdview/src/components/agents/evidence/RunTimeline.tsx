/*
 * RunTimeline (02-design-evidence.md §3.2, §5): dòng thời gian lượt chạy của ĐÚNG request đang chọn, đọc
 * lười qua `agents.timeline` (trang đầu khi panel mở / tab được chọn, không đọc lại khi quay lại tab;
 * "Thêm" đọc trang kế theo con trỏ `next` của nguồn — không có lùi, con trỏ chỉ đi tới). Đổi request là xoá
 * ngay, con trỏ thuộc về đúng (worker, request) của nó — quay lại một request đã đọc là đọc lại từ trang
 * đầu, không mang con trỏ cũ sang (trang sau không bao giờ đứng một mình, cũng không treo ở con trỏ hết
 * trang). Lần đọc nào thất bại cũng được nói, khi mốc đã có lẫn chưa (chữ của backend ở lại log herdview theo
 * chính sách của adapter): mốc đã đọc giữ nguyên, nút Thêm biến khỏi chỗ lỗi, "Đọc lại" đọc lại từ trang đầu. Trace của request khác về muộn bị bỏ
 * và được nói ra. Chỉ id, giờ, tên tool, trạng thái, tên model/thinking, số token trước nén — không chữ,
 * args, kết quả; không parse `detailRef`. Ngữ cảnh Git chỉ là chữ từ `report.tree` (không gọi `git.*`).
 * Thanh thời lượng chỉ vẽ khi cả `startAt` và `endAt` có; thiếu là "không biết", không vẽ 0.
 */
import { useEffect, useRef, useState } from "react";
import { useT, type MessageKey } from "@/lib/i18n";
import { readRunTrace, type RunEventKind, type RunEventStatus, type SubagentRunTrace, type SubagentTree } from "@/lib/protocol/subagents";
import { useHost } from "@/lib/client/hosts";
import { realHost } from "@/lib/client/host-identity";
import { messageOf } from "../useSubagents";
import { durationText, MAX_TIMELINE_EVENTS, moreAvailable, spanOf, timelineOf, windowOf, type TimelineNode } from "./timeline-model";
import { StepDetail, type StepSelection } from "./StepDetail";
import "@/styles/timeline.css";

export interface RunTimelineProps {
  workerId: string;
  requestId: string;
  /** Cây của chính request này (`report.tree`) để ghi dòng Git; null khi chưa có — không đo thay. */
  tree: SubagentTree | null;
  /** Lười: chỉ đọc khi true (desktop: panel mở; phone: tab Dòng thời gian đã được chọn một lần). */
  active: boolean;
}

const KIND: Record<RunEventKind, MessageKey> = {
  message: "ux.timeline.kind.message", tool: "ux.timeline.kind.tool", compaction: "ux.timeline.kind.compaction",
  model_change: "ux.timeline.kind.model_change", thinking_change: "ux.timeline.kind.thinking_change",
};
const STATUS: Record<RunEventStatus, MessageKey> = {
  ok: "ux.timeline.status.ok", error: "ux.timeline.status.error", aborted: "ux.timeline.status.aborted",
  limit: "ux.timeline.status.limit", running: "ux.timeline.status.running", unknown: "ux.timeline.status.unknown",
};
const clock = (iso: string | null): string => (iso == null ? "—" : new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
const short = (sha: string | null): string => (sha == null ? "—" : sha.slice(0, 8));
const PAGE = 50;

/** Nhãn của một mốc, cùng một chỗ cho dòng và cho panel bước (một bước một tên). */
function nodeLabel(t: ReturnType<typeof useT>["t"], node: TimelineNode): string {
  const { event } = node;
  return event.kind === "message"
    ? t("ux.timeline.kind.messageRole", { role: event.role === "assistant" ? t("ux.timeline.role.assistant") : event.role === "user" ? t("ux.timeline.role.user") : "—" })
    : event.kind === "tool" && event.toolName ? t("ux.timeline.kind.toolName", { tool: event.toolName }) : t(KIND[event.kind]);
}

type Load = {
  key: string; traces: SubagentRunTrace[]; error: string | null; foreign: boolean; loading: boolean;
  /** undefined: cần đọc trang đầu; chuỗi: con trỏ trang kế; null: hết trang. Thuộc về đúng (worker, request) của `key`. */
  cursor: string | null | undefined;
};
const IDLE: Load = { key: "", traces: [], error: null, foreign: false, loading: false, cursor: undefined };

/** Các trang của đúng (worker, request, host); trang kế chỉ đọc khi người dùng bấm "Thêm", với con trỏ của trang trước. */
function useTimeline(workerId: string, requestId: string, active: boolean): Load & { more: () => void; reload: () => void } {
  const session = useHost();
  const host = realHost(session);
  const key = `${workerId}:${requestId}`;
  const [state, setState] = useState<Load>(IDLE);
  const [nonce, setNonce] = useState(0);
  // Con trỏ nằm trong cùng bản ghi với các trang đã tải: request khác là đọc lại từ trang đầu, không mang con trỏ cũ sang.
  const next = state.key === key ? state.cursor : undefined;
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    if (!active || next === null) return;
    // Trang đầu đã có rồi (rồi tab ẩn rồi hiện lại): không đọc lại; đổi request/host hoặc Đọc lại mới đọc.
    if (next === undefined && latest.current.key === key && latest.current.traces.length > 0) return;
    let live = true;
    setState((prev) => ({ key, traces: prev.key === key ? prev.traces : [], error: null, foreign: false, loading: true, cursor: next }));
    const params = next === undefined ? { id: workerId, requestId, limit: PAGE } : { id: workerId, requestId, cursor: next, limit: PAGE };
    void session.rpc("tui", "agents.timeline", params).then(
      (raw) => {
        if (!live) return;
        const trace = readRunTrace(raw);
        // Trace của request khác (hoặc không id) về muộn không bao giờ vào danh sách của request này: là lỗi đọc, có nói ra.
        const foreign = trace.requestId !== requestId;
        setState((prev) => ({ key, traces: prev.key === key ? [...prev.traces, ...(foreign ? [] : [trace])] : [], error: null, foreign, loading: false, cursor: prev.key === key ? prev.cursor : next }));
      },
      // Lỗi của lần đọc nào cũng giữ nguyên mốc đã có; nút Thêm không còn, lỗi được nói kèm chữ của nguồn.
      (error: unknown) => { if (live) setState((prev) => ({ key, traces: prev.key === key ? prev.traces : [], error: messageOf(error), foreign: false, loading: false, cursor: prev.key === key ? prev.cursor : next })); },
    );
    return () => { live = false; };
    // Cùng một id worker trên host khác là worker khác: đổi host là đọc lại.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, host, active, next, nonce]);
  const more = (): void => {
    const last = state.traces[state.traces.length - 1];
    if (state.key !== key || state.loading || state.error != null || state.foreign || !last || last.page.next == null) return;
    setState((prev) => (prev.key === key ? { ...prev, cursor: last.page.next! } : prev));
  };
  const reload = (): void => { setState({ ...IDLE, loading: active }); setNonce((n) => n + 1); };
  return state.key === key ? { ...state, more, reload } : { key, traces: [], error: null, foreign: false, loading: active, cursor: undefined, more, reload };
}

function Row({ node, window, selected, onPick }: { node: TimelineNode; window: { start: number; end: number } | null; selected: boolean; onPick: () => void }) {
  const { t } = useT();
  const { event } = node;
  const span = spanOf(node, window);
  const duration = durationText(event.durationMs, event.startAt, event.endAt);
  const label = nodeLabel(t, node);
  const details = [
    event.kind === "compaction" && event.tokensBefore != null ? t("ux.timeline.detail.tokensBefore", { n: event.tokensBefore.toLocaleString([]) }) : null,
    event.kind === "model_change" && event.model ? event.model : null,
    event.kind === "thinking_change" && event.thinking ? t("ux.timeline.detail.thinking", { level: event.thinking }) : null,
    // Thiếu thời lượng là "không biết", không phải 0 (0 đã đo vẫn in 0 ms).
    duration ?? t("ux.evidence.unknown"),
  ].filter((part): part is string => part != null);
  return (
    <li className="hv-tl__row" data-kind={event.kind} data-depth={Math.min(node.depth, 1)} data-status={event.status} data-unbound={node.unbound ? "" : undefined} data-event-id={event.eventId} data-selected={selected ? "" : undefined}>
      {/* The row's own button is the step's opener (agent-run-detail opens a step in the work area); the
          time and the label sit inside it, the bar and the flag stay outside as drawing, not as a name. */}
      <button type="button" className="hv-tl__open" aria-expanded={selected} aria-label={t("ux.timeline.step.open", { label })} onClick={onPick}>
        <time className="hv-tl__time" dateTime={event.startAt ?? undefined}>{clock(event.startAt)}</time>
        <span className="hv-tl__label">{label}</span>
      {event.status !== "ok" && <span className="hv-tl__status" data-testid="timeline-status">{t(STATUS[event.status])}</span>}
      {details.length > 0 && <span className="hv-tl__detail hv-a4-muted">{details.join(" · ")}</span>}
      </button>
      {span && <span className="hv-tl__track" aria-hidden="true"><span className="hv-tl__bar" style={{ marginInlineStart: `${span.offset}%`, inlineSize: `${Math.max(span.width, 0.5)}%` }} /></span>}
      {node.unbound && <span className="hv-ev__flag">{t("ux.evidence.unbound")}</span>}
    </li>
  );
}

export function RunTimeline({ workerId, requestId, tree, active }: RunTimelineProps) {
  const { t } = useT();
  const load = useTimeline(workerId, requestId, active);
  // Bước đang mở: một mốc của ĐÚNG request này. Đổi request là đóng — panel không bao giờ mang mốc của
  // request trước dưới tên request mới (cùng luật với report và DiffProof).
  const [step, setStep] = useState<StepSelection | null>(null);
  useEffect(() => { setStep(null); }, [requestId]);
  const model = timelineOf(load.traces, requestId, workerId);
  const window = windowOf(model.nodes);
  const headingId = `hv-ev-tl-${requestId.slice(0, 8)}`;
  // Lỗi đọc được nói cả khi mốc đã có (lần "Thêm" thất bại): mốc giữ nguyên, nút Thêm biến đi để không thành nút bấm vô ích.
  const failed = load.error != null || load.foreign;
  return (
    <section className="hv-ev hv-ev--tl" aria-labelledby={headingId} data-testid="run-timeline" data-status={model.status} aria-busy={load.loading}>
      <h3 className="hv-a4-label" id={headingId}>{t("ux.evidence.timeline")} <span className="hv-ev__id">{requestId.slice(0, 8)}</span></h3>
      {model.observedAt != null && <p className="hv-ev__line hv-a4-muted">{t("ux.timeline.source", { time: clock(model.observedAt) })}</p>}
      {tree != null && (
        <p className="hv-ev__line" data-testid="timeline-git">
          {t("ux.evidence.gitContext", { branch: tree.branch ?? t("ux.evidence.unknown"), start: short(tree.headAtStart), end: short(tree.headAtEnd) })}
          {tree.dirtyAtEnd === true ? ` · ${t("ux.evidence.dirty")}` : tree.dirtyAtEnd === false ? ` · ${t("ux.evidence.clean")}` : ""}
        </p>
      )}
      {failed && (
        <p className="hv-ev__flag" role="status" data-testid="timeline-error">
          {t("ux.timeline.readError")}{load.foreign ? ` ${t("ux.timeline.mismatch")}` : load.error ? ` ${load.error}` : ""}{" "}
          <button type="button" className="hv-a4-btn" onClick={load.reload}>{t("ux.evidence.reload")}</button>
        </p>
      )}
      {model.status === "loading" && !failed && <p className="hv-a4-muted">{t("ux.timeline.loading")}</p>}
      {model.status === "noSource" && <p className="hv-a4-muted" data-testid="timeline-reason">{t("ux.evidence.noEvents")} · <code>{model.reason ?? "—"}</code></p>}
      {model.status === "inFlight" && <p className="hv-a4-muted">{t("ux.timeline.inFlight")}</p>}
      {model.status === "empty" && <p className="hv-a4-muted">{t("ux.evidence.noEvents")}</p>}
      {model.nodes.length > 0 && (
        <ol className="hv-tl__list" data-testid="timeline-events">
          {model.nodes.map((node) => {
            const label = nodeLabel(t, node);
            const open = step?.event.eventId === node.event.eventId;
            return (
              <Row key={node.event.eventId} node={node} window={window} selected={open}
                onPick={() => setStep(open ? null : { event: node.event, label, depth: node.depth })} />
            );
          })}
        </ol>
      )}
      <StepDetail step={step} onClose={() => setStep(null)} />
      {/* Trang sau mà nguồn không đọc được (no_file, busy, …): nói kèm mã, mốc đã có vẫn ở trên. */}
      {model.nodes.length > 0 && model.reason != null && <p className="hv-a4-muted" data-testid="timeline-stopped">{t("ux.timeline.stopped", { reason: model.reason })}</p>}
      {model.nodes.length > 0 && model.inFlight && <p className="hv-a4-muted">{t("ux.timeline.inFlight")}</p>}
      {model.truncated && <p className="hv-a4-muted">{t("ux.timeline.truncated")}</p>}
      {model.capped && <p className="hv-a4-muted">{t("ux.timeline.capped", { n: MAX_TIMELINE_EVENTS })}</p>}
      {moreAvailable(model, failed) && (
        <button type="button" className="hv-a4-btn" disabled={load.loading} onClick={load.more} data-testid="timeline-more">{t("ux.timeline.more")}</button>
      )}
    </section>
  );
}
