/*
 * F39, the part that has a source: the pane's reported state beside the composer for the pane a command
 * was sent to.
 *
 * The only structured outcome either backend publishes is a state: herdr-core's `Status{state,kind,msg,
 * progress}` with its `turn` counter, and Herdr's `AgentInfo.agent_status` (read through
 * `src/lib/client/agent-clock.ts`). Neither carries a per-command result, so this badge shows what the
 * pane reports and nothing else: with no reported status it draws no badge at all and says "No status
 * yet", rather than reading the output (U06) or claiming that a particular command succeeded.
 *
 * "Finished" is the state's own edge — a working row seen at rest afterwards, the same edge the session
 * clock counts as a turn — not a verdict on any command's output.
 */
import { useEffect, useRef, useState } from "react";
import { Badge } from "@tavrix/components/badge/index";
import { useT } from "@/lib/i18n";
import { formatSince } from "@/lib/client/agent-clock.ts";
import { knownState, outcomeOf, type OutcomeBadge, type OutcomeState } from "@/lib/client/s7-prefs.ts";
import type { Terminal } from "@/lib/model.ts";
import { useSession } from "@/lib/client/hosts.ts";
import "@/styles/s7.css";

/**
 * The badge beside the composer. It draws nothing at all when the pane reports no state or the
 * inventory is not current, and says so in the same line: an absent badge with a note, never a guess.
 */
export function CommandOutcome({ terminal }: { terminal: Terminal }) {
  const { t } = useT();
  const { inventory, snapshotAt, status: connection } = useSession();
  const confirmed = inventory[terminal.backend] === "current" && snapshotAt !== null && connection === "online";
  const current = knownState(terminal.status?.state ?? null);
  const [restedAt, setRestedAt] = useState<number | null>(null);
  const previous = useRef<OutcomeState | null>(null);
  const mounted = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());

  // A different pane is a different observation: the edge this page watched belongs to that row only.
  useEffect(() => {
    previous.current = null;
    setRestedAt(null);
    mounted.current = Date.now();
  }, [terminal.key]);

  useEffect(() => {
    const before = previous.current;
    previous.current = current;
    if (before === "working" && (current === "blocked" || current === "idle" || current === "done")) {
      setRestedAt(Date.now());
      setNow(Date.now());
    }
  }, [current]);

  // The detail line ages only while the badge is on screen, and never while the tab is hidden.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1_000);
    return () => clearInterval(timer);
  }, []);

  const badge = outcomeOf({
    status: terminal.status,
    confirmed,
    now,
    since: confirmed ? now - mounted.current : null,
    restedAt,
  });

  if (!badge) {
    return (
      <span className="hv-s7-outcome" data-state="none" data-testid="s7-outcome-empty" role="status" aria-live="polite">
        <span className="hv-s7-note">No status yet</span>
      </span>
    );
  }
  return (
    <span
      className="hv-s7-outcome"
      data-state={badge.state}
      data-testid="s7-outcome"
      role="status"
      aria-live="polite"
      title={badge.detail ?? "Reported by the pane's own status"}
    >
      <Badge size="sm" tone={badge.tone}>{t(badge.wordKey)}</Badge>
      {badge.detail && <span className="hv-s7-note">{badge.detail}</span>}
    </span>
  );
}


