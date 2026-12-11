"use client";

/*
 * Insights > Activity (ticket 09). Layout borrowed from the base `agent-time-split` + `agent-ledger` screens (T3, read, not
 * imported): a proportion bar, then the fleet rows, then the ledger. Dropped: sample rows, undo buttons (nothing is reversible).
 * Built from T2: badge, empty-state; a plain proportion bar (no chart library).
 * Reads every confirmed host's panes: with several hosts a row names its host.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import { toLedgerRows, toRecapEvents, toTimeSlices } from "@/lib/client/insights-map";
import { useT } from "@/lib/i18n";
import type { InsightsData } from "@/ui/insights/useInsights";
import { Block, stamp } from "./parts.tsx";

const minutesOf = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;
const SLICE_TONE: Record<string, string> = { work: "bg-(--aui-ink)", wait: "bg-(--aui-danger)", done: "bg-(--aui-border-strong)", idle: "bg-(--aui-border)" };

export function ActivityTab({ data }: { data: InsightsData }) {
  const { t } = useT();
  const { clock, now, fleet, state, openedAt, where } = data;
  const slices = toTimeSlices(clock, now);
  const total = slices.reduce((sum, slice) => sum + slice.ms, 0);
  const ledger = toLedgerRows(state.events, 12);
  const recap = toRecapEvents(state.terminals, state.metaByKey, state.events, openedAt, clock, where);

  return (
    <div className="flex flex-col gap-8">
      <Block title={t("ins9.activity.timeSplit")} note={t("ins9.activity.timeNote")} testId={TESTID.insights.timeSplit}>
        <div role="img" aria-label={slices.map((slice) => `${t(slice.wordKey)} ${minutesOf(slice.ms)}`).join(", ")} className="flex h-3 w-full overflow-hidden rounded-full bg-(--aui-subtle)">
          {total > 0 ? slices.filter((slice) => slice.ms > 0).map((slice) => (
            <span key={slice.id} className={SLICE_TONE[slice.id] ?? "bg-(--aui-border)"} style={{ width: `${(slice.ms / total) * 100}%` }} />
          )) : null}
        </div>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {slices.map((slice) => (
            <li key={slice.id} className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2 rounded-full ${SLICE_TONE[slice.id] ?? "bg-(--aui-border)"}`} />
              <span>{t(slice.wordKey)}</span>
              <span className="tabular-nums text-(--aui-muted)">{minutesOf(slice.ms)}</span>
            </li>
          ))}
        </ul>
      </Block>

      <Block title={t("ins9.activity.fleet")} testId={TESTID.insights.fleet}>
        {fleet.length === 0 ? (
          <p className="text-sm text-(--aui-muted)">{t("ins9.activity.noPanes")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-(--aui-border) rounded-lg border border-(--aui-border)">
            {fleet.map((row) => (
              <li key={row.id} data-testid={TESTID.insights.fleetRow} data-key={row.id} data-kind="pane" data-health={row.status} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{row.name}</span>
                  {row.model ? <span className="truncate text-xs text-(--aui-muted)">{row.model}</span> : null}
                </span>
                <Badge>{row.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Block>

      <div className="grid gap-8 md:grid-cols-2">
        <Block title={t("ins9.activity.recap")} testId={TESTID.insights.recap}>
          {recap.length === 0 ? (
            <p className="text-sm text-(--aui-muted)">{t("ins9.activity.noRecap")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {recap.map((event) => <li key={event.id} className="flex justify-between gap-3"><span className="truncate">{event.title}</span><span className="tabular-nums text-(--aui-muted)">{stamp(event.at)}</span></li>)}
            </ul>
          )}
        </Block>
        <Block title={t("ins9.activity.events")} testId={TESTID.insights.events}>
          {ledger.length === 0 ? (
            <p className="text-sm text-(--aui-muted)">{t("ins9.activity.noEvents")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {ledger.map((row) => <li key={row.id} className="flex justify-between gap-3"><span className="truncate">{row.action}{row.detail ? ` · ${row.detail}` : ""}</span><span className="tabular-nums text-(--aui-muted)">{stamp(row.at)}</span></li>)}
            </ul>
          )}
        </Block>
      </div>
    </div>
  );
}
