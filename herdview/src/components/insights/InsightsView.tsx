/*
 * Insights: a fourth view built from the catalog's components. Overview, Activity, Notes and Pane in
 * Trends read the live session (and Notes keeps notes on this device); Trends › Verify and Release read
 * the host's `metric.series` once per read; Lab shows the catalog items herdview has no data for yet,
 * each marked "Sample data". Reads, never writes: nothing here sends anything to a backend.
 */
import { lazy, Suspense } from "react";
import "@/catalog.css";
import "@/styles/insights.css";
import { Segmented } from "@/components/kit";
import { usePrefState } from "@/components/settings/shared";
import type { AppView } from "@/components/CommandPalette";
import { splitMergedKey } from "@/lib/client/insights-merge";
import { useInsights } from "./useInsights";
import { OverviewTab } from "./OverviewTab";
import { ActivityTab } from "./ActivityTab";
import { NotesTab } from "./NotesTab";
import { TrendsTab } from "./TrendsTab";
import { MilestonesTab } from "./MilestonesTab";
import { useT } from "@/lib/i18n";

// Keep the vendor demos out of the initial load, not out of a particular build.
const LabTab = lazy(() => import("./LabTab").then((m) => ({ default: m.LabTab })));

export type InsightsActions = {
  /** Opens the pane a row names, on the host it lives (a merged key carries its seat). */
  openPane: (key: string) => void;
  switchView: (view: AppView) => void;
  openDiagnostics: () => void;
};

type InsightsTab = "overview" | "activity" | "trends" | "milestones" | "notes" | "lab";
const TAB_VALUES: readonly InsightsTab[] = ["overview", "activity", "trends", "milestones", "notes", "lab"];
/** Nhãn qua `t()`: `insights.tab.*` (trước đây bốn nhãn tiếng Anh cứng trong JSX). */
const TAB_KEY = {
  overview: "insights.tab.overview",
  activity: "insights.tab.activity",
  trends: "insights.tab.trends",
  milestones: "insights.tab.milestones",
  notes: "insights.tab.notes",
  lab: "insights.tab.lab",
} as const;
const isTab = (value: string): value is InsightsTab => TAB_VALUES.includes(value as InsightsTab);

type Props = {
  openPane: (key: string) => void;
  /** Đợt 5: opens a pane of any host of the fleet — the rows here are every connected host's. */
  openPaneAt: (hostId: string, key: string) => void;
  onSwitchView: (view: AppView) => void;
  onOpenDiagnostics: () => void;
};

export function InsightsView({ openPane, openPaneAt, onSwitchView, onOpenDiagnostics }: Props) {
  const data = useInsights();
  const { t } = useT();
  // The tabs switch panels: their labels come from the dictionary, never from a literal in the JSX.
  const tabs = TAB_VALUES.map((value) => ({ value, label: t(TAB_KEY[value]) }));
  // A row's key is merged (its host's seat, then the pane's own key): the pane opens where it lives.
  const actions: InsightsActions = {
    openPane: (key) => {
      const parts = splitMergedKey(key);
      const host = parts === null ? null : data.hostOf(key);
      if (parts !== null && host !== null) openPaneAt(host.id, parts.key);
      else openPane(key);
    },
    switchView: onSwitchView,
    openDiagnostics: onOpenDiagnostics,
  };
  const [stored, setTab] = usePrefState<string>("insights.tab", "overview");
  // A pref from another build (or hand-edited) that names no tab here falls back to Overview.
  const tab: InsightsTab = isTab(stored) ? stored : "overview";
  return (
    <section className="hv-ins" data-hv-demo aria-label="Insights">
      <header className="hv-ins__bar">
        <h2 className="hv-ins__heading">Insights</h2>
        <Segmented<InsightsTab> label={t("insights.tab.label")} options={tabs} value={tab} onChange={setTab} kind="tabs" />
      </header>
      <div className="hv-ins__body">
        {tab === "overview" && <OverviewTab data={data} actions={actions} />}
        {tab === "activity" && <ActivityTab data={data} actions={actions} />}
        {tab === "trends" && <TrendsTab data={data} online={data.state.status === "online"} />}
        {tab === "milestones" && <MilestonesTab online={data.state.status === "online"} />}
        {tab === "notes" && <NotesTab data={data} />}
        {tab === "lab" && (
          <Suspense fallback={<p className="hv-lab__intro">Loading the lab…</p>}>
            <LabTab />
          </Suspense>
        )}
      </div>
    </section>
  );
}
