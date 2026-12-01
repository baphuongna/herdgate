import { useEffect, useState } from "react";
import { Plus, RefreshCw, Server } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import "@confluence/components/badge/index.css";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { opAvailable } from "@/components/workbench/availability";
import { MachineDialog, type MachineDialogRequest } from "@/components/machines/MachineDialog";
import {
  identityFacts, machineStateWord, NO_FINGERPRINT_NOTE, parseMachine, parseMachineList,
  sinceLine, targetLine, type HcMachineView,
} from "@/lib/client/s6-machines-rpc";
import { session, useSession } from "@/lib/client/session";
import "@/styles/s6c.css";

/**
 * S6c (E06/E10): the connected herdr-core's own machine fleet, drawn below the host roster. The
 * machines are part of the hc backend — never mixed with the Cloud Gate hosts above. Their state
 * words come only from `machine.list` (and hc's own `machine.*` events via the session refresh):
 * nothing here is inferred from this browser's cache, and hc 0.1.21 reports no CPU/RAM/disk, so
 * none is shown or claimed.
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

export function MachineDetail() {
  const state = useSession();
  const { machines, error, reload } = useHcMachines();
  const [request, setRequest] = useState<MachineDialogRequest | null>(null);
  const [connect, setConnect] = useState<ConnectInfo | null>(null);
  const [connecting, setConnecting] = useState(false);
  // One gate for every machine write: the hc backend online, act scope, a current snapshot.
  const writeGate = opAvailable(state, "machine.add", session.canAct, "hc");
  const writable = writeGate === "ok";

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
    <section className="hv-s6c" aria-label="herdr-core machines" data-testid="s6c-machines">
      <div className="hv-s6c-head">
        <Server size={15} aria-hidden="true" />
        <h2 className="hv-s6c-title">herdr-core machines</h2>
        <Button variant="primary" size="sm" icon={<Plus size={14} aria-hidden="true" />}
          disabled={!writable} title={writable ? "Add a machine over ssh" : writeGate.reason}
          onClick={() => setRequest({ mode: "add" })}>Add SSH machine</Button>
        <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true" />}
          onClick={() => reload()}>Refresh machines</Button>
      </div>
      <p className="hv-s6c-note">
        Part of the connected herdr-core backend — never mixed with the Cloud Gate roster above.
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
            {machine.state && <Badge size="sm" tone={machine.state === "connected" ? "success" : machine.state === "connecting" ? "info" : "warning"}>{machineStateWord(machine.state)}</Badge>}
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
      <MachineDialog request={request} onClose={() => setRequest(null)} onDone={reload} />
    </section>
  );
}
