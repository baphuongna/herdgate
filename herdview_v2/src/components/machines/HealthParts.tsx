"use client";

/* The layer list and the sample table of the host-health section. */
import { TESTID } from "../../../scripts/testids.ts";
import { gateHostOf } from "@/lib/client/cloudHosts";
import { useT } from "@/lib/i18n";
import type { HealthRow, LayerObservation } from "@/ui/machines/health-model";
import { COLS, healthCells, healthLine, timeOf } from "./healthCells";

const ROW_LINE = "border-t border-[var(--aui-border)]";

function LayerItem({ layer }: { layer: LayerObservation }) {
  const { t, lang } = useT();
  const name = layer.source === "gate" ? `${t("ux.ops.layer.gate")} ${gateHostOf(layer.id)}` : layer.source === "adapter" ? t("ux.ops.layer.adapter") : layer.id;
  return (
    <div data-layer={layer.source} data-state={layer.state} className="flex flex-wrap gap-x-2">
      <dt className="font-medium">{name}</dt>
      <dd>
        {t(layer.state === "current" ? "ux.ops.state.current" : layer.state === "error" ? "ux.ops.layer.error" : "ux.ops.layer.unknown")}
        {layer.detail ? ` — ${layer.detail}` : ""}
        {layer.at ? ` · ${t("ux.ops.confirmedAt", { time: timeOf(layer.at, lang) })}` : ""}
      </dd>
    </div>
  );
}

export function HealthLayers({ layers }: { layers: readonly LayerObservation[] }) {
  return (
    <dl data-testid={TESTID.machines.healthLayers} className="flex flex-col gap-1 text-sm">
      {layers.map((layer) => <LayerItem key={`${layer.source}:${layer.id}`} layer={layer} />)}
    </dl>
  );
}

function HealthTableRow({ row }: { row: HealthRow }) {
  const { t, lang } = useT();
  const values = healthCells(t, lang, row);
  if (!values) {
    return (
      <tr data-kind={row.kind} className={ROW_LINE}>
        <td colSpan={COLS.length} className="px-2 py-1 opacity-80">{healthLine(t, row)}</td>
      </tr>
    );
  }
  return (
    <tr data-kind={row.kind} data-state={row.kind === "probe" || row.kind === "queue" ? row.state : undefined} className={ROW_LINE}>
      {values.map((value, index) => <td key={COLS[index]} className="px-2 py-1">{value}</td>)}
    </tr>
  );
}

export function HealthTable({ rows, hostName }: { rows: readonly HealthRow[]; hostName: string }) {
  const { t } = useT();
  return (
    <div className="max-w-full overflow-x-auto rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface)">
      <table data-testid={TESTID.machines.healthRows} className="w-full text-left text-(length:--aui-text-12)">
        <caption className="sr-only">{t("ux.ops.health", { host: hostName })}</caption>
        <thead>
          <tr>
            {COLS.map((col) => (
              <th key={col} scope="col" className="whitespace-nowrap px-2 py-1.5 font-medium text-(--aui-text)">
                {t(col)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{rows.map((row) => <HealthTableRow key={row.key} row={row} />)}</tbody>
      </table>
    </div>
  );
}
