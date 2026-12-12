"use client";

/*
 * One row of the Sketch-A Machines table (kit-first ticket 04, sketches/a-m.jpg):
 *   - status dot · machine icon · name + address
 *   - herdr / backend version (only when reported)
 *   - pane count
 *   - agents waiting pill (or "—")
 *   - last seen ("now" when online, "last seen <age>" when cached/offline)
 *   - health badge + contextual actions (Retry / Disconnect / Connect / Forget)
 * Clicking the row selects it in the right-hand inspector panel; clicking the machine name opens `/machines/<id>`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import Link from "next/link";
import { TESTID } from "../../../scripts/testids.ts";
import { MACHINE_LOOK } from "@/components/kit";
import { StatusDot } from "@/components/shell/AgentMark";
import type { HostSession } from "@/lib/client/hosts";
import type { HostHealth } from "@/lib/client/machines";
import { type MachineTableRow, rowHealth } from "@/lib/client/machines-table";
import { type MessageKey, useT } from "@/lib/i18n";
import { ComputerIcon, Icon } from "@/screens/app-shell";
import { lastSeenLine, machineShortLabel, STATE_WORD } from "@/ui/explorer/labels";
import { disconnectHost } from "@/ui/explorer/useMachineSources";

type Translate = ReturnType<typeof useT>["t"];
type MachineNode = Extract<MachineTableRow, { kind: "node" }>["node"];

const HEALTH_WORD: Record<HostHealth, MessageKey> = {
  online: "machines.health.online",
  offline: "machines.health.offline",
  checking: "machines.health.checking",
  unknown: "explorer4.state.saved",
};

/** Every row a person can act on is a node; a Gate-only host is shown, never opened from here. */
export function rowName(row: MachineTableRow, t: Translate): string {
  return row.kind === "gate" ? row.host.label : machineShortLabel(row.node, t);
}

function versionText(node: MachineNode | null): string {
  if (!node || node.versions.length === 0) return "—";
  const tui = node.versions.find((v) => v.backend === "tui" && v.detail);
  if (tui?.detail) return tui.detail;
  const first = node.versions.find((v) => v.detail);
  return first?.detail ?? "—";
}

function dotTone(health: HostHealth): "done" | "running" | "idle" {
  if (health === "online") return "done";
  if (health === "checking") return "running";
  return "idle";
}

interface RowHandlers {
  onSelect?: (row: MachineTableRow) => void;
  onRetry: (row: MachineTableRow) => void;
  onConnect: (row: MachineTableRow) => void;
  onForget: (row: MachineTableRow) => void;
}

interface RowActionsProps extends Omit<RowHandlers, "onSelect"> {
  row: MachineTableRow;
  node: MachineNode | null;
  live: HostSession | undefined;
}

function RowActions({ row, node, live, onRetry, onConnect, onForget }: RowActionsProps) {
  const { t } = useT();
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

function RowLine({ node, cachedOnly }: { node: MachineNode | null; cachedOnly: boolean }) {
  const { t } = useT();
  const text = !node
    ? t("machines.gate.notPaired")
    : cachedOnly
      ? `${t("machines.cached")} · ${lastSeenLine(node, t)}`
      : node.address ?? t(STATE_WORD[node.state]);
  return <p data-testid={TESTID.machines.rowLine} className="truncate font-mono text-(length:--aui-text-11) text-(--aui-text)">{text}</p>;
}

export function MachineRow({
  row,
  live,
  selected = false,
  onSelect,
  ...handlers
}: RowHandlers & { row: MachineTableRow; live: HostSession | undefined; selected?: boolean }) {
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
      data-health={health}
      data-selected={selected ? "true" : undefined}
      data-stale={offline ? "true" : undefined}
      onClick={() => onSelect?.(row)}
      className={`flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2 border-b border-(--aui-border) px-3.5 py-2.5 transition-colors last:border-b-0 ${
        selected ? "bg-(--aui-subtle)" : "hover:bg-(--aui-subtle)"
      } ${offline ? "opacity-65" : ""}`}
    >
      {/* Status dot + icon + name & address */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:min-w-[180px]">
        <StatusDot tone={dotTone(health)} />
        <span className="shrink-0 text-(--aui-text)"><Icon icon={ComputerIcon} size={15} /></span>
        <div className="min-w-0 flex-1">
          <RowTitle row={row} node={node} />
          <RowLine node={node} cachedOnly={cachedOnly} />
        </div>
      </div>

      {/* Version (desktop) */}
      <span className="hidden w-24 shrink-0 truncate font-mono text-(length:--aui-text-12) text-(--aui-text) xl:inline">
        {versionText(node)}
      </span>

      {/* Panes */}
      <span className="hidden w-18 shrink-0 text-(length:--aui-text-12) tabular-nums text-(--aui-ink) sm:inline">
        {node ? t("machines.panel.spaceCounts", { panes }) : "—"}
      </span>

      {/* Waiting agents */}
      <span className="hidden w-24 shrink-0 sm:inline-flex">
        {waiting > 0 ? (
          <Badge tone="warning">{t("machines.panel.waitingShort", { n: waiting })}</Badge>
        ) : (
          <span className="text-(length:--aui-text-12) text-(--aui-text)">—</span>
        )}
      </span>

      {/* Health badge */}
      <Badge data-testid={TESTID.machines.rowHealth} tone={look.tone} live={look.live} dot>
        {t(HEALTH_WORD[health])}
      </Badge>

      {/* Last seen */}
      <span className="hidden w-24 shrink-0 text-right text-(length:--aui-text-11) text-(--aui-text) md:inline">
        {lastSeen}
      </span>

      {/* Actions */}
      <RowActions row={row} node={node} live={live} {...handlers} />
    </li>
  );
}
