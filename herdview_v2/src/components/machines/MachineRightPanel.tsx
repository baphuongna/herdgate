"use client";

/*
 * Right-hand inspector panel for the selected machine (kit-first ticket 04, sketches/a-m.jpg):
 *   - Machine name + online/offline status pill + open detail link
 *   - Copyable address (never draws any secret/token)
 *   - Health per source with p50 / p95 bars + Check again + layers + full table (preserves HealthSection contract)
 *   - Spaces with pane and waiting counts
 *   - Paired devices + "Pair a device" button
 *   - Rename & Remove (asks twice) for hc fleet machines, or Connect / Disconnect / Forget for paired/saved hosts
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import Link from "next/link";
import { TESTID } from "../../../scripts/testids.ts";
import { MACHINE_LOOK, toast } from "@/components/kit";
import type { SavedHost } from "@/lib/client/cloudHosts";
import type { HostSession } from "@/lib/client/hosts";
import type { MachineNode } from "@/lib/client/explorer-model";
import type { MachineTableRow } from "@/lib/client/machines-table";
import type { HcMachineView } from "@/lib/client/s6-machines-rpc";
import { type MessageKey, useT } from "@/lib/i18n";
import { ComputerIcon, Copy01Icon, Icon, PlusSignIcon } from "@/screens/app-shell";
import { lastSeenLine, STATE_WORD } from "@/ui/explorer/labels";
import { disconnectHost } from "@/ui/explorer/useMachineSources";
import type { ProbeRow } from "@/ui/machines/health-model";
import { useHostHealth } from "@/ui/machines/useHostHealth";
import { HealthLayers, HealthTable } from "./HealthParts.tsx";
import type { MachineDialogRequest } from "./MachineDialog.tsx";
import { rowName } from "./MachineRow.tsx";

const STATE_KEY: Record<"checking" | "current" | "partial" | "noSource" | "stale", MessageKey> = {
  checking: "ux.ops.state.checking",
  current: "ux.ops.state.current",
  partial: "ux.ops.state.partial",
  noSource: "ux.ops.state.noSource",
  stale: "ux.ops.stale",
};
const STATE_TONE: Record<"checking" | "current" | "partial" | "noSource" | "stale", BadgeTone> = {
  checking: "info",
  current: "success",
  partial: "warning",
  noSource: "neutral",
  stale: "warning",
};

function HealthMiniBars({ rows }: { readonly rows: readonly ProbeRow[] }) {
  const { t } = useT();
  const measured = rows.filter((row) => row.p50Ms !== null);
  if (measured.length === 0) return null;
  const maxMs = Math.max(100, ...measured.map((row) => row.p95Ms ?? row.p50Ms ?? 0));
  return (
    <div className="flex flex-col gap-1.5">
      {measured.map((row) => {
        const p50 = row.p50Ms ?? 0;
        const p95 = row.p95Ms ?? p50;
        const p50Pct = Math.min(100, Math.max(4, Math.round((p50 / maxMs) * 100)));
        const p95Pct = Math.min(98, Math.max(p50Pct, Math.round((p95 / maxMs) * 100)));
        const label = [row.backend, row.family].filter(Boolean).join(" · ") || row.source;
        return (
          <div key={row.key} className="flex items-center gap-2 text-(length:--aui-text-12)">
            <span className="min-w-0 flex-1 truncate text-(--aui-ink)">{label}</span>
            <span className="relative h-1.5 w-24 shrink-0 rounded-full bg-(--aui-subtle)" aria-hidden="true">
              <span className="absolute inset-y-0 left-0 rounded-full bg-(--aui-info)" style={{ width: `${p50Pct}%` }} />
              {row.p95Ms !== null && (
                <span className="absolute -top-0.5 h-2.5 w-0.5 bg-(--aui-warning)" style={{ left: `${p95Pct}%` }} />
              )}
            </span>
            <span className="w-20 shrink-0 text-right font-mono text-(length:--aui-text-11) tabular-nums text-(--aui-text)">
              {row.p95Ms !== null ? `${p50} / ${p95} ms` : `${p50} ms`}
            </span>
          </div>
        );
      })}
      <p className="text-(length:--aui-text-11) text-(--aui-text)">{t("machines.panel.barLegend")}</p>
    </div>
  );
}

interface MachineRightPanelProps {
  readonly selectedRow: MachineTableRow | null;
  readonly selectedHost: HostSession;
  readonly selectedHostName: string;
  readonly savedDevices: readonly SavedHost[];
  readonly fleetMatch: HcMachineView | null;
  readonly canWriteFleet: boolean;
  readonly onPair: () => void;
  readonly onConnect: (row: MachineTableRow) => void;
  readonly onRetry: (row: MachineTableRow) => void;
  readonly onForget: (row: MachineTableRow) => void;
  readonly onFleetRequest: (request: MachineDialogRequest) => void;
}

export function MachineRightPanel({
  selectedRow,
  selectedHost,
  selectedHostName,
  savedDevices,
  fleetMatch,
  canWriteFleet,
  onPair,
  onConnect,
  onRetry,
  onForget,
  onFleetRequest,
}: MachineRightPanelProps) {
  const { t } = useT();
  const health = useHostHealth(selectedHost);
  const node: MachineNode | null = selectedRow?.kind === "node" ? selectedRow.node : null;
  const title = selectedRow ? rowName(selectedRow, t) : selectedHostName;
  const address = node?.address ?? (selectedRow?.kind === "gate" ? selectedRow.host.detail : null);
  const look = node ? MACHINE_LOOK[node.state] : { tone: "neutral" as const, live: false };
  const probeRows = health.rows.filter((row): row is ProbeRow => row.kind === "probe");

  const copyAddress = (): void => {
    if (!address) return;
    navigator.clipboard?.writeText(address).then(
      () => toast({ tone: "ok", message: t("machines.panel.addressCopied") }),
      () => toast({ tone: "danger", message: t("herdr.machines.copyFailed") }),
    );
  };

  return (
    <aside
      data-testid={TESTID.machines.panel}
      aria-label={t("machines.panel.aria", { name: title })}
      className="flex w-full shrink-0 flex-col gap-4 border-t border-(--aui-border) bg-(--aui-side) p-4 lg:w-[360px] lg:border-t-0 lg:border-l lg:overflow-y-auto"
    >
      {/* Machine header */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={16} /></span>
        <h2 className="min-w-0 flex-1 truncate text-(length:--aui-text-15) font-semibold text-(--aui-ink)">
          {node ? (
            <Link href={`/machines/${encodeURIComponent(node.id)}`} className="underline-offset-2 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        <Badge tone={look.tone} live={look.live} dot>
          {node ? t(STATE_WORD[node.state]) : t("machines.gate.notPaired")}
        </Badge>
      </div>

      {/* Address + copy */}
      {address ? (
        <div className="flex items-center gap-2 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 py-1.5">
          <span className="min-w-0 flex-1 truncate font-mono text-(length:--aui-text-12) text-(--aui-text)">
            {address}
          </span>
          <button
            type="button"
            data-testid={TESTID.machines.panelCopy}
            aria-label={t("machines.panel.copyAddress")}
            title={t("machines.panel.copyAddress")}
            onClick={copyAddress}
            className="grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) text-(--aui-text) transition-colors hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
          >
            <Icon icon={Copy01Icon} size={14} />
          </button>
        </div>
      ) : null}

      {node?.lastKnown ? (
        <p data-testid={TESTID.machines.cachedNote} className="text-(length:--aui-text-12) text-(--aui-text)">
          {t("machines.cached")} · {lastSeenLine(node, t)}
        </p>
      ) : null}

      {/* Health per source (preserves HealthSection contract & testids) */}
      <section
        data-testid={TESTID.machines.health}
        data-state={health.state}
        data-host={health.target}
        aria-busy={health.reading || undefined}
        aria-label={t("ux.ops.health", { host: selectedHostName })}
        className="flex flex-col gap-2.5 border-t border-(--aui-border) pt-3"
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
              {t("machines.panel.healthTitle")}
            </h3>
            <Badge tone={STATE_TONE[health.state]} live={health.reading} data-testid={TESTID.machines.healthState}>
              {t(STATE_KEY[health.state])}
            </Badge>
          </div>
          <Button
            size="sm"
            variant="ghost"
            data-testid={TESTID.machines.healthCheck}
            disabled={health.reading}
            aria-label={`${t("ux.ops.checkAgain")}: ${selectedHostName}`}
            onClick={() => void health.check()}
          >
            {t("ux.ops.checkAgain")}
          </Button>
        </header>
        <HealthMiniBars rows={probeRows} />
        <HealthLayers layers={health.layers} />
        {health.readError ? (
          <p role="alert" data-testid={TESTID.machines.healthError} className="text-(length:--aui-text-12) text-(--aui-danger)">
            {t("ux.ops.readFailed", { error: health.readError })}
          </p>
        ) : null}
        <HealthTable rows={health.rows} hostName={selectedHostName} />
      </section>

      {/* Spaces with pane & waiting counts */}
      <section className="flex flex-col gap-1.5 border-t border-(--aui-border) pt-3" aria-label={t("explorer4.detail.spaces")}>
        <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
          {t("explorer4.detail.spaces")}
        </h3>
        {node && node.spaces.length > 0 ? (
          <ul data-testid={TESTID.machines.panelSpaces} className="flex flex-col gap-1 text-(length:--aui-text-13)">
            {node.spaces.map((space) => (
              <li key={space.id} className="flex items-center justify-between gap-2 py-0.5">
                <span className="min-w-0 truncate text-(--aui-ink)">{space.label}</span>
                <span className="shrink-0 text-(length:--aui-text-12) tabular-nums text-(--aui-text)">
                  {t("machines.panel.spaceCounts", { panes: space.panes.length })}
                  {space.waiting > 0 ? ` · ${t("machines.panel.waitingShort", { n: space.waiting })}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-(length:--aui-text-12) text-(--aui-text)">
            {node ? t("machines.panel.panesOnly", { n: node.summary.panes }) : "—"}
          </p>
        )}
      </section>

      {/* Paired devices + Pair a device */}
      <section className="flex flex-col gap-2 border-t border-(--aui-border) pt-3" aria-label={t("machines.panel.pairedDevices")}>
        <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
          {t("machines.panel.pairedDevices")}
        </h3>
        {savedDevices.length === 0 ? (
          <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("explorer4.detail.devicesNone")}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-(length:--aui-text-13)">
            {savedDevices.map((device) => (
              <li key={`${device.gate}:${device.deviceId}`} className="flex items-center justify-between gap-2 py-0.5">
                <span className="min-w-0 truncate text-(--aui-ink)">{device.deviceName || device.roomName || device.deviceId}</span>
                <span className="shrink-0 text-(length:--aui-text-11) text-(--aui-text)">{device.scope}</span>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon icon={PlusSignIcon} size={14} />}
            data-testid={TESTID.machines.pair}
            onClick={onPair}
          >
            {t("machines.pairHost")}
          </Button>
        </div>
      </section>

      {/* Actions footer: Rename / Remove (asks twice) for hc fleet machine, or Connect / Disconnect / Forget for host */}
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-(--aui-border) pt-3">
        {fleetMatch ? (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canWriteFleet}
              onClick={() => onFleetRequest({ mode: "rename", machine: fleetMatch })}
            >
              {t("machines.rename")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!canWriteFleet}
              onClick={() => onFleetRequest({ mode: "remove", machine: fleetMatch })}
              className="text-(--aui-danger)"
            >
              {t("machines.remove")}
            </Button>
          </>
        ) : selectedRow && node ? (
          <>
            {node.state === "offline" && node.hostId ? (
              <Button size="sm" variant="secondary" onClick={() => onRetry(selectedRow)}>
                {t("machines.checkAgain")}
              </Button>
            ) : null}
            {node.state === "online" && node.hostId && selectedHost.identity ? (
              <Button size="sm" variant="secondary" onClick={() => disconnectHost(selectedHost)}>
                {t("explorer4.disconnect")}
              </Button>
            ) : null}
            {node.saved && !node.hostId ? (
              <Button size="sm" variant="secondary" onClick={() => onConnect(selectedRow)}>
                {t("explorer4.connect")}
              </Button>
            ) : null}
            {node.saved ? (
              <Button size="sm" variant="ghost" onClick={() => onForget(selectedRow)} className="text-(--aui-danger)">
                {t("explorer4.detail.forget")}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </aside>
  );
}
