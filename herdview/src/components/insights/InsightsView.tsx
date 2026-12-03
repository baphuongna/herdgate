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
import { useInsights } from "./useInsights";
import { OverviewTab } from "./OverviewTab";
import { ActivityTab } from "./ActivityTab";
import { NotesTab } from "./NotesTab";

const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";
// The Lab pulls ~120 vendor demos; the operator build ships without them, as it ships without the catalog.
const LabTab = OPERATOR ? null : lazy(() => import("./LabTab").then((m) => ({ default: m.LabTab })));

export type InsightsActions = {
  openPane: (key: string) => void;
  switchView: (view: AppView) => void;
  openDiagnostics: () => void;
};

type InsightsTab = "overview" | "activity" | "notes" | "lab";
const TABS: readonly { value: InsightsTab; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "activity", label: "Activity" },
  { value: "notes", label: "Notes" },
  ...(LabTab ? [{ value: "lab" as const, label: "Lab" }] : []),
];
const isTab = (value: string): value is InsightsTab => TABS.some((tab) => tab.value === value);

type Props = {
  openPane: (key: string) => void;
  onSwitchView: (view: AppView) => void;
  onOpenDiagnostics: () => void;
};

export function InsightsView({ openPane, onSwitchView, onOpenDiagnostics }: Props) {
  const data = useInsights();
  const [stored, setTab] = usePrefState<string>("insights.tab", "overview");
  // A pref from another build (or hand-edited) that names no tab here falls back to Overview.
  const tab: InsightsTab = isTab(stored) ? stored : "overview";
  const actions: InsightsActions = { openPane, switchView: onSwitchView, openDiagnostics: onOpenDiagnostics };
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
        {tab === "lab" && LabTab && (
          <Suspense fallback={<p className="hv-lab__intro">Loading the lab…</p>}>
            <LabTab />
          </Suspense>
        )}
      </div>
    </section>
  );
}
