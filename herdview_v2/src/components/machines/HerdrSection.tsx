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
import { useCallback, useEffect, useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { herdrMachinesNote, herdrMachinesNotice } from "@/lib/client/herdr-machines-state";
import { herdrMachinesShown, type HerdrMachineFilter } from "@/lib/client/machine-directories";
import { useHost, useSession } from "@/lib/client/hosts";
import { HERDR_MACHINE_METHOD, readHerdrMachines, type HerdrMachine } from "@/lib/protocol/herdr-machines";
import { useT } from "@/lib/i18n";
import { HerdrError, HerdrFilterBar, HerdrHeader, HerdrList, herdrMachineCommand } from "./HerdrParts.tsx";

export { herdrMachineCommand };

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

  return (
    <section data-testid={TESTID.machines.herdr} data-count={confirmed ? notice.n : "unconfirmed"} aria-labelledby="machines-herdr-title" className="flex flex-col gap-3">
      <HerdrHeader countText={confirmed ? t("herdr.notice.count", { n: notice.n }) : t(notice.key)} tuiOnline={tuiOnline} onReload={reload} />
      {error && <HerdrError error={error} onReload={reload} />}
      {machines.length > 0 && (
        <>
          <HerdrFilterBar filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
          <HerdrList shown={shown} filter={filter} query={query} />
        </>
      )}
      <p className="text-xs opacity-70">{t("herdr.machines.footnote")}</p>
    </section>
  );
}
