"use client";

/*
 * The Herdr TUI's own saved SSH machines (`herdr machine list`), a section of the Machines screen (ticket 06, job 11).
 * Layout borrowed from base `integration-picker` (T3, read not imported): a titled directory with a filter bar and one
 * row per entry. Kept: filter + search over a list, a state badge per row. Dropped: install buttons; herdview only
 * LISTS these and says whether Herdr reports them reachable, so a row's one action copies `herdr --machine <label>`.
 * Honest by construction: the reachability word and the reason are Herdr's own, quoted; an empty list is said only when
 * the bridge answered (`herdrMachinesNote`); the count is "unconfirmed" until then, never a made-up 0.
 * Built from base badge, button, segmented-control, text-field, empty-state; kit toast.
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { EmptyState } from "@tavrix/components/empty-state";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { TextField } from "@tavrix/components/text-field";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { herdrMachinesNote, herdrMachinesNotice } from "@/lib/client/herdr-machines-state";
import { herdrMachineState, herdrMachinesShown, HERDR_MACHINE_FILTERS, type HerdrMachineFilter, type HerdrMachineState } from "@/lib/client/machine-directories";
import { useHost, useSession } from "@/lib/client/hosts";
import { HERDR_MACHINE_METHOD, readHerdrMachines, type HerdrMachine } from "@/lib/protocol/herdr-machines";
import { type MessageKey, useT } from "@/lib/i18n";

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

function useHerdrMachines() {
  const host = useHost();
  const state = useSession();
  const [machines, setMachines] = useState<HerdrMachine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const tuiOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online) === true;
  useEffect(() => {
    // An offline Herdr says nothing about now: the list is cleared rather than left as a stale claim.
    if (!tuiOnline) { setMachines([]); setError(null); return; }
    let alive = true;
    setLoading(true);
    host.rpc("tui", HERDR_MACHINE_METHOD, {})
      .then((result) => { if (alive) { setMachines(readHerdrMachines(result)); setError(null); } })
      .catch((failure: unknown) => { if (alive) setError(failure instanceof Error ? failure.message : String(failure)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [host, tuiOnline, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  const view = { machines: machines.length, error: error !== null, loading };
  const note = herdrMachinesNote(state, view);
  return { machines, error, reload, note, notice: herdrMachinesNotice(note, view), tuiOnline };
}

export function HerdrSection() {
  const { t } = useT();
  const { machines, error, reload, note, notice, tuiOnline } = useHerdrMachines();
  const [filter, setFilter] = useState<HerdrMachineFilter>("all");
  const [query, setQuery] = useState("");
  const shown = useMemo(() => herdrMachinesShown(machines, filter, query), [machines, filter, query]);
  const confirmed = notice.key === "herdr.notice.count";
  // Hidden only when the bridge answered and Herdr has no machine: nothing was lost, there is none.
  if (note === "hidden") return null;

  const copy = (machine: HerdrMachine): void => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard) return void toast({ tone: "warning", message: t("herdr.machines.copyFailed") });
    clipboard.writeText(herdrMachineCommand(machine)).then(
      () => toast({ tone: "ok", message: t("herdr.machines.copied", { command: herdrMachineCommand(machine) }) }),
      () => toast({ tone: "warning", message: t("herdr.machines.copyRefused") }),
    );
  };
  const reason = query.trim() !== ""
    ? { title: t("herdr.machines.noMatch"), text: t("herdr.machines.noMatchText") }
    : filter === "reachable"
      ? { title: t("herdr.machines.noneReachable"), text: t("herdr.machines.noneReachableText") }
      : { title: t("herdr.machines.noneUnreachable"), text: t("herdr.machines.noneUnreachableText") };

  return (
    <section data-testid={TESTID.machines.herdr} data-count={confirmed ? notice.n : "unconfirmed"} aria-labelledby="machines-herdr-title" className="flex flex-col gap-3">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="machines-herdr-title" className="text-lg font-semibold">{t("fleet.herdrMachines")}</h2>
          <p className="text-sm opacity-70">{t("herdr.machines.unit")}. <span data-testid={TESTID.machines.herdrCount}>{confirmed ? t("herdr.notice.count", { n: notice.n }) : t(notice.key)}</span></p>
        </div>
        <Button size="sm" variant="ghost" aria-label={t("herdr.machines.refresh")} data-testid={TESTID.machines.herdrRefresh} disabled={!tuiOnline} onClick={reload}>{t("machines.refreshMachines")}</Button>
      </header>

      {error && (
        <div role="alert" data-testid={TESTID.machines.herdrError} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3 text-sm">
          <span>{t("herdr.machines.readFailed")}. {error}</span>
          <Button size="sm" variant="secondary" onClick={reload}>{t("herdr.machines.reread")}</Button>
        </div>
      )}

      {machines.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl<HerdrMachineFilter>
              aria-label={t("herdr.machines.filterAria")}
              size="sm"
              options={HERDR_MACHINE_FILTERS.map((value) => ({ value, label: t(FILTER_KEY[value]) }))}
              value={filter}
              onChange={setFilter}
            />
            <TextField data-testid={TESTID.machines.herdrSearch} type="search" size="sm" aria-label={t("herdr.machines.search")} placeholder={t("herdr.machines.search")} value={query} onChange={(event) => setQuery(event.target.value)} clearable onClear={() => setQuery("")} className="min-w-48 flex-1" />
          </div>
          {shown.length === 0 ? (
            <div data-testid={TESTID.machines.herdrEmpty}><EmptyState title={reason.title} text={reason.text} /></div>
          ) : (
            <ul data-testid={TESTID.machines.herdrList} className="flex flex-col gap-2">
              {shown.map((machine) => {
                const drawn = DRAWN[herdrMachineState(machine)];
                const command = herdrMachineCommand(machine);
                return (
                  <li key={machine.id} data-testid={TESTID.machines.herdrRow} data-machine-id={machine.id} data-reachable={machine.status ?? "unknown"} data-command={command}
                    className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--aui-border)] p-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-medium">{machine.label}</h3>
                      <p className="truncate text-sm opacity-70">{machine.target}</p>
                      <code className="text-xs opacity-80">{command}</code>
                      {machine.error && <p role="status" className="text-xs opacity-70">{machine.error}</p>}
                    </div>
                    <Badge tone={drawn.tone} dot data-tone={drawn.tone}>{t(drawn.key)}</Badge>
                    <Button size="sm" variant="secondary" data-testid={TESTID.machines.herdrCopy} title={command} onClick={() => copy(machine)}>{t("herdr.machines.copy")}</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <p className="text-xs opacity-70">{t("herdr.machines.footnote")}</p>
    </section>
  );
}
