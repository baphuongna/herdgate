"use client";

/*
 * Unified rows of the Sketch-A Machines table (kit-first ticket 04, sketches/a-m.jpg):
 *   - `MachineRow`  (hosts: local, Cloud Gate, saved, gate-only)
 *   - `HcMachineRow` (herdr-core SSH fleet machines folded into the same table)
 *   - `HerdrSshRow`  (Herdr TUI saved SSH machines folded into the same table)
 * All rows share the same Sketch-A geometry: status dot · icon · name + source/address · version ·
 * pluralized pane count · agents waiting pill · state badge · last seen · row actions.
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { DropdownMenu } from "@tavrix/components/dropdown-menu";
import Link from "next/link";
import { TESTID } from "../../../scripts/testids.ts";
import { MACHINE_LOOK, toast } from "@/components/kit";
import { StatusDot } from "@/components/shell/AgentMark";
import type { HostSession } from "@/lib/client/hosts";
import { herdrMachineState, type HerdrMachineState } from "@/lib/client/machine-directories";
import type { HostHealth } from "@/lib/client/machines";
import { type MachineTableRow, rowHealth } from "@/lib/client/machines-table";
import { machineStateWord, type HcMachineView } from "@/lib/client/s6-machines-rpc";
import { type MessageKey, useT } from "@/lib/i18n";
import type { HerdrMachine } from "@/lib/protocol/herdr-machines";
import { ComputerIcon, Copy01Icon, Icon } from "@/screens/app-shell";
import { lastSeenLine, machineShortLabel, STATE_WORD } from "@/ui/explorer/labels";
import { disconnectHost } from "@/ui/explorer/useMachineSources";
import type { MachineDialogRequest } from "./MachineDialog.tsx";
import { herdrMachineCommand } from "./useHerdrMachines.ts";

type Translate = ReturnType<typeof useT>["t"];
type MachineNode = Extract<MachineTableRow, { kind: "node" }>["node"];

const HEALTH_WORD: Record<HostHealth, MessageKey> = {
  online: "machines.health.online",
  offline: "machines.health.offline",
  checking: "machines.health.checking",
  unknown: "explorer4.state.saved",
};

const HC_STATE_TONE: Record<string, BadgeTone> = {
  connected: "success",
  connecting: "info",
  needs_login: "warning",
  unreachable: "danger",
};

const SSH_DRAWN: Record<HerdrMachineState, { tone: BadgeTone; key: MessageKey }> = {
  disabled: { tone: "neutral", key: "herdr.machines.state.disabled" },
  reachable: { tone: "success", key: "herdr.machines.state.reachable" },
  unreachable: { tone: "danger", key: "herdr.machines.state.unreachable" },
  failed: { tone: "warning", key: "herdr.machines.state.failed" },
  unchecked: { tone: "neutral", key: "herdr.machines.state.unchecked" },
};

/** Proper pluralized pane count ("1 pane" / "2 panes" in EN, "{n} pane" in VI). */
export function formatPaneCount(n: number, t: Translate): string {
  return t(n === 1 ? "machines.paneCount.one" : "machines.paneCount.other", { n });
}

/** Every row a person can act on is a node; a Gate-only host is shown, never opened from here. */
export function rowName(row: MachineTableRow, t: Translate): string {
  return row.kind === "gate" ? row.host.label : machineShortLabel(row.node, t);
}

/** Shows the reported online herdr or herdr-core version; "—" only when truly unknown (never offline error strings). */
export function versionText(node: MachineNode | null): string {
  if (!node || node.versions.length === 0) return "—";
  const tui = node.versions.find((v) => v.backend === "tui" && v.online && v.detail);
  if (tui?.detail) return /^(herdr|hc)\b/i.test(tui.detail) ? tui.detail : `herdr ${tui.detail}`;
  const hc = node.versions.find((v) => v.backend === "hc" && v.online && v.detail);
  if (hc?.detail) return /^(herdr|hc)\b/i.test(hc.detail) ? hc.detail : `hc ${hc.detail}`;
  return "—";
}

