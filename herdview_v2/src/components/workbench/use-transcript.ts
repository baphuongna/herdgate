"use client";

/*
 * The pane's real conversation (ticket 18): `transcript.read` for the open pane, read when the Chat view opens,
 * again whenever the agent settles (its state leaves `working`: a turn just ended, so the file grew), and while a
 * tool is still running every 4 s. A failed read stays failed and retries on the capped backoff ladder; success,
 * online and a visible document reset the ladder. A read-only scope shows nothing rather than a guess.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import { ladder } from "@/lib/client/read-backoff";
import { readFailed, readStarted, type TranscriptPhase } from "@/lib/client/transcript-read-phase";
import { readTranscript, readTranscriptEntry, readTranscriptImage, type TranscriptEntry, type TranscriptToolBody } from "@/lib/protocol/transcript-read";
import type { Terminal } from "@/lib/model";
import { EARLIER_IDLE, earlierArrived, earlierAsk, earlierFailed, earlierLoading, type EarlierPages } from "@/ui/chat/earlier-pages";

const RUNNING_POLL_MS = 4_000;
const TAIL = 200;

export interface TranscriptState {
  readonly phase: TranscriptPhase;
  readonly retryInMs: number | null;
  readonly retry: () => void;
  readonly entries: readonly TranscriptEntry[];
  readonly agent: string | null;
  readonly truncated: boolean;
  readonly reason: string | null;
  /** Bumped on every successful read, so the view can follow a growing transcript. */
  readonly version: number;
  /** learn-06: the pages above the tail, and the way to ask for the next one. */
  readonly earlier: EarlierPages;
  readonly loadEarlier: () => Promise<void>;
  /** The pages above the tail are read until `id` is loaded (at most 10 pages); `true` when it is. */
  readonly loadUntil: (id: string) => Promise<boolean>;
  /** The input and output of one tool entry, as the adapter kept them from the last read (null when gone). */
  readonly bodyOf: (id: string) => Promise<TranscriptToolBody | null>;
  /** Một ảnh của một mục, thành data URL (null khi không lấy được); nhớ theo id cho pane này. */
  readonly imageOf: (id: string, n: number) => Promise<string | null>;
}

const IDLE: TranscriptState = { phase: "idle", retryInMs: null, retry: () => {}, entries: [], agent: null, truncated: false, reason: null, version: 0, bodyOf: async () => null, imageOf: async () => null, earlier: EARLIER_IDLE, loadEarlier: async () => {}, loadUntil: async () => false };

