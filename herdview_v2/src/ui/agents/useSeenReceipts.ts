import { useEffect, useRef, useState } from "react";
import type { Terminal } from "@/lib/model";
import { useHost } from "@/lib/client/hosts";
import { markSeenCall, markUnreadCall, receiptFresh, type SeenTarget } from "@/lib/client/seen";
import { useT } from "@/lib/i18n";

/** What `terminal.get` said about a row: its turn, its labels, and whether it is still live. */
export interface SeenReceipt {
  turn: number | null;
  labels: Record<string, string>;
  state: string | null;
  /** When this page read it, and the inventory row's reported state then (a fresh receipt is not re-read). */
  at: number;
  rowState: string | undefined;
}

/** The target a seen/unread write needs, carrying the state the receipt read (unknown until then). */
function seenTarget(terminal: Terminal, receipt: SeenReceipt | undefined): SeenTarget {
  return { key: terminal.key, backend: terminal.backend, id: terminal.id, state: receipt?.state ?? undefined };
}

function parseReceipt(result: unknown, rowState: string | undefined): SeenReceipt | null {
  if (result === null || typeof result !== "object") return null;
  const row = result as Record<string, unknown>;
  const turn = typeof row["turn"] === "number" ? row["turn"] : null;
  const labels = row["labels"] !== null && typeof row["labels"] === "object" ? row["labels"] as Record<string, string> : {};
  // `state` is the terminal's own word ("live" | "finished"): a receipt on a finished terminal says nothing.
  const state = typeof row["state"] === "string" ? row["state"] : null;
  return { turn, labels, state, at: Date.now(), rowState };
}

function sameReceipt(a: SeenReceipt | undefined, b: SeenReceipt): a is SeenReceipt {
  return a !== undefined && a.turn === b.turn && a.state === b.state && JSON.stringify(a.labels) === JSON.stringify(b.labels);
}

/**
 * `herdr.seen` lives in a terminal's own labels and turn, which an inventory row does not carry: the
 * one read that has them is `terminal.get`. It is made for herdr-core rows at rest (where a turn can be
 * unread), once per confirmed snapshot, and never for a row the host stopped confirming. Moved
 * unchanged from the S4 inbox so the board keeps Seen / Unread.
 */
export function useSeenReceipts({ terminals, openableKeys, snapshotAt, online, canAct }: {
  terminals: readonly Terminal[];
  openableKeys: ReadonlySet<string>;
  snapshotAt: number | null;
  online: boolean;
  canAct: boolean;
}) {
  const session = useHost();
  const [receipts, setReceipts] = useState<Record<string, SeenReceipt>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const { t } = useT();
  const receiptsRef = useRef(receipts);
  receiptsRef.current = receipts;
  const liveRows = useRef({ terminals, openableKeys });
  liveRows.current = { terminals, openableKeys };

  useEffect(() => {
    // A receipt is only ever used to write, so a read-only connection asks for none.
    if (!online || snapshotAt === null || !canAct) return;
    const now = Date.now();
    const wanted = liveRows.current.terminals
      .filter((terminal) => terminal.backend === "hc" && liveRows.current.openableKeys.has(terminal.key) && terminal.status?.state !== "working")
      .filter((terminal) => !receiptFresh(receiptsRef.current[terminal.key], terminal.status?.state, now))
      .slice(0, 12);
    let cancelled = false;
    void (async () => {
      for (const terminal of wanted) {
        try {
          const result = await session.rpc("hc", "terminal.get", { terminal: terminal.id });
          if (cancelled) return;
          const next = parseReceipt(result, terminal.status?.state);
          if (next === null) continue;
          const before = receiptsRef.current[terminal.key];
          // Unchanged: only the receipt's age moves, so the next snapshot does not read it again at once.
          if (sameReceipt(before, next)) {
            setReceipts((prev) => (prev[terminal.key] === before ? { ...prev, [terminal.key]: { ...before, at: next.at, rowState: next.rowState } } : prev));
            continue;
          }
          setReceipts((prev) => ({ ...prev, [terminal.key]: next }));
        } catch {
          /* a row whose read failed simply shows no receipt; nothing is inferred */
        }
      }
    })();
    return () => { cancelled = true; };
  }, [snapshotAt, online, canAct]);

  const write = async (terminal: Terminal, mode: "seen" | "unread"): Promise<void> => {
    const receipt = receipts[terminal.key];
    const build = mode === "seen" ? markSeenCall : markUnreadCall;
    const call = build(seenTarget(terminal, receipt), receipt?.turn ?? null, receipt?.labels ?? {});
    if (call === null) return;
    setBusy(terminal.key);
    try {
      await session.rpc("hc", "terminal.label", call.params);
    } catch (error) {
      // The badge names the action that failed (R1: "Seen" / "Unread" — it used to read "Seen" for both).
      session.notify({
        badge: t(mode === "seen" ? "agents4.seen.badge" : "agents4.unread.badge"),
        title: t(mode === "seen" ? "agents4.seen.failed" : "agents4.unread.failed"),
        text: (error as Error).message,
        terminalKey: terminal.key,
      });
    } finally {
      setBusy(null);
    }
  };

  return { receipts, busy, markSeen: (terminal: Terminal) => write(terminal, "seen"), markUnread: (terminal: Terminal) => write(terminal, "unread") };
}
