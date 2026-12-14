"use client";

/*
 * The last assistant line of a finished pane's transcript (learn-07), read once per pane and state: the card's
 * one line of news. One `transcript.read` of the last few entries when the card appears; nothing on a read-only
 * scope (the chat view shows nothing there either), nothing polled, a failure shown as "no line" (the card then
 * shows the state word).
 */
import { useEffect, useState } from "react";
import type { HostSession } from "@/lib/client/hosts";
import type { Terminal } from "@/lib/model";
import { readTranscript, type TranscriptEntry } from "@/lib/protocol/transcript-read";
import { firstLine } from "@/lib/client/attention";

/** The last thing the assistant said, on one line; null when the entries hold no assistant text. */
export function lastAssistantLine(entries: readonly TranscriptEntry[]): string | null {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]!;
    if (entry.kind === "assistant") return firstLine(entry.text);
  }
  return null;
}

const TAIL = 24;

export function useLastLine(host: HostSession, terminal: Terminal | null, state: string | null): string | null {
  const paneId = terminal?.backend === "tui" ? terminal.id : null;
  const [line, setLine] = useState<string | null>(null);
  useEffect(() => {
    setLine(null);
    if (!paneId) return;
    const session = host.getState();
    const canRead = session.hello?.scope === undefined || session.hello.scope === "act";
    if (!canRead || session.status !== "online") return;
    let live = true;
    readTranscript(host, paneId, TAIL)
      .then((result) => { if (live) setLine(lastAssistantLine(result.entries)); })
      .catch(() => { if (live) setLine(null); });
    return () => { live = false; };
    // `state` re-reads when the pane's state changes (a new finish); the host object is stable per host.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, paneId, state]);
  return line;
}
