/*
 * Opening the updater pane for the update offer (learn-orca-paseo-4 ticket 06). Runs ONLY on the person's tap.
 * The local host only: a cloud host is refused before anything is asked. On a TUI host: a tab in the current
 * workspace, then the fixed updater line typed into the pane that `tab.create` itself named (`root_pane.pane_id`
 * via `createTuiTab`'s returned key) — never into the pane that was already selected or already listed before the
 * create. Act must still be allowed, the backend must still be freshly online and the new terminal must sit in
 * the requested workspace; when any of that is missing the tap fails with a named reason and NOTHING is typed
 * (no fallback, no other backend). On a herdr-core host: `createHcTerminal({ line })`, which types the line into
 * the new terminal it opens. The line always comes from the fixed protocol table (`AGENT_TABLE`), never from a
 * registry answer.
 */
import type { HostSession } from "@/lib/client/hosts";
import { currentWorkspace } from "@/lib/client/back-layers";
import { AGENT_TABLE, type AgentName } from "@/lib/protocol/agent-cli";

export type UpdaterRefusal = "host-offline" | "act-required" | "no-workspace" | "no-new-pane" | "no-backend";

/** A refusal with a name the section turns into words; nothing was typed when this is thrown. */
export class UpdaterRefused extends Error {
  readonly reason: UpdaterRefusal;
  constructor(reason: UpdaterRefusal) {
    super(reason);
    this.name = "UpdaterRefused";
    this.reason = reason;
  }
}

/** The send or HC run was attempted and its delivery could not be confirmed; never claim nothing was typed. */
export class UpdaterUnconfirmed extends Error {
  constructor() {
    super("unconfirmed");
    this.name = "UpdaterUnconfirmed";
  }
}


/** True when the host's hello names the backend as online and its inventory is confirmed. */
function backendReady(host: HostSession, backend: "tui" | "hc"): boolean {
  const state = host.state;
  if (state.status !== "online") return false;
  if (state.hello?.backends.some((item) => item.backend === backend && item.online) !== true) return false;
  return state.inventory[backend] === "current";
}

export async function openUpdaterPane(host: HostSession, agent: AgentName, line: string): Promise<void> {
  const expected = AGENT_TABLE[agent].update;
  if (line !== expected) throw new UpdaterRefused("no-new-pane");
  if (host.kind !== "local") throw new UpdaterRefused("no-backend");
  if (host.state.status !== "online") throw new UpdaterRefused("host-offline");
  if (!host.canAct) throw new UpdaterRefused("act-required");
  // One backend is chosen before any attempt: a failed TUI attempt never retries on hc.
  const tuiNamed = host.state.hello?.backends.some((item) => item.backend === "tui" && item.online) === true;
  if (tuiNamed) {
    if (!backendReady(host, "tui")) throw new UpdaterRefused("no-backend");
    const state = host.state;
    const focused = state.selected ? host.terminal(state.selected) : null;
    const workspace = currentWorkspace(state.workspaces, focused?.workspaceId ?? null);
    if (!workspace) throw new UpdaterRefused("no-workspace");
    const initialKeys = new Set(state.terminals.map((item) => item.key));
    const initialSelected = state.selected;
    const key = await host.createTuiTab(workspace.id, AGENT_TABLE[agent].bin);
    if (key === null || initialKeys.has(key) || key === initialSelected) throw new UpdaterRefused("no-new-pane");
    const terminal = host.terminal(key);
    if (!terminal || terminal.backend !== "tui" || terminal.workspaceId !== workspace.id) throw new UpdaterRefused("no-new-pane");
    // Recheck everything immediately before the send: act, a freshly online backend, and the same new pane.
    if (host.state.status !== "online") throw new UpdaterRefused("host-offline");
    if (!host.canAct) throw new UpdaterRefused("act-required");
    if (!backendReady(host, "tui")) throw new UpdaterRefused("no-backend");
    const again = host.terminal(key);
    if (!again || again.backend !== "tui" || again.workspaceId !== workspace.id) throw new UpdaterRefused("no-new-pane");
    try {
      await host.sendPromptOrText(again, line, { submit: true });
    } catch {
      throw new UpdaterUnconfirmed();
    }
    return;
  }
  const hcNamed = host.state.hello?.backends.some((item) => item.backend === "hc" && item.online) === true;
  if (!hcNamed || !backendReady(host, "hc")) throw new UpdaterRefused("no-backend");
  let created: string | null;
  try {
    created = await host.createHcTerminal({ line });
  } catch {
    throw new UpdaterUnconfirmed();
  }
  if (created === null) throw new UpdaterUnconfirmed();
}
