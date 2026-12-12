/*
 * Palette actions of the Agents screen. Ticket 11 owns the palette registry; this module only exports plain data
 * (id, label key, route) for it to import. Nothing here touches the palette.
 */
import type { MessageKey } from "@/lib/i18n";

export interface AgentsPaletteAction {
  id: string;
  labelKey: MessageKey;
  /** Route to open (a static path; the section rides in the hash, read by the screen on mount). */
  href: string;
}

export const agentsPaletteActions: readonly AgentsPaletteAction[] = [
  { id: "agents.open", labelKey: "needsYou.title", href: "/needs-you" },
  { id: "agents.inbox", labelKey: "agents6.inbox", href: "/needs-you" },
  { id: "agents.subagents", labelKey: "agents6.subagents", href: "/activity#milestones" },
  { id: "agents.review", labelKey: "ux.review.queue", href: "/activity#milestones" },
  { id: "agents.release", labelKey: "ux.release.history", href: "/activity#milestones" },
];
