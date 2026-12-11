"use client";

/*
 * Insights, D14: the fleet this device last saw confirmed, drawn on a fresh load while no host has confirmed live data.
 * The Overview gets the counters, Activity the pane rows; nothing else is cached (no time split, no events, no
 * recap: those are this page's own watch). The screen's banner says it is cached and how old. Built from T2: base
 * stat-card (through `CounterRow`), badge.
 */
import { Badge } from "@tavrix/components/badge";
import { TESTID } from "../../../scripts/testids.ts";
import type { CachedFleet } from "@/lib/client/insights-cache";
import { useT } from "@/lib/i18n";
import { CounterRow } from "./OverviewTab.tsx";
import { Block } from "./parts.tsx";

export function CachedPanel({ cache, tab }: { cache: CachedFleet; tab: "overview" | "activity" }) {
  const { t } = useT();
  return (
    <div data-testid={TESTID.insights.cached} data-at={cache.at} className="flex flex-col gap-8">
      {tab === "overview" ? <CounterRow counts={cache.counts} /> : (
        <Block title={t("ins9.activity.fleet")} testId={TESTID.insights.fleet}>
          {cache.rows.length === 0 ? (
            <p className="text-sm text-(--aui-muted)">{t("ins9.activity.noPanes")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-(--aui-border) rounded-lg border border-(--aui-border)">
              {cache.rows.map((row, index) => (
                <li key={index} data-testid={TESTID.insights.fleetRow} data-kind="pane" data-health={row.status} data-cached="" className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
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
      )}
    </div>
  );
}
