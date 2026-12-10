import { useEffect, useMemo, useState } from "react";
import { Plug, RefreshCw } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import "@/styles/kit.css";
import "@/styles/s6.css";
import { Empty, ErrorState, Loading, StatCard } from "@/components/kit";
import { type HostId } from "@/lib/client/hosts";
import { notifyError } from "@/lib/client/notify";
import { useDialogs } from "@/components/DialogHost";
import { gateHostOf } from "@/lib/client/cloudHosts";
import {
  DEFAULT_BACKEND_KEY, HIDDEN_MACHINES_KEY, MACHINE_ORDER_KEY, PANE_FILTER_KEY,
  activeHealth, fleetRows, orderRows, paneConfirmed, readDefaultBackend, readPaneFilter,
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
import { hostLabelOf } from "@/lib/client/hosts";
import { hostsConnected } from "@/lib/client/fleet-counts";
import { connectSaved, useHostCacheWriter, useMachineSources } from "@/components/explorer/useMachineSources";
import { machineTableRows, rowHealth, tableRowHidden, toggleTableHidden, visibleTableRows } from "@/lib/client/machines-table";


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
  onOpenPaneAt?: (host: HostId, key: string) => void;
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
        onOpenPaneAt={props.onOpenPaneAt}
        onBack={props.onBack ?? (props.onOpenMachine ? undefined : () => props.onSwitchView("machines"))}
        onOpenWorkbench={() => props.onSwitchView("workspaces")}
      />
    );
  }
  return <MachinesList {...props} />;
}

