"use client";

/*
 * Run timeline for one subagent request (ticket 19; v1 `agents/evidence/RunTimeline.tsx`).
 * Lazy-reads `agents.timeline` cursor pages on open, builds the parent-child tree with
 * `ui/agents/evidence/timeline-model.ts`, and draws duration bars only when both startAt & endAt exist.
 * Under its head it mounts the context line (`TimelineContextLine`, learn-usage 04): the trace's own `usage` —
 * the running total while the request is in flight, the final one once it ended — through `usageView`.
 * Base: badge, button.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useHost } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import { readRunTrace, type SubagentRunTrace } from "@/lib/protocol/subagents";
import {
  durationText,
  MAX_TIMELINE_EVENTS,
  moreAvailable,
  spanOf,
  timelineOf,
  windowOf,
} from "@/ui/agents/evidence/timeline-model";
import { TimelineContextLine } from "@/ui/agents/evidence/TimelineContextLine.tsx";
import { ListSkeleton } from "./ListSkeleton.tsx";

const INDENT_PX = 14;
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function toneForStatus(status: string | null): "success" | "danger" | "warning" | "neutral" {
  if (status === "ok" || status === "done") return "success";
  if (status === "error" || status === "fail" || status === "failed") return "danger";
  if (status === "running" || status === "pending") return "warning";
  return "neutral";
}

export function RunTimelinePanel({ workerId, requestId }: { workerId: string; requestId: string }) {
  const { t } = useT();
  const host = useHost();
  const [traces, setTraces] = useState<readonly SubagentRunTrace[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let alive = true;
    setTraces([]);
    setLoading(true);
    setError(null);
    void host.rpc("tui", "agents.timeline", { id: workerId, requestId })
      .then((raw) => {
        if (!alive) return;
        setTraces([readRunTrace(raw)]);
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (!alive) return;
        setError(messageOf(failure));
        setLoading(false);
      });
    return () => { alive = false; };
  }, [host, workerId, requestId, nonce]);

  const state = timelineOf(traces, requestId, workerId);
  const win = windowOf(state.nodes);
  // The trace's own usage for the context line (03-spec §6): the last page that carries one, as `timelineOf` reads
  // `observedAt` (timeline-model.ts:121).
  const traceUsage = traces.findLast((trace) => trace.requestId === requestId && trace.usage !== null)?.usage ?? null;

  const loadMore = async (): Promise<void> => {
    if (!state.next || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const raw = await host.rpc("tui", "agents.timeline", { id: workerId, requestId, cursor: state.next });
      setTraces((prev) => [...prev, readRunTrace(raw)]);
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setLoadingMore(false);
    }
  };

  if (loading && state.nodes.length === 0) return <ListSkeleton />;

  return (
    <section className="flex flex-col gap-2" data-testid={TESTID.agents.timeline} data-request={requestId}>
      {!error && state.status !== "loading" && (
        <TimelineContextLine usage={traceUsage} inFlight={state.inFlight} />
      )}

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-(--aui-danger)">
          <span>{t("ux.evidence.timeline.readError")} ({error})</span>
          <Button size="sm" variant="secondary" onClick={() => setNonce((n) => n + 1)}>
            {t("ux.evidence.timeline.reload")}
          </Button>
        </div>
      )}

      {!error && state.status === "noSource" && (
        <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.timeline.noSource", { reason: state.reason ?? "—" })}</p>
      )}
      {!error && state.status === "inFlight" && (
        <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.timeline.inFlight")}</p>
      )}
      {!error && state.status === "empty" && (
        <p className="m-0 text-xs text-(--aui-muted)">{t("ux.evidence.timeline.empty")}</p>
      )}

      {state.nodes.length > 0 && (
        <>
          {state.truncated && <p className="m-0 text-xs text-(--aui-warning)">{t("ux.evidence.timeline.truncated")}</p>}
          {state.capped && <p className="m-0 text-xs text-(--aui-warning)">{t("ux.evidence.timeline.capped", { n: MAX_TIMELINE_EVENTS })}</p>}
          <ol className="m-0 flex list-none flex-col gap-1 p-0">
            {state.nodes.map((node) => {
              const ev = node.event;
              const dur = durationText(ev.durationMs, ev.startAt, ev.endAt);
              const bar = spanOf(node, win);
              const label = ev.toolName ?? ev.model ?? ev.thinking ?? ev.kind;
              return (
                <li
                  key={ev.eventId}
                  data-testid={TESTID.agents.timelineRow}
                  data-kind={ev.kind}
                  style={{ paddingLeft: `${Math.min(node.depth, 4) * INDENT_PX}px` }}
                  className="flex flex-col gap-0.5 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-page) px-2 py-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={toneForStatus(ev.status)}>{ev.status ?? ev.kind}</Badge>
                    <span className="font-mono font-medium text-(--aui-ink)">{label}</span>
                    {node.unbound && <Badge tone="warning">{t("ux.evidence.timeline.unbound")}</Badge>}
                    <span className="ml-auto font-mono tabular-nums text-(--aui-muted)">
                      {dur ?? t("ux.evidence.timeline.unknownDur")}
                    </span>
                  </div>
                  {bar ? (
                    <div className="relative h-1 w-full overflow-hidden rounded-full bg-(--aui-subtle)">
                      <span
                        className="absolute inset-y-0 rounded-full bg-(--aui-primary)"
                        style={{ left: `${bar.offset}%`, width: `${Math.max(bar.width, 2)}%` }}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {moreAvailable(state, error !== null) && (
            <div>
              <Button
                size="sm"
                variant="secondary"
                loading={loadingMore}
                data-testid={TESTID.agents.timelineMore}
                onClick={() => void loadMore()}
              >
                {t("ux.evidence.timeline.more")}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
