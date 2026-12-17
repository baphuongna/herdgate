/*
 * Opening the updater pane for the update offer (learn-orca-paseo-4 ticket 06). Runs ONLY on the person's tap.
 * On a TUI host: a tab in the current workspace, then the fixed updater line typed into the pane that `tab.create`
 * itself named (`root_pane.pane_id` via `createTuiTab`'s returned key) — never into the pane that was already
 * selected. Act must still be allowed before the send, and the new terminal must exist in the refreshed
 * inventory; when any of that is missing the tap fails with a named reason and NOTHING is typed (no fallback).
 * On a herdr-core host: `createHcTerminal({ line })`, which types the line into the new terminal it opens.
 * The line always comes from the fixed protocol table (`AGENT_TABLE`), never from a registry answer.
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


/** True when the host's hello names the backend as online. */
function backendOnline(host: HostSession, backend: "tui" | "hc"): boolean {
  return host.state.hello?.backends.some((item) => item.backend === backend && item.online) === true;
}

export async function openUpdaterPane(host: HostSession, agent: AgentName, line: string): Promise<void> {
  const expected = AGENT_TABLE[agent].update;
  if (line !== expected) throw new UpdaterRefused("no-new-pane");
  if (host.state.status !== "online") throw new UpdaterRefused("host-offline");
  if (!host.canAct) throw new UpdaterRefused("act-required");
  if (backendOnline(host, "tui")) {
    const state = host.state;
    const focused = state.selected ? host.terminal(state.selected) : null;
    const workspace = currentWorkspace(state.workspaces, focused?.workspaceId ?? null);
    if (!workspace) throw new UpdaterRefused("no-workspace");
    const key = await host.createTuiTab(workspace.id, AGENT_TABLE[agent].bin);
    if (key === null) throw new UpdaterRefused("no-new-pane");
    if (!host.canAct) throw new UpdaterRefused("act-required");
    const terminal = host.terminal(key);
    if (!terminal || terminal.backend !== "tui") throw new UpdaterRefused("no-new-pane");
    await host.sendPromptOrText(terminal, line, { submit: true });
    return;
  }
  if (!backendOnline(host, "hc")) throw new UpdaterRefused("no-backend");
  await host.createHcTerminal({ line });
}
