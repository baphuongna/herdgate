"use client";

/*
 * Handoffs (job 9): who held the request, as lanes of edges — parent, this worker, a worker taking over — and the
 * edges that name a worker `agents.list` no longer has ("unlinked": drawn as such, never invented as a lane).
 * Layout borrowed from the base `agent-lanes` (T3: one column per holder). Hand-built, and why: `agent-lanes` is a
 * task board with hard-coded English buttons ("Reject", "Approve", "Open") and no edge model; a handoff edge is a
 * phase + origin + time, so each lane is a list of those, in the words of `ux.lanes.*`. The graph rule is
 * `ui/agents/handoffs/handoffs-model.ts` (`lanesOf`), unchanged.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { useT, type MessageKey } from "@/lib/i18n";
import type { Subagent } from "@/lib/protocol/subagents";
import { lanesOf, shortLane, type LaneKind } from "@/ui/agents/handoffs/handoffs-model";
import { useWorkerHistory } from "./useWorkerDetail.ts";

const LANE_WORD: Record<LaneKind, MessageKey> = { parent: "ux.lanes.parent", worker: "ux.lanes.worker", successor: "ux.lanes.successor" };
const PHASE_WORD = (phase: string): MessageKey | null => (["dispatched", "adopted", "replied", "accepted", "resumed", "closed", "taken_over", "delivery_waiting", "delivery_uncertain"].includes(phase) ? (`ux.lanes.phase.${phase}` as MessageKey) : null);

export function HandoffsPanel({ worker, workerIds, requestId }: { worker: Subagent; workerIds: readonly string[]; requestId: string | null }) {
  const { t } = useT();
  const load = useWorkerHistory(worker.id);
  if (load.phase === "loading") return <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.loading")}</p>;
  if (load.phase === "error") return <p role="alert" className="m-0 text-xs text-(--aui-danger)">{t("ux.evidence.readError")}</p>;
  const settled = worker.request?.outcome != null || worker.request?.phase === "response_observed";
  const state = lanesOf({ handoffs: load.data.handoffs, requestId, workerId: worker.id, workerIds, settledWithoutReply: settled && !load.data.handoffs.some((edge) => edge.phase === "replied") });
  if (state.edges === 0) return <p className="m-0 text-xs text-(--aui-muted)" data-testid={TESTID.agents.handoffs}>{requestId === null ? t("ux.lanes.noEdges") : t("ux.lanes.noRequestEdges")}</p>;
  return (
    <section className="flex flex-col gap-2" data-testid={TESTID.agents.handoffs} aria-label={t("ux.delegate.lanes")}>
      <div className="grid gap-2 sm:grid-cols-2">
        {state.lanes.map((lane) => (
          <div key={lane.id} data-testid={TESTID.agents.handoffLane} data-kind={lane.kind} className="rounded-md border border-(--aui-border) p-2">
            <h4 className="m-0 mb-1 text-xs font-semibold">{t(LANE_WORD[lane.kind])} · <span className="font-mono">{shortLane(lane.id)}</span></h4>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
              {lane.edges.map((edge) => {
                const word = PHASE_WORD(edge.phase);
                return (
                  <li key={`${lane.id}:${edge.eventId}`} data-testid={TESTID.agents.handoffEdge} data-phase={edge.phase}>
                    {word !== null ? t(word) : edge.phase} · {t("ux.lanes.via", { origin: t(`ux.lanes.origin.${edge.origin}` as MessageKey) })}
                    {edge.at === null ? ` · ${t("ux.lanes.unknownTime")}` : ` · ${edge.at}`}
                    {edge.forced ? ` · ${t("ux.lanes.forced")}` : ""}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {state.unlinked.length > 0 && (
        <ul className="m-0 list-none p-0 text-xs text-(--aui-warning)" data-testid={TESTID.agents.handoffUnlinked}>
          {state.unlinked.map((edge) => <li key={edge.eventId}>{t("ux.lanes.to", { id: shortLane(edge.toId) })}</li>)}
        </ul>
      )}
      {state.settledWithoutReply && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.lanes.noReply")}</p>}
    </section>
  );
}
