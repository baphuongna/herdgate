import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Monitor } from "lucide-react";
import type { RemoteMachineTree, RemoteAgentStatus } from "../../shared/herdgate-remote.ts";
import { apiFetch } from "../lib/api-request-id.ts";
import type { SavedHerdrMachine } from "../lib/herdrMachineCatalog.ts";
import { useT } from "../lib/i18n.ts";
import { SavedMachineTui } from "./SavedMachineTui.tsx";

const STATE: Record<RemoteAgentStatus, string> = {
  working: "Working", blocked: "Needs input", idle: "Idle", done: "Done", unknown: "Agent state unknown",
};

type Load = { phase: "closed" | "loading" | "error" } | { phase: "ready"; tree: RemoteMachineTree };

export function SavedMachineTree({ machine, watching }: { machine: SavedHerdrMachine; watching?: boolean }) {
  const t = useT();
  const id = useId();
  const [load, setLoad] = useState<Load>({ phase: "closed" });
  const [tui, setTui] = useState(false);
  const canDrive = !watching && machine.remote_drive === true;
  const current = useRef<AbortController | null>(null);
  useEffect(() => { if (!canDrive) setTui(false); }, [canDrive]);
  useEffect(() => () => current.current?.abort(), []);

  const dismiss = () => {
    current.current?.abort();
    setLoad({ phase: "closed" });
  };
  const read = async () => {
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setLoad({ phase: "loading" });
    try {
      const response = await apiFetch(`/api/herdgate/machine-catalog/${machine.id}/tree`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Remote tree unavailable");
      const tree = await response.json() as RemoteMachineTree;
      if (!controller.signal.aborted) setLoad({ phase: "ready", tree });
    } catch { if (!controller.signal.aborted) setLoad({ phase: "error" }); }
  };

  const open = load.phase !== "closed";
  return <li className="machine-tree-saved machine-tree-remote">
    <button type="button" className="saved-tree-toggle" aria-expanded={open} aria-controls={id} onClick={() => open ? dismiss() : void read()}>
      <span className="sidebar-mark" aria-hidden="true">{open ? <ChevronDown /> : <ChevronRight />}</span>
      <span className="sidebar-mark" aria-hidden="true"><Monitor /></span>
      <span className="machine-tree-saved-text"><span className="machine-name" title={machine.label}>{machine.label}</span>
        <span className="machine-tree-saved-state">{t("Remote workspace preview")}</span></span>
    </button>
    <div id={id} className="machine-branches saved-tree-branches" hidden={!open}>
      {load.phase === "loading" && <p className="tree-state" role="status">{t("Loading…")}</p>}
      {load.phase === "error" && <p className="tree-state" role="status">{t("Could not read the remote Herdr session")}</p>}
      {load.phase === "ready" && (load.tree.workspaces.length === 0 ? <p className="tree-state">{t("No remote workspaces")}</p> : (
        <ul>{load.tree.workspaces.map((workspace, i) => <li key={i}>
          <span>{workspace.label || t("Workspace")}</span>{workspace.worktree && <span className="machine-tree-saved-state"> · {t("Worktree")}</span>}
          <ul>{workspace.tabs.map((tab, j) => <li key={j}>
            <span>{tab.label || t("Tab")}</span>
            {tab.agents.length > 0 && <ul>{tab.agents.map((agent, k) => <li key={k}>
              <span>{agent.label}</span><span className="machine-tree-saved-state"> · {t(STATE[agent.status])}</span>
            </li>)}</ul>}
          </li>)}</ul>
        </li>)}</ul>
      ))}
      {(load.phase === "ready" || load.phase === "error") && <button type="button" className="btn" onClick={() => void read()}>{load.phase === "error" ? t("Retry") : t("Refresh")}</button>}
      {canDrive && open && <button type="button" className="btn saved-tui-open" onClick={() => setTui(true)}>{t("Open Herdr TUI")}</button>}
    </div>
    {canDrive && tui && <SavedMachineTui machine={machine} onClose={() => setTui(false)} />}
  </li>;
}
