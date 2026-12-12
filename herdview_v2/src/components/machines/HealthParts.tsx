"use client";

/*
 * The layer list and compact non-overflowing detail table inside the right panel's Health disclosure.
 * Uses a 2-column fixed-width table (`Source` / `Measurement`) with NO horizontal overflow container
 * so there is never a cramped 4-column wrap or a horizontal scrollbar bar.
 */
import { TESTID } from "../../../scripts/testids.ts";
import { gateHostOf } from "@/lib/client/cloudHosts";
import { useT } from "@/lib/i18n";
import type { HealthRow, LayerObservation } from "@/ui/machines/health-model";
import { healthCells, healthLine, timeOf } from "./healthCells";

const ROW_LINE = "border-t border-(--aui-border)";

function LayerItem({ layer }: { layer: LayerObservation }) {
  const { t, lang } = useT();
  const name = layer.source === "gate" ? `${t("ux.ops.layer.gate")} ${gateHostOf(layer.id)}` : layer.source === "adapter" ? t("ux.ops.layer.adapter") : layer.id;
  return (
    <div data-layer={layer.source} data-state={layer.state} className="flex flex-wrap gap-x-2 text-(length:--aui-text-12)">
      <dt className="font-medium text-(--aui-ink)">{name}</dt>
      <dd className="min-w-0 break-words text-(--aui-text)">
        {t(layer.state === "current" ? "ux.ops.state.current" : layer.state === "error" ? "ux.ops.layer.error" : "ux.ops.layer.unknown")}
        {layer.detail ? ` — ${layer.detail}` : ""}
        {layer.at ? ` · ${t("ux.ops.confirmedAt", { time: timeOf(layer.at, lang) })}` : ""}
      </dd>
    </div>
  );
}

export function HealthLayers({ layers }: { layers: readonly LayerObservation[] }) {
  return (
    <dl data-testid={TESTID.machines.healthLayers} className="flex flex-col gap-1">
      {layers.map((layer) => <LayerItem key={`${layer.source}:${layer.id}`} layer={layer} />)}
    </dl>
  );
}

function HealthDetailRow({ row }: { row: HealthRow }) {
  const { t, lang } = useT();
  const values = healthCells(t, lang, row);
  if (!values) {
    return (
      <tr data-kind={row.kind} className={ROW_LINE}>
        <td colSpan={2} className="px-2.5 py-1.5 text-(length:--aui-text-11) text-(--aui-text)">
          {healthLine(t, row)}
        </td>
      </tr>
    );
  }
  const [source, subject, state, failures] = values;
  const detailParts = [state, failures && failures !== "—" ? failures : null].filter(Boolean);
  return (
    <tr data-kind={row.kind} data-state={row.kind === "probe" || row.kind === "queue" ? row.state : undefined} className={ROW_LINE}>
      <td className="px-2.5 py-1.5 align-top">
        <div className="font-medium text-(--aui-ink) break-words">{subject}</div>
        <div className="text-(length:--aui-text-11) text-(--aui-text) break-words">{source}</div>
      </td>
      <td className="px-2.5 py-1.5 align-top text-right text-(length:--aui-text-11) text-(--aui-text) break-words">
        {detailParts.join(" · ")}
      </td>
    </tr>
  );
}

export function HealthTable({ rows, hostName }: { rows: readonly HealthRow[]; hostName: string }) {
  const { t } = useT();
  return (
    <div className="overflow-hidden rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface)">
      <table data-testid={TESTID.machines.healthRows} className="w-full table-fixed text-left text-(length:--aui-text-12)">
        <caption className="sr-only">{t("ux.ops.health", { host: hostName })}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-1/2 px-2.5 py-1.5 text-(length:--aui-text-11) font-medium text-(--aui-text)">
              {t("machines.panel.healthMetric")}
            </th>
            <th scope="col" className="w-1/2 px-2.5 py-1.5 text-right text-(length:--aui-text-11) font-medium text-(--aui-text)">
              {t("machines.panel.healthDetail")}
            </th>
          </tr>
        </thead>
        <tbody>{rows.map((row) => <HealthDetailRow key={row.key} row={row} />)}</tbody>
      </table>
    </div>
  );
}
