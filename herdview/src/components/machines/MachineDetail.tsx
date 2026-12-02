import { useEffect, useState } from "react";
import { Plus, RefreshCw, Server } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { opAvailable } from "@/components/workbench/availability";
import { MachineDialog, type MachineDialogRequest } from "@/components/machines/MachineDialog";
import {
  identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, parseMachineList,
  sinceLine, targetLine, type HcMachineView,
} from "@/lib/client/s6-machines-rpc";
import { session, useSession } from "@/lib/client/session";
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
          onClick={() => setOpen(true)} title={hcOnline ? "The connected herdr-core's own machines" : "No herdr-core backend is online"}>
          herdr-core machines{machines.length > 0 ? ` (${machines.length})` : ""}
        </Button>
        <span className="hv-s6c-note">
          Part of the connected herdr-core backend — never mixed with the Cloud Gate roster above.
          {!writable && writeGate.reason ? ` Machine changes stay unavailable: ${writeGate.reason}` : ""}
        </span>
      </p>
      {/* One layer at a time (§3.3): the fleet list yields to the add/rename/remove dialog. */}
      <Dialog
        open={open && request === null}
        onOpenChange={setOpen}
        title="herdr-core machines"
        description="Part of the connected herdr-core backend; never mixed with the Cloud Gate roster."
        className="hv-s6c-dialog"
        closeLabel="Close"
        footer={<Button variant="ghost" size="sm" onClick={() => setOpen(false)}>Close</Button>}
      >
        <div className="hv-s6c-body">
          <div className="hv-s6c-head">
            <Button variant="primary" size="sm" icon={<Plus size={14} aria-hidden="true" />}
              disabled={!writable} title={writable ? "Add a machine over ssh" : writeGate.reason}
              onClick={() => setRequest({ mode: "add" })}>Add SSH machine</Button>
            <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />}
              onClick={() => reload()}>Refresh machines</Button>
          </div>
          <p className="hv-s6c-note">
            hc 0.1.21 reports no CPU/RAM/disk for machines, so none is shown.
            {!writable && writeGate.reason ? ` Machine changes stay unavailable: ${writeGate.reason}` : ""}
          </p>
          {error && <p role="alert" className="hv-s6c-note">hc did not answer machine.list: {error}</p>}
          {machines.length === 0 && !error && (
            <p className="hv-s6c-empty">No machines yet. “Add SSH machine” dials one over ssh and keeps it under a name.</p>
          )}
          <ul className="hv-s6c-rows">
            {machines.map((machine) => (
              <li key={machine.id} className="hv-s6c-row" data-state={machine.state || undefined} data-testid="s6c-machine">
                <span className="hv-s6c-name">{machine.name}</span>
                {machine.state && <MachineState state={machine.state} />}
                {machine.temporary && <Badge size="sm" tone="neutral">Temporary</Badge>}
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
                  <Button variant="secondary" size="sm" disabled={!writable || connecting} title={writable ? "Dial it now instead of at its next retry" : writeGate.reason}
                    onClick={() => void dial(machine)}>Connect now</Button>
                  <Button variant="ghost" size="sm" disabled={!writable} title={writable ? "Rename it here" : writeGate.reason}
                    onClick={() => setRequest({ mode: "rename", machine })}>Rename</Button>
                  <Button variant="ghost" size="sm" disabled={!writable} title={writable ? "Forget it (asks again)" : writeGate.reason}
                    onClick={() => setRequest({ mode: "remove", machine })}>Remove</Button>
                </span>
              </li>
            ))}
          </ul>
          {connect && (
            <div className="hv-s6c-identity" role="status" data-testid="s6c-connect-info">
              {connect.error ? (
                <p className="hv-s6c-note">hc did not connect {connect.name}: {connect.error}</p>
              ) : connect.view ? (
                <>
                  <p className="hv-s6c-note">hc answered for {connect.view.name}: {machineStateWord(connect.view.state)}{connect.view.why ? ` — ${connect.view.why}` : ""}. It reports:</p>
                  <p className="hv-s6c-identity-facts">{identityFacts(connect.view).join(" · ")}</p>
                  <p className="hv-s6c-identity-note">{NO_FINGERPRINT_NOTE}</p>
                </>
              ) : null}
            </div>
          )}
          <p className="hv-s6c-note">{t("unverified")} is what an inventory this browser has not confirmed must say; hc's answers above are its own.</p>
        </div>
      </Dialog>
      <MachineDialog request={request} onClose={() => { setRequest(null); setOpen(true); }} onDone={reload} />
    </div>
  );
}