export function useTranscript(terminal: Terminal | null, active: boolean): TranscriptState {
  const session = useHost();
  const state = useSession();
  const [snapshot, setSnapshot] = useState<TranscriptState>(IDLE);
  const paneId = terminal?.backend === "tui" ? terminal.id : null;
  const canRead = state.hello?.scope === undefined || state.hello.scope === "act";
  const online = state.status === "online" && state.syncStatus === "ready";
  // The agent's state: a change away from `working` means a turn ended and the file grew.
  const agentState = terminal?.status?.state ?? null;
  const versionRef = useRef(0);
  // The pane the latest read belongs to; a late answer for a pane the reader left is dropped.
  const wanted = useRef<string | null>(null);

  const paneRef = useRef<string | null>(null);
  // learn-06: the earlier pages and the tail's entries, mirrored for `loadEarlier` (which must not read a stale closure).
  const earlierRef = useRef<EarlierPages>(EARLIER_IDLE);
  const entriesRef = useRef<readonly TranscriptEntry[]>([]);
  const putEarlier = useCallback((next: EarlierPages): void => {
    earlierRef.current = next;
    setSnapshot((prev) => ({ ...prev, earlier: next }));
  }, []);
  useEffect(() => { putEarlier(EARLIER_IDLE); entriesRef.current = []; }, [paneId, putEarlier]);
  // The images fetched for this pane, by `id:n`: ids are byte offsets, stable for the pane, so a row that closes
  // and opens again shows the same image without asking the adapter again. Dropped with the pane.
  const images = useRef<Map<string, Promise<string | null>>>(new Map());
  useEffect(() => { images.current = new Map(); }, [paneId]);
  const imageOf = useCallback((id: string, n: number): Promise<string | null> => {
    const key = `${id}:${n}`;
    const hit = images.current.get(key);
    if (hit) return hit;
    const pane = paneRef.current;
    if (!pane) return Promise.resolve(null);
    const fetched = readTranscriptImage(session, pane, id, n).catch(() => null);
    images.current.set(key, fetched);
    return fetched;
  }, [session]);
  const bodyOf = useCallback(async (id: string): Promise<TranscriptToolBody | null> => {
    const pane = paneRef.current;
    if (!pane) return null;
    try {
      return await readTranscriptEntry(session, pane, id);
    } catch {
      return null;
    }
  }, [session]);
  /** learn-06: the page above what is on screen. An empty window (no entry in 4 MiB) is followed at once, at most 8 times. */
  const loadEarlier = useCallback(async (): Promise<void> => {
    if (!paneId || !canRead || !online) return;
    const pane = paneId;
    for (let guard = 0; guard < 8; guard++) {
      const base = earlierRef.current;
      const oldestOnScreen = base.entries[0]?.id ?? entriesRef.current[0]?.id;
      const before = earlierAsk(base, oldestOnScreen);
      if (before === null) return;
      putEarlier(earlierLoading(base));
      let next: EarlierPages;
      try {
        const reply = await readTranscript(session, pane, TAIL, before);
        if (wanted.current !== pane) return;
        next = earlierArrived(base, reply, oldestOnScreen);
      } catch {
        if (wanted.current !== pane) return;
        putEarlier(earlierFailed(base));
        return;
      }
      putEarlier(next);
      if (next.status !== "ready" || next.entries.length > base.entries.length) return;
    }
  }, [paneId, canRead, online, session, putEarlier]);

  /** learn-orca-paseo-3 ticket 01: a jump to an entry reads the pages above until it is on screen, 10 pages at most. */
  const loadUntil = useCallback(async (id: string): Promise<boolean> => {
    const loaded = (): boolean => earlierRef.current.entries.some((e) => e.id === id) || entriesRef.current.some((e) => e.id === id);
    for (let page = 0; page < 10; page++) {
      if (loaded()) return true;
      const before = earlierRef.current;
      await loadEarlier();
      if (loaded()) return true;
      if (earlierRef.current === before || earlierRef.current.status !== "ready") break;
    }
    return false;
  }, [loadEarlier]);

  const attemptRef = useRef<((manual: boolean) => Promise<void>) | null>(null);
  const retry = useCallback(() => { void attemptRef.current?.(true); }, []);
  useEffect(() => {
    if (!active || !paneId || !canRead || !online) { wanted.current = null; entriesRef.current = []; setSnapshot(IDLE); return; }
    const pane = paneId;
    const delays = ladder();
    let disposed = false, inFlight = false, failed = false, rerun = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    wanted.current = pane;
    paneRef.current = pane;
    setSnapshot((prev) => (prev.phase === "ready" ? prev : { ...IDLE, phase: "loading", retry, bodyOf, imageOf, earlier: earlierRef.current, loadEarlier, loadUntil }));
    const schedule = (ms: number): void => {
      clearTimeout(timer);
      timer = setTimeout(() => void attempt(false), ms);
    };
    const attempt = async (manual: boolean): Promise<void> => {
      if (disposed) return;
      // A read is out: remember the trigger (the agent settled, a timer fired) and read again once it lands.
      if (inFlight) { rerun = true; return; }
      clearTimeout(timer);
      inFlight = true;
      setSnapshot((prev) => ({ ...prev, phase: readStarted(prev.phase, manual), retryInMs: manual ? null : prev.retryInMs }));
      try {
        const result = await readTranscript(session, pane, TAIL);
        if (disposed) return;
        delays.reset();
        failed = false;
        versionRef.current += 1;
        entriesRef.current = result.entries;
        setSnapshot((prev) => ({ phase: "ready", retryInMs: null, retry, entries: result.entries, agent: result.agent, truncated: result.truncated, reason: null, version: versionRef.current, bodyOf, imageOf, earlier: prev.earlier, loadEarlier, loadUntil }));
        const last = result.entries.at(-1);
        if (last?.kind === "tool" && last.status === "running") schedule(RUNNING_POLL_MS);
      } catch (failure) {
        if (disposed) return;
        failed = true;
        const code = (failure as { code?: unknown } | null)?.code;
        const message = failure instanceof Error ? failure.message : String(failure);
        const retryInMs = delays.next();
        setSnapshot({ ...IDLE, phase: readFailed(manual, code), reason: typeof code === "string" ? code : message, retryInMs, retry, bodyOf, imageOf, earlier: earlierRef.current, loadEarlier, loadUntil });
        schedule(retryInMs);
      } finally {
        inFlight = false;
        // The agent settled while this read was out: read again now, so its final entries are not left for the next event.
        if (rerun && !disposed) { rerun = false; void attempt(false); }
      }
    };
    const visible = (): void => {
      if (document.visibilityState !== "visible") return;
      delays.reset();
      if (failed && !inFlight) void attempt(false);
    };
    document.addEventListener("visibilitychange", visible);
    attemptRef.current = attempt;
    void attempt(false);
    return () => { disposed = true; clearTimeout(timer); document.removeEventListener("visibilitychange", visible); attemptRef.current = null; wanted.current = null; };
  }, [active, paneId, canRead, online, session, bodyOf, imageOf, loadEarlier, loadUntil, retry]);

  const previousAgent = useRef(agentState);
  useEffect(() => {
    const changed = previousAgent.current !== agentState;
    previousAgent.current = agentState;
    if (changed) void attemptRef.current?.(false);
  }, [agentState]);
  return snapshot;
}