function dotTone(health: HostHealth): "done" | "running" | "idle" {
  if (health === "online") return "done";
  if (health === "checking") return "running";
  return "idle";
}

export function copyHerdrCommand(machine: HerdrMachine, t: Translate): void {
  const command = herdrMachineCommand(machine);
  const clipboard = globalThis.navigator?.clipboard;
  if (!clipboard) return void toast({ tone: "warning", message: t("herdr.machines.copyFailed") });
  clipboard.writeText(command).then(
    () => toast({ tone: "ok", message: t("herdr.machines.copied", { command }) }),
    () => toast({ tone: "warning", message: t("herdr.machines.copyRefused") }),
  );
}

interface HostRowHandlers {
  onSelect?: () => void;
  onRetry: (row: MachineTableRow) => void;
  onConnect: (row: MachineTableRow) => void;
  onForget: (row: MachineTableRow) => void;
}

function RowActions({
  row,
  node,
  live,
  onRetry,
  onConnect,
  onForget,
}: Omit<HostRowHandlers, "onSelect"> & { row: MachineTableRow; node: MachineNode | null; live: HostSession | undefined }) {
  const { t } = useT();
  const hasAny =
    (live && node?.state === "offline") ||
    (live && node?.state === "online" && Boolean(live.identity)) ||
    Boolean(node?.saved);
  if (!hasAny) return null;
  return (
    <div className="flex shrink-0 items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
      {live && node?.state === "offline" && (
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowRetry} onClick={() => onRetry(row)}>
          {t("machines.checkAgain")}
        </Button>
      )}
      {live && node?.state === "online" && live.identity && (
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowDisconnect} onClick={() => disconnectHost(live)}>
          {t("explorer4.disconnect")}
        </Button>
      )}
      {node?.saved && !live && (
        <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowConnect} onClick={() => onConnect(row)}>
          {t("explorer4.connect")}
        </Button>
      )}
      {node?.saved && (
        <Button size="sm" variant="ghost" data-testid={TESTID.machines.rowForget} onClick={() => onForget(row)}>
          {t("explorer4.detail.forget")}
        </Button>
      )}
    </div>
  );
}

function RowTitle({ row, node }: { row: MachineTableRow; node: MachineNode | null }) {
  const { t } = useT();
  const name = rowName(row, t);
  return (
    <h2 data-testid={TESTID.machines.rowName} className="truncate text-(length:--aui-text-13) font-medium text-(--aui-ink)">
      {node ? (
        <Link
          href={`/machines/${encodeURIComponent(node.id)}`}
          prefetch={false}
          onClick={(event) => event.stopPropagation()}
          className="underline-offset-2 hover:underline"
          aria-label={t("explorer4.detail.openDetail", { name })}
        >
          {name}
        </Link>
      ) : (
        name
      )}
    </h2>
  );
}

function hostSubline(node: MachineNode | null, cachedOnly: boolean, t: Translate): string {
  if (!node) return `gate · ${t("machines.gate.notPaired")}`;
  const prefix = node.transport === "local" ? t("shell.local") : node.transport === "cloud" ? "gate" : "hc";
  if (cachedOnly) return `${prefix} · ${t("machines.cached")} · ${lastSeenLine(node, t)}`;
  const addr = node.address ?? t(STATE_WORD[node.state]);
  return `${prefix} · ${addr}`;
}

const ROW_BASE = "flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 border-b border-(--aui-border) px-3.5 py-2.5 transition-colors last:border-b-0";

