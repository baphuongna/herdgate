"use client";

/*
 * Two-host split (ticket 21, Batch 3): a pane of ANOTHER machine open beside the one on screen — the fleet's own
 * `secondary` pane reference (`hosts.setSecondary`, `useSecondary`), which had no caller until now. A phone never
 * draws two terminals (same law as `PaneArea`): the strip offers the other host's panes as a list that switches to it.
 * The second pane's terminal mounts through the same `TerminalView` as the first (its own attach, its own handle), so
 * input goes to whichever pane has the focus. Base: button, badge, text-field; kit SplitPane (adapts `resizable`).
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { TextField } from "@tavrix/components/text-field";
import { useMemo, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { SplitPane } from "@/components/kit";
import { hostLabelOf, hosts, useSecondary } from "@/lib/client/hosts";
import { useSession } from "@/lib/client/hosts";
import { useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";
import { TerminalView } from "./TerminalView.tsx";

/** The host list minus the one on screen, each with the panes it currently has. */
function useOtherHosts(activeId: string) {
  return useMemo(
    () => hosts.list
      .filter((host) => host.id !== activeId && host.getState().status === "online")
      .map((host) => ({ host, panes: host.getState().terminals.filter((terminal) => terminal.backend === "tui") })),
    [activeId, hosts.version()],
  );
}

/** Picker: a host, then one of its panes. Nothing is sent to either host until a pane is chosen. */
function Picker({ activeId, onPick, onClose }: { activeId: string; onPick: (hostId: string, key: string) => void; onClose: () => void }) {
  const { t } = useT();
  const others = useOtherHosts(activeId);
  const [hostId, setHostId] = useState<string | null>(others[0]?.host.id ?? null);
  const [filter, setFilter] = useState("");
  const chosen = others.find((item) => item.host.id === hostId) ?? null;
  const panes = (chosen?.panes ?? []).filter((pane) => filter.trim() === "" || pane.label.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 text-sm" data-testid={TESTID.shell.splitTwoHosts}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-(--aui-muted)">{t("split.pickHost")}</span>
        <Button size="sm" variant="ghost" className="ml-auto pointer-coarse:min-h-11" onClick={onClose}>{t("split.clear")}</Button>
      </div>
      {others.length === 0 ? <p className="m-0 text-xs text-(--aui-muted)">{t("needsYou.offlineDesc")}</p> : null}
      <div className="flex flex-wrap gap-1">
        {others.map(({ host }) => (
          <Button key={host.id} size="sm" variant={host.id === hostId ? "primary" : "secondary"} className="pointer-coarse:min-h-11" onClick={() => setHostId(host.id)}>
            {hostLabelOf(host, t("explorer4.localHost"))}
            <Badge tone={host.getState().status === "online" ? "success" : "neutral"}>{host.getState().status}</Badge>
          </Button>
        ))}
      </div>
      {chosen ? (
        <>
          <p className="m-0 text-xs text-(--aui-muted)">{t("split.pickPane", { host: hostLabelOf(chosen.host, t("explorer4.localHost")) })}</p>
          <TextField aria-label={t("files.filter")} placeholder={t("files.filterHint")} value={filter} onChange={(event) => setFilter(event.target.value)} clearable />
          <ul className="m-0 min-h-0 flex-1 list-none overflow-auto p-0" aria-label={t("split.pickPane", { host: "" })}>
            {panes.map((pane) => (
              <li key={pane.key}>
                <Button size="sm" variant="secondary" className="my-0.5 w-full justify-start pointer-coarse:min-h-11" data-key={pane.key} onClick={() => onPick(chosen.host.id, pane.key)}>
                  <span className="truncate">{pane.label}</span>
                </Button>
              </li>
            ))}
            {panes.length === 0 ? <li className="p-2 text-xs text-(--aui-muted)">{t("ins9.activity.noPanes")}</li> : null}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/** The second pane's terminal: resolved from the fleet each render; null when its host or pane is gone. */
function SecondaryPane() {
  const resolved = hosts.resolve(useSecondary());
  if (!resolved) return null;
  const { host, terminal } = resolved;
  const state = host.getState();
  return (
    <div data-testid={TESTID.workbench.pane} data-key={terminal.key} data-secondary="true" data-backend={terminal.backend} className="relative h-full min-h-0 min-w-0 overflow-hidden">
      <TerminalView terminal={terminal} meta={state.metaByKey[terminal.key]} autoFocus={false} />
    </div>
  );
}

export function TwoHostSplit({ phone, activeId, children }: { phone: boolean; activeId: string; children: React.ReactNode }) {
  const { t } = useT();
  const secondary = useSecondary();
  const [picking, setPicking] = useState(false);
  const [ratio, setRatio] = useState(0.5);

  const open = (): void => { if (phone) setPicking(true); else setPicking((now) => !now); };
  const pick = (hostId: string, key: string): void => {
    if (phone) {
      // A phone cannot show two: the chosen pane takes the screen on its own host.
      hosts.setActive(hostId);
      hosts.get(hostId)?.select(key);
      setPicking(false);
      return;
    }
    hosts.setSecondary({ host: hostId, key });
    setPicking(false);
  };
  const clear = (): void => { hosts.setSecondary(null); setPicking(false); };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-(--aui-border) px-1.5 py-1">
        <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" data-testid={TESTID.shell.splitTwoHosts} onClick={open}>
          {secondary ? hostLabelOf(hosts.get(secondary.host) ?? hosts.active, t("explorer4.localHost")) : t("split.twoHosts")}
        </Button>
        {secondary ? <Button size="sm" variant="ghost" className="pointer-coarse:min-h-11" onClick={clear}>{t("split.clear")}</Button> : null}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className={`flex min-h-0 min-w-0 flex-col ${secondary && !phone ? "flex-1" : "flex-1"}`}>{children}</div>
        {picking ? (
          <aside className="flex w-64 shrink-0 flex-col border-l border-(--aui-border) bg-(--aui-surface)">
            <Picker activeId={activeId} onPick={pick} onClose={() => setPicking(false)} />
          </aside>
        ) : secondary && !phone ? (
          <aside className="flex min-h-0 w-2/5 shrink-0 flex-col border-l border-(--aui-border)">
            <SecondaryPane />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export type { Terminal };
