/** The read-only projection; no Herdr addresses, tokens, IDs or terminal text. */
export interface RemoteMachineTree {
  workspaces: { label: string; worktree: boolean; tabs: { label: string; agents: { label: string; status: RemoteAgentStatus }[] }[] }[];
}

export type RemoteAgentStatus = "working" | "blocked" | "idle" | "done" | "unknown";
