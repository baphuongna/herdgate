import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Eye, EyeOff, Globe, Info, Laptop, Plug, RefreshCw } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import "@/styles/kit.css";
import "@/styles/s6.css";
import { Empty, Loading, Row, RowAction, StatCard, type RowState } from "@/components/kit";
import { session, useSession } from "@/lib/client/session";
import { notifyError } from "@/lib/client/notify";
import { browserCredentialStorage, type CloudDevice } from "@/lib/client/cloudCredentials";
import { gateHostOf, savedDevice, savedHosts } from "@/lib/client/cloudHosts";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { useDialogs } from "@/components/DialogHost";
import {
  DEFAULT_BACKEND_KEY, HIDDEN_MACHINES_KEY, HOST_CACHE_KEY, MACHINE_ORDER_KEY, PANE_FILTER_KEY,
  activeHealth, cacheSummary, decodeCaches, hostRows, isHidden,
  moveRow, openablePanes, orderRows, paneConfirmed, readDefaultBackend, readPaneFilter, rememberOpenedHost, resolveActive, toggleHidden, visibleRows, type DefaultBackend, type HostHealth, type PaneFilter,
} from "@/lib/client/machines";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import type { AppView } from "@/components/CommandPalette";
import { ConnectionLine, ConnectionPathMark, Parts } from "@/components/machines/ConnectionLine";
// S6c: the hc backend's own machine fleet (add/dial/rename/forget), drawn below the host roster.
import { MachineDetail } from "@/components/machines/MachineDetail";
// Round 4: the machine detail page and the cache writer it shares with the Explorer rail.
import { MachinePage } from "@/components/machines/MachinePage";
import { PaneSummary } from "@/components/machines/PaneSummary";
import { useGateRoster } from "@/components/machines/useGateRoster";
import { useHostCacheWriter } from "@/components/explorer/useMachineSources";
import { hostNodeId } from "@/lib/client/explorer-model";

const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";

const FILTERS: Array<{ value: PaneFilter; label: MessageKey }> = [
  { value: "all", label: "machines.filterAllPanes" },
  { value: "tui", label: "machines.filterTui" },
  { value: "hc", label: "machines.filterHc" },
];
/** The health word is a label beside its mark, so it goes through i18n (§9.1: never colour alone). */
const HEALTH_KEY: Record<HostHealth, MessageKey> = { online: "machines.health.online", offline: "machines.health.offline", checking: "machines.health.checking", unknown: "unverified" };

/** The kit Row's state glyph for a host's health: the word stays in the row's meta (§10: never colour alone). */
const HEALTH_ROW_STATE: Record<HostHealth, RowState> = { online: "running", offline: "off", checking: "waiting", unknown: "idle" };

/**
 * The prefs this view reads. `prefs.ts` notifies on every write made in this tab; a change in another
 * tab arrives as the browser's own `storage` event, which is listened for here as well.
 */
