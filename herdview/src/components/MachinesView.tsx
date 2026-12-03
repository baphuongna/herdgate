import { useEffect, useMemo, useState } from "react";
import { Plug, RefreshCw } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import "@/styles/kit.css";
import "@/styles/s6.css";
import { Empty, Loading, StatCard } from "@/components/kit";
import { session } from "@/lib/client/session";
import { notifyError } from "@/lib/client/notify";
import { browserCredentialStorage, type CloudDevice } from "@/lib/client/cloudCredentials";
import { gateHostOf, savedDevice } from "@/lib/client/cloudHosts";
import { cloudOpener } from "@/lib/client/cloudTransport";
import { useDialogs } from "@/components/DialogHost";
import {
  DEFAULT_BACKEND_KEY, HIDDEN_MACHINES_KEY, MACHINE_ORDER_KEY, PANE_FILTER_KEY,
  activeHealth, hostRows, orderRows, paneConfirmed, readDefaultBackend, readPaneFilter, rememberOpenedHost,
  type DefaultBackend, type PaneFilter,
} from "@/lib/client/machines";
import { getPref, setPref, subscribePrefs } from "@/lib/client/prefs";
import { useT, type MessageKey } from "@/lib/i18n";
import type { AppView } from "@/components/CommandPalette";
import { ConnectionLine } from "@/components/machines/ConnectionLine";
// Round 4: the machine detail page and the cache writer it shares with the Explorer rail.
import { MachinePage } from "@/components/machines/MachinePage";
// Đợt 4d: the table draws the sidebar's own machine list; herdr-core actions live in each row's ⋯ menu.
import { MachinesTable, HostHead } from "@/components/machines/MachinesTable";
import { useGateRoster } from "@/components/machines/useGateRoster";
import { useHostCacheWriter, useMachineSources } from "@/components/explorer/useMachineSources";
import { machineTableRows, rowHealth, tableRowHidden, toggleTableHidden, visibleTableRows } from "@/lib/client/machines-table";

const OPERATOR = import.meta.env.VITE_HERDVIEW_OPERATOR === "1";

const FILTERS: Array<{ value: PaneFilter; label: MessageKey }> = [
  { value: "all", label: "machines.filterAllPanes" },
  { value: "tui", label: "machines.filterTui" },
  { value: "hc", label: "machines.filterHc" },
];
/**
 * The prefs this view reads. `prefs.ts` notifies on every write made in this tab; a change in another
 * tab arrives as the browser's own `storage` event, which is listened for here as well.
 */
function usePrefs() {
  // The counter re-renders on any write; the saved-host list itself comes from `useMachineSources`.
  const [, bump] = useState(0);
  useEffect(() => subscribePrefs(() => bump((n) => n + 1)), []);
  useEffect(() => {
    const reread = () => bump((n) => n + 1);
    globalThis.addEventListener?.("storage", reread);
    return () => globalThis.removeEventListener?.("storage", reread);
  }, []);
  return {
    order: getPref<string[]>(MACHINE_ORDER_KEY, []),
    hidden: getPref<string[]>(HIDDEN_MACHINES_KEY, []),
    defaultBackend: readDefaultBackend(getPref<string>(DEFAULT_BACKEND_KEY, "")),
    paneFilter: readPaneFilter(getPref<string>(PANE_FILTER_KEY, "all")),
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
  /** The panes waiting on the user (App's roster) — the same set the sidebar counts. */
  waitingKeys?: ReadonlySet<string>;
}

const NO_WAITING: ReadonlySet<string> = new Set();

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

function MachinesList({ view, onSwitchView, onOpenPane, onOpenMachine, waitingKeys }: MachinesViewProps) {
  const { t } = useT();
  const prefs = usePrefs();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // S2d: the view's "Pair a device" entries open the one connection dialog (DialogHost, §14 A1) with the
  // stepper starting where the user is; "Open Machines" lands back here.
  const dialogs = useDialogs();
  const pairHere = () => dialogs.open({ kind: "connection", pairFirst: true });
  // Đợt 4d: the same sources and machine list as the sidebar (`MachineExplorer`): one row per machine.
  const { state, active, saved, cached, nodes } = useMachineSources(waitingKeys ?? NO_WAITING);
  // Đợt 4c: herdgate's roster names the hosts and adds the ones this browser has not paired yet.
  const gateRoster = useGateRoster(saved);
  const hosts = useMemo(() => hostRows({ active, state, saved, cached, gate: gateRoster.probes }), [active, state, saved, cached, gateRoster.probes]);
  const rows = useMemo(() => machineTableRows(nodes, hosts), [nodes, hosts]);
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

  const drawn = visibleTableRows(orderRows(rows, prefs.order), prefs.hidden);
  const hiddenShown = rows.filter((row) => tableRowHidden(row, prefs.hidden)).length;
  const waiting = state.terminals.filter((pane) => pane.status?.state === "blocked" && paneConfirmed(state, pane)).length;
  const connecting = state.status === "connecting" || state.status === "reconnecting";

  // S2d (§8.5): three StatCards over the roster — the open host, the saved ones, the ones this
  // browser cannot reach. Each card is the row count it names, so the numbers and the table agree.
  const connectedCount = rows.filter((row) => row.kind === "node" && row.node.state === "online").length;
  const savedCount = rows.filter((row) => row.kind === "node" && row.node.kind === "saved").length;
  const unreachableCount = rows.filter((row) => { const health = rowHealth(row); return health === "offline" || health === "unknown"; }).length;
  const firstSaved = drawn.find((row) => row.kind === "node" && row.node.kind === "saved" && row.node.saved) ?? null;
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
                  const host = firstSaved?.kind === "node" ? firstSaved.node.saved : null;
                  if (host) openSaved(host.gate, host.deviceId);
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
          // Đợt 4d: cùng danh sách máy với sidebar — mỗi máy một hàng, thao tác herdr-core trong menu ⋯.
          <MachinesTable rows={rows} drawn={drawn} active={active} order={prefs.order} hidden={prefs.hidden} paneFilter={prefs.paneFilter}
            onSetOrder={(order) => setPref(MACHINE_ORDER_KEY, order)}
            onToggleHidden={(key) => setPref(HIDDEN_MACHINES_KEY, toggleTableHidden(rows, prefs.hidden, key))}
            onOpenPane={onOpenPane} onOpenWorkbench={() => onSwitchView("workspaces")} onOpenMachine={onOpenMachine}
            onOpenSaved={openSaved} onPair={OPERATOR ? undefined : pairHere} onNotice={setNotice} />
        )}
        {hiddenShown > 0 && (
          <p className="hv-s6-note">
            {t(hiddenShown === 1 ? "machines.hiddenOne" : "machines.hiddenMany", { n: hiddenShown })}{" "}
            <button type="button" className="hv-s6-link" onClick={() => setPref(HIDDEN_MACHINES_KEY, [])}>{t("machines.showAll")}</button>
          </p>
        )}
        <p className="hv-s6-note">
          {waiting > 0 ? `${t(waiting === 1 ? "machines.waitingCount" : "machines.waitingCountMany", { n: waiting })} ` : ""}
          {view === "workspaces" ? t("machines.workbenchNote") : t("machines.switchNote")}
        </p>
        {state.detail && state.status !== "online" && <p className="hv-s6-note" role="status">{state.detail}</p>}
      </div>
    </section>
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
