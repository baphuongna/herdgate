"use client";

/*
 * Two-host split (ticket 21, Batch 3): a pane of ANOTHER machine open beside the one on screen — the fleet's own
 * `secondary` pane reference (`hosts.setSecondary`, `useSecondary`), which had no caller until now.
 *
 * Nothing here takes height at rest (kit-first ticket 10: a phone keeps every terminal row; the frame gate at 390x844
 * compares rows with v1). The trigger is a pane-menu item; the picker is a Dialog on every screen. On a desktop the
 * chosen pane then mounts beside the first, under its own small strip (host name + Close) that exists only while a
 * second pane is open. A phone never draws two terminals (same law as `PaneArea`): the chosen pane takes the screen
 * on its own host. The second pane mounts through the same `TerminalView` as the first (its own attach, its own
 * handle), so input goes to whichever pane has the focus.
 * Base: button, badge, text-field, dialog.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { hostLabelOf, HostProvider, hosts, useHosts, useSecondary } from "@/lib/client/hosts";
import { workbenchDock } from "@/lib/client/workbench-dock";
import { useT } from "@/lib/i18n";
import { TerminalView } from "./TerminalView.tsx";

/** The host list minus the one on screen, each with the panes it has. Subscribed to the fleet (`useHosts`), which a
 *  host's coming online or dropping also changes: a list memoized on the fleet version alone stayed empty for a host
 *  that connected after the page did (found 14/12/2026 with two real pairings). */
function useOtherHosts(activeId: string) {
  const fleet = useHosts();
  return fleet.hosts
    .filter((host) => host.id !== activeId && host.getState().status === "online")
    .map((host) => ({ host, panes: host.getState().terminals.filter((terminal) => terminal.backend === "tui") }));
}

interface PickerProps {
  activeId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The picker: a host, then one of its panes. Nothing is sent to either host until a pane is chosen. */
export function TwoHostPicker({ activeId, open, onOpenChange }: PickerProps) {
  const { t } = useT();
  const phone = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const others = useOtherHosts(activeId);
  const [hostId, setHostId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const chosenId = hostId ?? others[0]?.host.id ?? null;
  const chosen = others.find((item) => item.host.id === chosenId) ?? null;
  const needle = filter.trim().toLowerCase();
  const panes = (chosen?.panes ?? []).filter((pane) => needle === "" || pane.label.toLowerCase().includes(needle));

  const pick = (host: string, key: string): void => {
    if (phone) {
      // A phone cannot show two: the chosen pane takes the screen on its own host.
      hosts.setActive(host);
      hosts.get(host)?.select(key);
    } else {
      hosts.setSecondary({ host, key });
    }
    setFilter("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("split.twoHosts")} size="sm" closeButton closeLabel={t("common.close")} data-testid={TESTID.shell.splitTwoHosts}>
      <div className="flex flex-col gap-2 text-sm">
        <p className="m-0 text-xs text-(--aui-muted)">{t("split.pickHost")}</p>
        {others.length === 0 ? <p className="m-0 text-xs text-(--aui-muted)">{t("split.noOther")}</p> : null}
        <div className="flex flex-wrap gap-1">
          {others.map(({ host }) => (
            <Button key={host.id} size="sm" variant={host.id === chosenId ? "primary" : "secondary"} className="pointer-coarse:min-h-11" onClick={() => setHostId(host.id)}>
              {hostLabelOf(host, t("explorer4.localHost"))}
              <Badge tone={host.getState().status === "online" ? "success" : "neutral"}>{host.getState().status}</Badge>
            </Button>
          ))}
        </div>
        {chosen ? (
          <>
            <p className="m-0 text-xs text-(--aui-muted)">{t("split.pickPane", { host: hostLabelOf(chosen.host, t("explorer4.localHost")) })}</p>
            <TextField aria-label={t("files.filter")} placeholder={t("files.filterHint")} value={filter} onChange={(event) => setFilter(event.target.value)} clearable />
            <ul className="m-0 max-h-72 list-none overflow-auto p-0" aria-label={t("split.pickHost")}>
              {panes.map((pane) => (
                <li key={pane.key}>
                  <Button size="sm" variant="secondary" className="my-0.5 w-full justify-start pointer-coarse:min-h-11" data-key={pane.key} onClick={() => pick(chosen.host.id, pane.key)}>
                    <span className="truncate">{pane.label}</span>
                  </Button>
                </li>
              ))}
              {panes.length === 0 ? <li className="p-2 text-xs text-(--aui-muted)">{t("ins9.activity.noPanes")}</li> : null}
            </ul>
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

/** The second pane's terminal: resolved from the fleet each render; null when its host or pane is gone. */
function SecondaryPane() {
  const resolved = hosts.resolve(useSecondary());
  if (!resolved) return null;
  const { host, terminal } = resolved;
  const state = host.getState();
  return (
    <HostProvider host={host}>
      <TerminalView key={`${host.id}:${terminal.key}`} terminal={terminal} meta={state.metaByKey[terminal.key]} autoFocus={false} />
    </HostProvider>
  );
}

/** The centre: the first pane, and beside it (desktop only, only while one is open) the second pane under its strip. */
export function SecondaryBeside({ phone, children }: { phone: boolean; children: ReactNode }) {
  const { t } = useT();
  const secondary = useSecondary();
  const host = secondary ? hosts.get(secondary.host) : null;
  const hadSecondary = useRef(false);
  useEffect(() => {
    const has = Boolean(secondary && host && !phone);
    if (has && !hadSecondary.current && typeof window !== "undefined" && window.innerWidth < 1600) {
      workbenchDock.setRightOpen(false);
    }
    hadSecondary.current = has;
  }, [secondary, host, phone]);
  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      {secondary && host && !phone ? (
        <aside className="flex min-h-0 w-2/5 shrink-0 flex-col border-l border-(--aui-border)" data-testid={TESTID.workbench.pane} data-secondary="true">
          <div className="flex h-7 shrink-0 items-center gap-1 border-b border-(--aui-border) bg-(--aui-surface) px-1.5 text-xs">
            <span className="min-w-0 flex-1 truncate font-medium text-(--aui-ink)">{hostLabelOf(host, t("explorer4.localHost"))}</span>
            <Button size="sm" variant="ghost" className="min-h-6 px-1.5 py-0 text-xs" onClick={() => hosts.setSecondary(null)}>{t("split.clear")}</Button>
          </div>
          <div data-testid={TESTID.workbench.pane} data-key={secondary.key} data-secondary="true" className="relative min-h-0 flex-1 overflow-hidden">
            <SecondaryPane />
          </div>
        </aside>
      ) : null}
    </div>
  );
}
