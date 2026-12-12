"use client";

/*
 * Right-hand inspector panel for the selected machine (kit-first ticket 04, sketches/a-m.jpg):
 *   - Machine name + online/offline status pill + open detail link (for host nodes)
 *   - Copyable address (never draws any secret/token)
 *   - Health per source: ONE crisp line per source (bar p50 + tick p95 + "12 / 31 ms", or short
 *     "not enough samples"), Check again button, and full detail (layers, samples, failures, queue,
 *     quota) cleanly tucked behind a disclosure button (collapsed by default, zero horizontal scroll)
 *   - Spaces with proper pluralized pane and waiting counts (or target/command facts for hc/SSH rows)
 *   - Paired devices + inline search + Connect/Forget + "Pair a device" button
 *   - Footer actions: Rename & Remove (asks twice) for hc machines, Copy command for SSH, or host actions
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, MACHINE_LOOK, toast } from "@/components/kit";
import type { SavedHost } from "@/lib/client/cloudHosts";
import type { MachineNode } from "@/lib/client/explorer-model";
import type { HostSession } from "@/lib/client/hosts";
import { herdrMachineState, pairingsOf, pairingConnected, type SavedPairing } from "@/lib/client/machine-directories";
import { hostKey } from "@/lib/client/machines";
import type { MachineTableRow } from "@/lib/client/machines-table";
import { identityFacts, machineStateWord, sinceLine, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { type MessageKey, useT } from "@/lib/i18n";
import { ArrowDown01Icon, ArrowRight01Icon, ComputerIcon, Copy01Icon, Icon, PlusSignIcon } from "@/screens/app-shell";
import { lastSeenLine, STATE_WORD } from "@/ui/explorer/labels";
import { connectSaved, disconnectHost, forgetSaved, type LiveSource } from "@/ui/explorer/useMachineSources";
import type { ProbeRow } from "@/ui/machines/health-model";
import { useHostHealth } from "@/ui/machines/useHostHealth";
import { HealthLayers, HealthTable } from "./HealthParts.tsx";
import type { MachineDialogRequest } from "./MachineDialog.tsx";
import { copyHerdrCommand, formatPaneCount, rowName } from "./MachineRow.tsx";
import { herdrMachineCommand } from "./useHerdrMachines.ts";
import type { UnifiedMachineItem } from "./useMachinesScreen.ts";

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

const asPairing = (host: SavedHost): SavedPairing => ({
  id: host.deviceId,
  name: host.deviceName,
  roomName: host.roomName ?? "",
  roomId: host.roomId,
  scope: host.scope,
});

function probeShortLabel(row: ProbeRow): string {
  if (row.probeKind === "device.rpc") return "adapter";
  if (row.probeKind === "gate.hello") return "gate";
  return [row.backend, row.family].filter(Boolean).join(" · ") || row.source;
}

/** Sketch-A one-line-per-source health rows: p50 bar + p95 tick + "12 / 31 ms", or short "not enough samples". */
function HealthSummaryLines({ rows }: { readonly rows: readonly ProbeRow[] }) {
  const { t } = useT();
  if (rows.length === 0) {
    return <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("machines.panel.noMeasurements")}</p>;
  }
  const measured = rows.filter((row) => row.p50Ms !== null);
  const maxMs = Math.max(100, ...measured.map((row) => row.p95Ms ?? row.p50Ms ?? 0));

  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((row) => {
        const label = probeShortLabel(row);
        if (row.p50Ms === null) {
          return (
            <div key={row.key} className="flex items-center justify-between gap-2 py-0.5 text-(length:--aui-text-12)">
              <span className="min-w-0 truncate text-(--aui-ink)">{label}</span>
              <span className="shrink-0 text-(length:--aui-text-11) text-(--aui-text)">
                {t("machines.panel.fewSamples")}
              </span>
            </div>
          );
        }
        const p50 = row.p50Ms;
        const p95 = row.p95Ms ?? p50;
        const p50Pct = Math.min(100, Math.max(5, Math.round((p50 / maxMs) * 100)));
        const p95Pct = Math.min(98, Math.max(p50Pct, Math.round((p95 / maxMs) * 100)));
        return (
          <div key={row.key} className="flex items-center gap-2 py-0.5 text-(length:--aui-text-12)">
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
      {measured.length > 0 ? (
        <p className="text-(length:--aui-text-11) text-(--aui-text)">{t("machines.panel.barLegend")}</p>
      ) : null}
    </div>
  );
}

/** Remembered pairings inside the right panel's Paired Devices section (folds PairingsSection cleanly). */
function PairedDevicesBlock({
  savedDevices,
  liveHosts,
  onPair,
}: {
  readonly savedDevices: readonly SavedHost[];
  readonly liveHosts: readonly LiveSource[];
  readonly onPair: () => void;
}) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [forgetting, setForgetting] = useState<SavedHost | null>(null);

  const liveDevices = useMemo(
    () => new Set(liveHosts.filter((item) => item.state.status === "online" && item.host.identity).map((item) => item.host.identity!.deviceId)),
    [liveHosts],
  );
  const isConnected = (host: SavedHost): boolean =>
    pairingConnected(asPairing(host), liveDevices.has(host.deviceId) ? { deviceId: host.deviceId, gate: host.gate } : null);

  const shown = useMemo(
    () =>
      savedDevices.filter(
        (host) =>
          pairingsOf({
            pairings: [asPairing(host)],
            filter: "all",
            query,
            live: liveDevices.has(host.deviceId) ? { deviceId: host.deviceId, gate: host.gate } : null,
            gateHost: host.gateHost,
          }).length > 0,
      ),
    [savedDevices, query, liveDevices],
  );

  const connectOne = (host: SavedHost): void => {
    if (connectSaved(host) === "gone") toast({ tone: "danger", message: t("machines.deviceGone") });
  };

  return (
    <section
      data-testid={TESTID.machines.pairings}
      className="flex flex-col gap-2 border-t border-(--aui-border) pt-3"
      aria-label={t("machines.panel.pairedDevices")}
    >
      <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
        {t("machines.panel.pairedDevices")}
      </h3>

      {savedDevices.length > 0 ? (
        <>
          <TextField
            data-testid={TESTID.machines.pairingsSearch}
            type="search"
            size="sm"
            aria-label={t("machines.pairs.search")}
            placeholder={t("machines.pairs.search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            clearable
            onClear={() => setQuery("")}
          />
          {shown.length === 0 ? (
            <p data-testid={TESTID.machines.pairingsEmpty} className="text-(length:--aui-text-12) text-(--aui-text)">
              {t("machines.pairs.noMatch")}
            </p>
          ) : (
            <ul data-testid={TESTID.machines.pairingsList} className="flex flex-col gap-1.5 text-(length:--aui-text-12)">
              {shown.map((host) => {
                const live = isConnected(host);
                return (
                  <li
                    key={hostKey(host)}
                    data-testid={TESTID.machines.pairingRow}
                    data-device={host.deviceId}
                    data-connected={live ? "" : undefined}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-(--aui-ink)">
                        {host.roomName || t("machines.pairs.hostUnknown")}
                      </div>
                      <div className="truncate text-(length:--aui-text-11) text-(--aui-text)">
                        {[host.deviceName, host.scope, host.gateHost].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {live ? (
                        <Badge tone="success" dot>{t("machines.pairs.connected")}</Badge>
                      ) : (
                        <Button size="sm" variant="secondary" data-testid={TESTID.machines.pairingConnect} onClick={() => connectOne(host)}>
                          {t("machines.pairs.connect")}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" data-testid={TESTID.machines.pairingForget} onClick={() => setForgetting(host)}>
                        {t("machines.pairs.forget")}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <p className="text-(length:--aui-text-12) text-(--aui-text)">{t("explorer4.detail.devicesNone")}</p>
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

      <ConfirmGate
        open={forgetting !== null}
        onOpenChange={(open) => { if (!open) setForgetting(null); }}
        title={t("machines.forget.confirmTitle")}
        description={t("explorer4.detail.forgetBody")}
        confirmLabel={t("machines.forget.confirm")}
        danger
        onConfirm={() => {
          if (!forgetting) return;
          forgetSaved(forgetting, hostKey(forgetting));
          setForgetting(null);
        }}
      />
    </section>
  );
}

interface MachineRightPanelProps {
  readonly selectedItem: UnifiedMachineItem | null;
  readonly selectedHost: HostSession;
  readonly selectedHostName: string;
  readonly savedDevices: readonly SavedHost[];
  readonly liveHosts: readonly LiveSource[];
  readonly canWriteFleet: boolean;
  readonly onPair: () => void;
  readonly onConnect: (row: MachineTableRow) => void;
  readonly onRetry: (row: MachineTableRow) => void;
  readonly onForget: (row: MachineTableRow) => void;
  readonly onConnectHc: (machine: HcMachineView) => void;
  readonly onFleetRequest: (request: MachineDialogRequest) => void;
}

export function MachineRightPanel({
  selectedItem,
  selectedHost,
  selectedHostName,
  savedDevices,
  liveHosts,
  canWriteFleet,
  onPair,
  onConnect,
  onRetry,
  onForget,
  onConnectHc,
  onFleetRequest,
}: MachineRightPanelProps) {
  const { t } = useT();
  const health = useHostHealth(selectedHost);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const selectedHostRow = selectedItem?.kind === "host" ? selectedItem.row : null;
  const node: MachineNode | null = selectedHostRow?.kind === "node" ? selectedHostRow.node : null;
  const hcMachine = selectedItem?.kind === "hc" ? selectedItem.machine : null;
  const sshMachine = selectedItem?.kind === "ssh" ? selectedItem.machine : null;

  const title = hcMachine
    ? hcMachine.name
    : sshMachine
      ? sshMachine.label
      : selectedHostRow
        ? rowName(selectedHostRow, t)
        : selectedHostName;

  const address = hcMachine
    ? hcMachine.target
    : sshMachine
      ? sshMachine.target
      : node?.address ?? (selectedHostRow?.kind === "gate" ? selectedHostRow.host.detail : null);

  const badgeInfo = (() => {
    if (hcMachine) {
      const tone: BadgeTone = hcMachine.state === "connected" ? "success" : hcMachine.state === "connecting" ? "info" : hcMachine.state === "unreachable" ? "danger" : "warning";
      return { tone, live: hcMachine.state === "connecting", label: machineStateWord(hcMachine.state) };
    }
    if (sshMachine) {
      const s = herdrMachineState(sshMachine);
      const tone: BadgeTone = s === "reachable" ? "success" : s === "unreachable" ? "danger" : s === "failed" ? "warning" : "neutral";
      return { tone, live: false, label: t(`herdr.machines.state.${s}` as MessageKey) };
    }
    const look = node ? MACHINE_LOOK[node.state] : { tone: "neutral" as const, live: false };
    return { tone: look.tone, live: look.live, label: node ? t(STATE_WORD[node.state]) : t("machines.gate.notPaired") };
  })();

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
      className="flex w-full min-w-0 shrink-0 flex-col gap-4 border-t border-(--aui-border) bg-(--aui-side) p-4 lg:w-[360px] lg:border-t-0 lg:border-l lg:overflow-y-auto"
    >
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={16} /></span>
        <h2 className="min-w-0 flex-1 truncate text-(length:--aui-text-15) font-semibold text-(--aui-ink)">
          {node ? (
            <Link href={`/machines/${encodeURIComponent(node.id)}`} prefetch={false} className="underline-offset-2 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </h2>
        <Badge tone={badgeInfo.tone} live={badgeInfo.live} dot>{badgeInfo.label}</Badge>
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

      {hcMachine ? (
        <div className="flex flex-col gap-1 text-(length:--aui-text-12) text-(--aui-text)">
          {identityFacts(hcMachine).length > 0 ? <p>{identityFacts(hcMachine).join(" · ")}</p> : null}
          {hcMachine.why ? <p role="status">{hcMachine.why}</p> : null}
          {sinceLine(hcMachine.sinceMs) ? <p>{sinceLine(hcMachine.sinceMs)}</p> : null}
        </div>
      ) : null}

      {sshMachine ? (
        <div className="flex flex-col gap-1.5 text-(length:--aui-text-12) text-(--aui-text)">
          <p>{t("machines.panel.sshNote")}</p>
          <code className="rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-surface) px-2.5 py-1.5 font-mono text-(length:--aui-text-12) text-(--aui-ink)">
            {herdrMachineCommand(sshMachine)}
          </code>
          {sshMachine.error ? <p role="status">{sshMachine.error}</p> : null}
        </div>
      ) : null}

      {/* Health per source: compact one-line bars + collapsed Details disclosure */}
      <section
        data-testid={TESTID.machines.health}
        data-state={health.state}
        data-host={health.target}
        aria-busy={health.reading || undefined}
        aria-label={t("ux.ops.health", { host: selectedHostName })}
        className="flex flex-col gap-2 border-t border-(--aui-border) pt-3"
      >
        <header className="flex items-center justify-between gap-2">
          <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
            {t("machines.panel.healthTitle")}
          </h3>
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

        <HealthSummaryLines rows={probeRows} />

        {health.readError ? (
          <p role="alert" data-testid={TESTID.machines.healthError} className="text-(length:--aui-text-12) text-(--aui-danger)">
            {t("ux.ops.readFailed", { error: health.readError })}
          </p>
        ) : null}

        <div>
          <button
            type="button"
            data-testid={TESTID.machines.healthDetailsToggle}
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
            className="inline-flex items-center gap-1 rounded-(--aui-radius-sm) py-0.5 text-(length:--aui-text-12) text-(--aui-text) transition-colors hover:text-(--aui-ink)"
          >
            <Icon icon={detailsOpen ? ArrowDown01Icon : ArrowRight01Icon} size={13} />
            <span>{t(detailsOpen ? "machines.panel.detailsHide" : "machines.panel.detailsShow")}</span>
          </button>
        </div>

        {detailsOpen ? (
          <div className="flex flex-col gap-2.5 pt-1">
            <div className="flex items-center gap-2">
              <Badge tone={STATE_TONE[health.state]} live={health.reading} data-testid={TESTID.machines.healthState}>
                {t(STATE_KEY[health.state])}
              </Badge>
            </div>
            <HealthLayers layers={health.layers} />
            <HealthTable rows={health.rows} hostName={selectedHostName} />
          </div>
        ) : null}
      </section>

      {/* Spaces with pluralized pane & waiting counts */}
      {node ? (
        <section className="flex flex-col gap-1.5 border-t border-(--aui-border) pt-3" aria-label={t("explorer4.detail.spaces")}>
          <h3 className="text-(length:--aui-text-11) font-semibold tracking-[0.04em] text-(--aui-text) uppercase">
            {t("explorer4.detail.spaces")}
          </h3>
          {node.spaces.length > 0 ? (
            <ul data-testid={TESTID.machines.panelSpaces} className="flex flex-col gap-1 text-(length:--aui-text-13)">
              {node.spaces.map((space) => (
                <li key={space.id} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="min-w-0 truncate text-(--aui-ink)">{space.label}</span>
                  <span className="shrink-0 text-(length:--aui-text-12) tabular-nums text-(--aui-text)">
                    {formatPaneCount(space.panes.length, t)}
                    {space.waiting > 0 ? ` · ${t("machines.panel.waitingShort", { n: space.waiting })}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-(length:--aui-text-12) text-(--aui-text)">
              {formatPaneCount(node.summary.panes, t)}
            </p>
          )}
        </section>
      ) : null}

      {/* Paired devices + search + Pair a device */}
      <PairedDevicesBlock savedDevices={savedDevices} liveHosts={liveHosts} onPair={onPair} />

      {/* Footer actions — only rendered when the selected machine has at least one action */}
      {(() => {
        const hasHostAction = Boolean(
          selectedHostRow &&
          node &&
          ((node.state === "offline" && node.hostId) ||
            (node.state === "online" && node.hostId && selectedHost.identity) ||
            node.saved),
        );
        if (!hcMachine && !sshMachine && !hasHostAction) return null;
        return (
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-(--aui-border) pt-3">
            {hcMachine ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => onConnectHc(hcMachine)}>
                  {t("machines.connectNow")}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!canWriteFleet}
                  onClick={() => onFleetRequest({ mode: "rename", machine: hcMachine })}
                >
                  {t("machines.rename")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!canWriteFleet}
                  onClick={() => onFleetRequest({ mode: "remove", machine: hcMachine })}
                  className="text-(--aui-danger)"
                >
                  {t("machines.remove")}
                </Button>
              </>
            ) : sshMachine ? (
              <Button
                size="sm"
                variant="secondary"
                icon={<Icon icon={Copy01Icon} size={14} />}
                onClick={() => copyHerdrCommand(sshMachine, t)}
              >
                {t("herdr.machines.copy")}
              </Button>
            ) : selectedHostRow && node ? (
              <>
                {node.state === "offline" && node.hostId ? (
                  <Button size="sm" variant="secondary" onClick={() => onRetry(selectedHostRow)}>
                    {t("machines.checkAgain")}
                  </Button>
                ) : null}
                {node.state === "online" && node.hostId && selectedHost.identity ? (
                  <Button size="sm" variant="secondary" onClick={() => disconnectHost(selectedHost)}>
                    {t("explorer4.disconnect")}
                  </Button>
                ) : null}
                {node.saved && !node.hostId ? (
                  <Button size="sm" variant="secondary" onClick={() => onConnect(selectedHostRow)}>
                    {t("explorer4.connect")}
                  </Button>
                ) : null}
                {node.saved ? (
                  <Button size="sm" variant="ghost" onClick={() => onForget(selectedHostRow)} className="text-(--aui-danger)">
                    {t("explorer4.detail.forget")}
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        );
      })()}
    </aside>
  );
}
