/*
 * S3e (blueprint §8.10): the pure half of Diagnostics' "Copy report" — one Markdown blob a user
 * can paste into an issue. The dialog gathers the live half (build id, transport, events); this
 * file reads no DOM, network, or clock. Only event metadata is exported: target IDs and free
 * text (including backend errors) stay in the local feed.
 */
import { BACKENDS, type Backend, type Hello } from "../protocol/hv.ts";
import { IME_REPORT_LIMIT, imeEnvLine, imeLine, type ImeEntry, type ImeEnv } from "./ime-log.ts";

export interface ReportEvent {
  at: number;
  backend: Backend;
  type: string;
}

export interface ReportInput {
  /** The build's id: `/shell.json`'s hash when the build ships one, else the build define. */
  version: string | null;
  /** Whether the adapter answered hello, and with which scope. */
  online: boolean;
  scope: Hello["scope"] | null;
  /** Backend names reported online in the hello. */
  backends: Backend[];
  /** The WebSocket extensions the transport negotiated: "" none, undefined when the opener reports none. */
  extensions?: string;
  /** The operator session's end (ISO), or null when this build has no such session. */
  expiresAt: string | null;
  panes: number;
  events: ReportEvent[];
  userAgent: string;
  viewport: { width: number; height: number };
  /**
   * Đợt 5: every host of the fleet, the one on screen included — "offline" above is one host's word
   * while two others may be online. A host is named by its kind and its place in the list, never by
   * its name or address: those are the user's to paste, not the report's to carry.
   */
  fleet?: ReportHost[];
  /**
   * V2: what the keyboard sent to a pane — metadata only (ime-log.ts) — when anything was recorded.
   * A phone whose Vietnamese never arrives is diagnosed from this, not from a guess.
   */
  ime?: ReportIme;
}

export interface ReportIme {
  env: ImeEnv;
  entries: ImeEntry[];
}

export interface ReportHost {
  kind: "local" | "cloud";
  online: boolean;
  scope: Hello["scope"] | null;
  backends: Backend[];
  panes: number;
}

/** "20 sự kiện gần nhất": the report's whole event budget (§8.10 D). */
export const REPORT_EVENT_LIMIT = 20;

// Names from the hc and Herdr notification protocols. A producer can send other strings,
// but a shareable report must not treat an unrecognized name as safe to copy verbatim.
const REPORT_EVENT_TYPES = new Set([
  "events_lost", "subscribe_failed",
  "labels", "status", "finished", "removed", "turn", "doc", "ready", "size", "column", "tab", "new_tab",
  "terminal.created", "terminal.updated", "terminal.closed", "terminal.exited",
  "workspace.created", "workspace.updated", "workspace.metadata_updated", "workspace.renamed",
  "workspace.moved", "workspace.reordered", "workspace.closed", "workspace.focused",
  "tab.created", "tab.closed", "tab.focused", "tab.renamed", "tab.moved",
  "pane.created", "pane.updated", "pane.closed", "pane.focused", "pane.moved", "pane.exited",
  "pane.agent_detected", "pane.agent_status_changed", "pane.scroll_changed", "layout.updated",
  "worktree.created", "worktree.opened", "worktree.removed",
]);

function hostLine(host: ReportHost, index: number): string {
  const backends = BACKENDS.filter((name) => host.backends.includes(name));
  const facts = [
    host.online ? "online" : "offline",
    host.scope === "act" || host.scope === "read" ? `scope: ${host.scope}` : null,
    backends.length > 0 ? `(${backends.join(", ")})` : null,
    `${host.panes} panes`,
  ].filter((part): part is string => part !== null);
  return `- ${host.kind} #${index}: ${facts.join(", ")}`;
}

/** "12:34:56" — the same cut the diagnostics feed itself shows. */
function clock(at: number): string {
  return new Date(at).toISOString().slice(11, 19);
}

/** How the report and the dialog word the negotiated WebSocket extensions: the value, "none", or "unknown". */
export function extensionsLabel(extensions: string | undefined): string {
  if (extensions === undefined) return "unknown";
  return extensions === "" ? "none" : extensions;
}

/** The report as Markdown: one fact per line, the recent events last. */
export function buildReport(input: ReportInput): string {
  const backends = BACKENDS.filter((name) => input.backends.includes(name));
  const backend = [
    input.online ? "online" : "offline",
    input.scope === "act" || input.scope === "read" ? `scope: ${input.scope}` : null,
    backends.length > 0 ? `(${backends.join(", ")})` : null,
  ].filter((part): part is string => part !== null).join(", ");
  const lines: string[] = [
    "# Herdview diagnostics report",
    "",
    `- version: ${input.version ?? "unknown"}`,
    `- backend: ${backend}`,
    `- WebSocket extensions: ${extensionsLabel(input.extensions)}`,
    `- expiresAt: ${input.expiresAt ?? "n/a"}`,
    `- panes: ${input.panes}`,
    `- userAgent: ${input.userAgent}`,
    `- viewport: ${input.viewport.width}x${input.viewport.height}`,
  ];
  if (input.fleet !== undefined) {
    lines.push("", `## Fleet (${input.fleet.length})`, "");
    lines.push(...input.fleet.map((host, index) => hostLine(host, index + 1)));
  }
  const ime = input.ime?.entries.slice(-IME_REPORT_LIMIT) ?? [];
  if (input.ime && ime.length > 0) {
    lines.push("", `## Keyboard (IME)`, "", `- ${imeEnvLine(input.ime.env)}`, `- last ${ime.length} entries, newest last; kinds, key codes and lengths only, never a character:`);
    lines.push(...ime.map((entry) => imeLine(entry)));
  }
  lines.push("", `## Events (last ${REPORT_EVENT_LIMIT})`, "");
  const recent = input.events.slice(-REPORT_EVENT_LIMIT);
  if (recent.length === 0) lines.push("(none)");
  for (const event of recent) {
    const source = BACKENDS.includes(event.backend) ? event.backend : "unknown";
    const type = REPORT_EVENT_TYPES.has(event.type) ? event.type : "other";
    lines.push(`- ${clock(event.at)} ${source} ${type}`);
  }
  return lines.join("\n") + "\n";
}
