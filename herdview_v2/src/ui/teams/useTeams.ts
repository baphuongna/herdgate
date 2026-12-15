/*
 * Teams per host (ticket 07): one shared store, so the tree, the board strip, the thread and Needs you read the
 * same board without asking the host once each. A host is polled only while something on screen looks at it:
 * the board every 5 s, the owner's inbox every 8 s, both only while the page is visible, both again right after
 * an action. A host whose plugin has no teams (old bundle, old bridge, Herdr down) is "none", not an error:
 * then nothing about teams is drawn at all.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { HostSession } from "@/lib/client/hosts";
import {
  readTeamActResult, readTeamBoard, readTeamCode, readTeamInbox, readTeamThread,
  type TeamActResult, type TeamBoardView, type TeamCode, type TeamInbox, type TeamThread,
} from "@/lib/protocol/teams";

const BOARD_MS = 5_000;
const INBOX_MS = 8_000;
const THREAD_MS = 4_000;
/** Codes meaning "this host has no teams to ask", not a passing failure. */
const NONE = new Set(["teams_unavailable", "subagents_unavailable", "backend_unavailable", "unknown_method", "no_socket", "socket", "operator_method_denied", "scope"]);
const codeOf = (error: unknown): string => String((error as { code?: unknown } | null)?.code ?? "");

interface HostEntry { board: TeamBoardView | null; inbox: TeamInbox | null; boardUsers: number; inboxUsers: number; timer: number | null; busy: boolean }
const entries = new Map<HostSession, HostEntry>();
const listeners = new Set<() => void>();
let version = 0;
const emit = (): void => { version++; for (const listener of listeners) listener(); };
const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const getVersion = (): number => version;

const online = (host: HostSession): boolean => host.getState().status === "online";

async function readBoard(host: HostSession, entry: HostEntry): Promise<void> {
  try {
    entry.board = readTeamBoard(await host.rpc("tui", "team.board", {}));
  } catch (error) {
    if (NONE.has(codeOf(error))) entry.board = null;
  }
}
async function readInbox(host: HostSession, entry: HostEntry): Promise<void> {
  // The inbox needs scope `act`: a read-only device never asks.
  if (!host.canAct) { entry.inbox = null; return; }
  try {
    entry.inbox = readTeamInbox(await host.rpc("tui", "team.inbox", {}));
  } catch (error) {
    if (NONE.has(codeOf(error))) entry.inbox = null;
  }
}

let tick = 0;
async function poll(host: HostSession, entry: HostEntry, force = false): Promise<void> {
  if (entry.busy || !online(host) || (!force && typeof document !== "undefined" && document.visibilityState !== "visible")) return;
  entry.busy = true;
  tick++;
  try {
    if (entry.boardUsers > 0) await readBoard(host, entry);
    if (entry.inboxUsers > 0 && (force || tick % Math.round(INBOX_MS / BOARD_MS) === 0 || entry.inbox === null)) await readInbox(host, entry);
  } finally {
    entry.busy = false;
    emit();
  }
}

function entryOf(host: HostSession): HostEntry {
  let entry = entries.get(host);
  if (!entry) { entry = { board: null, inbox: null, boardUsers: 0, inboxUsers: 0, timer: null, busy: false }; entries.set(host, entry); }
  return entry;
}

function retain(host: HostSession, what: "board" | "inbox"): () => void {
  const entry = entryOf(host);
  if (what === "board") entry.boardUsers++; else { entry.inboxUsers++; entry.boardUsers++; }
  if (entry.timer === null) {
    entry.timer = window.setInterval(() => void poll(host, entry), BOARD_MS);
  }
  void poll(host, entry, true);
  return () => {
    if (what === "board") entry.boardUsers--; else { entry.inboxUsers--; entry.boardUsers--; }
    if (entry.boardUsers <= 0 && entry.timer !== null) { window.clearInterval(entry.timer); entry.timer = null; }
  };
}

/** This host's team board while the caller is mounted; null when the host has no teams. */
export function useTeamBoard(host: HostSession | null | undefined): TeamBoardView | null {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  useEffect(() => (host ? retain(host, "board") : undefined), [host]);
  return host ? entries.get(host)?.board ?? null : null;
}

/** Every listed host's inbox (Needs you): `[host, inbox]` for the hosts that answered. */
export function useTeamInboxes(list: readonly HostSession[]): { host: HostSession; inbox: TeamInbox; board: TeamBoardView | null }[] {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  const key = list.map((host) => host.id).join("|");
  useEffect(() => {
    const releases = list.map((host) => retain(host, "inbox"));
    return () => { for (const release of releases) release(); };
    // `key` names the list; its identity changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return list.flatMap((host) => {
    const entry = entries.get(host);
    return entry?.inbox ? [{ host, inbox: entry.inbox, board: entry.board }] : [];
  });
}

/** Runs one owner action on `host`; the board and the inbox are read again at once, whatever came back. */
export async function teamAct(host: HostSession, params: Record<string, unknown>): Promise<TeamActResult> {
  try {
    return readTeamActResult(await host.rpc("tui", "team.act", params));
  } finally {
    const entry = entries.get(host);
    if (entry) void poll(host, entry, true);
  }
}

/**
 * The one-time code of one pending approval, asked when the owner's card is on screen. It is issued, not read: each
 * call may issue a new code, so the card asks once. A refusal rejects; the card keeps its fallback text.
 */
export async function teamCode(host: HostSession, id: string): Promise<TeamCode> {
  return readTeamCode(await host.rpc("tui", "team.code", { id }));
}

/** One member's (or one team's) thread, read every 4 s while it is on screen. */
export function useTeamThread(host: HostSession, target: { member: string } | { team: string } | null): { thread: TeamThread | null; error: string | null; refresh: () => void } {
  const [thread, setThread] = useState<TeamThread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const key = target ? ("member" in target ? `m:${target.member}` : `t:${target.team}`) : null;
  useEffect(() => {
    if (!key || !target) { setThread(null); return; }
    let alive = true;
    const read = async (): Promise<void> => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      try {
        const raw = await host.rpc("tui", "team.thread", { ...target, limit: 80 });
        if (alive) { setThread(readTeamThread(raw)); setError(null); }
      } catch (failure) {
        if (alive) setError(failure instanceof Error ? failure.message : String(failure));
      }
    };
    setThread(null);
    void read();
    const timer = window.setInterval(() => void read(), THREAD_MS);
    return () => { alive = false; window.clearInterval(timer); };
    // `key` stands for `target`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, key, nonce]);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { thread, error, refresh };
}
