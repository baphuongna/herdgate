import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Globe, Laptop, Plug, RefreshCw, Server, Terminal as TerminalIcon } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import "@/styles/s6.css";
import { session, useSession } from "@/lib/client/session";
import { browserCredentialStorage, type CloudDevice } from "@/lib/client/cloudCredentials";
import { savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import { cloudOpener } from "@/lib/client/cloudTransport";
import {
  DEFAULT_BACKEND_KEY, HIDDEN_MACHINES_KEY, HOST_CACHE_KEY, MACHINE_ORDER_KEY, PANE_FILTER_KEY,
  activeHealth, cacheEntry, cacheSummary, decodeCaches, encodeCaches, hostRows, isHidden, mergeCache,
  moveRow, openablePanes, orderRows, paneConfirmed, readDefaultBackend, readPaneFilter, rememberOpenedHost, resolveActive, toggleHidden, visibleRows, type DefaultBackend, type HostHealth, type PaneFilter,
} from "@/lib/client/machines";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { displayTitle } from "@/lib/model";
import { useT } from "@/lib/i18n";
import type { AppView } from "@/components/CommandPalette";
import { ConnectionLine, ConnectionPathMark, Parts } from "@/components/machines/ConnectionLine";
// S6c: the hc backend's own machine fleet (add/dial/rename/forget), drawn below the host roster.
import { MachineDetail } from "@/components/machines/MachineDetail";

const HEALTH_WORD: Record<HostHealth, string> = { online: "Online", offline: "Offline", checking: "Checking", unknown: "Unverified" };
const FILTERS: Array<{ value: PaneFilter; label: string }> = [
  { value: "all", label: "All panes" },
  { value: "tui", label: "Herdr TUI’s terminals" },
  { value: "hc", label: "herdr-core’s terminals" },
];

/**
 * The prefs this view reads. `prefs.ts` notifies on every write made in this tab; a change in another
 * tab arrives as the browser's own `storage` event, which is listened for here as well.
 */
function usePrefs() {
  // The counter is the dependency: any write re-reads both the prefs and the saved-host list.
  const [version, bump] = useState(0);
  useEffect(() => subscribePrefs(() => bump((n) => n + 1)), []);
  useEffect(() => {
    const reread = () => bump((n) => n + 1);
    globalThis.addEventListener?.("storage", reread);
    return () => globalThis.removeEventListener?.("storage", reread);
  }, []);
  const storage = browserCredentialStorage();
  // `version` is deliberately a dependency: the saved list is storage, which has no change event.
  const saved = useMemo(() => savedHosts(storage), [storage, version]);
  return {
    order: getPref<string[]>(MACHINE_ORDER_KEY, []),
    hidden: getPref<string[]>(HIDDEN_MACHINES_KEY, []),
    caches: decodeCaches(getPref<string[]>(HOST_CACHE_KEY, [])),
    defaultBackend: readDefaultBackend(getPref<string>(DEFAULT_BACKEND_KEY, "")),
    paneFilter: readPaneFilter(getPref<string>(PANE_FILTER_KEY, "all")),
    saved,
  };
}

/**
 * §2.7/§3.8: the Machines view is a three-column table — name, status, panes — over hairlines, with no
 * card inside a card. The roster still draws only what the session can prove: a cache is labelled,
 * a saved host is `unverified` until this browser opens it, and the herdr-core fleet (S6c) keeps its
 * own `machine.*` flows.
 */
export function MachinesView({ view, onSwitchView, onOpenPane }: {
  view: AppView;
  onSwitchView: (view: AppView) => void;
  onOpenPane: (key: string) => void;
}) {
  const { t } = useT();
  const state = useSession();
  const prefs = usePrefs();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cacheWrite = useRef<string>("");
  const { saved } = prefs;
  // The saved hosts name the device this session runs as: the Gate hello carries the room, the
  // credential storage carries the id (a temporary device has no saved row and no identity).
  const active = resolveActive(state, saved);
  const rows = useMemo(() => hostRows({ active, state, saved, cached: prefs.caches }), [active, state, saved, prefs.caches]);

  // Remember the active host's confirmed inventory for the roster's "last reported" line (E02).
  useEffect(() => {
    if (state.status !== "online" || !state.hello || active.kind !== "cloud") return;
    if (activeHealth(state) !== "online") return;
    const entry = cacheEntry({
      active, backends: state.hello.backends, machines: state.machines, terminals: state.terminals,
      workspaces: state.workspaces, meta: state.metaByKey,
    });
    if (!entry) return;
    const stamp = `${entry.key}:${entry.at}:${entry.panes.length}`;
    // Coalesce a burst of snapshots into one write, and never write the same snapshot twice.
    const timer = setTimeout(() => {
      if (cacheWrite.current === stamp) return;
      cacheWrite.current = stamp;
      const current = decodeCaches(getPref<string[]>(HOST_CACHE_KEY, []));
      setPref<string[]>(HOST_CACHE_KEY, encodeCaches(mergeCache(current, entry)));
    }, 400);
    return () => clearTimeout(timer);
  }, [state.status, state.hello, state.terminals, state.machines, state.workspaces, state.snapshotAt, active, state]);

  const openSaved = (gate: string, deviceId: string) => {
    setNotice(null);
    // Loaded by exact Gate + device at click time: the secret never sits in this component's state.
    const device = savedDeviceFor(gate, deviceId);
    if (!device) return setNotice("This saved device is no longer in this browser. Pair a device again from the host connection dialog.");
    // Which saved host this connection is, so the roster can match it without guessing.
    rememberOpenedHost({ gate: device.gate, deviceId: device.id, roomId: device.roomId, deviceName: device.name });
    setBusy(true);
    session.connect(device.gate, null, openerFor(device));
    setBusy(false);
  };

  const checkAgain = async () => {
    if (state.status !== "online") return;
    setBusy(true);
    setNotice(null);
    try {
      await session.refresh();
      // A re-read that comes back empty is not "online": the active row's health follows the inventory.
      if (activeHealth(session.state) !== "online") setNotice("The host answered, but its inventory is not current. Check the backend status and try again.");
      else setNotice(t("machines.ok"));
    } catch (error) {
      setNotice(`Could not check this host: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const filteredPanes = (panes: typeof state.terminals) => prefs.paneFilter === "all" ? panes : panes.filter((pane) => pane.backend === prefs.paneFilter);
  // Trust: only a current inventory confirms a pane exists, so only those rows are opened.
  const openable = new Set(openablePanes(state, state.terminals).map((pane) => pane.key));
  const drawn = visibleRows(orderRows(rows, prefs.order), prefs.hidden);
  const hiddenShown = rows.filter((row) => isHidden(rows, prefs.hidden, row.key)).length;
  const waiting = state.terminals.filter((pane) => pane.status?.state === "blocked" && paneConfirmed(state, pane)).length;
  const connecting = state.status === "connecting" || state.status === "reconnecting";

  return (
    <section className="hv-s6" aria-label="Machines">
      <div className="hv-s6-inner">
        <header className="hv-s6-head">
          <div className="min-w-0">
            <h1 className="hv-s6-title">{t("machinesTitle")}</h1>
            <p className="hv-s6-sub">
              One host is connected at a time. Saved hosts show what this browser last read from them — never a live
              claim until you open one.
            </p>
          </div>
          <div className="hv-s6-actions">
            <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />} disabled={state.status !== "online" || busy}
              onClick={() => void checkAgain()}>{t("machines.checkAgain")}</Button>
            <Button variant="secondary" size="sm" icon={<Plug size={14} aria-hidden="true" />}
              onClick={() => setNotice("Pair a host from the Host connection dialog (Herdview menu → Host connection…).")}>Pair a host…</Button>
          </div>
        </header>

        <ConnectionLine active={active} state={state} />

        <div className="hv-s6-toolbar" role="group" aria-label="Panes shown">
          <span className="hv-s6-toolbar-label">Show</span>
          {FILTERS.map((filter) => (
            <button key={filter.value} type="button" className="hv-s6-chip" aria-pressed={prefs.paneFilter === filter.value}
              onClick={() => setPref(PANE_FILTER_KEY, filter.value)}>{filter.label}</button>
          ))}
          <span className="hv-s6-toolbar-note">A view filter only: both runtimes stay connected.</span>
        </div>

        <div className="hv-s6-toolbar" role="group" aria-label="New terminal runtime">
          <span className="hv-s6-toolbar-label">New terminals start on</span>
          {(["hc", "tui"] as DefaultBackend[]).map((backend) => (
            <button key={backend} type="button" className="hv-s6-chip" aria-pressed={prefs.defaultBackend === backend}
              onClick={() => setPref(DEFAULT_BACKEND_KEY, backend)}>{backend === "hc" ? "herdr-core" : "Herdr TUI"}</button>
          ))}
          <span className="hv-s6-toolbar-note">
            {prefs.defaultBackend ? "Used by the New terminal dialog when both are online." : "No default: the dialog picks the first backend online."}
          </span>
        </div>

        {notice && <p role="status" className="hv-s6-notice">{notice}</p>}

        {/* §3.8: loading is three 56 px rows, empty is one line plus How to pair, error is a danger line. */}
        {connecting && drawn.length === 0 ? (
          <table className="hv-s6-table" aria-busy="true" aria-label="Loading hosts">
            <thead><HostHead /></thead>
            <tbody>{[0, 1, 2].map((index) => <tr key={index} className="hv-s6-skeleton"><td colSpan={3} /></tr>)}</tbody>
          </table>
        ) : drawn.length === 0 ? (
          <p className="hv-s6-empty">
            <span>{t("machines.empty")} Connect to a local bridge or pair a host through the Cloud Gate.</span>
            <button type="button" className="hv-s6-link" onClick={() => setNotice("Use Herdview menu → Host connection… to pair a host.")}>How to pair</button>
          </p>
        ) : (
          <table className="hv-s6-table" aria-label="Machines: name, status, panes">
            <thead><HostHead /></thead>
            <tbody>
              {drawn.map((row) => {
                const index = drawn.findIndex((item) => item.key === row.key);
                const panes = row.kind === "active" ? filteredPanes(row.panes) : [];
                const hidden = isHidden(rows, prefs.hidden, row.key);
                return (
                  <tr key={row.key} className="hv-s6-tr" data-kind={row.kind} data-health={row.health}>
                    <td className="hv-s6-td-name">
                      {row.kind === "active" ? <Laptop size={14} aria-hidden="true" /> : <Globe size={14} aria-hidden="true" />}
                      <h2 className="hv-s6-row-title"><Parts text={row.label} /></h2>
                      {row.kind === "active" && <ConnectionPathMark active={row.active} />}
                      {row.kind === "saved" && row.cache && <Badge size="sm" tone="neutral">Cached</Badge>}
                      <span className="hv-s6-row-detail">
                        {row.kind === "active" ? <Parts text={row.detail} /> : <Parts text={cacheSummary(row.cache)} />}
                      </span>
                    </td>
                    <td className="hv-s6-td-status">
                      <span className="hv-s6-state" data-health={row.health}>
                        <span aria-hidden="true">{row.health === "online" ? "\u25CF" : row.health === "offline" ? "\u00D7" : "?"}</span>{" "}
                        {HEALTH_WORD[row.health] === "Unverified" ? t("unverified") : HEALTH_WORD[row.health]}
                      </span>
                      <span className="hv-s6-row-actions">
                        {row.kind === "active" ? (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => onSwitchView("workspaces")}>{t("openWorkbench")}</Button>
                            <Button variant="ghost" size="sm" icon={<EyeOff size={13} aria-hidden="true" />} disabled
                              title="The connected host cannot be hidden">Hide</Button>
                          </>
                        ) : (
                          <>
                            <Button variant="primary" size="sm" onClick={() => openSaved(row.saved.gate, row.saved.deviceId)}>Open host</Button>
                            <Button variant="ghost" size="sm" aria-label={`${hidden ? "Show" : "Hide"} ${row.label}`}
                              icon={hidden ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
                              onClick={() => setPref(HIDDEN_MACHINES_KEY, toggleHidden(rows, prefs.hidden, row.key))}>
                              {hidden ? "Show" : "Hide"}
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="sm" aria-label={`Move ${row.label} up`} icon={<ArrowUp size={13} aria-hidden="true" />}
                          disabled={index === 0} onClick={() => setPref(MACHINE_ORDER_KEY, moveRow(drawn, prefs.order, row.key, -1))} />
                        <Button variant="ghost" size="sm" aria-label={`Move ${row.label} down`} icon={<ArrowDown size={13} aria-hidden="true" />}
                          disabled={index === drawn.length - 1} onClick={() => setPref(MACHINE_ORDER_KEY, moveRow(drawn, prefs.order, row.key, 1))} />
                      </span>
                    </td>
                    <td className="hv-s6-td-panes">
                      {row.kind === "active" ? (
                        panes.length > 0 ? (
                          <ul className="hv-s6-panes">
                            {panes.slice(0, 12).map((pane) => (
                              <li key={pane.key}>
                                <button type="button" className="hv-s6-pane" onClick={() => onOpenPane(pane.key)} disabled={!openable.has(pane.key)}
                                  title={openable.has(pane.key) ? undefined : "This pane is not confirmed by a current snapshot yet."}>
                                  <TerminalIcon size={13} aria-hidden="true" />
                                  <span className="hv-s6-pane-label">{displayTitle(pane, state.metaByKey[pane.key])}</span>
                                  <span className="hv-s6-pane-meta">
                                    <Parts text={[pane.backend, state.metaByKey[pane.key]?.workspaceLabel ?? pane.workspaceId].filter(Boolean).join(" · ")} />
                                  </span>
                                  {pane.status?.state === "blocked" && (paneConfirmed(state, pane)
                                    ? <Badge size="sm" tone="warning">Waiting</Badge>
                                    : <Badge size="sm" tone="neutral">Waiting, {t("unverified").toLowerCase()}</Badge>)}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : <p className="hv-s6-row-empty">No pane on this host matches the filter.</p>
                      ) : (
                        row.cache && row.cache.panes.length > 0 && (
                          <p className="hv-s6-row-empty">
                            Last reported panes: {row.cache.panes.filter((pane) => prefs.paneFilter === "all" || pane.backend === prefs.paneFilter).slice(0, 6).map((pane) => pane.label).join(", ") || "none in this filter"} — open the host to use them.
                          </p>
                        )
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {hiddenShown > 0 && (
          <p className="hv-s6-note">
            {hiddenShown} saved {hiddenShown === 1 ? "host is" : "hosts are"} hidden on this device.{" "}
            <button type="button" className="hv-s6-link" onClick={() => setPref(HIDDEN_MACHINES_KEY, [])}>Show all</button>
          </p>
        )}
        <MachineDetail />
        <p className="hv-s6-note">
          {waiting > 0 ? `${waiting} pane${waiting === 1 ? "" : "s"} waiting. ` : ""}
          {view === "workspaces" ? "The Workbench shows the connected host's panes." : "Switch views from the header or the command palette."}
        </p>
        {state.detail && state.status !== "online" && <p className="hv-s6-note" role="status">{state.detail}</p>}
      </div>
    </section>
  );
}

/** The table's own header: three columns, each a real `<th scope="col">` (Access, §2.7). */
function HostHead() {
  const { t } = useT();
  return (
    <tr>
      <th scope="col">{t("machines.col.name")}</th>
      <th scope="col">{t("machines.col.status")}</th>
      <th scope="col">{t("machines.col.panes")}</th>
    </tr>
  );
}

/** The one entry being opened, read by exact Gate + device: its secret never sits in component state. */
function savedDeviceFor(gate: string, deviceId: string): CloudDevice | null {
  return savedDevice(gate, deviceId, browserCredentialStorage());
}

/** The same device's opener the host-connection dialog uses; an invalidated grant is forgotten locally. */
function openerFor(device: CloudDevice) {
  return cloudOpener(device, { onInvalidated: () => device.forget(browserCredentialStorage()) });
}
