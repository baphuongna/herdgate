/*
 * HandoffLanes (02-design-delegate.md §5, §6): lanes bàn giao của worker đang xem cho request đang chọn,
 * vẽ CHỈ từ `history.handoffs` (qua `lanesOf`) — cha ↔ worker, worker ↔ worker nhận bàn giao. Không
 * kéo-thả, không nút, không bịa giờ: cạnh `at: null` được đánh dấu "chưa biết giờ". Trạng thái của request
 * nói bằng chữ (cha đang giữ / đang chờ cha / đã giao tin / đã đóng); takeover tới worker lạ, hoặc request
 * đã kết thúc mà thiếu `replied`, là "chưa xác nhận được liên kết bàn giao". Máy đọc: các lane xếp chồng
 * (CSS), trạng thái luôn ở trên. Mã (`outcome`, `reason`, `waiting`) là dữ liệu, in nguyên mã.
 */
import { useT, type MessageKey } from "@/lib/i18n";
import type { SubagentHandoff } from "@/lib/protocol/subagents";
import { lanesOf, shortLane, type Lane, type LanesState } from "./handoffs-model";
import "@/styles/timeline.css";

type SubagentHandoffPhase = SubagentHandoff["phase"];
type SubagentHandoffOrigin = SubagentHandoff["origin"];

const PHASE: Record<SubagentHandoffPhase, MessageKey> = {
  dispatched: "ux.lanes.phase.dispatched", adopted: "ux.lanes.phase.adopted", replied: "ux.lanes.phase.replied", delivery_waiting: "ux.lanes.phase.delivery_waiting",
  delivery_uncertain: "ux.lanes.phase.delivery_uncertain", accepted: "ux.lanes.phase.accepted", taken_over: "ux.lanes.phase.taken_over",
  resumed: "ux.lanes.phase.resumed", closed: "ux.lanes.phase.closed",
};
const ORIGIN: Record<SubagentHandoffOrigin, MessageKey> = { cli: "ux.lanes.origin.cli", plugin: "ux.lanes.origin.plugin", auto: "ux.lanes.origin.auto", pane: "ux.lanes.origin.pane" };
const WAITING: Record<string, MessageKey> = { parent_gone: "ux.lanes.waiting.parent_gone", parent_session: "ux.lanes.waiting.parent_session", delivery_uncertain: "ux.lanes.waiting.delivery_uncertain" };
const clock = (iso: string | null): string => (iso == null ? "" : new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

export interface HandoffLanesProps {
  state: LanesState;
  /** Request đang xem; null khi chưa chọn (chỉ vẽ lane, không trạng thái). */
  requestId: string | null;
  workerId: string;
}

function LaneView({ lane, label }: { lane: Lane; label: string }) {
  const { t } = useT();
  return (
    <div className="hv-lane" data-lane={lane.kind} data-lane-id={lane.id} data-testid="handoff-lane">
      <h4 className="hv-lane__head">{label} <code>{shortLane(lane.id)}</code></h4>
      <ol className="hv-lane__list">
        {lane.edges.map((edge) => {
          const outgoing = edge.fromId === lane.id;
          const other = outgoing ? edge.toId : edge.fromId;
          const details = [
            edge.outcome ?? null,
            edge.phase === "delivery_waiting" ? edge.waiting ?? null : null,
            edge.note ?? null,
            edge.reason ?? null,
            edge.forced ? t("ux.lanes.forced") : null,
          ].filter((part): part is string => part != null);
          return (
            <li key={edge.eventId} data-phase={edge.phase} data-request={edge.requestId ?? undefined} data-unknown-time={edge.at === null ? "" : undefined} data-testid="handoff-edge">
              {edge.at === null
                ? <span className="hv-ev__flag">{t("ux.lanes.unknownTime")}</span>
                : <time dateTime={edge.at}>{clock(edge.at)}</time>}
              <span className="hv-lane__phase">{t(PHASE[edge.phase])}</span>
              <span className="hv-a4-muted">{t("ux.lanes.via", { origin: t(ORIGIN[edge.origin]) })}</span>
              <span className="hv-lane__end hv-a4-muted">{outgoing ? "→" : "←"} <code>{shortLane(other)}</code></span>
              {details.length > 0 && <span className="hv-lane__detail"><code>{details.join(" · ")}</code></span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function HandoffLanes({ state, requestId, workerId }: HandoffLanesProps) {
  const { t } = useT();
  const headingId = `hv-ev-lanes-${(requestId ?? workerId).slice(0, 8)}`;
  const drawn = state.lanes.filter((lane) => lane.edges.length > 0);
  const laneLabel = (lane: Lane): string => t(lane.kind === "parent" ? "ux.lanes.parent" : lane.kind === "worker" ? "ux.lanes.worker" : "ux.lanes.successor");
  const status = state.status === "heldBy" ? t("ux.delegate.heldBy", { actor: shortLane(`worker:${workerId}`), request: (requestId ?? "").slice(0, 8) })
    : state.status === "awaitingParent" ? t("ux.delegate.awaitingParent", { why: state.waiting != null && state.waiting in WAITING ? t(WAITING[state.waiting]!) : (state.waiting ?? "—") })
      : state.status === "delivered" ? t("ux.delegate.delivered")
        : state.status === "closed" ? t("ux.delegate.closed", { reason: state.closedReason ?? "—" })
          : t("ux.lanes.noRequestEdges");
  const unlinked = state.unlinked.length > 0 || state.settledWithoutReply;
  return (
    <section className="hv-ev hv-ev--lanes" aria-labelledby={headingId} data-testid="handoff-lanes" data-status={state.status ?? undefined} data-unlinked={unlinked ? "" : undefined}>
      <h3 className="hv-a4-label" id={headingId}>{t("ux.delegate.lanes")}</h3>
      <p className="hv-ev__line" data-testid="lanes-status">{status}</p>
      {unlinked && (
        <p className="hv-ev__flag" data-testid="lanes-unlinked">
          {t("ux.delegate.unlinked")}
          {state.settledWithoutReply && <span> · {t("ux.lanes.noReply")}</span>}
          {state.unlinked.length > 0 && <span> · {state.unlinked.map((edge) => {
            // Nói đúng chiều: worker đang xem chuyển chủ sang id lạ, hay nhận việc từ id lạ.
            const outgoing = edge.fromId === `worker:${workerId}`;
            return t(outgoing ? "ux.lanes.to" : "ux.lanes.from", { id: shortLane(outgoing ? edge.toId : edge.fromId) });
          }).join(", ")}</span>}
        </p>
      )}
      {drawn.length === 0
        ? <p className="hv-a4-muted">{t("ux.lanes.noEdges")}</p>
        : <div className="hv-lanes" data-testid="lanes-grid">{drawn.map((lane) => <LaneView key={lane.id} lane={lane} label={laneLabel(lane)} />)}</div>}
    </section>
  );
}
