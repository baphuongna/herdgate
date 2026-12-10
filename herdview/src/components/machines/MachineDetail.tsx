import { useEffect, useState } from "react";
import { Plus, RefreshCw, Server } from "lucide-react";
import { Badge } from "@tavrix/components/badge/index";
import "@tavrix/components/badge/index.css";
import { Button } from "@tavrix/components/button/index";
import "@tavrix/components/button/index.css";
import { Dialog } from "@tavrix/components/dialog/index";
import "@tavrix/components/dialog/index.css";
import { Empty, ErrorState } from "@/components/kit";
import { opAvailable } from "@/components/workbench/availability";
import { MachineDialog, type MachineDialogRequest } from "@/components/machines/MachineDialog";
import { Parts } from "@/components/machines/ConnectionLine";
import {
  identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, parseMachineList,
  sinceLine, targetLine, type HcMachineView,
} from "@/lib/client/s6-machines-rpc";
import { useHost, useSession, type HostId, type HostSession } from "@/lib/client/hosts";
import { useT, type MessageKey } from "@/lib/i18n";
import "@/styles/s6c.css";

/**
 * S6c (E06/E10): the connected herdr-core's own machine fleet. The state words come only from
 * `machine.list` (and hc's own `machine.*` events via the session refresh): nothing here is inferred
 * from this browser's cache, and hc 0.1.21 reports no CPU/RAM/disk, so none is shown or claimed.
 *
 * UX7 (§2.7): the fleet is no longer a second card inside the Machines view. It is a 480 px dialog
 * (the same `Dialog` the rest of the shell uses, with an opaque surface — see fix-u2), opened from
 * the Machines table. Every `machine.add|connect|rename|rm` flow and the identity confirm are
 * unchanged; only where they are drawn moved.
 */
export function useHcMachines(): { machines: HcMachineView[]; error: string | null; reload: () => void } {
  const session = useHost();
  const state = useSession();
  const [machines, setMachines] = useState<HcMachineView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const hcOnline = state.status === "online" && !!state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online);
  useEffect(() => {
    // An offline hc clears the rows: a fleet this browser saw earlier is not a claim about now.
    if (!hcOnline) {
      setMachines([]);
      setError(null);
      return;
    }
    let alive = true;
    session.rpc("hc", "machine.list").then(
      (result) => { if (alive) { setMachines(parseMachineList(result)); setError(null); } },
      (err: unknown) => { if (alive) setError(err instanceof Error ? err.message : String(err)); },
    );
    return () => { alive = false; };
  }, [hcOnline, state.snapshotAt, tick]);
  return { machines, error, reload: () => setTick((n) => n + 1) };
}

/**
 * Đợt 5: every fleet host's herdr-core machines, read once per inventory of that host, for tables
 * that draw rows of several hosts at once. A host whose hc is offline has no rows.
 */