function MachinesList({ view, onSwitchView, onOpenPane, onOpenPaneAt, onOpenMachine }: MachinesViewProps) {
  const { t } = useT();
  const prefs = usePrefs();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // S2d: the view's "Pair a device" entries open the one connection dialog (DialogHost, §14 A1) with the
  // stepper starting where the user is; "Open Machines" lands back here.
  const dialogs = useDialogs();
  const pairHere = () => dialogs.open({ kind: "connection", pairFirst: true });
  // Đợt 4d: the same sources and machine list as the sidebar (`MachineExplorer`): one row per machine.
  // Đợt 5: every connected host is here at once, each on its own session.
  const { active, hosts, saved, cached, nodes, waitingKeys } = useMachineSources();
  // Đợt 4c: herdgate's roster names the hosts and adds the ones this browser has not paired yet.
  const gateRoster = useGateRoster(saved);
  const hostRowsAll = useMemo(() => fleetRows({ fleet: hosts.map((item) => ({ active: item.active, state: item.state })), saved, cached, gate: gateRoster.probes }), [hosts, saved, cached, gateRoster.probes]);
  const rows = useMemo(() => machineTableRows(nodes, hostRowsAll), [nodes, hostRowsAll]);
  const failedProbes = gateRoster.probes.filter((probe) => !probe.ok);
  const online = hosts.filter((item) => item.state.status === "online");
  const shown = hosts.find((item) => item.active === active) ?? hosts[0];

  // Remember every cloud host's confirmed inventory for the roster's "last reported" line (E02).
  useHostCacheWriter(hosts);

  const openSaved = (gate: string, deviceId: string) => {
    setNotice(null);
    // Loaded by exact Gate + device at click time (inside `connectSaved`): the secret never sits in
    // this component's state. The host joins the fleet; nothing else is closed.
    setBusy(true);
    if (connectSaved({ gate, deviceId }) === "gone") {
      setNotice(t("machines.deviceGone"));
      notifyError(null, { what: "machines.deviceGone" }); // S3c: one toast, deduped for 10 s.
    }
    setBusy(false);
  };

  const canCheck = online.length > 0 || saved.length > 0;
  const checkAgain = async () => {
    if (!canCheck) return;
    setBusy(true);
    setNotice(null);
    try {
      // The Gate roster is re-read even with no host online; each online host's inventory with it.
      const roster = gateRoster.refresh();
      if (online.length === 0) {
        await roster;
        return;
      }
      await Promise.all([...online.map((item) => item.host.refresh()), roster]);
      // A re-read that comes back empty is not "online": the rows' health follows the inventory.
      const stale = hosts.filter((item) => item.state.status === "online" && activeHealth(item.state) !== "online");
      if (stale.length > 0) setNotice(t("machines.inventoryStale"));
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
  const waiting = waitingKeys.size;
  const connecting = hosts.some((item) => item.state.status === "connecting" || item.state.status === "reconnecting");

  // S2d (§8.5): three StatCards over the roster — the connected hosts, the saved ones, the ones this
  // browser cannot reach. Each card is the row count it names, so the numbers and the table agree.
  // D05: the cards count *hosts* only. A herdr-core machine is its own row and its own unit; it used to
  // be added into "Connected" and "Unreachable", so two hosts and two machines read as four connected.
  const hostRows = rows.filter((row) => row.kind === "gate" || row.node.kind !== "fleet");
  const connectedCount = hostRows.filter((row) => row.kind === "node" && row.node.kind === "herdr" && row.node.state === "online").length;
  const savedCount = rows.filter((row) => row.kind === "node" && row.node.kind === "saved").length;
  const unreachableCount = hostRows.filter((row) => { const health = rowHealth(row); return health === "offline" || health === "unknown"; }).length;
  // "Host kết nối n/N": the denominator is every host the roster knows. While a Gate is still being asked,
  // or one did not answer, the hosts only that Gate knows are missing — the total is unconfirmed, not N.
  const hostsKnown = hostsConnected(connectedCount, gateRoster.checking || failedProbes.length > 0 ? null : hostRows.length);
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
            <Button variant="secondary" size="sm" icon={<Plug size={14} aria-hidden="true" />} onClick={pairHere}>{t("machines.pairHost")}</Button>
          </div>
        </header>

        {/* §8.5: three cards, one action each — the card is never the button (a11y §10).
            These three opt into the kit's `catalog` tier (`components/stat-card`): the number rolls to its
            new count while assistive tech hears only the final one, and `loading` holds the card at its
            exact size while a Gate is still being asked and the denominator is unknown — the label says
            "unconfirmed" in words rather than drawing a total nobody measured. */}
        <div className="hv-s6-cards">
          <StatCard variant="catalog" testId="s6-stat-connected" value={hostsKnown.known === null ? hostsKnown.online : `${hostsKnown.online}/${hostsKnown.known}`}
            label={hostsKnown.known === null ? t("fleet.hostsConnectedOpen", { n: hostsKnown.online }) : t("machines.stat.connected")}
            loading={gateRoster.checking && hostRows.length === 0}
            action={{ label: t("openWorkbench"), onSelect: () => onSwitchView("workspaces") }} />
          <StatCard variant="catalog" testId="s6-stat-saved" value={savedCount} label={t("machines.stat.saved")}
            action={savedCount === 0
              ? { label: t("machines.pairHost"), onSelect: pairHere }
              : { label: t("machines.stat.openFirst"), disabled: !firstSaved, onSelect: () => {
                  const host = firstSaved?.kind === "node" ? firstSaved.node.saved : null;
                  if (host) openSaved(host.gate, host.deviceId);
                } }} />
          <StatCard variant="catalog" testId="s6-stat-unreachable" value={unreachableCount} label={t("machines.stat.unreachable")}
            action={{ label: t("machines.checkAgain"), disabled: online.length === 0 || busy, onSelect: () => void checkAgain() }} />
        </div>

        {/* Đợt 5: one line per connected host — the host on screen first, then local, then the paired ones in saved order. */}
        {[...hosts].sort((a, b) => Number(b === shown) - Number(a === shown)).map((item) => (
          <ConnectionLine key={item.host.id} active={item.active} state={item.state}
            name={hosts.length > 1 ? hostLabelOf(item.host, t("machines.localHost")) : undefined} />
        ))}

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
        {saved.length === 0 && (
          <p className="hv-s6-note" data-testid="s6-gate-none">
            {t("machines.gate.none")}{" "}
            <button type="button" className="hv-s6-link" onClick={pairHere}>{t("machines.pairHost")}</button>
          </p>
        )}
        {gateRoster.checking && gateRoster.probes.length === 0 && <p role="status" className="hv-s6-note">{t("machines.gate.checking")}</p>}
        {/* A Gate that could not answer is an error, said the way the rest of the app says one — and the way
            the Herdr machine list already says its own. The re-read is the page's own. */}
        {failedProbes.map((probe) => (
          <ErrorState
            key={probe.gate}
            what={t("machines.gate.probeFailedWhat", { gate: gateHostOf(probe.gate) })}
            why={probe.ok ? undefined : probe.error}
            testId="s6-gate-failed"
          />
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
          <Empty message={t("machines.empty")} testId="s6-empty"
            action={<button type="button" className="hv-s6-link" onClick={pairHere}>{t("machines.pairHost")}</button>} />
        ) : (
          // Đợt 4d: cùng danh sách máy với sidebar — mỗi máy một hàng, thao tác herdr-core trong menu ⋯.
          <MachinesTable rows={rows} drawn={drawn} active={active} fleet={hosts} onOpenPaneAt={onOpenPaneAt} order={prefs.order} hidden={prefs.hidden} paneFilter={prefs.paneFilter}
            onSetOrder={(order) => setPref(MACHINE_ORDER_KEY, order)}
            onToggleHidden={(key) => setPref(HIDDEN_MACHINES_KEY, toggleTableHidden(rows, prefs.hidden, key))}
            onOpenPane={onOpenPane} onOpenWorkbench={() => onSwitchView("workspaces")} onOpenMachine={onOpenMachine}
            onOpenSaved={openSaved} onPair={pairHere} onNotice={setNotice} />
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
        {/* A fleet's lines above already carry each host's own detail; one host keeps its footnote. */}
        {hosts.length === 1 && hosts[0]!.state.detail && hosts[0]!.state.status !== "online" && (
          <p className="hv-s6-note" role="status">{hosts[0]!.state.detail}</p>
        )}
      </div>
    </section>
  );
}

