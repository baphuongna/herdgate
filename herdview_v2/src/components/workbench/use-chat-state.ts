"use client";

/*
 * The chat sheet's state and actions (split out of `ChatSheet.tsx`, behaviour unchanged): one draft per pane, the delivery
 * mode, the B15 secret mask, and the three sends the composer owns (shell text / agent prompt / key row) plus the peek read
 * and the new session. `run` is the one gate: nothing is sent while busy or while a read scope / unsynced session blocks it.
 * learn-02: the draft and the mode are kept per pane in the prefs store (debounced 300 ms; a masked draft never reaches the
 * disk; a send clears), so they survive a route change and a reload.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMode } from "@/lib/client/composer-mode";
import { clearDraft, draftKey, readDraft, readMode, writeDraft, writeMode } from "@/lib/client/composer-draft";
import { PREF_PREFIX } from "@/lib/client/settings-data";
import { type HostSession, useHost, useSession } from "@/lib/client/hosts";
import { keyForLabel } from "@/lib/client/keys";
import { peekReadParams } from "@/lib/client/s7-prefs";
import { useT } from "@/lib/i18n";
import type { Terminal } from "@/lib/model";

/** learn-01: the modes moved to the composer mode table; re-exported for the sheet's and the view's callers. */
export type { ChatMode };

const PEEK_LINES = 40;
const MOD_J = "j";
/** learn-02: how long after the last keystroke the draft is written. */
const DRAFT_WRITE_DEBOUNCE_MS = 300;

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Mod+J toggles the sheet, never from inside the terminal's own keys (v1 UX3). */
export function useChatShortcut(toggle: () => void): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== MOD_J) return;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) return;
      if (event.target instanceof Element && event.target.closest(".xterm")) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);
}

/** The one gate every send goes through: nothing runs while busy or blocked; a failure becomes the error line. */
function useChatRun(blockedReason: string | null) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(0);
  const run = async (action: () => Promise<void>): Promise<void> => {
    if (busy || blockedReason) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      setSent((count) => count + 1);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, sent, run };
}

interface SendDeps {
  session: HostSession;
  terminal: Terminal;
  mode: ChatMode;
  draft: string;
  setDraft(value: string): void;
  setSecret(value: boolean): void;
  setPeek(value: string | null): void;
  secret: boolean;
  /** learn-01: told what left the field as text (never a key row, never a masked secret). */
  onSent(text: string): void;
  /** learn-02: the kept draft of this pane is dropped the moment a send leaves. */
  clearKept(): void;
  run(action: () => Promise<void>): Promise<void>;
}

/** The sends the composer owns: shell text / agent prompt / key row, the peek read, and a new session. */
function useChatSends({ session, terminal, mode, draft, setDraft, setSecret, setPeek, secret, onSent, clearKept, run }: SendDeps) {
  /** `override` sends that text instead of the draft (the waiting card's quick choices); the draft is cleared either way. */
  const send = (submit: boolean, override?: string): Promise<void> => run(async () => {
    const content = override ?? draft;
    if (mode === "key") {
      const keys = content.trim().split(/\s+/).flatMap((label) => keyForLabel(label) ?? [label]);
      if (keys.length === 0) return;
      await session.sendKeys(terminal, keys);
      setDraft("");
      clearKept();
      return;
    }
    const text = content.replace(/\n+$/, "");
    if (!text) return;
    await session.sendPromptOrText(terminal, text, { asAgentPrompt: mode === "agent", submit });
    if (!secret) onSent(text);
    setDraft("");
    clearKept();
    setSecret(false); // B15: a secret is not kept as a draft once it left, and the mask does not outlive it
  });

  const readPeek = (): Promise<void> => run(async () => {
    const { method, params } = peekReadParams(terminal.backend, terminal.id, PEEK_LINES);
    const result = await session.rpc(terminal.backend, method, params);
    setPeek(typeof (result as { text?: unknown } | null)?.text === "string" ? (result as { text: string }).text : "");
  });

  const newSession = (): Promise<void> => run(async () => { await session.createHcTerminal({}); });
  return { send, readPeek, newSession };
}

export function useChatState(terminal: Terminal, { onSent }: { onSent?: (text: string) => void } = {}) {
  const { t } = useT();
  const session = useHost();
  const state = useSession();
  const key = terminal.key;
  const [mode, setModeState] = useState<ChatMode>(() => readMode(key) ?? "shell");
  const [drafts, setDrafts] = useState<Record<string, string>>(() => ({ [key]: readDraft(key) }));
  const [peek, setPeek] = useState<string | null>(null);
  const [secret, setSecret] = useState(false);
  const tellSent = onSent ?? (() => {});
  const draft = drafts[key] ?? "";
  const readOnly = state.hello?.scope !== undefined && state.hello.scope !== "act";
  const synced = state.status === "online" && state.syncStatus === "ready";
  const blockedReason = readOnly ? t("composer.readOnly") : !synced ? t("composer.paused") : null;
  const { busy, error, setError, sent, run } = useChatRun(blockedReason);

  // A pane switch starts a clean peek and a clean error; each pane keeps its own draft and mode (learn-02: read back from the store).
  useEffect(() => {
    setPeek(null); setError(null);
    setDrafts((current) => (current[key] === undefined ? { ...current, [key]: readDraft(key) } : current));
    setModeState(readMode(key) ?? "shell");
  }, [key, setError]);

  const setDraft = useCallback((value: string): void => setDrafts((current) => ({ ...current, [key]: value })), [key]);
  const setMode = useCallback((value: ChatMode): void => { setModeState(value); writeMode(key, value); }, [key]);

  // learn-02: the draft is written DEBOUNCE_MS after the last change, never while masked; a pane switch or an unmount writes it at once.
  const latest = useRef({ key, draft, mode, secret });
  latest.current = { key, draft, mode, secret };
  useEffect(() => {
    if (secret) return;
    const timer = window.setTimeout(() => writeDraft(key, draft, mode), DRAFT_WRITE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [key, draft, mode, secret]);
  useEffect(() => () => {
    const last = latest.current;
    if (last.key === key && !last.secret) writeDraft(last.key, last.draft, last.mode);
  }, [key]);
  // Another tab cleared or changed this pane's draft: read it back.
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== null && event.key !== `${PREF_PREFIX}${draftKey(key)}`) return;
      setDrafts((current) => ({ ...current, [key]: readDraft(key) }));
    };
    globalThis.addEventListener?.("storage", onStorage);
    return () => globalThis.removeEventListener?.("storage", onStorage);
  }, [key]);
  const sends = useChatSends({ session, terminal, mode, draft, setDraft, setSecret, setPeek, secret, onSent: tellSent, clearKept: () => clearDraft(key), run });

  return { state, mode, setMode, draft, setDraft, busy, error, peek, sent, secret, setSecret, blockedReason, ...sends };
}

export type ChatState = ReturnType<typeof useChatState>;
