/*
 * Insights › Overview: the fleet at a glance, built only from the session — counts, what changed
 * since this page opened, the setup checklist and next step, the panes that need you, every pane,
 * where the watched time went, the recap and one pane's live monitor.
 */
import { useMemo, useState } from "react";
import {
  Counter, DecisionPanel, FleetPanel, MachineAvatars, MetricChanges, NextSteps, PaneMonitor, RecapPanel, RevealHeading,
  SetupChecklist, ShortcutTips, TimeSplitPanel, type MonitorState, type MonitorStep, type ShortcutTip,
} from "@/components/kit/insights";
import { SectionHeader, WorthALook } from "@/components/kit";
import { worthRows } from "@/lib/client/insights-worth";
import { usePrefState } from "@/components/settings/shared";
import { useT } from "@/lib/i18n";
import { LANE_WORD_KEY } from "@/lib/client/pane-lane";
import { eventAction, compareCounts, recommendations, setupSteps, toDecisions, toRecapEvents, toTimeSlices } from "@/lib/client/insights-map";
import { displayTitle } from "@/lib/model";
import type { InsightsData } from "./useInsights";
import type { InsightsActions } from "./InsightsView";

const MONITOR_STATE: Record<string, MonitorState> = { working: "running", blocked: "waiting", done: "done", idle: "idle" };
/** Events shown as the monitor's finished steps. */
const MONITOR_STEPS = 6;
/** Panes listed before "Show all": the list is sorted, so the ones that need you come first. */
const FLEET_PREVIEW = 12;

function useMonitorTarget(data: InsightsData): string | null {
  const { state, fleet } = data;
  // The pane the Workbench has selected, else the first that needs you, else the first working one.
  if (state.selected && state.terminals.some((terminal) => terminal.key === state.selected)) return state.selected;
  return fleet.find((row) => row.status === "waiting")?.id ?? fleet.find((row) => row.status === "running")?.id ?? fleet[0]?.id ?? null;
}

function MonitorSection({ data, actions }: { data: InsightsData; actions: InsightsActions }) {
  const { state, clock, where } = data;
  const target = useMonitorTarget(data);
  const terminal = state.terminals.find((item) => item.key === target);
  const steps = useMemo<MonitorStep[]>(() => {
    if (!terminal) return [];
    const mine = state.events.filter((event) => event.target === terminal.key || event.target === terminal.id).slice(-MONITOR_STEPS);
    const done: MonitorStep[] = mine.map((event) => ({ id: `ev-${event.id}`, label: event.summary ?? eventAction(event.type), state: "done", took: 0 }));
    const message = terminal.status?.msg?.trim();
    if (terminal.status?.state === "working" && message) {
      done.push({ id: `now-${terminal.key}`, label: message, state: "running", since: clock.rows[terminal.key]?.since ?? Date.now() });
    }
    return done;
  }, [terminal, state.events, clock]);
  if (!terminal) return null;
  const name = displayTitle(terminal, state.metaByKey[terminal.key]);
  const host = where(terminal.key);
  return (
    <section className="hv-ins-section" aria-label="Pane monitor">
      <SectionHeader as="h3" label={`Watching ${host === undefined ? name : `${name} on ${host}`}`} />
      <PaneMonitor
        key={terminal.key}
        name={name}
        state={MONITOR_STATE[terminal.status?.state ?? ""] ?? "idle"}
        steps={steps}
        since={clock.rows[terminal.key]?.since}
        ask={terminal.status?.state === "blocked" ? terminal.status.msg?.trim() || "Waiting for your answer" : undefined}
        onOpen={() => actions.openPane(terminal.key)}
      />
    </section>
  );
}

