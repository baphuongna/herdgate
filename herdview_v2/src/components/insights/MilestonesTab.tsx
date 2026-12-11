"use client";

/*
 * Insights > Milestones (ticket 09, job 3). Layout borrowed from the base `activity-feed` screen (T3, read, not imported):
 * a filter row, a dense list newest first, a "load more" at the foot. Dropped: avatars, reactions.
 * Built from T2: base segmented-control, button, badge. `useMilestones` reads once on mount with no cursor, the next page
 * by cursor, and dedupes overlapping pages; the group filter is local and never reads again.
 */
import type { ReactElement } from "react";
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { MILESTONE_GROUPS, type MilestoneGroup, type MilestoneLine } from "@/lib/client/insights-milestones";
import { type MessageKey, useT } from "@/lib/i18n";
import { type MilestonesState, useMilestones } from "@/ui/insights/use-milestones";
import { Notice, SkeletonRows, stamp } from "./parts.tsx";

type Translate = ReturnType<typeof useT>["t"];

const LOADING_SKELETON_ROWS = 6;

async function copyMilestoneId(line: MilestoneLine, t: Translate): Promise<void> {
  try {
    await navigator.clipboard.writeText(line.copyId);
    toast({ tone: "ok", message: t("ux.evidence.copied") });
  } catch {
    toast({ tone: "danger", message: t("ux.evidence.copyFailed") });
  }
}

function MilestoneRow({ line }: { line: MilestoneLine }): ReactElement {
  const { t } = useT();
  return (
    <li data-testid={TESTID.insights.milestonesRow} data-key={line.id} data-kind={line.kind} data-health="ok" className="flex items-center gap-3 px-3 py-2 text-sm">
      <time dateTime={line.at} title={line.at} className="w-14 shrink-0 tabular-nums text-(--aui-muted)">{stamp(line.atMs)}</time>
      <Badge>{t(`insights.milestones.kind.${line.kind}` as MessageKey)}</Badge>
      <span className="min-w-0 flex-1 truncate">{line.label ?? line.status ?? line.shortId}</span>
      <button type="button" onClick={() => void copyMilestoneId(line, t)} aria-label={t("insights.milestones.copy", { id: line.shortId })}
        className="rounded-md px-1.5 py-0.5 font-mono text-xs text-(--aui-muted) hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-(--aui-focus)">
        {line.shortId}
      </button>
    </li>
  );
}

function MilestonesList({ stream }: { stream: MilestonesState }): ReactElement {
  const { t } = useT();
  const { load } = stream;
  const state = TESTID.insights.milestonesState;
  if (load.phase === "loading") return <div data-testid={state} data-state="loading"><SkeletonRows rows={LOADING_SKELETON_ROWS} /></div>;
  if (load.phase === "offline") return <Notice testId={state} text={t("insights.milestones.offlineNever")} why={t("insights.milestones.offlineWhy")} />;
  if (load.phase === "error") {
    return <Notice testId={state} text={t("insights.milestones.bridgeError")} why={load.message}
      action={{ label: t("insights.milestones.reread"), onPress: stream.reread, disabled: stream.busy }} />;
  }
  if (load.stream.error === "invalid" && stream.loaded === 0) return <Notice testId={state} text={t("insights.milestones.bridgeError")} why={t("insights.milestones.invalidWhy")} />;
  if (stream.loaded === 0) return <Notice testId={state} text={t("insights.milestones.empty")} why={t("insights.milestones.emptyWhy")} />;
  if (stream.lines.length === 0) return <p data-testid={state} className="text-sm text-(--aui-muted)">{t("insights.milestones.filtered", { n: stream.loaded })}</p>;
  return (
    <ul data-testid={TESTID.insights.milestonesList} className="flex flex-col divide-y divide-(--aui-border) rounded-lg border border-(--aui-border)">
      {stream.lines.map((line) => <MilestoneRow key={`${line.hostId}|${line.id}`} line={line} />)}
    </ul>
  );
}

function MilestonesFilterRow({ stream, online }: { stream: MilestonesState; online: boolean }): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div data-testid={TESTID.insights.milestonesGroup}>
        <SegmentedControl
          aria-label={t("insights.milestones.groupLabel")}
          options={MILESTONE_GROUPS.map((value) => ({ value, label: t(`insights.milestones.group.${value}` as MessageKey) }))}
          value={stream.group}
          onChange={(value: MilestoneGroup) => stream.setGroup(value)}
          size="sm"
        />
      </div>
      <span data-testid={TESTID.insights.milestonesCount} className="text-xs text-(--aui-muted)">{t("insights.milestones.inLoaded", { n: stream.loaded })}</span>
      <Button size="sm" variant="secondary" disabled={stream.busy || !online} onClick={stream.reread} data-testid={TESTID.insights.milestonesReread}>{t("insights.milestones.reread")}</Button>
    </div>
  );
}

export function MilestonesTab({ online }: { online: boolean }) {
  const { t } = useT();
  const stream = useMilestones(online);
  const { load } = stream;

  return (
    <div className="flex flex-col gap-4">
      <MilestonesFilterRow stream={stream} online={online} />
      {!online && stream.observedAt !== null ? <p className="text-xs text-(--aui-muted)">{t("insights.milestones.stale", { time: stamp(stream.observedAt) })}</p> : null}
      {load.phase === "ready" && load.stream.skipped > 0 ? <p className="text-xs text-(--aui-muted)">{t("insights.milestones.skipped", { n: load.stream.skipped })}</p> : null}
      <MilestonesList stream={stream} />
      {stream.more ? (
        <div>
          <Button size="sm" variant="secondary" disabled={stream.busy} onClick={stream.loadMore} data-testid={TESTID.insights.milestonesMore}>{t("insights.milestones.more")}</Button>
        </div>
      ) : null}
    </div>
  );
}
