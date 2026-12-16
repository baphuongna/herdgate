"use client";

/*
 * React over the attention store (learn-07): the snapshot for `useSyncExternalStore`, the count of finished panes
 * the badge draws, and the two presence signals — the workbench's selected pane (seen after VIEWED_MS, at once
 * when its chat is open) and the Needs you page's acknowledgement of the finishes it listed (after VIEWED_MS open).
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { VIEWED_MS, attention, finishedCount, waitingCount, type AttentionSnapshot } from "@/lib/client/attention-store";

/** The store's snapshot; re-renders when a mark, a mute or a seen record changes. */
export function useAttention(): AttentionSnapshot {
  const store = attention();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Finished panes the surfaces count: a mute hides them, a wait is not counted here. */
export function useFinishedCount(): number {
  return finishedCount(useAttention());
}

/** Panes waiting for an answer: what the right bar's Agent tab counts (learn-08). */
export function useWaitingCount(): number {
  return waitingCount(useAttention());
}

/** The workbench shows this pane of this host (or none); its chat view counts as seeing it at once. */
export function usePaneViewer(hostId: string | null, paneKey: string | null, chat: boolean): void {
  const latest = useRef({ hostId, paneKey, chat });
  latest.current = { hostId, paneKey, chat };
  useEffect(() => {
    attention().viewing(hostId, paneKey, chat);
    return () => { attention().viewing(null, null, false); };
  }, [hostId, paneKey, chat]);
}

/**
 * The page listed these finishes; leaving it after VIEWED_MS acknowledges them (the person has seen the cards).
 * `keys` is read at unmount, so the cards on screen last are the ones acknowledged.
 */
export function useAcknowledgeFinished(keys: readonly Readonly<{ hostId: string; paneKey: string }>[]): void {
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    const openedAt = Date.now();
    return () => {
      if (Date.now() - openedAt < VIEWED_MS) return;
      attention().acknowledge(latest.current);
    };
  }, []);
}
