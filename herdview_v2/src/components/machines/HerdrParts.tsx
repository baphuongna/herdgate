"use client";

/* The pieces of the Herdr machines section: header, read error, filter bar and the list of rows. */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { herdrMachineState, HERDR_MACHINE_FILTERS, type HerdrMachineFilter, type HerdrMachineState } from "@/lib/client/machine-directories";
import type { HerdrMachine } from "@/lib/protocol/herdr-machines";
import { type MessageKey, useT, type Translator } from "@/lib/i18n";

type Translate = Translator["t"];

/** `herdr --machine <label>` is Herdr's own way in; the label is what the user named it. */
export const herdrMachineCommand = (machine: Pick<HerdrMachine, "label">): string => `herdr --machine ${machine.label}`;

const DRAWN: Record<HerdrMachineState, { tone: BadgeTone; key: MessageKey }> = {
  disabled: { tone: "neutral", key: "herdr.machines.state.disabled" },
  reachable: { tone: "success", key: "herdr.machines.state.reachable" },
  unreachable: { tone: "danger", key: "herdr.machines.state.unreachable" },
  failed: { tone: "warning", key: "herdr.machines.state.failed" },
  unchecked: { tone: "neutral", key: "herdr.machines.state.unchecked" },
};
const FILTER_KEY: Record<HerdrMachineFilter, MessageKey> = {
  all: "herdr.machines.filterAll",
  reachable: "herdr.machines.filterReachable",
  unreachable: "herdr.machines.filterUnreachable",
};

function copyCommand(machine: HerdrMachine, t: Translate): void {
  const clipboard = globalThis.navigator?.clipboard;
  if (!clipboard) return void toast({ tone: "warning", message: t("herdr.machines.copyFailed") });
  clipboard.writeText(herdrMachineCommand(machine)).then(
    () => toast({ tone: "ok", message: t("herdr.machines.copied", { command: herdrMachineCommand(machine) }) }),
    () => toast({ tone: "warning", message: t("herdr.machines.copyRefused") }),
  );
}

interface HeaderProps {
  countText: string;
  tuiOnline: boolean;
  onReload: () => void;
}

export function HerdrHeader({ countText, tuiOnline, onReload }: HeaderProps) {
  const { t } = useT();
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id="machines-herdr-title" className="text-lg font-semibold">{t("fleet.herdrMachines")}</h2>
        <p className="text-sm opacity-70">{t("herdr.machines.unit")}. <span data-testid={TESTID.machines.herdrCount}>{countText}</span></p>
      </div>
      <Button size="sm" variant="ghost" aria-label={t("herdr.machines.refresh")} data-testid={TESTID.machines.herdrRefresh} disabled={!tuiOnline} onClick={onReload}>{t("machines.refreshMachines")}</Button>
    </header>
  );
}

export function HerdrError({ error, onReload }: { error: string; onReload: () => void }) {
  const { t } = useT();
  return (
    <div role="alert" data-testid={TESTID.machines.herdrError} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3 text-sm">
      <span>{t("herdr.machines.readFailed")}. {error}</span>
      <Button size="sm" variant="secondary" onClick={onReload}>{t("herdr.machines.reread")}</Button>
    </div>
  );
}

interface FilterBarProps {
  filter: HerdrMachineFilter;
  onFilter: (filter: HerdrMachineFilter) => void;
  query: string;
  onQuery: (query: string) => void;
}

export function HerdrFilterBar({ filter, onFilter, query, onQuery }: FilterBarProps) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl<HerdrMachineFilter>
        aria-label={t("herdr.machines.filterAria")}
        size="sm"
        options={HERDR_MACHINE_FILTERS.map((value) => ({ value, label: t(FILTER_KEY[value]) }))}
        value={filter}
        onChange={onFilter}
      />
      {/* Flex basis instead of `min-w-48`: `.ui-tfc { min-width: 0 }` wins over the utility on narrow viewports. */}
      <TextField data-testid={TESTID.machines.herdrSearch} type="search" size="sm" aria-label={t("herdr.machines.search")} placeholder={t("herdr.machines.search")} value={query} onChange={(event) => onQuery(event.target.value)} clearable onClear={() => onQuery("")} className="flex-[1_1_12rem]" />
    </div>
  );
}

function HerdrRow({ machine }: { machine: HerdrMachine }) {
  const { t } = useT();
  const drawn = DRAWN[herdrMachineState(machine)];
  const command = herdrMachineCommand(machine);
  return (
    <li data-testid={TESTID.machines.herdrRow} data-machine-id={machine.id} data-reachable={machine.status ?? "unknown"} data-command={command}
      className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3">
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-medium">{machine.label}</h3>
        <p className="truncate text-sm opacity-70">{machine.target}</p>
        <code className="text-xs opacity-80">{command}</code>
        {machine.error && <p role="status" className="text-xs opacity-70">{machine.error}</p>}
      </div>
      <Badge tone={drawn.tone} dot data-tone={drawn.tone}>{t(drawn.key)}</Badge>
      <Button size="sm" variant="secondary" data-testid={TESTID.machines.herdrCopy} title={command} onClick={() => copyCommand(machine, t)}>{t("herdr.machines.copy")}</Button>
    </li>
  );
}

/** Why the filtered list is empty: a search that matched nothing, or a filter with no machine in it. */
function emptyReason(t: Translate, filter: HerdrMachineFilter, query: string): { title: string; text: string } {
  if (query.trim() !== "") return { title: t("herdr.machines.noMatch"), text: t("herdr.machines.noMatchText") };
  return filter === "reachable"
    ? { title: t("herdr.machines.noneReachable"), text: t("herdr.machines.noneReachableText") }
    : { title: t("herdr.machines.noneUnreachable"), text: t("herdr.machines.noneUnreachableText") };
}

export function HerdrList({ shown, filter, query }: { shown: readonly HerdrMachine[]; filter: HerdrMachineFilter; query: string }) {
  const { t } = useT();
  if (shown.length === 0) {
    const reason = emptyReason(t, filter, query);
    return <div data-testid={TESTID.machines.herdrEmpty}><EmptyState title={reason.title} text={reason.text} /></div>;
  }
  return (
    <ul data-testid={TESTID.machines.herdrList} className="flex flex-col gap-2">
      {shown.map((machine) => <HerdrRow key={machine.id} machine={machine} />)}
    </ul>
  );
}