export function MachineRow({
  row,
  live,
  selected = false,
  onSelect,
  ...handlers
}: HostRowHandlers & { row: MachineTableRow; live: HostSession | undefined; selected?: boolean }) {
  const { t } = useT();
  const health = rowHealth(row);
  const node = row.kind === "node" ? row.node : null;
  const look = node ? MACHINE_LOOK[node.state] : { tone: "neutral" as const, live: false };
  const cachedOnly = node?.lastKnown === true;
  const offline = health === "offline" || cachedOnly;
  const panes = node ? node.summary.panes : 0;
  const waiting = node ? node.summary.waiting : 0;
  const lastSeen = health === "online" ? t("machines.table.now") : node && node.lastSeenAt ? lastSeenLine(node, t) : "—";

  return (
    <li
      data-testid={TESTID.machines.row}
      data-key={row.key}
      data-kind={node?.kind ?? "gate"}
      data-source={node?.transport ?? "gate"}
      data-health={health}
      data-selected={selected ? "true" : undefined}
      data-stale={offline ? "true" : undefined}
      onClick={onSelect}
      className={`${ROW_BASE} ${selected ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"} ${offline ? "opacity-65" : ""}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:min-w-[180px]">
        <StatusDot tone={dotTone(health)} />
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={15} /></span>
        <div className="min-w-0 flex-1">
          <RowTitle row={row} node={node} />
          <p data-testid={TESTID.machines.rowLine} className="truncate font-mono text-(length:--aui-text-11) text-(--aui-text)">
            {hostSubline(node, cachedOnly, t)}
          </p>
        </div>
      </div>

      <span className="hidden w-24 shrink-0 truncate font-mono text-(length:--aui-text-12) text-(--aui-text) xl:inline">
        {versionText(node)}
      </span>

      <span className="hidden w-20 shrink-0 text-(length:--aui-text-12) tabular-nums text-(--aui-ink) sm:inline">
        {node ? formatPaneCount(panes, t) : "—"}
      </span>

      <span className="hidden w-24 shrink-0 sm:inline-flex">
        {waiting > 0 ? (
          <Badge tone="warning">{t("machines.panel.waitingShort", { n: waiting })}</Badge>
        ) : (
          <span className="text-(length:--aui-text-12) text-(--aui-text)">—</span>
        )}
      </span>

      <Badge data-testid={TESTID.machines.rowHealth} tone={look.tone} live={look.live} dot>
        {t(HEALTH_WORD[health])}
      </Badge>

      <span className="hidden w-24 shrink-0 text-right text-(length:--aui-text-11) text-(--aui-text) md:inline">
        {lastSeen}
      </span>

      <RowActions row={row} node={node} live={live} {...handlers} />
    </li>
  );
}

/** Folded herdr-core SSH machine row living in the same unified Sketch-A table. */
export function HcMachineRow({
  machine,
  panes,
  selected = false,
  canWrite,
  onSelect,
  onConnect,
  onRequest,
}: {
  readonly machine: HcMachineView;
  readonly panes: number | null;
  readonly selected?: boolean;
  readonly canWrite: boolean;
  readonly onSelect: () => void;
  readonly onConnect: (machine: HcMachineView) => void;
  readonly onRequest: (request: MachineDialogRequest) => void;
}) {
  const { t } = useT();
  const offline = machine.state === "unreachable";
  const tone = machine.state === "connected" ? "done" : machine.state === "connecting" ? "running" : "idle";
  const ver = machine.version ? (/^(herdr|hc)\b/i.test(machine.version) ? machine.version : `hc ${machine.version}`) : "—";
  const subline = `hc · ${machine.target}${machine.why ? ` — ${machine.why}` : ""}`;

  return (
    <li
      data-testid={TESTID.machines.fleetRow}
      data-name={machine.name}
      data-state={machine.state}
      data-source="hc"
      data-selected={selected ? "true" : undefined}
      data-stale={offline ? "true" : undefined}
      onClick={onSelect}
      className={`${ROW_BASE} ${selected ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"} ${offline ? "opacity-65" : ""}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:min-w-[180px]">
        <StatusDot tone={tone} />
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 data-testid={TESTID.machines.fleetName} className="truncate text-(length:--aui-text-13) font-medium text-(--aui-ink)">
              {machine.name}
            </h2>
            {machine.temporary ? <Badge tone="neutral">{t("machines.temporary")}</Badge> : null}
          </div>
          <p className="truncate font-mono text-(length:--aui-text-11) text-(--aui-text)">{subline}</p>
        </div>
      </div>

      <span className="hidden w-24 shrink-0 truncate font-mono text-(length:--aui-text-12) text-(--aui-text) xl:inline">
        {ver}
      </span>

      <span className="hidden w-20 shrink-0 text-(length:--aui-text-12) tabular-nums text-(--aui-ink) sm:inline">
        {panes !== null ? formatPaneCount(panes, t) : "—"}
      </span>

      <span className="hidden w-24 shrink-0 text-(length:--aui-text-12) text-(--aui-text) sm:inline">—</span>

      <Badge tone={HC_STATE_TONE[machine.state] ?? "neutral"} dot>
        {machineStateWord(machine.state)}
      </Badge>

      <span className="hidden w-24 shrink-0 text-right text-(length:--aui-text-11) text-(--aui-text) md:inline">
        {machine.state === "connected" ? t("machines.table.now") : "—"}
      </span>

      <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
        <DropdownMenu
          align="end"
          aria-label={t("machines.rowMenu", { name: machine.name })}
          trigger={({ triggerProps }) => (
            <Button
              size="sm"
              variant="ghost"
              data-testid={TESTID.machines.fleetMenu}
              aria-label={t("machines.rowMenu", { name: machine.name })}
              {...triggerProps}
            >
              ⋯
            </Button>
          )}
          items={[
            { label: t("machines.connectNow"), description: t("machines.connectNowHint"), onSelect: () => onConnect(machine) },
            { label: t("machines.rename"), disabled: !canWrite, onSelect: () => onRequest({ mode: "rename", machine }) },
            { label: t("machines.remove"), danger: true, disabled: !canWrite, divider: true, onSelect: () => onRequest({ mode: "remove", machine }) },
          ]}
        />
      </div>
    </li>
  );
}

/** Folded Herdr TUI saved SSH machine row living in the same unified Sketch-A table. */
export function HerdrSshRow({
  machine,
  selected = false,
  onSelect,
}: {
  readonly machine: HerdrMachine;
  readonly selected?: boolean;
  readonly onSelect: () => void;
}) {
  const { t } = useT();
  const state = herdrMachineState(machine);
  const drawn = SSH_DRAWN[state];
  const command = herdrMachineCommand(machine);
  const offline = state !== "reachable";
  const subline = `ssh · ${machine.target}${machine.error ? ` — ${machine.error}` : ""}`;

  return (
    <li
      data-testid={TESTID.machines.herdrRow}
      data-machine-id={machine.id}
      data-reachable={machine.status ?? "unknown"}
      data-command={command}
      data-source="ssh"
      data-selected={selected ? "true" : undefined}
      data-stale={offline ? "true" : undefined}
      onClick={onSelect}
      className={`${ROW_BASE} ${selected ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"} ${offline ? "opacity-65" : ""}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:min-w-[180px]">
        <StatusDot tone={state === "reachable" ? "done" : "idle"} />
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={15} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-(length:--aui-text-13) font-medium text-(--aui-ink)">{machine.label}</h2>
          <p className="truncate font-mono text-(length:--aui-text-11) text-(--aui-text)">{subline}</p>
        </div>
      </div>

      <span className="hidden w-24 shrink-0 font-mono text-(length:--aui-text-12) text-(--aui-text) xl:inline">—</span>
      <span className="hidden w-20 shrink-0 text-(length:--aui-text-12) text-(--aui-text) sm:inline">—</span>
      <span className="hidden w-24 shrink-0 text-(length:--aui-text-12) text-(--aui-text) sm:inline">—</span>

      <Badge tone={drawn.tone} dot data-tone={drawn.tone}>
        {t(drawn.key)}
      </Badge>

      <span className="hidden w-24 shrink-0 text-right text-(length:--aui-text-11) text-(--aui-text) md:inline">—</span>

      <div className="shrink-0" onClick={(event) => event.stopPropagation()}>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon icon={Copy01Icon} size={13} />}
          data-testid={TESTID.machines.herdrCopy}
          title={command}
          aria-label={command}
          onClick={() => copyHerdrCommand(machine, t)}
        >
          {t("herdr.machines.copy")}
        </Button>
      </div>
    </li>
  );
}
