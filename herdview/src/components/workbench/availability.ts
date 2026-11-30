import type { Backend, BackendStatus } from "../../lib/protocol/hv.ts";

type Host = { status: string; hello: { backends: readonly BackendStatus[] } | null };
export type CreationTarget = "hc" | "tui-tab" | "tui-ws";

export function backendOnline(host: Host, backend: Backend): boolean {
  return host.status === "online" && !!host.hello?.backends.some((item) => item.backend === backend && item.online);
}

/** Ordered by default preference. A tab is not a valid target without a workspace. */
export function creationTargets(host: Host, workspaceCount: number): CreationTarget[] {
  const targets: CreationTarget[] = [];
  if (backendOnline(host, "hc")) targets.push("hc");
  if (backendOnline(host, "tui")) {
    if (workspaceCount > 0) targets.push("tui-tab");
    targets.push("tui-ws");
  }
  return targets;
}