export function useFleetMachines(hosts: readonly { host: HostSession; state: { status: string; hello: { backends: { backend: string; online: boolean }[] } | null; snapshotAt: number | null } }[]): {
  byHost: ReadonlyMap<HostId, HcMachineView[]>;
  reload: () => void;
} {
  const [rows, setRows] = useState<Record<string, HcMachineView[]>>({});
  const [tick, setTick] = useState(0);
  const stamp = hosts.map(({ host, state }) => `${host.id}:${state.snapshotAt}:${state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online) ? 1 : 0}:${state.status}`).join("|");
  useEffect(() => {
    let alive = true;
    const online = hosts.filter(({ state }) => state.status === "online" && !!state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online));
    void Promise.all(online.map(async ({ host }) => {
      try {
        return [host.id, parseMachineList(await host.rpc("hc", "machine.list"))] as const;
      } catch {
        return [host.id, []] as const;
      }
    })).then((entries) => {
      if (!alive) return;
      const offline = Object.fromEntries(hosts.filter(({ host }) => !online.some((item) => item.host === host)).map(({ host }) => [host.id, []]));
      setRows({ ...offline, ...Object.fromEntries(entries) });
    });
    return () => { alive = false; };
    // `stamp` carries the identities that matter; `hosts` changes identity on every inventory.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp, tick]);
  return { byHost: new Map(Object.entries(rows)), reload: () => setTick((n) => n + 1) };
}

/** What "Connect now" last heard from hc for one machine, or why it heard nothing. */
interface ConnectInfo {
  name: string;
  view: HcMachineView | null;
  error: string | null;
}

/** Marks for hc's four states; the word beside the mark always stays (never colour alone). */
const STATE_GLYPH: Record<string, string> = { connected: "\u25CF", connecting: "\u25D0", needs_login: "\u26BF", unreachable: "\u00D7" };
/** The four words §2.7 names, translated; any other state hc reports passes through as hc said it. */
const STATE_KEY: Record<string, MessageKey> = {
  connected: "machines.connected", connecting: "machines.connecting",
  needs_login: "machines.needsLogin", unreachable: "machines.unreachable",
};

/** The state a machine reports, as a mark and its word. */
export function MachineState({ state }: { state: string }) {
  const { t } = useT();
  const key = STATE_KEY[state];
  return (
    <span className="hv-s6c-state" data-state={state}>
      <span aria-hidden="true">{STATE_GLYPH[state] ?? "?"}</span> {key ? t(key) : machineStateWord(state) || state}
    </span>
  );
}

export function MachineDetail() {
  const session = useHost();
  const { t } = useT();
  const state = useSession();
  const { machines, error, reload } = useHcMachines();
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<MachineDialogRequest | null>(null);
  const [connect, setConnect] = useState<ConnectInfo | null>(null);
  const [connecting, setConnecting] = useState(false);
  // One gate for every machine write: the hc backend online, act scope, a current snapshot.
  const writeGate = opAvailable(state, "machine.add", session.canAct, "hc");
  const writable = writeGate === "ok";
  const hcOnline = state.status === "online" && !!state.hello?.backends.some((backend) => backend.backend === "hc" && backend.online);

  const dial = async (machine: HcMachineView) => {
    if (connecting || !writable) return;
    setConnecting(true);
    setConnect(null);
    try {
      // machine.connect answers the machine's line: its state, host, hc version, and why when it
      // could not come up. Drawn as hc said it — no fingerprint exists to check.
      const view = parseMachine(await session.connectMachine(machine.name));
      setConnect({ name: machine.name, view, error: view ? null : "hc's answer did not name its identity fields." });
    } catch (err) {
      setConnect({ name: machine.name, view: null, error: err instanceof Error ? err.message : String(err) });
    } finally {
      setConnecting(false);
      reload();
    }
  };

  return (
    <div className="hv-s6c" data-testid="s6c-machines" data-open={open || undefined}>
      <p className="hv-s6c-open">
        <Button variant="secondary" size="sm" icon={<Server size={14} aria-hidden="true" />} disabled={!hcOnline}
          aria-keyshortcuts="Meta+3 Control+3"
          onClick={() => setOpen(true)} title={hcOnline ? t("machines.hcFleetHint") : t("machines.noHc")}>
          {t("machines.hcFleet")}{machines.length > 0 ? ` (${machines.length})` : ""}
        </Button>
        <span className="hv-s6c-note">
          {t("machines.hcFleetNote")}
          {!writable && writeGate.reason ? ` ${t("machines.gateUnavailable", { reason: writeGate.reason })}` : ""}
        </span>
      </p>
      {/* One layer at a time (§3.3): the fleet list yields to the add/rename/remove dialog. */}
      <Dialog
        open={open && request === null}
        onOpenChange={setOpen}
        title={t("machines.hcFleet")}
        description={t("machines.hcFleetDesc")}
        className="hv-s6c-dialog"
        closeLabel={t("common.close")}
        footer={<Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{t("common.close")}</Button>}
      >
        <div className="hv-s6c-body">
          <div className="hv-s6c-head">
            <Button variant="primary" size="sm" icon={<Plus size={14} aria-hidden="true" />}
              disabled={!writable} title={writable ? t("machines.addSshHint") : writeGate.reason}
              onClick={() => setRequest({ mode: "add" })}>{t("machines.addSsh")}</Button>
            <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />}
              onClick={() => reload()}>{t("machines.refreshMachines")}</Button>
          </div>
          <p className="hv-s6c-note">
            {t("machines.noCpuNote")}
            {!writable && writeGate.reason ? ` ${t("machines.gateUnavailable", { reason: writeGate.reason })}` : ""}
          </p>
          {/* The same error shape the rest of the app draws (kit `ErrorState`): one sentence for what
              failed, one for why, and the list's own re-read as the next step. */}
          {error && (
            <ErrorState
              what={t("machines.listUnavailable")}
              why={t("machines.listError", { error })}
              next={{ label: t("machines.refreshMachines"), onSelect: () => reload() }}
              testId="s6c-fleet-error"
            />
          )}
          {/* The kit's own empty state, not a bare paragraph: it carries the role and the words the rest of
              the app's empty states carry. `.hv-s6c-empty` stays on the wrapper because `s6c-machines` waits
              on that class to know the dialog finished reading. */}
          {machines.length === 0 && !error && (
            <div className="hv-s6c-empty">
              <Empty message={t("machines.fleetEmpty")} testId="s6c-fleet-empty" />
            </div>
          )}
          <ul className="hv-s6c-rows">
            {machines.map((machine) => (
              <li key={machine.id} className="hv-s6c-row" data-state={machine.state || undefined} data-testid="s6c-machine">
                <span className="hv-s6c-name">{machine.name}</span>
                {machine.state && <MachineState state={machine.state} />}
                {machine.temporary && <Badge size="sm" tone="neutral">{t("machines.temporary")}</Badge>}
                <span className="hv-s6c-field">{targetLine(machine)}</span>
                {machine.session && <span className="hv-s6c-field">session {machine.session}</span>}
                <span className="hv-s6c-field">hc {machine.version}</span>
                {machine.why && <span className="hv-s6c-field">why: {machine.why}</span>}
                {sinceLine(machine.sinceMs) && <span className="hv-s6c-field">{sinceLine(machine.sinceMs)}</span>}
                {machine.keepsRunningAfterLogout !== null && (
                  <span className="hv-s6c-field">{machine.keepsRunningAfterLogout ? "keeps running after logout" : "no logout protection observed"}</span>
                )}
                {machine.logoutLingerUser && <span className="hv-s6c-field">linger user {machine.logoutLingerUser}</span>}
                <span className="hv-s6c-actions">
                  <Button variant="secondary" size="sm" disabled={!writable || connecting} title={writable ? t("machines.connectNowHint") : writeGate.reason}
                    onClick={() => void dial(machine)}>{t("machines.connectNow")}</Button>
                  <Button variant="ghost" size="sm" disabled={!writable} title={writable ? t("machines.renameHint") : writeGate.reason}
                    onClick={() => setRequest({ mode: "rename", machine })}>{t("machines.rename")}</Button>
                  <Button variant="ghost" size="sm" disabled={!writable} title={writable ? t("machines.removeHint") : writeGate.reason}
                    onClick={() => setRequest({ mode: "remove", machine })}>{t("machines.remove")}</Button>
                </span>
              </li>
            ))}
          </ul>
          {connect && (
            <div className="hv-s6c-identity" role="status" data-testid="s6c-connect-info">
              {connect.error ? (
                <p className="hv-s6c-note">{t("machines.dialError", { name: connect.name, error: connect.error })}</p>
              ) : connect.view ? (
                <>
                  <p className="hv-s6c-note">{t("machines.dialAnswered", { name: connect.view.name, state: machineStateWord(connect.view.state), why: connect.view.why ? ` — ${connect.view.why}` : "" })}</p>
                  {/* §9.2: facts join with hairlines, never a printed "·" (D07/G63). */}
                  <p className="hv-s6c-identity-facts"><Parts text={identityFacts(connect.view).join(" · ")} /></p>
                  <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
                </>
              ) : null}
            </div>
          )}
          <p className="hv-s6c-note">{t("machines.unverifiedNote", { word: t("unverified") })}</p>
        </div>
      </Dialog>
      <MachineDialog request={request} onClose={() => { setRequest(null); setOpen(true); }} onDone={reload} />
    </div>
  );
}
