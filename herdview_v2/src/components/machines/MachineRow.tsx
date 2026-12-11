"use client";

/* One row of the machines list: name, status line, health badge and the actions the row's state allows. */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import Link from "next/link";
import { TESTID } from "../../../scripts/testids.ts";
import { MACHINE_LOOK } from "@/components/kit";
import type { HostHealth } from "@/lib/client/machines";
import { type MachineTableRow, rowHealth } from "@/lib/client/machines-table";
import type { HostSession } from "@/lib/client/hosts";
import { type MessageKey, useT } from "@/lib/i18n";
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

interface RowHandlers {
  onRetry: (row: MachineTableRow) => void;
  onConnect: (row: MachineTableRow) => void;
  onForget: (row: MachineTableRow) => void;
}

interface RowActionsProps extends RowHandlers {
  row: MachineTableRow;
  node: MachineNode | null;
  live: HostSession | undefined;
}

function RowActions({ row, node, live, onRetry, onConnect, onForget }: RowActionsProps) {
  const { t } = useT();
  return (
    <div className="flex gap-2">
      {live && node?.state === "offline" && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowRetry} onClick={() => onRetry(row)}>{t("machines.checkAgain")}</Button>}
      {live && node?.state === "online" && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowDisconnect} onClick={() => disconnectHost(live)}>{t("explorer4.disconnect")}</Button>}
      {node?.saved && !live && <Button size="sm" variant="secondary" data-testid={TESTID.machines.rowConnect} onClick={() => onConnect(row)}>{t("explorer4.connect")}</Button>}
      {node?.saved && <Button size="sm" variant="ghost" data-testid={TESTID.machines.rowForget} onClick={() => onForget(row)}>{t("explorer4.detail.forget")}</Button>}
    </div>
  );
}

function RowTitle({ row, node }: { row: MachineTableRow; node: MachineNode | null }) {
  const { t } = useT();
  const name = rowName(row, t);
  return (
    <h2 data-testid={TESTID.machines.rowName} className="truncate text-base font-medium">
      {node ? <Link href={`/machines/${encodeURIComponent(node.id)}`} className="underline-offset-2 hover:underline" aria-label={t("explorer4.detail.openDetail", { name })}>{name}</Link> : name}
    </h2>
  );
}

function RowLine({ node, cachedOnly }: { node: MachineNode | null; cachedOnly: boolean }) {
  const { t } = useT();
  const text = !node ? t("machines.gate.notPaired")
    : cachedOnly ? `${t("machines.cached")} · ${lastSeenLine(node, t)}` : node.address ?? t(STATE_WORD[node.state]);
  return <p data-testid={TESTID.machines.rowLine} className="truncate text-sm opacity-70">{text}</p>;
}

export function MachineRow({ row, live, ...handlers }: RowHandlers & { row: MachineTableRow; live: HostSession | undefined }) {
  const { t } = useT();
  const health = rowHealth(row);
  const node = row.kind === "node" ? row.node : null;
  const look = node ? MACHINE_LOOK[node.state] : { tone: "neutral" as const, live: false };
  const cachedOnly = node?.lastKnown === true;
  return (
    <li
      data-testid={TESTID.machines.row}
      data-key={row.key}
      data-kind={node?.kind ?? "gate"}
      data-health={health}
      className={`flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3 ${cachedOnly ? "opacity-70" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <RowTitle row={row} node={node} />
        <RowLine node={node} cachedOnly={cachedOnly} />
      </div>
      <Badge data-testid={TESTID.machines.rowHealth} tone={look.tone} live={look.live} dot>{t(HEALTH_WORD[health])}</Badge>
      <RowActions row={row} node={node} live={live} {...handlers} />
    </li>
  );
}
