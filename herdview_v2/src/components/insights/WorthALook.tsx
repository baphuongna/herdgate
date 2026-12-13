"use client";

/*
 * "Worth a look" for the Activity page (ticket 19; v1 `kit/WorthALook.tsx` + `insights-worth.ts`):
 * what costs the most attention first — a pane Herdr could not restore, a pane waiting for an answer,
 * a machine the fleet's own read does not call online, a backend notice. Rows with a pane open it.
 * Base: badge, button.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { useRouter } from "next/navigation";
import { TESTID } from "../../../scripts/testids.ts";
import { paneLink } from "@/lib/client/back-layers";
import { hosts } from "@/lib/client/hosts";
import { splitMergedKey } from "@/lib/client/insights-merge";
import { worthRows, type WorthEntry, type WorthKind } from "@/lib/client/insights-worth";
import { useT } from "@/lib/i18n";
import type { InsightsData } from "@/ui/insights/useInsights";

const TONE: Record<WorthKind, "danger" | "warning" | "neutral" | "success"> = {
  critical: "danger", warning: "warning", note: "neutral", good: "success", unknown: "neutral",
};

export function WorthALook({ data, showWhenEmpty = false }: { data: InsightsData; showWhenEmpty?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const rows = worthRows({
    terminals: data.state.terminals,
    metaByKey: data.state.metaByKey,
    restoreErrors: data.state.restoreErrors,
    notices: data.state.notices,
    machines: data.state.machines,
    machinesKnown: data.state.inventory.hc === "current",
    where: data.where,
    now: data.now,
    tr: (key) => t(key),
  });

  if (rows.length === 0) {
    if (!showWhenEmpty) return null;
    return (
      <section className="flex flex-col gap-2" aria-label={t("activity.worthTitle")} data-testid={TESTID.insights.worth}>
        <h2 className="m-0 text-sm font-semibold text-(--aui-ink)">{t("activity.worthTitle")}</h2>
        <p className="m-0 text-xs text-(--aui-muted)">{t("activity.worthEmpty")}</p>
      </section>
    );
  }

  const openRow = (row: WorthEntry): void => {
    if (!row.paneKey) return;
    const host = data.hostOf(row.paneKey);
    if (!host) return;
    const rawKey = splitMergedKey(row.paneKey)?.key ?? row.paneKey;
    if (hosts.active.id !== host.id) hosts.setActive(host.id);
    host.select(rawKey);
    router.push(`/w${paneLink({ host: host.id, key: rawKey })}`);
  };

  return (
    <section className="flex flex-col gap-2" aria-label={t("activity.worthTitle")} data-testid={TESTID.insights.worth}>
      <h2 className="m-0 text-sm font-semibold text-(--aui-ink)">{t("activity.worthTitle")}</h2>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-2 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 py-1.5 text-xs">
            <Badge tone={TONE[row.kind]} dot>{row.badge ?? row.kind}</Badge>
            <span className="min-w-0 flex-1 text-(--aui-ink)">{row.line}</span>
            {row.detail && <span className="text-(--aui-muted)">{row.detail}</span>}
            {row.paneKey && (
              <Button size="sm" variant="ghost" onClick={() => openRow(row)}>{t("kit.agents.openPane")}</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
