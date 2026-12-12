"use client";

/*
 * Reads the waiting pane's visible screen (`pane.read` on Herdr TUI via shared `paneReadsFor`,
 * `terminal.read` on hc) and resolves numbered choices via `resolveAnswerChoices`.
 * Only reads when the pane is actually waiting (`status.state === "blocked"`) and online.
 * Falls back cleanly to Quick Replies when no numbered choice list is detected.
 */
import { useEffect, useMemo, useState } from "react";
import { useHost, type HostSession } from "@/lib/client/hosts";
import { subscribePrefs } from "@/lib/client/prefs";
import { resolveAnswerChoices, type ResolvedAnswerChoices } from "@/lib/client/prompt-choices";
import { readQuickReplies } from "@/lib/client/s7-prefs";
import { paneReadsFor, paneText } from "@/lib/client/workbench-reads";
import { fromHcRead, type Terminal } from "@/lib/model";

const HC_READ_LINES = 40;

export function useWaitingChoices(terminal: Terminal, online: boolean, hostSession?: HostSession): ResolvedAnswerChoices {
  const activeSession = useHost();
  const session = hostSession ?? activeSession;
  const waiting = terminal.status?.state === "blocked";
  const statusMsg = terminal.status?.msg ?? null;
  const [screenText, setScreenText] = useState<string | null>(null);
  const [quickReplies, setQuickReplies] = useState<string[]>(() => readQuickReplies());

  useEffect(() => subscribePrefs(() => setQuickReplies(readQuickReplies())), []);

  useEffect(() => {
    setScreenText(null);
    if (!online || !waiting) return;
    let active = true;

    if (terminal.backend === "tui") {
      return paneReadsFor(session).watch(terminal.id, {
        source: "visible",
        onRead: (result) => {
          if (active) setScreenText(paneText(result));
        },
        onError: () => {
          /* keep status.msg / Quick Replies fallback */
        },
      });
    }

    void session.rpc("hc", "terminal.read", { terminal: terminal.id, lines: HC_READ_LINES })
      .then((result) => {
        if (!active) return;
        const read = fromHcRead(result);
        setScreenText(read ? read.text : paneText(result));
      })
      .catch(() => {
        /* keep status.msg / Quick Replies fallback */
      });

    return () => { active = false; };
  }, [session, online, waiting, terminal.backend, terminal.id, terminal.key, statusMsg]);

  return useMemo(
    () => resolveAnswerChoices({ screenText, statusMsg, quickReplies }),
    [screenText, statusMsg, quickReplies],
  );
}