function usePrefs(revision: unknown) {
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
  // `revision` (the session status) is the other one: a pairing that lands while this view is
  // mounted writes a credential that fires no event, and a status change is when it can matter.
  const saved = useMemo(() => savedHosts(storage), [storage, version, revision]);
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
export interface MachinesViewProps {
  view: AppView;
  onSwitchView: (view: AppView) => void;
  onOpenPane: (key: string) => void;
  /** Round 4 (§13.3): one machine's detail page (`#/machines/<id>`); without it, the list. */
  machineId?: string;
  /** Opens a machine's detail page — the list's rows link to it. */
  onOpenMachine?: (id: string) => void;
  /** Leaves the detail page for the list. */
  onBack?: () => void;
}

export function MachinesView(props: MachinesViewProps) {
  if (props.machineId) {
    return (
      <MachinePage
        machineId={props.machineId}
        onOpenPane={props.onOpenPane}
        onBack={props.onBack ?? (props.onOpenMachine ? undefined : () => props.onSwitchView("machines"))}
        onOpenWorkbench={() => props.onSwitchView("workspaces")}
      />
    );
  }
  return <MachinesList {...props} />;
}

function MachinesList({ view, onSwitchView, onOpenPane, onOpenMachine }: MachinesViewProps) {
  const { t } = useT();
  const state = useSession();
  const prefs = usePrefs(state.status);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // S2d: the view's "Pair a device" entries open the one connection dialog (DialogHost, §14 A1) with the
  // stepper starting where the user is; "Open Machines" lands back here.
  const dialogs = useDialogs();
  const pairHere = () => dialogs.open({ kind: "connection", pairFirst: true });
  const { saved } = prefs;
  // The saved hosts name the device this session runs as: the Gate hello carries the room, the
  // credential storage carries the id (a temporary device has no saved row and no identity).
  const active = resolveActive(state, saved);
  // Đợt 4c: the machines are the hosts herdgate lists for this account, read through a saved device.
  const gateRoster = useGateRoster(saved);
  const rows = useMemo(() => hostRows({ active, state, saved, cached: prefs.caches, gate: gateRoster.probes }), [active, state, saved, prefs.caches, gateRoster.probes]);
  const failedProbes = gateRoster.probes.filter((probe) => !probe.ok);

  // Remember the active host's confirmed inventory for the roster's "last reported" line (E02).
  useHostCacheWriter(active, state);

  const openSaved = (gate: string, deviceId: string) => {
    setNotice(null);
    // Loaded by exact Gate + device at click time: the secret never sits in this component's state.
    const device = savedDeviceFor(gate, deviceId);
    if (!device) {
      setNotice(t("machines.deviceGone"));
      notifyError(null, { what: "machines.deviceGone" }); // S3c: one toast, deduped for 10 s.
      return;
    }
    // Which saved host this connection is, so the roster can match it without guessing.
    rememberOpenedHost({ gate: device.gate, deviceId: device.id, roomId: device.roomId, deviceName: device.name });
    setBusy(true);
    session.connect(device.gate, null, openerFor(device));
    setBusy(false);
  };

  const canCheck = state.status === "online" || saved.length > 0;
  const checkAgain = async () => {
    if (!canCheck) return;
    setBusy(true);
    setNotice(null);
    try {
      // The Gate roster is re-read even with no host open; the session only when one is.
      const roster = gateRoster.refresh();
      if (state.status !== "online") {
        await roster;
        return;
      }
      await Promise.all([session.refresh(), roster]);
      // A re-read that comes back empty is not "online": the active row's health follows the inventory.
      if (activeHealth(session.state) !== "online") setNotice(t("machines.inventoryStale"));
      else setNotice(t("machines.ok"));
    } catch (error) {
      setNotice(t("machines.checkError", { error: error instanceof Error ? error.message : String(error) }));
      notifyError(error); // S3c: the row's inline line keeps the reason; the toast is the sentence.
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

  // S2d (§8.5): three StatCards over the roster — the open host, the saved ones, the ones this
  // browser cannot reach. Each card is the row count it names, so the numbers and the table agree.
  const connectedCount = rows.filter((row) => row.kind === "active" && row.health === "online").length;
  const savedCount = rows.filter((row) => row.kind === "saved").length;
  const unreachableCount = rows.filter((row) => row.health === "offline" || row.health === "unknown").length;
  const firstSaved = drawn.find((row) => row.kind === "saved") ?? null;
  // A host herdgate named keeps that name; otherwise the active row says how it is reached.
  const rowLabel = (row: (typeof rows)[number]): string => row.kind !== "active" || row.gateHost ? row.label
    : row.active.kind === "local" ? t("machines.localHost")
    : row.active.kind === "cloud" && row.active.identity && row.active.device ? row.active.device : t("machines.cloudHost");
  /** The name cell's second line: how the host is reached, the Gate that lists it, this browser's scope. */
  const rowDetail = (row: (typeof rows)[number]): string => {
    if (row.kind === "gate") return `${row.host.gateHost} · ${t("machines.gate.listed")}`;
    if (row.kind === "active") return row.detail;
    const listed = row.gateHost ? `${row.gateHost.gateHost} · ${t("machines.gate.thisDevice", { scope: row.saved.scope })} · ` : "";
    return listed + cacheSummary(row.cache);
  };

  return (
    <section className="hv-s6" aria-label={t("machinesTitle")}>
      <div className="hv-s6-inner">
        <header className="hv-s6-head">
          <div className="min-w-0">
            <h1 className="hv-s6-title">{t("machinesTitle")}</h1>
            {/* §9.3: the three-sentence trust paragraph folds to one line; the cache badge and the
                "Last reported" row detail carry the rest. */}
            <p className="hv-s6-sub">{t("machines.subtitleOne")}</p>
          </div>
          <div className="hv-s6-actions">
            <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />} disabled={!canCheck || busy}
              onClick={() => void checkAgain()}>{t("machines.checkAgain")}</Button>
            {/* S2d: the pairing entry opens the stepper, not a notice (§8.5). */}
            {!OPERATOR && (
              <Button variant="secondary" size="sm" icon={<Plug size={14} aria-hidden="true" />} onClick={pairHere}>{t("machines.pairHost")}</Button>
            )}
          </div>
        </header>

        {/* §8.5: three cards, one action each — the card is never the button (a11y §10). */}
        <div className="hv-s6-cards">
          <StatCard testId="s6-stat-connected" value={connectedCount} label={t("machines.stat.connected")}
            action={{ label: t("openWorkbench"), onSelect: () => onSwitchView("workspaces") }} />
          <StatCard testId="s6-stat-saved" value={savedCount} label={t("machines.stat.saved")}
            action={savedCount === 0
              ? (OPERATOR ? undefined : { label: t("machines.pairHost"), onSelect: pairHere })
              : { label: t("machines.stat.openFirst"), disabled: !firstSaved, onSelect: () => {
                  if (!firstSaved || firstSaved.kind !== "saved") return;
                  openSaved(firstSaved.saved.gate, firstSaved.saved.deviceId);
                } }} />
          <StatCard testId="s6-stat-unreachable" value={unreachableCount} label={t("machines.stat.unreachable")}
            action={{ label: t("machines.checkAgain"), disabled: state.status !== "online" || busy, onSelect: () => void checkAgain() }} />
        </div>

        <ConnectionLine active={active} state={state} />

        {/* Hai lựa chọn của view trên một dòng; câu giải thích nằm ở tooltip thay vì chiếm chỗ. */}
        <div className="hv-s6-toolbar">
          <div className="hv-s6-seg" role="group" aria-label={t("machines.panesShown")} title={t("machines.filterNote")}>
            <span className="hv-s6-toolbar-label">{t("machines.showLabel")}</span>
            {FILTERS.map((filter) => (
              <button key={filter.value} type="button" className="hv-s6-chip" aria-pressed={prefs.paneFilter === filter.value}
                onClick={() => setPref(PANE_FILTER_KEY, filter.value)}>{t(filter.label)}</button>
            ))}
          </div>
          <div className="hv-s6-seg" role="group" aria-label={t("machines.runtimeAria")}
            title={prefs.defaultBackend ? t("machines.runtimeUsed") : t("machines.runtimeNone")}>
            <span className="hv-s6-toolbar-label">{t("machines.runtimeLabel")}</span>
            {(["hc", "tui"] as DefaultBackend[]).map((backend) => (
              <button key={backend} type="button" className="hv-s6-chip" aria-pressed={prefs.defaultBackend === backend}
                onClick={() => setPref(DEFAULT_BACKEND_KEY, backend)}>{backend === "hc" ? "herdr-core" : "Herdr TUI"}</button>
            ))}
          </div>
        </div>

        {notice && <p role="status" className="hv-s6-notice">{notice}</p>}
        {saved.length === 0 && !OPERATOR && (
          <p className="hv-s6-note" data-testid="s6-gate-none">
            {t("machines.gate.none")}{" "}
            <button type="button" className="hv-s6-link" onClick={pairHere}>{t("machines.pairHost")}</button>
          </p>
        )}
        {gateRoster.checking && gateRoster.probes.length === 0 && <p role="status" className="hv-s6-note">{t("machines.gate.checking")}</p>}
        {failedProbes.map((probe) => (
          <p key={probe.gate} role="status" className="hv-s6-note" data-testid="s6-gate-failed">
            {t("machines.gate.probeFailed", { gate: gateHostOf(probe.gate), error: probe.ok ? "" : probe.error })}
          </p>
        ))}

        {/* §3.8: loading is three 56 px rows, empty is one line plus one action, error is a danger line. */}
        {connecting && drawn.length === 0 ? (
          <>
            <table className="hv-s6-table" aria-busy="true" aria-label={t("machines.loadingAria")}>
              <thead><HostHead /></thead>
              <tbody>{[0, 1, 2].map((index) => <tr key={index} className="hv-s6-skeleton"><td colSpan={3} /></tr>)}</tbody>
            </table>
            {/* S2d: the phone frame swaps the skeleton table for Row-sized kit skeletons. */}
            <div className="hv-s6-rows"><Loading rows={3} testId="s6-rows-loading" /></div>
          </>
        ) : drawn.length === 0 ? (
          <Empty message={t("machines.empty")} testId="s6-empty" action={OPERATOR
            ? <button type="button" className="hv-s6-link" disabled={!canCheck || busy} onClick={() => void checkAgain()}>{t("machines.checkAgain")}</button>
            : <button type="button" className="hv-s6-link" onClick={pairHere}>{t("machines.pairHost")}</button>} />
        ) : (
          <>
          <table className="hv-s6-table" aria-label={t("machines.tableAria")}>
            <thead><HostHead /></thead>
            <tbody>
              {drawn.map((row) => {
                const index = drawn.findIndex((item) => item.key === row.key);
                const panes = row.kind === "active" ? filteredPanes(row.panes) : [];
                const hidden = isHidden(rows, prefs.hidden, row.key);
                const label = rowLabel(row);
                return (
                  <tr key={row.key} className="hv-s6-tr" data-kind={row.kind} data-health={row.health}>
                    <td className="hv-s6-td-name"><div className="hv-s6-cell-name">
                      {row.kind === "active" ? <Laptop size={14} aria-hidden="true" /> : <Globe size={14} aria-hidden="true" />}
                      <h2 className="hv-s6-row-title">
                        {onOpenMachine && row.kind !== "gate" ? (
                          <button type="button" className="hv-s6-link" data-testid="s6-row-detail"
                            aria-label={t("explorer4.detail.openDetail", { name: label })}
                            onClick={() => onOpenMachine(hostNodeId(row.key))}>{label}</button>
                        ) : label}
                      </h2>
                      {row.kind === "active" && <ConnectionPathMark active={row.active} />}
                      {row.kind === "saved" && row.cache && <Badge size="sm" tone="neutral">{t("machines.cached")}</Badge>}
                      {row.kind === "gate" && <Badge size="sm" tone="neutral">{t("machines.gate.notPaired")}</Badge>}
                      <span className="hv-s6-row-detail">
                        <Parts text={rowDetail(row)} />
                      </span>
                    </div></td>
                    <td className="hv-s6-td-status"><div className="hv-s6-cell-status">
                      <span className="hv-s6-state" data-health={row.health}>
                        <span aria-hidden="true">{row.health === "online" ? "\u25CF" : row.health === "offline" ? "\u00D7" : "?"}</span>{" "}
                        {t(HEALTH_KEY[row.health])}
                      </span>
                      <span className="hv-s6-row-actions">
                        {row.kind === "active" ? (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => onSwitchView("workspaces")}>{t("openWorkbench")}</Button>
                            <Button variant="ghost" size="sm" icon={<EyeOff size={13} aria-hidden="true" />} disabled
                              title={t("machines.hideActiveHint")}>{t("machines.hide")}</Button>
                          </>
                        ) : (
                          <>
                            {row.kind === "saved"
                              ? <Button variant="primary" size="sm" onClick={() => openSaved(row.saved.gate, row.saved.deviceId)}>{t("machines.openHost")}</Button>
                              : !OPERATOR && <Button variant="secondary" size="sm" onClick={pairHere}>{t("machines.pairHost")}</Button>}
                            <Button variant="ghost" size="sm" aria-label={t("machines.showHideAria", { action: hidden ? t("machines.showLabel") : t("machines.hide"), label })}
                              icon={hidden ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
                              onClick={() => setPref(HIDDEN_MACHINES_KEY, toggleHidden(rows, prefs.hidden, row.key))}>
                              {hidden ? t("machines.showLabel") : t("machines.hide")}
                            </Button>
                          </>
                        )}
                        <Button variant="ghost" size="sm" aria-label={t("machines.moveUpAria", { label })} icon={<ArrowUp size={13} aria-hidden="true" />}
                          disabled={index === 0} onClick={() => setPref(MACHINE_ORDER_KEY, moveRow(drawn, prefs.order, row.key, -1))} />
                        <Button variant="ghost" size="sm" aria-label={t("machines.moveDownAria", { label })} icon={<ArrowDown size={13} aria-hidden="true" />}
                          disabled={index === drawn.length - 1} onClick={() => setPref(MACHINE_ORDER_KEY, moveRow(drawn, prefs.order, row.key, 1))} />
                      </span>
                    </div></td>
                    <td className="hv-s6-td-panes">
                      {row.kind === "active" ? (
                        panes.length > 0 ? (
                          <PaneSummary panes={panes} metaByKey={state.metaByKey} openable={openable}
                            confirmed={(pane) => paneConfirmed(state, pane)} onOpenPane={onOpenPane}
                            onShowAll={onOpenMachine ? () => onOpenMachine(hostNodeId(row.key)) : undefined} />
                        ) : <p className="hv-s6-row-empty">{t("machines.noPaneMatches")}</p>
                      ) : row.kind === "gate" ? (
                        <p className="hv-s6-row-empty">{t("machines.gate.pairToSee")}</p>
                      ) : (
                        row.cache && row.cache.panes.length > 0 && (
                          <p className="hv-s6-row-empty">
                            {t("machines.lastPanes", { names: row.cache.panes.filter((pane) => prefs.paneFilter === "all" || pane.backend === prefs.paneFilter).slice(0, 6).map((pane) => pane.label).join(", ") || t("machines.noneInFilter") })}
                          </p>
                        )
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {/* S2d (§8.5): under 560 px the same rows are kit Rows — 40 px on coarse frames, the
              health glyph and word together, Open and Hide-Show always within reach. The table
              above is hidden by CSS, not re-rendered. */}
          <div className="hv-s6-rows">
            {drawn.map((row) => {
              const hidden = isHidden(rows, prefs.hidden, row.key);
              const openRow = row.kind === "active" ? () => onSwitchView("workspaces")
                : row.kind === "saved" ? () => openSaved(row.saved.gate, row.saved.deviceId) : pairHere;
              return (
                <Row
                  key={row.key}
                  state={HEALTH_ROW_STATE[row.health]}
                  label={rowLabel(row)}
                  meta={t(HEALTH_KEY[row.health])}
                  onPick={openRow}
                  actions={row.kind !== "active" ? (<>
                    {onOpenMachine && row.kind !== "gate" && (
                      <RowAction testId="s6-row-detail" label={t("explorer4.openDetails")} icon={<Info size={13} aria-hidden="true" />} onSelect={() => onOpenMachine(hostNodeId(row.key))} />
                    )}
                    <RowAction testId="s6-row-open" label={t(row.kind === "saved" ? "machines.openHost" : "machines.pairHost")} icon={<ArrowUpRight size={13} aria-hidden="true" />} onSelect={openRow} />
                    <RowAction testId="s6-row-hide" label={hidden ? t("machines.showLabel") : t("machines.hide")}
                      icon={hidden ? <Eye size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
                      onSelect={() => setPref(HIDDEN_MACHINES_KEY, toggleHidden(rows, prefs.hidden, row.key))} />
                  </>) : (
                    <RowAction testId="s6-row-open" label={t("openWorkbench")} icon={<ArrowUpRight size={13} aria-hidden="true" />} onSelect={openRow} />
                  )}
                />
              );
            })}
          </div>
          </>
        )}
        {hiddenShown > 0 && (
          <p className="hv-s6-note">
            {t(hiddenShown === 1 ? "machines.hiddenOne" : "machines.hiddenMany", { n: hiddenShown })}{" "}
            <button type="button" className="hv-s6-link" onClick={() => setPref(HIDDEN_MACHINES_KEY, [])}>{t("machines.showAll")}</button>
          </p>
        )}
        <MachineDetail />
        <p className="hv-s6-note">
          {waiting > 0 ? `${t(waiting === 1 ? "machines.waitingCount" : "machines.waitingCountMany", { n: waiting })} ` : ""}
          {view === "workspaces" ? t("machines.workbenchNote") : t("machines.switchNote")}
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