export function OverviewTab({ data, actions }: { data: InsightsData; actions: InsightsActions }) {
  const { state, clock, now, openedAt, baseline, counts, fleet, sources, where } = data;
  const { t } = useT();
  // D05: herdr-core machines are their own unit; the count is confirmed only by a current hc inventory
  // (or a host that has no hc at all) — otherwise the counter says so instead of drawing 0.
  const hcMachines = state.inventory.hc === "current" || state.inventory.hc === "unavailable" ? state.machines.length : null;
  const [tipsHidden, setTipsHidden] = usePrefState<boolean>("insights.tipsHidden", false);
  const [snoozed, setSnoozed] = useState<ReadonlySet<string>>(new Set());
  const [allPanes, setAllPanes] = useState(false);
  const shownFleet = allPanes ? fleet : fleet.slice(0, FLEET_PREVIEW);
  const setup = { online: state.status === "online", inventory: state.inventory, machines: state.machines.length, panes: state.terminals.length, manifests: state.agentManifests.rows.length };
  const steps = setupSteps(setup);
  const next = recommendations({
    ...setup,
    waiting: counts.waiting,
    restoreErrors: Object.keys(state.restoreErrors).length,
    manifestErrors: state.agentManifests.rows.filter((row) => row.warning || row.remoteUpdateError).length + (state.agentManifests.error ? 1 : 0),
  });
  const decisions = toDecisions(state.terminals, state.metaByKey, where).filter((row) => !snoozed.has(row.id));
  // The rows Activity lists, minus the waiting panes: the Decisions panel on this very page already names each
  // of those with its own action, and the same fact twice on one page is noise, not emphasis.
  const worth = worthRows({
    terminals: state.terminals,
    metaByKey: state.metaByKey,
    restoreErrors: state.restoreErrors,
    notices: state.notices,
    machines: state.machines,
    machinesKnown: hcMachines !== null,
    where,
    now,
    tr: (key) => t(key),
  }).filter((row) => row.source !== "waiting");
  const tips: ShortcutTip[] = [
    { id: "palette", title: "Find any pane", description: "Ctrl+K opens the command palette from any view.", action: "Open Workbench", onAction: () => actions.switchView("workspaces") },
    { id: "agents", title: "Answer from one list", description: "Agents gathers every pane that needs you.", action: "Open Agents", onAction: () => actions.switchView("agents") },
    { id: "machines", title: "Add another computer", description: "Machines lists the hosts herdview can reach.", action: "Open Machines", onAction: () => actions.switchView("machines") },
  ];
  const acceptStep = (id: string) => {
    if (id === "answer") actions.switchView("agents");
    else if (id === "machine") actions.switchView("machines");
    else actions.openDiagnostics();
  };
  return (
    <div className="hv-ins-grid">
      <header className="hv-ins-hero">
        {/* Đợt 5: the rows are every connected host's — the heading says how many. */}
        <RevealHeading text={sources.length > 1 ? `Your panes at a glance, ${sources.length} hosts` : "Your panes at a glance"} />
        {/* D05: the five pane lanes in the lane table's words — the same words and the same counts as the
            Agents board ("Finished" is Herdr's done; "Idle" is its own lane; no state is "Unknown"). */}
        <div className="hv-ins-counters" aria-label="Counts">
          <Counter value={counts.panes} label="Panes" />
          <Counter value={counts.working} label={t(LANE_WORD_KEY.running)} />
          <Counter value={counts.waiting} label={t(LANE_WORD_KEY.waiting)} />
          <Counter value={counts.done} label={t(LANE_WORD_KEY.done)} />
          <Counter value={counts.idle} label={t(LANE_WORD_KEY.idle)} />
          <Counter value={counts.unknown} label={t(LANE_WORD_KEY.unknown)} />
          <Counter value={hcMachines} label={t("fleet.hcMachines")} unconfirmed={t("fleet.unconfirmed")} />
        </div>
        <MachineAvatars machines={state.machines} />
      </header>

      <div className="hv-ins-col">
        <MetricChanges changes={compareCounts(baseline, counts)} period={`Since ${new Date(openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`} />
        <SetupChecklist steps={steps} />
        <NextSteps options={next} onAccept={acceptStep} />
        {!tipsHidden && <ShortcutTips tips={tips} onClose={() => setTipsHidden(true)} />}
      </div>

      <div className="hv-ins-col hv-ins-col--wide">
        {decisions.length > 0 && (
          <section className="hv-ins-section" aria-label="Decisions">
            <SectionHeader as="h3" label={t(LANE_WORD_KEY.waiting)} count={decisions.length} />
            <DecisionPanel rows={decisions} onOpen={actions.openPane} onLater={(key) => setSnoozed((prev) => new Set(prev).add(key))} />
          </section>
        )}
        {/* Machines and notices that need a look. The waiting panes are the Decisions panel above — the same
            fact twice on one page is noise. A row about a pane opens it; the others carry no action. */}
        <WorthALook
          rows={worth.map((row) => (row.paneKey === undefined ? row : {
            ...row,
            onOpen: () => actions.openPane(row.paneKey!),
            openLabel: t("kit.worth.openPane", { name: row.detail ?? row.line }),
          }))}
          title={t("kit.worth.title")}
          emptyMessage={t("kit.worth.empty")}
          emptyText={t("kit.worth.emptyWhy")}
          testId="ins-worth-overview"
        />
        <section className="hv-ins-section" aria-label="Every pane">
          <FleetPanel rows={shownFleet} now={now} onOpen={actions.openPane}
            title={shownFleet.length < fleet.length ? `Panes · first ${shownFleet.length} of ${fleet.length}` : "Panes"} />
          {fleet.length > FLEET_PREVIEW && (
            <button type="button" className="hv-ins-link" aria-expanded={allPanes} onClick={() => setAllPanes((open) => !open)}>
              {allPanes ? `Show the first ${FLEET_PREVIEW}` : `Show all ${fleet.length} panes`}
            </button>
          )}
        </section>
        <TimeSplitPanel slices={toTimeSlices(clock, now)} live={counts.working > 0} onOpen={() => actions.switchView("agents")} />
        <RecapPanel
          events={toRecapEvents(state.terminals, state.metaByKey, state.events, openedAt, clock, where)}
          since={openedAt}
          until={now}
          onOpen={actions.openPane}
        />
        <MonitorSection data={data} actions={actions} />
      </div>
    </div>
  );
}
