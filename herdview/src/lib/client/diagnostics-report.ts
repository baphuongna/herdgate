/*
 * S3e (blueprint §8.10): the pure half of Diagnostics' "Copy report" — one Markdown blob a user
 * can paste into an issue. The dialog gathers the live half (build id, transport, events); this
 * file reads no DOM, no network and no clock of its own, so node:test covers the shape. No
 * credential ever reaches the report: it lists transport facts only — the dialog never passes
 * one in, and the builder has no field that could carry one.
 */

export interface ReportEvent {
  at: number;
  backend: string;
  type: string;
  target?: string;
  summary?: string;
}

export interface ReportInput {
  /** The build's id: `/shell.json`'s hash when the build ships one, else the build define. */
  version: string | null;
  /** Whether the adapter answered hello, and with which scope. */
  online: boolean;
  scope: string | null;
  /** The backends that answered the inventory read, by name. */
  backends: string[];
  /** The operator session's end (ISO), or null when this build has no such session. */
  expiresAt: string | null;
  panes: number;
  events: ReportEvent[];
  userAgent: string;
  viewport: { width: number; height: number };
}

/** "20 sự kiện gần nhất": the report's whole event budget (§8.10 D). */
export const REPORT_EVENT_LIMIT = 20;

/** "12:34:56" — the same cut the diagnostics feed itself shows. */
function clock(at: number): string {
  return new Date(at).toISOString().slice(11, 19);
}

/** The report as Markdown: one fact per line, the recent events last. */
export function buildReport(input: ReportInput): string {
  const backend = [
    input.online ? "online" : "offline",
    input.scope != null ? `scope: ${input.scope}` : null,
    input.backends.length > 0 ? `(${input.backends.join(", ")})` : null,
  ].filter((part): part is string => part !== null).join(", ");
  const lines: string[] = [
    "# Herdview diagnostics report",
    "",
    `- version: ${input.version ?? "unknown"}`,
    `- backend: ${backend}`,
    `- expiresAt: ${input.expiresAt ?? "n/a"}`,
    `- panes: ${input.panes}`,
    `- userAgent: ${input.userAgent}`,
    `- viewport: ${input.viewport.width}x${input.viewport.height}`,
    "",
    `## Events (last ${REPORT_EVENT_LIMIT})`,
    "",
  ];
  const recent = input.events.slice(-REPORT_EVENT_LIMIT);
  if (recent.length === 0) lines.push("(none)");
  for (const event of recent) {
    const parts = [clock(event.at), event.backend, event.type, event.target ?? null, event.summary ?? null]
      .filter((part): part is string => part !== null && part !== "");
    lines.push(`- ${parts.join(" ")}`);
  }
  return lines.join("\n") + "\n";
}
