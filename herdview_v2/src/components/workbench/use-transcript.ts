"use client";

/*
 * The pane's real conversation (ticket 18): `transcript.read` for the open pane, read when the Chat view opens,
 * again whenever the agent settles (its state leaves `working`: a turn just ended, so the file grew), and every
 * 4 s while the last tool call is still running. A read-only scope shows nothing rather than a guess.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useHost, useSession } from "@/lib/client/hosts";
import { readTranscript, readTranscriptEntry, readTranscriptImage, type TranscriptEntry, type TranscriptToolBody } from "@/lib/protocol/transcript-read";
import type { Terminal } from "@/lib/model";

const RUNNING_POLL_MS = 4_000;
const TAIL = 200;

export interface TranscriptState {
  readonly phase: "idle" | "loading" | "ready" | "unavailable" | "failed";
  readonly entries: readonly TranscriptEntry[];
  readonly agent: string | null;
  readonly truncated: boolean;
  readonly reason: string | null;
  /** Bumped on every successful read, so the view can follow a growing transcript. */
  readonly version: number;
  /** The input and output of one tool entry, as the adapter kept them from the last read (null when gone). */
  readonly bodyOf: (id: string) => Promise<TranscriptToolBody | null>;
  /** Một ảnh của một mục, thành data URL (null khi không lấy được); nhớ theo id cho pane này. */
  readonly imageOf: (id: string, n: number) => Promise<string | null>;
}

const IDLE: TranscriptState = { phase: "idle", entries: [], agent: null, truncated: false, reason: null, version: 0, bodyOf: async () => null, imageOf: async () => null };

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
  const load = useCallback(async () => {
    if (!paneId || !canRead || !online) return;
    const pane = paneId;
    wanted.current = pane;
    paneRef.current = pane;
    setSnapshot((prev) => (prev.phase === "ready" ? prev : { ...IDLE, phase: "loading" }));
    try {
      const result = await readTranscript(session, pane, TAIL);
      if (wanted.current !== pane) return;
      versionRef.current += 1;
      setSnapshot({ phase: "ready", entries: result.entries, agent: result.agent, truncated: result.truncated, reason: null, version: versionRef.current, bodyOf, imageOf });
    } catch (failure) {
      if (wanted.current !== pane) return;
      const code = (failure as { code?: unknown } | null)?.code;
      const message = failure instanceof Error ? failure.message : String(failure);
      const phase = code === "transcript_unavailable" ? "unavailable" : "failed";
      setSnapshot({ ...IDLE, phase, reason: typeof code === "string" ? code : message });
    }
  }, [paneId, canRead, online, session, bodyOf, imageOf]);

  useEffect(() => {
    if (!active || !paneId) { wanted.current = null; setSnapshot(IDLE); return; }
    void load();
  }, [active, paneId, agentState, load]);

  const last = snapshot.entries.at(-1);
  const running = active && last?.kind === "tool" && last.status === "running";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), RUNNING_POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  return snapshot;
}
