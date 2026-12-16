"use client";

/*
 * Sketch-A Activity screen (kit-first ticket 03, sketches/a-act.jpg; replaces `/insights` dashboard).
 *
 * Layout:
 *   1. SecondaryTopNav: `Machines · Activity · Settings` on the left; filter `All / Agents / Commits / Machines` on the right.
 *   2. One line of today's numbers only (answered / finished / failed / commits — only grounded real numbers, never invented).
 *      No dashboard stat cards or charts on the main view.
 *   3. Day-grouped timeline: agent asked / answered / finished / failed, commits / releases, machine offline.
 *      Each row shows: time · 3×3 agent mark or status dot · who · what · status pill. Clicking a pane row opens it in Workbench.
 *   4. Below the timeline: buttons opening `Notes`, `Milestones`, and `Trends` in their own dedicated sub-views (with Back to Activity),
 *      keeping every Insights feature reachable without cluttering the main page.
 *
 * D14 offline/cached honesty is preserved:
 *   - Before the first confirmed snapshot, shows a skeleton (or the cached fleet summary under a cached banner).
 *   - When a confirmed connection drops, keeps what was observed on screen under a stale banner.
 *   - `Milestones` (`milestone.list`) and `Trends` (`metric.series`) read ONLY when opened as their own sub-view, preserving
 *     the zero-extra-RPC contract verified by `insights-milestones` and `insights-trends`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { PageFrame } from "@/components/kit";
import { AgentMark, StatusDot } from "@/components/shell/AgentMark";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { SecondaryTopNav } from "@/components/shell/SecondaryTopNav";
import {
  ACTIVITY_FILTERS,
  buildActivityRows,
  countActivityToday,
  filterActivityRows,
  formatClockTime,
  groupActivityByDay,
  type ActivityDayGroup,
  type ActivityFilter,
  type ActivityRow,
  type ActivityStatusTone,
} from "@/lib/client/activity-timeline";
import { paneLink } from "@/lib/client/back-layers";
import { hosts, useSession } from "@/lib/client/hosts";
import { usePhone } from "@/lib/client/use-phone";
import { splitMergedKey } from "@/lib/client/insights-merge";
import { type MessageKey, useT } from "@/lib/i18n";
import { ArrowLeft01Icon, EmptyState, Icon } from "@/screens/app-shell";
import { relativeAge } from "@/ui/explorer/labels";
import { useFleetCache } from "@/ui/insights/use-fleet-cache";
import { useInsights, type InsightsData } from "@/ui/insights/useInsights";
import { MilestonesTab } from "./MilestonesTab.tsx";
import { NotesTab } from "./NotesTab.tsx";
import { SkeletonRows } from "./parts.tsx";
import { TrendsTab } from "./TrendsTab.tsx";
import { LoopStatusCard } from "./LoopStatusCard.tsx";
import { WorthALook } from "./WorthALook.tsx";

const SubagentsPanel = dynamic(
  () => import("@/components/agents/SubagentsPanel").then((m) => m.SubagentsPanel),
  { ssr: false },
);
const ReviewPanel = dynamic(
  () => import("@/components/agents/ReviewPanel").then((m) => m.ReviewPanel),
  { ssr: false },
);
const ReleasePanel = dynamic(
  () => import("@/components/agents/ReleasePanel").then((m) => m.ReleasePanel),
  { ssr: false },
);

export type ActivitySubView = "timeline" | "notes" | "milestones" | "trends" | "subagents" | "review" | "releases" | "loop" | "worth";

const HASH_TO_SUBVIEW: Readonly<Record<string, ActivitySubView>> = {
  "#notes": "notes",
  "#milestones": "milestones",
  "#trends": "trends",
  "#subagents": "subagents",
  "#review": "review",
  "#releases": "releases",
  "#loop": "loop",
  "#worth": "worth",
};

function readHashSubView(): ActivitySubView {
  if (typeof window === "undefined") return "timeline";
  return HASH_TO_SUBVIEW[window.location.hash.toLowerCase()] ?? "timeline";
}

function pillVariantFor(tone: ActivityStatusTone): "warning" | "success" | "danger" | "neutral" {
  if (tone === "waiting") return "warning";
  if (tone === "done") return "success";
  if (tone === "failed") return "danger";
  return "neutral";
}

function formatDayHeading(group: ActivityDayGroup, t: ReturnType<typeof useT>["t"], lang: string): string {
  const datePart = new Date(group.sampleAt).toLocaleDateString(lang === "vi" ? "vi-VN" : "en-US", {
    month: "short",
    day: "numeric",
  });
  if (group.labelKind === "today") return `${t("activity.today")} · ${datePart}`;
  if (group.labelKind === "yesterday") return `${t("activity.yesterday")} · ${datePart}`;
  return datePart;
}

interface TimelineRowProps {
  readonly row: ActivityRow;
  readonly onOpenPane?: (mergedPaneKey: string) => void;
}

function TimelineRow({ row, onOpenPane }: TimelineRowProps): ReactElement {
  const interactive = row.paneKey !== undefined && onOpenPane !== undefined;
  const content = (
    <>
      <time
        dateTime={new Date(row.at).toISOString()}
        className="w-11 shrink-0 font-mono text-(length:--aui-text-12) tabular-nums text-(--aui-text)"
      >
        {formatClockTime(row.at)}
      </time>
      <span className="flex w-4 shrink-0 items-center justify-center">
        {row.mark === "agent" ? (
          <AgentMark tone={row.markTone} seed={row.markSeed ?? row.who} />
        ) : (
          <StatusDot tone={row.markTone} />
        )}
      </span>
      <span className="min-w-0 flex-1 text-(length:--aui-text-13) leading-[1.45] text-(--aui-ink)">
        <span className="font-semibold">{row.who}</span>
        {row.where ? <span className="text-(--aui-text)">{` · ${row.where}`}</span> : null}
        <span className="text-(--aui-text)">{" — "}</span>
        <span className="break-words">{row.what}</span>
      </span>
      <span className="shrink-0">
        <Badge tone={pillVariantFor(row.statusTone)}>{row.statusLabel}</Badge>
      </span>
    </>
  );

  return (
    <li
      data-testid={TESTID.insights.activityRow}
      data-key={row.id}
      data-kind={row.kind}
      data-category={row.category}
      data-health={row.statusTone}
      className="border-b border-(--aui-border) last:border-b-0"
    >
      {interactive ? (
        <button
          type="button"
          onClick={() => onOpenPane(row.paneKey!)}
          className="flex min-h-11 w-full items-center gap-3 px-2 py-2.5 text-left transition-colors hover:bg-(--aui-subtle) focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-(--aui-focus)"
        >
          {content}
        </button>
      ) : (
        <div className="flex min-h-11 items-center gap-3 px-2 py-2.5">
          {content}
        </div>
      )}
    </li>
  );
}

interface TodaySummaryProps {
  readonly counts: ReturnType<typeof countActivityToday>;
  readonly paneCount: number;
  readonly runningCount: number;
  readonly waitingCount: number;
}

function TodaySummaryLine({ counts, paneCount, runningCount, waitingCount }: TodaySummaryProps): ReactElement {
  const { t } = useT();
  const segments: Array<{ key: string; value: number; label: string; tone?: string }> = [];
  if (counts.answered !== null) {
    segments.push({ key: "answered", value: counts.answered, label: t("activity.summary.answered") });
  }
  segments.push({ key: "finished", value: counts.finished, label: t("activity.summary.finished") });
  segments.push({
    key: "failed",
    value: counts.failed,
    label: t("activity.summary.failed"),
    ...(counts.failed > 0 ? { tone: "text-(--aui-danger)" } : {}),
  });
  if (counts.commits !== null) {
    segments.push({ key: "commits", value: counts.commits, label: t("activity.summary.commits") });
  }
  if (waitingCount > 0) {
    segments.push({
      key: "waiting",
      value: waitingCount,
      label: t("pane.lane.waiting").toLowerCase(),
      tone: "text-(--aui-warning)",
    });
  }
  if (runningCount > 0) {
    segments.push({ key: "running", value: runningCount, label: t("pane.lane.running").toLowerCase() });
  }

  return (
    <div
      data-testid={TESTID.insights.activitySummary}
      data-panes={paneCount}
      data-waiting={waitingCount}
      data-running={runningCount}
      className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-(--aui-border) pb-3 text-(length:--aui-text-13) text-(--aui-text)"
    >
      <span className="font-medium text-(--aui-ink)">{t("activity.today")}</span>
      {segments.map((seg) => (
        <span key={seg.key} className="inline-flex items-baseline gap-1">
          <strong className={`font-semibold tabular-nums ${seg.tone ?? "text-(--aui-ink)"}`}>{seg.value}</strong>
          <span>{seg.label}</span>
        </span>
      ))}
    </div>
  );
}

interface SubViewFrameProps {
  readonly title: string;
  readonly subView: Exclude<ActivitySubView, "timeline">;
  readonly onBack: () => void;
  readonly children: ReactElement;
}

function SubViewFrame({ title, subView, onBack, children }: SubViewFrameProps): ReactElement {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3 border-b border-(--aui-border) pb-3">
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon icon={ArrowLeft01Icon} size={14} />}
          onClick={onBack}
          data-testid={TESTID.insights.activityBack}
        >
          {t("activity.backToTimeline")}
        </Button>
        <h1 className="text-lg font-semibold tracking-tight text-(--aui-ink)">{title}</h1>
      </div>
      <section
        id={TESTID.insights.panel}
        data-testid={TESTID.insights.panel}
        data-tab={subView}
      >
        {children}
      </section>
    </div>
  );
}

function CachedTimeline({ cache }: { readonly cache: NonNullable<ReturnType<typeof useFleetCache>> }): ReactElement {
  const { t } = useT();
  return (
    <div data-testid={TESTID.insights.cached} data-at={cache.at} className="flex flex-col gap-4">
      <div
        data-testid={TESTID.insights.activitySummary}
        className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-(--aui-border) pb-3 text-(length:--aui-text-13) text-(--aui-text)"
      >
        <span className="font-medium text-(--aui-ink)">{t("ins9.cached.badge")}</span>
        <span>
          <strong className="font-semibold tabular-nums text-(--aui-ink)">{cache.counts.panes}</strong>{" "}
          {t("ins9.overview.panes").toLowerCase()}
        </span>
        <span>
          <strong className="font-semibold tabular-nums text-(--aui-ink)">{cache.counts.done}</strong>{" "}
          {t("activity.summary.finished")}
        </span>
      </div>
      {cache.rows.length === 0 ? (
        <EmptyState title={t("activity.emptyTitle")} text={t("activity.emptyDesc")} />
      ) : (
        <ul className="flex flex-col divide-y divide-(--aui-border)">
          {cache.rows.map((row, index) => (
            <li
              key={index}
              data-testid={TESTID.insights.fleetRow}
              data-kind="pane"
              data-health={row.status}
              data-cached=""
              className="flex min-h-11 items-center justify-between gap-3 px-2 py-2.5 text-(length:--aui-text-13)"
            >
              <span className="truncate font-medium text-(--aui-ink)">{row.name}</span>
              <Badge tone={row.status === "waiting" ? "warning" : row.status === "done" ? "success" : "neutral"}>
                {row.status}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MoreToolsRow({ onSelect }: { readonly onSelect: (view: Exclude<ActivitySubView, "timeline">) => void }): ReactElement {
  const { t } = useT();
  return (
    <section
      aria-label={t("activity.moreViews")}
      data-testid={TESTID.insights.activityMore}
      className="flex flex-wrap items-center gap-2 border-t border-(--aui-border) pt-5"
    >
      <span className="mr-1 text-(length:--aui-text-12) font-medium text-(--aui-text)">
        {t("activity.moreViews")}
      </span>
      <Button size="sm" variant="secondary" data-testid={TESTID.insights.activityNotesBtn} onClick={() => onSelect("notes")}>
        {t("insights.tab.notes")}
      </Button>
      <Button size="sm" variant="secondary" data-testid={TESTID.insights.activityMilestonesBtn} onClick={() => onSelect("milestones")}>
        {t("insights.tab.milestones")}
      </Button>
      <Button size="sm" variant="secondary" data-testid={TESTID.insights.activityTrendsBtn} onClick={() => onSelect("trends")}>
        {t("insights.tab.trends")}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onSelect("subagents")}>
        {t("agents6.subagents")}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onSelect("review")}>
        {t("ux.review.queue")}
      </Button>
      <Button size="sm" variant="secondary" onClick={() => onSelect("releases")}>
        {t("ux.release.history")}
      </Button>
      <Button size="sm" variant="secondary" data-testid={TESTID.insights.activityLoopBtn} onClick={() => onSelect("loop")}>
        {t("activity.loopTitle")}
      </Button>
      <Button size="sm" variant="secondary" data-testid={TESTID.insights.activityWorthBtn} onClick={() => onSelect("worth")}>
        {t("activity.worthTitle")}
      </Button>
    </section>
  );
}

function buildWords(t: ReturnType<typeof useT>["t"]) {
  return {
    asked: t("activity.status.asked"),
    answered: t("activity.status.answered"),
    finished: t("activity.status.finished"),
    failed: t("activity.status.failed"),
    waiting: t("pane.lane.waiting"),
    done: t("pane.lane.done"),
    offline: t("activity.status.offline"),
    release: t("activity.status.release"),
    verified: t("activity.status.verified"),
    event: t("activity.status.event"),
    askFallback: t("agents6.noQuestion"),
    doneFallback: t("activity.doneFallback"),
    offlineDetail: t("activity.offlineDetail"),
  };
}

function openMergedPane(data: InsightsData, mergedKey: string, push: (href: string) => void): void {
  const host = data.hostOf(mergedKey);
  if (!host) return;
  const rawKey = splitMergedKey(mergedKey)?.key ?? mergedKey;
  if (hosts.active.id !== host.id) hosts.setActive(host.id);
  host.select(rawKey);
  push(`/w${paneLink({ host: host.id, key: rawKey })}`);
}

export function ActivityScreen() {
  const { t, lang } = useT();
  const router = useRouter();
  const phone = usePhone();
  const data = useInsights();
  const session = useSession();
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [subView, setSubView] = useState<ActivitySubView>("timeline");

  useEffect(() => {
    setSubView(readHashSubView());
    const onHash = (): void => setSubView(readHashSubView());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const chooseSubView = useCallback((next: ActivitySubView) => {
    setSubView(next);
    if (typeof window !== "undefined") {
      const targetHash = next === "timeline" ? "" : `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${targetHash}`);
      }
    }
  }, []);

  const online = session.status === "online";
  const settled = data.sources.length > 0;
  const stored = useFleetCache(data, settled && online);
  const cache = settled ? null : stored;

  const words = useMemo(() => buildWords(t), [t]);
  const allRows = useMemo(
    () =>
      buildActivityRows({
        terminals: data.state.terminals,
        metaByKey: data.state.metaByKey,
        events: data.state.events,
        machines: data.state.machines,
        clock: data.clock,
        openedAt: data.openedAt,
        now: data.now,
        where: data.where,
        words,
      }),
    [data.state.terminals, data.state.metaByKey, data.state.events, data.state.machines, data.clock, data.openedAt, data.now, data.where, words],
  );
  const filteredRows = useMemo(() => filterActivityRows(allRows, filter), [allRows, filter]);
  const groups = useMemo(() => groupActivityByDay(filteredRows, data.now), [filteredRows, data.now]);
  const todayCounts = useMemo(() => countActivityToday(allRows, data.now), [allRows, data.now]);

  const handleOpenPane = useCallback(
    (key: string) => openMergedPane(data, key, (href) => router.push(href)),
    [data, router],
  );

  const filterControl = subView === "timeline" ? (
    <div data-testid={TESTID.insights.activityFilter}>
      <SegmentedControl
        aria-label={t("activity.filterLabel")}
        size="sm"
        options={ACTIVITY_FILTERS.map((value) => ({
          value,
          label: t(`activity.filter.${value}` as MessageKey),
        }))}
        value={filter}
        onChange={setFilter}
      />
    </div>
  ) : null;

  return (
    <PageFrame
      testId={TESTID.insights.screen}
      title={t("shell.activity")}
      leading={phone ? <PhoneDrawerButton /> : undefined}
      actions={phone ? <PhoneMoreMenu current="activity" /> : undefined}
      toolbar={
        <>
          {/* Machines / Activity / Settings stay one tab away: the links become the toolbar's left end. */}
          <div className="hidden shrink-0 sm:flex">
            <SecondaryTopNav inline current="activity" />
          </div>
          {filterControl}
        </>
      }
    >
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-5 px-(--page-gutter) py-6">
        {cache ? (
          <p
            data-testid={TESTID.insights.stale}
            data-cached=""
            data-at={cache.at}
            className="flex flex-wrap items-center gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-subtle) px-3 py-2 text-(length:--aui-text-12) text-(--aui-muted)"
          >
            <Badge>{t("ins9.cached.badge")}</Badge>
            <span>{t("ins9.cached", { age: relativeAge(cache.at, t, Math.max(data.now, cache.at)) })}</span>
          </p>
        ) : null}

        {settled && !online ? (
          <p
            data-testid={TESTID.insights.stale}
            className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-subtle) px-3 py-2 text-(length:--aui-text-12) text-(--aui-muted)"
          >
            {t("ins9.stale")}
          </p>
        ) : null}

        {subView === "notes" ? (
          <SubViewFrame title={t("insights.tab.notes")} subView="notes" onBack={() => chooseSubView("timeline")}>
            <NotesTab data={data} />
          </SubViewFrame>
        ) : subView === "milestones" ? (
          <SubViewFrame title={t("insights.tab.milestones")} subView="milestones" onBack={() => chooseSubView("timeline")}>
            <MilestonesTab online={online} />
          </SubViewFrame>
        ) : subView === "trends" ? (
          <SubViewFrame title={t("insights.tab.trends")} subView="trends" onBack={() => chooseSubView("timeline")}>
            <TrendsTab online={online} paneCount={data.counts.panes} />
          </SubViewFrame>
        ) : subView === "subagents" ? (
          <SubViewFrame title={t("agents6.subagents")} subView="subagents" onBack={() => chooseSubView("timeline")}>
            <SubagentsPanel />
          </SubViewFrame>
        ) : subView === "review" ? (
          <SubViewFrame title={t("ux.review.queue")} subView="review" onBack={() => chooseSubView("timeline")}>
            <ReviewPanel />
          </SubViewFrame>
        ) : subView === "releases" ? (
          <SubViewFrame title={t("ux.release.history")} subView="releases" onBack={() => chooseSubView("timeline")}>
            <ReleasePanel />
          </SubViewFrame>
        ) : subView === "loop" ? (
          <SubViewFrame title={t("activity.loopTitle")} subView="loop" onBack={() => chooseSubView("timeline")}>
            <LoopStatusCard />
          </SubViewFrame>
        ) : subView === "worth" ? (
          <SubViewFrame title={t("activity.worthTitle")} subView="worth" onBack={() => chooseSubView("timeline")}>
            <WorthALook data={data} showWhenEmpty />
          </SubViewFrame>
        ) : (
          <section
            id={TESTID.insights.panel}
            data-testid={TESTID.insights.panel}
            data-tab="activity"
            className="flex flex-col gap-5"
          >
            <h1 className="sr-only">{t("shell.activity")}</h1>

            {cache ? (
              <CachedTimeline cache={cache} />
            ) : !settled ? (
              <div data-testid={TESTID.insights.skeleton} aria-busy="true">
                <SkeletonRows rows={6} />
              </div>
            ) : (
              <>
                <WorthALook data={data} />
                <TodaySummaryLine
                  counts={todayCounts}
                  paneCount={data.counts.panes}
                  runningCount={data.counts.working}
                  waitingCount={data.counts.waiting}
                />

                {groups.length === 0 ? (
                  <EmptyState
                    title={filter === "all" ? t("activity.emptyTitle") : t("activity.emptyFilterTitle")}
                    text={filter === "all" ? t("activity.emptyDesc") : t("activity.emptyFilterDesc")}
                  />
                ) : (
                  <div data-testid={TESTID.insights.activityList} className="flex flex-col gap-6">
                    {groups.map((group) => (
                      <section
                        key={group.dayKey}
                        data-testid={TESTID.insights.activityDay}
                        data-day={group.dayKey}
                        className="flex flex-col gap-1"
                      >
                        <h2 className="px-2 pb-1 text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
                          {formatDayHeading(group, t, lang)}
                        </h2>
                        <ul className="flex flex-col">
                          {group.rows.map((row) => (
                            <TimelineRow key={row.id} row={row} onOpenPane={handleOpenPane} />
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </>
            )}

            <MoreToolsRow onSelect={(view) => chooseSubView(view)} />
          </section>
        )}
      </main>
    </PageFrame>
  );
}
