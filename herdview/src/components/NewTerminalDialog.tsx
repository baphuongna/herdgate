import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import "@confluence/components/button/index.css";
import { Dialog } from "@confluence/components/dialog/index";
import "@confluence/components/dialog/index.css";
import { TextField } from "@confluence/components/text-field/index";
import "@confluence/components/text-field/index.css";
import { creationTargets, type CreationTarget } from "@/components/workbench/availability";
import { DEFAULT_BACKEND_KEY, readDefaultBackend, type DefaultBackend } from "@/lib/client/machines";
import { getPref } from "@/lib/client/prefs";
import { session, useSession } from "@/lib/client/session";

const LABEL: Record<CreationTarget, string> = {
  hc: "herdr-core terminal",
  "tui-tab": "Herdr TUI tab",
  "tui-ws": "Herdr TUI workspace",
};
/**
 * E13: the runtime the New terminal dialog starts on. `s6.defaultBackend` only *orders* the choices,
 * it never invents one: a backend the host is not reporting online is still not offered.
 */
function defaultFor(targets: CreationTarget[], preferred: DefaultBackend | null): CreationTarget | undefined {
  if (!preferred) return targets[0];
  const wanted: CreationTarget[] = preferred === "hc" ? ["hc"] : ["tui-tab", "tui-ws"];
  return wanted.find((target) => targets.includes(target)) ?? targets[0];
}
const selectClass = "mt-1 block min-h-10 w-full rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) px-2 text-sm focus-visible:outline-2 focus-visible:outline-(--aui-focus)";
const blank = { kind: null as CreationTarget | null, name: "", cwd: "", command: "", machine: "", workspaceId: "" };

export function NewTerminalDialog({ open, onOpenChange, onCreated }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const state = useSession();
  const { hello, status, machines, workspaces } = state;
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const targets = creationTargets(state, workspaces.length);
  const preferred = readDefaultBackend(getPref<string>(DEFAULT_BACKEND_KEY, ""));
  const defaultTarget = defaultFor(targets, preferred);
  const kind = draft.kind ?? defaultTarget;
  const canAct = session.canAct;
  const defaultWorkspace = (workspaces.find((ws) => ws.focused) ?? workspaces[0])?.id ?? "";
  const workspaceId = draft.workspaceId || defaultWorkspace;
  const machine = draft.machine;
  const missingWorkspace = kind === "tui-tab" && !workspaces.some((ws) => ws.id === workspaceId);
  const missingMachine = kind === "hc" && !!machine && !machines.some((m) => m.id === machine);
  const unavailable = status !== "online" ? "Connect to a host before creating a terminal."
    : hello?.scope === "read" ? "This host connection is read only. Interactive access is required to create a terminal."
    : !kind ? "No backend on this host is available for creation."
    : missingWorkspace ? "The selected workspace is no longer available. Choose another workspace or creation target."
    : missingMachine ? "The selected machine is no longer available. Choose another machine."
    : !targets.includes(kind) ? "The selected creation target is no longer available."
    : !canAct ? "Creation is unavailable until the backend snapshot is current."
    : null;
  const shownTargets = kind && !targets.includes(kind) ? [kind, ...targets] : targets;

  useEffect(() => {
    if (!open) {
      setDraft(blank);
      setError(null);
    } else if (defaultTarget) {
      setDraft((previous) => previous.kind ? previous : { ...blank, kind: defaultTarget, workspaceId: defaultWorkspace });
    }
  }, [open, defaultTarget, defaultWorkspace]);

  const dismiss = () => { if (!inFlight.current) onOpenChange(false); };
  const submit = async () => {
    if (!open || inFlight.current || unavailable || !kind) return;
    const live = session.state;
    if (!session.canAct || !creationTargets(live, live.workspaces.length).includes(kind)) {
      setError("The selected backend is no longer available for creation.");
      return;
    }
    if (kind === "tui-tab" && (!workspaceId || !live.workspaces.some((ws) => ws.id === workspaceId))) {
      setError("The selected workspace is no longer available.");
      return;
    }
    if (kind === "hc" && machine && !live.machines.some((m) => m.id === machine)) {
      setError("The selected machine is no longer available.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      if (kind === "hc") {
        await session.createHcTerminal({ name: draft.name, cwd: draft.cwd, line: draft.command, on: machine || undefined });
      } else if (kind === "tui-tab" && workspaceId) {
        await session.createTuiTab(workspaceId, draft.name || "shell", draft.cwd || undefined);
      } else if (kind === "tui-ws") {
        await session.createTuiWorkspace();
      }
      onCreated?.();
      onOpenChange(false);
    } catch (err) {
      setError(`Could not create: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) dismiss(); }}
      title="New terminal or workspace"
      size="sm"
      className="hv-workbench-dialog"
      aria-busy={busy || undefined}
      closeButton={!busy}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={dismiss}>Cancel</Button>
          <Button variant="primary" size="sm" loading={busy} disabled={busy || unavailable !== null} icon={<Plus size={14} />} onClick={() => void submit()}>
            {busy ? "Creating…" : "Create"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {shownTargets.length > 1 && (
          <label className="font-medium">
            Create a
            <select className={selectClass} value={kind} disabled={busy || !canAct} onChange={(event) => {
              const value = targets.find((item) => item === event.target.value);
              if (value) setDraft({ ...blank, kind: value, workspaceId: defaultWorkspace });
              setError(null);
            }}>
              {shownTargets.map((item) => <option key={item} value={item} disabled={!targets.includes(item)}>{LABEL[item]}</option>)}
            </select>
          </label>
        )}
        {shownTargets.length === 1 && kind && <p className="font-medium">{LABEL[kind]}</p>}
        {kind === "tui-ws" && (
          <p className="text-xs text-(--aui-muted)">
            {workspaces.length === 0 ? "No workspace is listed. Create a workspace before adding tabs." : "Creates a workspace in the connected Herdr TUI session."}
          </p>
        )}
        {kind === "tui-tab" && (
          <label className="font-medium">
            Workspace
            <select className={selectClass} disabled={busy || !canAct} value={workspaceId} onChange={(event) => setDraft({ ...draft, workspaceId: event.target.value })}>
              {missingWorkspace && <option value={workspaceId} disabled>Unavailable workspace</option>}
              {workspaces.map((ws) => <option key={ws.id} value={ws.id}>{ws.label}</option>)}
            </select>
          </label>
        )}
        {(kind === "tui-tab" || kind === "hc") && (
          <>
            <TextField label={kind === "hc" ? "Label" : "Tab label"} optional value={draft.name} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            {kind === "hc" && (machines.length > 0 || missingMachine) && (
              <label className="font-medium">
                Machine
                <select className={selectClass} disabled={busy || !canAct} value={draft.machine} onChange={(event) => setDraft({ ...draft, machine: event.target.value })}>
                  {missingMachine && <option value={draft.machine} disabled>Unavailable machine</option>}
                  <option value="">Local host (default)</option>
                  {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </label>
            )}
            <TextField label="Working directory" optional value={draft.cwd} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, cwd: event.target.value })} />
            {kind === "hc" && (
              <TextField label="Initial command" optional placeholder="Leave empty for an interactive shell" value={draft.command} disabled={busy || !canAct} onChange={(event) => setDraft({ ...draft, command: event.target.value })} />
            )}
          </>
        )}
        {unavailable && <p role="status" className="text-xs text-(--aui-muted)">{unavailable}</p>}
        {error && <p role="alert" className="wrap-anywhere text-xs text-(--aui-danger)">{error}</p>}
      </div>
    </Dialog>
  );
}
