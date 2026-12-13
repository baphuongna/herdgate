"use client";

/*
 * Review queue (job 7): one row per request, awaiting-verdict first. Three independent facts per row, never merged:
 * delivery (plugin), verify (runner), verdict (parent) — "delivered" is never read as "approved" (D09).
 * Rows come from `useReviewQueue` (lazy, no poll, cursor pages); the grouping and the labels are `review-model.ts`.
 * Hand-built list on base text-field/badge/button: the base `agent-inbox` has no verdict model and English words.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { Empty, ListSkeleton } from "./ListSkeleton.tsx";
import { TextField } from "@tavrix/components/text-field";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useSession } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import type { ReviewSummary } from "@/lib/protocol/subagents";
import { deliveryLabel, reviewFilter, reviewGroups, roleLabel, shortId, verdictLabel, verifyLabel, type ReviewLabel } from "@/ui/agents/review/review-model";
import { useReviewQueue } from "@/ui/agents/review/use-review-queue";
import { EvidencePanel } from "./EvidencePanel.tsx";
import { RunTimelinePanel } from "./RunTimelinePanel.tsx";

export function ReviewPanel() {
  const { t } = useT();
  const session = useSession();
  const online = session.status === "online";
  const { load, more, reload } = useReviewQueue(online);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReviewSummary | null>(null);
  const say = (label: ReviewLabel): string => ("raw" in label ? label.raw : t(label.key, label.params));

  if (load.phase === "idle" || load.phase === "loading") return <ListSkeleton />;
  if (load.phase === "unavailable") return <Empty title={t("ux.review.missingSource")} />;
  if (load.phase === "error") {
    return (
      <div role="alert" className="flex items-center gap-2 text-sm text-(--aui-danger)">
        {t("ux.review.error")}: {load.message}
        <Button size="sm" variant="secondary" onClick={reload}>{t("agents5.retry")}</Button>
      </div>
    );
  }
  if (load.rows.length === 0) return <Empty title={t("ux.review.empty")} />;

  const groups = reviewGroups(reviewFilter(load.rows, query));
  return (
    <section className="flex flex-col gap-3" data-testid={TESTID.agents.review} aria-label={t("ux.review.queue")}>
      <TextField aria-label={t("ux.review.filter")} placeholder={t("ux.review.filter")} value={query} onChange={(event) => setQuery(event.target.value)} data-testid={TESTID.agents.reviewFilter} clearable />
      {load.sourceState.skipped > 0 && <p className="m-0 text-xs text-(--aui-warning)">{t("ux.review.skipped", { n: load.sourceState.skipped })}</p>}
      {!online && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.review.offline")}</p>}
      {groups.map((group) => (
        <div key={group.kind} data-testid={TESTID.agents.reviewGroup} data-kind={group.kind}>
          <h3 className="m-0 mb-1 text-xs font-semibold uppercase tracking-wide text-(--aui-muted)">{t(group.kind === "pending" ? "ux.review.groupPending" : "ux.review.groupVerdicted")}</h3>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {group.rows.map((row) => (
              <li key={`${row.requestRef.workerId}:${row.requestRef.requestId}`} data-testid={TESTID.agents.reviewRow} data-key={row.requestRef.requestId ?? ""} data-health={row.verdict == null ? "pending" : "verdicted"}>
                <button
                  type="button"
                  onClick={() => setPicked(row)}
                  className="flex w-full flex-wrap items-center gap-2 rounded-md border border-(--aui-border) bg-transparent px-2 py-1.5 text-left text-xs text-(--aui-text) transition-colors hover:bg-(--aui-subtle)"
                >
                  <span className="font-mono">{shortId(row.requestRef.requestId)}</span>
                  <Badge tone="neutral">{say(roleLabel(row.role))}</Badge>
                  <span>{say(deliveryLabel(row.delivery))}</span>
                  <Badge tone={row.proof?.status === "verified" ? "success" : "neutral"}>{say(verifyLabel(row.proof))}</Badge>
                  <span className={row.verdict == null ? "text-(--aui-warning)" : ""}>{say(verdictLabel(row.verdict, row.requestRef.requestId))}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {groups.length === 0 && <p className="m-0 text-xs text-(--aui-muted)">{t("agents6.noMatch")}</p>}
      {load.nextCursor !== null && <Button size="sm" variant="secondary" onClick={more}>{t("agents6.more")}</Button>}
      {load.nextCursor !== null && <p className="m-0 text-xs text-(--aui-muted)">{t("ux.review.queuePartial")}</p>}
      <Dialog
        open={picked !== null}
        onOpenChange={(next) => { if (!next) setPicked(null); }}
        title={picked ? t("ux.review.detailTitle", { id: shortId(picked.requestRef.requestId) }) : ""}
        size="lg"
        closeButton
        closeLabel={t("common.close")}
        closeOnBackdrop
        data-testid={TESTID.agents.reviewDetail}
      >
        {picked && picked.requestRef.workerId && picked.requestRef.requestId ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="neutral">{say(roleLabel(picked.role))}</Badge>
              <span>{say(deliveryLabel(picked.delivery))}</span>
              <Badge tone={picked.proof?.status === "verified" ? "success" : "neutral"}>{say(verifyLabel(picked.proof))}</Badge>
              <span className={picked.verdict == null ? "text-(--aui-warning)" : ""}>{say(verdictLabel(picked.verdict, picked.requestRef.requestId))}</span>
            </div>
            <EvidencePanel
              worker={{ id: picked.requestRef.workerId, request: null }}
              requestId={picked.requestRef.requestId}
              current={false}
            />
            <RunTimelinePanel workerId={picked.requestRef.workerId} requestId={picked.requestRef.requestId} />
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}
