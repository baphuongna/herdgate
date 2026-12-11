"use client";

/*
 * Explorer (ticket 11, job "Herdr's saved SSH machines in their own section"): the Herdr TUI's own list
 * (`server.machines`, read-only) as a quiet section under the tree. It is NOT the herdr-core fleet and it is not
 * mixed into the tree: Herdr owns this list, herdview only reads it and quotes Herdr's own state word. The full
 * table with filter and search is on the Machines screen (ticket 06); this section is the glance. Base: badge.
 */
import { Badge, type BadgeTone } from "@tavrix/components/badge";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { herdrMachineState, type HerdrMachineState } from "@/lib/client/machine-directories";
import { useHost, useSession } from "@/lib/client/hosts";
import { HERDR_MACHINE_METHOD, readHerdrMachines, type HerdrMachine } from "@/lib/protocol/herdr-machines";
import { useT, type MessageKey } from "@/lib/i18n";

const DRAWN: Readonly<Record<HerdrMachineState, { tone: BadgeTone; key: MessageKey }>> = {
  disabled: { tone: "neutral", key: "herdr.machines.state.disabled" },
  reachable: { tone: "success", key: "herdr.machines.state.reachable" },
  unreachable: { tone: "danger", key: "herdr.machines.state.unreachable" },
  failed: { tone: "warning", key: "herdr.machines.state.failed" },
  unchecked: { tone: "neutral", key: "herdr.machines.state.unchecked" },
};

export function HerdrSaved() {
  const { t } = useT();
  const host = useHost();
  const state = useSession();
  const [machines, setMachines] = useState<readonly HerdrMachine[]>([]);
  const [failed, setFailed] = useState(false);
  const tuiOnline = state.status === "online" && state.hello?.backends.some((backend) => backend.backend === "tui" && backend.online) === true;

  useEffect(() => {
    // Herdr offline says nothing about now: clear the list rather than leave a stale claim.
    if (!tuiOnline) { setMachines([]); setFailed(false); return; }
    let alive = true;
    host.rpc("tui", HERDR_MACHINE_METHOD, {})
      .then((result) => { if (alive) { setMachines(readHerdrMachines(result)); setFailed(false); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [host, tuiOnline]);

  if (!tuiOnline) return null;
  return (
    <section data-testid={TESTID.explorer.herdr} aria-label={t("shell.explorer.herdrTitle")} className="border-t border-(--aui-border) px-3 py-2">
      <h3 className="text-xs font-medium uppercase tracking-wide text-(--aui-muted)">{t("shell.explorer.herdrTitle")}</h3>
      {failed ? <p className="mt-1 text-xs text-(--aui-muted)">{t("herdr.machines.readFailed")}</p> : null}
      {!failed && machines.length === 0 ? <p className="mt-1 text-xs text-(--aui-muted)">{t("shell.explorer.herdrNone")}</p> : null}
      <ul className="mt-1 flex flex-col gap-1">
        {machines.map((machine) => {
          const drawn = DRAWN[herdrMachineState(machine)];
          return (
            <li key={machine.id} data-testid={TESTID.explorer.herdrRow} className="flex min-h-8 items-center justify-between gap-2 text-sm pointer-coarse:min-h-11">
              <span className="min-w-0 truncate" title={machine.target}>{machine.label}</span>
              <Badge tone={drawn.tone}>{t(drawn.key)}</Badge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
