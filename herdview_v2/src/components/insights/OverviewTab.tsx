"use client";

/*
 * Insights > Overview (ticket 09). Layout borrowed from the base `agent-fleet` + `change-summary` screens (T3, read, not
 * imported): a row of counters, then what changed, then the next steps. Dropped: demo charts, sample owners.
 * Built from T2: base stat-card (through `Stat`), button, badge; kit toast.
 * D14: client-rendered. The skeleton shows until a host has confirmed a snapshot; a cache is marked stale by the screen.
 */
import type { ReactElement } from "react";
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { compareCounts, recommendations, setupSteps, statusReport } from "@/lib/client/insights-map";
import { useT } from "@/lib/i18n";
import type { InsightsData } from "@/ui/insights/useInsights";
import { LoopStatus } from "./LoopStatus.tsx";
import { Block, Stat } from "./parts.tsx";

type Translate = ReturnType<typeof useT>["t"];
type Counts = InsightsData["counts"];

const MUTED_LINE = "text-sm text-(--aui-muted)";

async function copyStatusReport(data: InsightsData, t: Translate): Promise<void> {
  const { counts, fleet } = data;
  try {
    await navigator.clipboard.writeText(statusReport(counts, fleet, new Date(), counts.machines));
    toast({ tone: "ok", message: t("ins9.overview.copied") });
  } catch {
    toast({ tone: "danger", message: t("ins9.overview.copyFailed") });
  }
}

export function CounterRow({ counts }: { counts: Counts }): ReactElement {
  const { t } = useT();
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <Stat testId={TESTID.insights.statNeeds} label={t("pane.lane.waiting")} value={counts.waiting} />
      <Stat testId={TESTID.insights.statRunning} label={t("pane.lane.running")} value={counts.working} />
      <Stat testId={TESTID.insights.statDone} label={t("pane.lane.done")} value={counts.done} />
      <Stat testId={TESTID.insights.statIdle} label={t("pane.lane.idle")} value={counts.idle} />
      <Stat testId={TESTID.insights.statPanes} label={t("ins9.overview.panes")} value={counts.panes} />
    </div>
  );
}

function ChangedBlock({ changes }: { changes: ReturnType<typeof compareCounts> }): ReactElement {
  const { t } = useT();
  return (
    <Block title={t("ins9.overview.changed")} testId={TESTID.insights.changed}>
      {changes.length === 0 ? (
        <p className={MUTED_LINE}>{t("ins9.overview.noChange")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {changes.map((change) => (
            <li key={change.label} className="flex items-center justify-between text-sm">
              <span>{change.label}</span>
              <Badge>{change.change}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function NextBlock({ next }: { next: ReturnType<typeof recommendations> }): ReactElement {
  const { t } = useT();
  return (
    <Block title={t("ins9.overview.next")} testId={TESTID.insights.next}>
      {next.length === 0 ? (
        <p className={MUTED_LINE}>{t("ins9.overview.nothingNext")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {next.map((item) => (
            <li key={item.id} className="flex flex-col text-sm">
              <span className="font-medium">{item.label}</span>
              <span className="text-xs text-(--aui-muted)">{item.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </Block>
  );
}

function SetupBlock({ steps }: { steps: ReturnType<typeof setupSteps> }): ReactElement {
  const { t } = useT();
  return (
    <Block title={t("ins9.overview.setup")} testId={TESTID.insights.setup}>
      <ul className="flex flex-col gap-1.5">
        {steps.map((step) => (
          <li key={step.id} className="flex items-center justify-between text-sm">
            <span>{step.label}</span>
            <Badge>{step.done ? t("ins9.overview.step.done") : t("ins9.overview.step.todo")}</Badge>
          </li>
        ))}
      </ul>
    </Block>
  );
}

export function OverviewTab({ data, online }: { data: InsightsData; online: boolean }) {
  const { t } = useT();
  const { counts, baseline, state } = data;
  const input = {
    online,
    inventory: state.inventory as Readonly<Record<string, string>>,
    machines: counts.machines,
    panes: counts.panes,
    manifests: 1,
  };
  const next = recommendations({ ...input, waiting: counts.waiting, restoreErrors: 0, manifestErrors: 0 });

  return (
    <div className="flex flex-col gap-8">
      <CounterRow counts={counts} />
      <div className="grid gap-8 md:grid-cols-2">
        <ChangedBlock changes={compareCounts(baseline, counts)} />
        <NextBlock next={next} />
      </div>
      <div className="grid gap-8 md:grid-cols-2">
        <SetupBlock steps={setupSteps(input)} />
        <LoopStatus />
      </div>
      <div>
        <Button variant="secondary" size="sm" onClick={() => void copyStatusReport(data, t)} data-testid={TESTID.insights.copyStatus}>{t("ins9.overview.copyStatus")}</Button>
      </div>
    </div>
  );
}
