/*
 * Kit recipes 22–29 (Insights, blueprint §13.6) — the agent components TavrixUI flags `pro`, fed herdview's own rows.
 *
 * Each recipe takes the rows `src/lib/client/insights-map.ts` builds and hands them to one vendor
 * component; screens never see a vendor type. Where the vendor would fake an outcome with no
 * handler (approve, undo, retry), the recipe either wires a real herdview action (open the pane)
 * or leaves the handler out so the vendor shows nothing to press.
 *
 * Lives in kit/insights/ rather than the kit root: these modules carry the vendor CSS and are
 * imported only by the lazy Insights view, so the shell's own chunk never loads them.
 */
import AgentFleet from "@tavrix/components/agent-fleet/index";
import "@tavrix/components/agent-fleet/index.css";
import AgentLedger from "@tavrix/components/agent-ledger/index";
import AgentFindings from "@tavrix/components/agent-findings/index";
import AgentRecap from "@tavrix/components/agent-recap/index";
import "@tavrix/components/agent-recap/index.css";
import AgentTimeSplit from "@tavrix/components/agent-time-split/index";
import "@tavrix/components/agent-time-split/index.css";
import { AgentMonitor as VendorAgentMonitor } from "@tavrix/components/agent-monitor/index";
import "@tavrix/components/agent-monitor/index.css";
import { DecisionInbox } from "@tavrix/components/decision-inbox/index";
import "@tavrix/components/decision-inbox/index.css";
import { ToolCallCard, ToolCallGroup } from "@tavrix/components/tool-call-card/index";
import "@tavrix/components/tool-call-card/index.css";
import type { ComponentType } from "react";
import { useT } from "@/lib/i18n";
import type {
  DecisionRow, FindingRow, FleetRow, LedgerRow, RecapEvent, TimeSlice, ToolCallRow,
} from "@/lib/client/insights-map";

/** The fleet: every pane as one row; selecting one opens it. Resolve is not wired: herdview never answers for you. */
export function FleetPanel({ rows, now, onOpen, title = "Panes" }: { rows: readonly FleetRow[]; now: number; onOpen: (id: string) => void; title?: string }) {
  return (
    <AgentFleet
      title={title}
      agents={rows.map((row) => ({ ...row }))}
      now={now}
      onSelect={(agent: { id: string }) => onOpen(agent.id)}
    />
  );
}

/** Where the watched time went, summed over panes. `live` while any pane is working. */
export function TimeSplitPanel({ slices, live, onOpen }: { slices: readonly TimeSlice[]; live: boolean; onOpen?: () => void }) {
  // D05: a slice is named by its pane lane's word, in the screen's language.
  const { t } = useT();
  return <AgentTimeSplit title="Time across panes" slices={slices.map((slice) => ({ ...slice, label: t(slice.wordKey) }))} live={live} actionLabel="Open Agents" onAction={onOpen}
    icon={undefined} className={undefined} />;
}

/** Backend events as a ledger. No undo: herdview cannot reverse what a backend already did. */
export function EventLedger({ rows, now }: { rows: readonly LedgerRow[]; now: number }) {
  return <AgentLedger title="What the backends did" agent="herdview" entries={rows.map((row) => ({ ...row }))} now={now} />;
}

/** Restore errors, waiting panes and notices as one feed; a row with a pane opens it. */
export function FindingsPanel({ rows, now, onOpen }: { rows: readonly FindingRow[]; now: number; onOpen: (paneKey: string) => void }) {
  return (
    <AgentFindings
      title="Worth a look"
      findings={rows.map((row) => ({ ...row }))}
      rows={8}
      now={now}
      onOpen={(finding: { agentId?: string }) => {
        if (finding.agentId) onOpen(finding.agentId);
      }}
    />
  );
}

/** "While you were away" from the current snapshot and the failure events since `since`. */
export function RecapPanel({ events, since, until, onOpen }: {
  events: readonly RecapEvent[];
  since: number;
  until: number;
  onOpen: (paneKey: string) => void;
}) {
  return (
    <AgentRecap
      title="Since you opened Insights"
      events={events.map((event) => ({ ...event }))}
      since={since}
      until={until}
      limit={4}
      locale={undefined}
      onHover={undefined}
      onUndo={undefined}
      onRedo={undefined}
      className={undefined}
      onAction={(event: { id?: string }) => {
        const key = event.id?.startsWith("pane-") ? event.id.slice("pane-".length) : null;
        if (key) onOpen(key);
      }}
    />
  );
}

/** One decision per waiting pane: "Open pane" opens it, "Later" only hides the card here. */
export function DecisionPanel({ rows, onOpen, onLater }: { rows: readonly DecisionRow[]; onOpen: (paneKey: string) => void; onLater?: (paneKey: string) => void }) {
  return (
    <DecisionInbox
      decisions={rows.map((row) => ({ ...row }))}
      onDecide={(decision, answer) => {
        if (answer === "primary") onOpen(decision.id);
        else onLater?.(decision.id);
      }}
    />
  );
}

/** The props herdview passes; the minified vendor types every prop as required `any`. */
interface VendorMonitorProps {
  agent: { name: string };
  state: string;
  steps: { id: string; label: string; state: string; since?: number; took?: number }[];
  since?: number;
  ask?: { title: string };
  defaultFolded?: boolean;
  onOpenLog?: () => void;
}
const AgentMonitor = VendorAgentMonitor as unknown as ComponentType<VendorMonitorProps>;

export type MonitorState = "idle" | "running" | "waiting" | "done" | "failed";

export interface MonitorStep {
  id: string;
  label: string;
  state: "done" | "running";
  took?: number;
  since?: number;
}

/** One pane, live: its state, what it is on now, and the last events that named it. */
export function PaneMonitor({ name, state, steps, since, ask, onOpen }: {
  name: string;
  state: MonitorState;
  steps: readonly MonitorStep[];
  since?: number;
  ask?: string;
  onOpen: () => void;
}) {
  return (
    <AgentMonitor
      agent={{ name }}
      state={state}
      steps={steps.map((step) => ({ ...step }))}
      since={since}
      ask={ask ? { title: ask } : undefined}
      defaultFolded={false}
      onOpenLog={onOpen}
    />
  );
}

/** Backend events as finished tool calls, grouped; a failure opens by itself. */
export function EventCalls({ rows }: { rows: readonly ToolCallRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ToolCallGroup label={`${rows.length} backend event${rows.length === 1 ? "" : "s"}`} defaultOpen>
      {rows.map((row) => (
        <ToolCallCard key={row.id} name={row.name} summary={row.summary} status={row.status} args={row.args} startedAt={row.startedAt} openOnError />
      ))}
    </ToolCallGroup>
  );
}
