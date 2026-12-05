/*
 * Insights: a fourth view built from the catalog's components. Overview, Activity and Notes read
 * only the live session (and keep notes on this device); Lab shows the catalog items herdview has
 * no data for yet, each marked "Sample data". Nothing here sends anything to a backend.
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

// Keep the vendor demos out of the initial load, not out of a particular build.
const LabTab = lazy(() => import("./LabTab").then((m) => ({ default: m.LabTab })));

export type InsightsActions = {
  /** Opens the pane a row names, on the host it lives (a merged key carries its seat). */
  openPane: (key: string) => void;
  switchView: (view: AppView) => void;
  openDiagnostics: () => void;
};

type InsightsTab = "overview" | "activity" | "notes" | "lab";
const TABS: readonly { value: InsightsTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "activity", label: "Activity" },
  { value: "notes", label: "Notes" },
  { value: "lab", label: "Lab" },
];
const isTab = (value: string): value is InsightsTab => TABS.some((tab) => tab.value === value);

type Props = {
  openPane: (key: string) => void;
  /** Đợt 5: opens a pane of any host of the fleet — the rows here are every connected host's. */
  openPaneAt: (hostId: string, key: string) => void;
  onSwitchView: (view: AppView) => void;
  onOpenDiagnostics: () => void;
};

export function InsightsView({ openPane, openPaneAt, onSwitchView, onOpenDiagnostics }: Props) {
  const data = useInsights();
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
        <Segmented<InsightsTab> label="Insights tab" options={TABS} value={tab} onChange={setTab} kind="tabs" />
      </header>
      <div className="hv-ins__body">
        {tab === "overview" && <OverviewTab data={data} actions={actions} />}
        {tab === "activity" && <ActivityTab data={data} actions={actions} />}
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
