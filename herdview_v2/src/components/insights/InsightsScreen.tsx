"use client";

/*
 * Insights: the screen (ticket 09). Layout borrowed from the base `agent-fleet` + `tabs` screens (T3, read, not imported):
 * a title, one tab row, one panel. Dropped: demo data. Built from T2: base segmented-control (kind="tabs").
 * D14: client-rendered. Until a host has confirmed a snapshot the panel is a skeleton; a host that is no longer online
 * leaves what it confirmed on screen, marked stale; nothing from a cache is drawn as live. On a fresh load the fleet this
 * device last saw confirmed (`use-fleet-cache.ts`) stands in for the skeleton, under a banner that says it is cached and
 * how old, until a host confirms live data; with no connection it stays there.
 */
import { Badge } from "@tavrix/components/badge";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useSession } from "@/lib/client/hosts";
import { type MessageKey, useT } from "@/lib/i18n";
import { relativeAge } from "@/ui/explorer/labels";
import { useFleetCache } from "@/ui/insights/use-fleet-cache";
import { useInsights } from "@/ui/insights/useInsights";
import { ActivityTab } from "./ActivityTab.tsx";
import { CachedPanel } from "./CachedPanel.tsx";
import { LabTab } from "./LabTab.tsx";
import { MilestonesTab } from "./MilestonesTab.tsx";
import { NotesTab } from "./NotesTab.tsx";
import { OverviewTab } from "./OverviewTab.tsx";
import { SkeletonRows } from "./parts.tsx";
import { TrendsTab } from "./TrendsTab.tsx";

const TABS = ["overview", "activity", "trends", "milestones", "notes", "lab"] as const;
type Tab = (typeof TABS)[number];

export function InsightsScreen() {
  const { t } = useT();
  const data = useInsights();
  const session = useSession();
  const [tab, setTab] = useState<Tab>("overview");
  const online = session.status === "online";
  const settled = data.sources.length > 0;
  // Until a host confirms, the last confirmed fleet from an earlier visit (never drawn as live).
  const stored = useFleetCache(data, settled && online);
  const cache = settled ? null : stored;

  const panel = (() => {
    // Trends, Milestones and Notes read their own sources; they do not wait for the fleet snapshot.
    if (tab === "trends") return <TrendsTab online={online} paneCount={data.counts.panes} />;
    if (tab === "milestones") return <MilestonesTab online={online} />;
    if (tab === "lab") return <LabTab />;
    if (cache && (tab === "overview" || tab === "activity")) return <CachedPanel cache={cache} tab={tab} />;
    if (!settled && tab !== "notes") return <div data-testid={TESTID.insights.skeleton} aria-busy="true"><SkeletonRows rows={5} /></div>;
    if (tab === "notes") return <NotesTab data={data} />;
    if (tab === "activity") return <ActivityTab data={data} />;
    return <OverviewTab data={data} online={online} />;
  })();

  return (
    <main data-testid={TESTID.insights.screen} data-view="insights" className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 md:px-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("view.insights")}</h1>
        <p className="text-sm text-(--aui-muted)">{t("ins9.sub")}</p>
      </header>
      {cache ? (
        <p data-testid={TESTID.insights.stale} data-cached="" data-at={cache.at} className="flex flex-wrap items-center gap-2 rounded-md border border-(--aui-border) bg-(--aui-subtle) px-3 py-2 text-xs text-(--aui-muted)">
          <Badge>{t("ins9.cached.badge")}</Badge>
          <span>{t("ins9.cached", { age: relativeAge(cache.at, t, Math.max(data.now, cache.at)) })}</span>
        </p>
      ) : null}
      {settled && !online ? <p data-testid={TESTID.insights.stale} className="rounded-md border border-(--aui-border) bg-(--aui-subtle) px-3 py-2 text-xs text-(--aui-muted)">{t("ins9.stale")}</p> : null}
      <div data-testid={TESTID.insights.tabs} className="overflow-x-auto">
        <SegmentedControl
          kind="tabs"
          variant="underline"
          aria-label={t("insights.tab.label")}
          options={TABS.map((value) => ({ value, label: t(`insights.tab.${value}` as MessageKey), controls: TESTID.insights.panel }))}
          value={tab}
          onChange={setTab}
        />
      </div>
      <section id={TESTID.insights.panel} data-testid={TESTID.insights.panel} data-tab={tab} role="tabpanel">{panel}</section>
    </main>
  );
}
