/* The interactive composer for Herdr TUI panes (and the optional prompt bar for hc terminals). */
import { type Drafts, type SendMode, errorText } from "./shared";
import { KeyBar } from "./KeyBar";
import { UnsentText, type UnsentItem } from "./UnsentText";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Bot, ClipboardPaste, Eye, EyeOff, Send, Settings2, Terminal as TerminalIcon } from "lucide-react";
import { Badge } from "@confluence/components/badge/index";
import { Button } from "@confluence/components/button/index";
import { Dialog } from "@confluence/components/dialog/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { Kbd } from "@confluence/components/kbd/index";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import { Switch } from "@confluence/components/switch/index";
import { TextArea } from "@confluence/components/text-area/index";
import { TextField } from "@confluence/components/text-field/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import { chordFor, chordForTyped, keyForLabel } from "@/lib/client/keys";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { session, useSession } from "@/lib/client/session";
import {
  INPUT_MODES,
  INPUT_MODE_PREF,
  OSC52_POLICIES,
  OSC52_PREF,
  RECENT_PATHS_PREF,
  WAKE_LOCK_PREF,
  WHEEL_SPEED_PREF,
  inputModeAllowsDirect,
  pushRecentPath,
  setInputMode,
  storedRange,
  useStoredPref,
  type InputMode,
  type Osc52Policy,
} from "@/lib/client/input-mode";
import { pendingOsc52, resolveOsc52, subscribeOsc52, type Osc52Request } from "@/lib/client/osc52";
import {
  BIND_ACTIONS,
  stepPrefix,
  BINDINGS_PREF,
  chordFromEvent,
  clearBinding,
  loadBindings,
  reservedReason,
  saveBindings,
  setBinding,
  terminalHasFocus,
  type BindAction,
  type Binding,
} from "@/lib/client/key-bindings";
import { holdWakeLock, interactionClock, probeWakeLock, wakeWanted } from "@/lib/client/wake-lock";
import { queuedInputCount, subscribeQueuedInput, type QueuedInput } from "@/lib/client/input-queue";

/**
 * The composer for Herdr TUI panes (and the optional prompt bar for hc terminals). It owns the
 * phone input surface of slice S3: the key bar and arrow pad (B01/B02/B04), latched modifiers
 * (B03), the input-line/direct choice (B21), the deliberate keyboard toggle (B05), quoted
 * selections (B12), unsent text after a failed send (B10), the secret mask (B15), inserting a
 * path (B14), the OSC 52 confirmation chip (B13) and the type-ahead count (B07).
 */
/** What a view may ask of the composer: put the keyboard on the draft (B05, `line` mode). */
export interface ComposerHandle {
  focusDraft(): void;
}

export function TerminalComposer({ terminal, meta, canAct, drafts, enqueue, onFocusTerminal, getSelection, hasSelection, ref, keysOnly = false, touch = false }: {
  terminal: Terminal; meta?: TerminalMeta; canAct: boolean; drafts: Drafts;
  /** Only the thin key row: the terminal takes the typing, the row adds the keys a soft keyboard lacks. */
  keysOnly?: boolean;
  /** A finger device: a physical keyboard has Esc, Tab and the arrows already, so only touch gets the key row. */
  touch?: boolean;
  enqueue?: (item: QueuedInput) => Promise<void>;
  /** Focus the terminal's own input (B05, `direct` mode); the view passes this only where it can be focused. */
  onFocusTerminal?: () => void;
  /** The text currently selected in the pane (B12), quoted into the draft, never sent. */
  getSelection?: () => string;
  /** Whether that selection exists right now (B12): the quote button waits for one, not for `canAct`. */
  hasSelection?: boolean;
  /** B05: the view's toolbar Keyboard button opens this draft when the device types on the input line. */
  ref?: Ref<ComposerHandle>;
}) {
  const hasAgent = Boolean(meta?.agentName || (terminal.status && terminal.status.state !== "unknown"));
  const blocked = terminal.backend === "tui" && terminal.status?.state === "blocked";
  const [choice, setChoice] = useState<{ mode: SendMode; blocked: boolean } | null>(null);
  // Don't carry a previous command/prompt selection into a different reply context.
  if (choice && choice.blocked !== blocked) setChoice(null);
  const chosenMode = choice?.blocked === blocked ? choice.mode : undefined;
  const mode = blocked ? chosenMode === "shell" ? "shell" : null
    : hasAgent && terminal.backend === "tui" ? chosenMode ?? "agent" : "shell";
  const key = terminal.key;
  const draft = drafts.values.get(key) ?? "";
  // B05/B12: the field the keyboard button focuses and the quote lands in; the views reach it
  // through the `ComposerHandle` ref so their toolbar button can open the same surface.
  const field = useRef<HTMLTextAreaElement | null>(null);
  useImperativeHandle(ref, () => ({ focusDraft: () => field.current?.focus() }), []);
  const setDraft = (value: string) => {
    if (value) drafts.values.set(key, value);
    else drafts.values.delete(key);
    drafts.changed();
  };
  const pending = drafts.pending.get(key) ?? null;
  const [sendError, setSendError] = useState<string | null>(null);
  const composing = useRef(false);
  const { hello, syncStatus, terminals, selected } = useSession();

  // B03: one tap holds a modifier for the next key, a double tap locks it; state is shown on the key.
  const [held, setHeld] = useState<readonly string[]>([]);
  const [locked, setLocked] = useState<readonly string[]>([]);
  const lastToggle = useRef<{ label: string; at: number } | null>(null);
  const toggleModifier = (label: string): void => {
    const now = Date.now();
    const last = lastToggle.current;
    const double = last !== null && last.label === label && now - last.at < 350;
    lastToggle.current = double ? null : { label, at: now };
    if (double) {
      setHeld((list) => list.filter((item) => item !== label));
      setLocked((list) => (list.includes(label) ? list.filter((item) => item !== label) : [...list, label]));
    } else if (locked.includes(label)) {
      // One tap on a locked modifier lets it go: a lock must be easy to get out of.
      setLocked((list) => list.filter((item) => item !== label));
      setHeld((list) => list.filter((item) => item !== label));
    } else {
      setHeld((list) => (list.includes(label) ? list.filter((item) => item !== label) : [...list.filter((item) => item !== label), label]));
      setLocked((list) => list.filter((item) => item !== label));
    }
  };
  const releaseOneShot = (): void => setHeld([]);

  // A latched Ctrl/Alt also reaches the next letter typed into this pane's terminal (the soft
  // keyboard has no Ctrl): Ctrl on the row, then `c` on the keyboard, sends one ctrl+c. Captured on
  // the window before the terminal sees it; keydown on a desk keyboard, beforeinput where a soft
  // keyboard reports "Unidentified" keys.
  const root = useRef<HTMLDivElement | null>(null);
  const chordKeys = useRef<(keys: string[]) => void>(() => undefined);
  useEffect(() => {
    const ctrl = held.includes("Ctrl") || locked.includes("Ctrl");
    const alt = held.includes("Alt") || locked.includes("Alt");
    if (!ctrl && !alt) return;
    const inPane = (target: EventTarget | null): boolean => {
      const pane = root.current?.parentElement;
      return target instanceof Node && !!pane && pane.contains(target) && !root.current?.contains(target);
    };
    const take = (char: string, event: Event): void => {
      const chord = chordForTyped(char, ctrl, alt);
      if (!chord) return;
      event.preventDefault();
      event.stopPropagation();
      chordKeys.current(chord);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!inPane(event.target) || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
      take(event.key, event);
    };
    const onBeforeInput = (event: InputEvent): void => {
      if (!inPane(event.target) || !event.data) return;
      take(event.data.slice(-1), event);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("beforeinput", onBeforeInput, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("beforeinput", onBeforeInput, true);
    };
  }, [held, locked]);

  // B21: the input line or typing straight into the terminal, `auto` by device; also the sheet's
  // wheel speed (A24), wake lock (B19) and OSC 52 policy (B13), all per device.
  const [inputModeState, setInputModeState] = useStoredPref<string>(INPUT_MODE_PREF, "auto");
  const inputMode = (INPUT_MODES as readonly string[]).includes(inputModeState) ? (inputModeState as InputMode) : "auto";
  // B05: the keyboard button opens whatever surface takes the keys in this mode — the terminal
  // itself in `direct`, the draft the device types into when it stays on the input line.
  const allowsDirect = inputModeAllowsDirect(inputMode);
  const [wheelSpeed, setWheelSpeed] = useStoredPref<number>(WHEEL_SPEED_PREF, 3);
  const [wakeLock, setWakeLock] = useStoredPref<boolean>(WAKE_LOCK_PREF, true);
  const [osc52, setOsc52] = useStoredPref<string>(OSC52_PREF, "ask");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bindingsOpen, setBindingsOpen] = useState(false);
  const [bindings, setBindings] = useState<Binding[]>(loadBindings);
  const [recording, setRecording] = useState<BindAction | null>(null);
  const [recordNote, setRecordNote] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [secret, setSecret] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  const [pathValue, setPathValue] = useState("");
  const [recent, setRecent] = useStoredPref<string[]>(RECENT_PATHS_PREF, []);
  const [unsent, setUnsent] = useState<UnsentItem | null>(null);
  const [osc52Ask, setOsc52Ask] = useState<Osc52Request | null>(pendingOsc52);
  useEffect(() => subscribeOsc52(setOsc52Ask), []);

  // B07: how much typed input is still waiting for the terminal to take input.
  const [queued, setQueued] = useState(queuedInputCount);
  useEffect(() => subscribeQueuedInput(() => setQueued(queuedInputCount())), []);

  // B19: a screen lock is offered only where the browser actually grants one (probed once, because
  // Firefox exposes `navigator.wakeLock` and then rejects), and it is held only after the user
  // touched this pane — an untouched page on a desk must not keep a screen lit — for a few minutes.
  const [wakeAvailable, setWakeAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    void probeWakeLock().then((ok) => { if (!cancelled) setWakeAvailable(ok); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!wakeAvailable || !wakeLock) return;
    const clock = interactionClock();
    clock.note();
    const off = holdWakeLock(
      (listener) => {
        document.addEventListener("visibilitychange", listener);
        return () => document.removeEventListener("visibilitychange", listener);
      },
      () => !document.hidden && wakeWanted(clock.last(), Date.now(), true),
      globalThis.navigator?.wakeLock,
      (listener) => clock.subscribe(listener),
    );
    return off;
  }, [wakeAvailable, wakeLock]);

  const run = async (kind: "draft" | "keys", send: () => Promise<void>, keep?: string): Promise<void> => {
    // The key bar is a queue, not a modal: a press during a send still joins the line.
    if (!canAct || !session.canAct || (kind === "draft" && drafts.pending.has(key)) || composing.current) return;
    drafts.pending.set(key, kind);
    drafts.changed();
    setSendError(null);
    try {
      await send();
      setUnsent(null);
    } catch (err) {
      // B10: the pane did not take it. Keep the text for review; nothing is ever replayed by itself.
      if (keep) setUnsent({ id: `${Date.now()}`, text: keep, error: errorText(err) });
      setSendError(errorText(err));
    } finally {
      drafts.pending.delete(key);
      drafts.changed();
    }
  };
  const sendNow = (submit = true): void => {
    if (!mode || !draft || (mode === "agent" && !draft.trim())) return;
    const text = draft;
    void run("draft", async () => {
      if (enqueue) {
        if (mode === "agent") await enqueue({ kind: "text", text, asAgentPrompt: true });
        else await enqueue(submit ? { kind: "paste", text, submit: true } : { kind: "paste", text });
      } else {
        // hc composer RPCs are separate sends, with no ordering guarantee relative to the attach stream.
        await session.sendPromptOrText(terminal, text, { asAgentPrompt: mode === "agent", submit });
      }
      if (drafts.values.get(key) === text) setDraft("");
      // B15: a secret is not kept as a draft once it left.
      if (secret) {
        setDraft("");
        setSecret(false);
      }
    }, text);
  };
  const sendKeys = (keys: string[]) => void run("keys", () =>
    enqueue ? enqueue({ kind: "keys", keys }) : session.sendKeys(terminal, keys));
  chordKeys.current = (keys: string[]): void => {
    lastToggle.current = null;
    void sendKeys(keys);
    if (held.length) releaseOneShot();
  };
  /** A key bar press: a latched modifier turns it into one chord, then releases the one-shot hold. */
  const keyPress = (labels: string[]): void => {
    const label = labels[0] ?? "";
    // A key press in between two modifier taps means they were not a double tap.
    lastToggle.current = null;
    const ctrl = held.includes("Ctrl") || locked.includes("Ctrl");
    const alt = held.includes("Alt") || locked.includes("Alt");
    const chord = ctrl || alt ? chordFor(label, ctrl, alt) : null;
    const keys = chord ?? keyForLabel(label);
    void sendKeys(keys ?? labels);
    if (held.length) releaseOneShot();
  };
  const quoteSelection = (): void => {
    const text = getSelection?.().trim();
    if (!text) return;
    const quoted = text.split(/\r?\n/).map((line) => `> ${line}`).join("\n");
    setDraft(draft ? `${draft.replace(/\s+$/, "")}\n${quoted}\n` : `${quoted}\n`);
  };
  const insertPath = (path: string): void => {
    const clean = path.trim();
    if (!clean) return;
    setDraft(`${draft}${draft && !/\s$/.test(draft) ? " " : ""}${clean}`);
    setRecent(pushRecentPath(recent, clean));
    setPathValue("");
    setPathOpen(false);
  };

  // B16/B17: Herdr's prefix chords run here, and only while a terminal has the focus — a field or
  // a dialog keeps its own keys. The default prefix is two presses (`Ctrl+B`, then `N`/`P`/`E`).
  useEffect(() => {
    if (recording || !canAct) return;
    let state = { armed };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat) return;
      // Never hijack the composer field or a dialog; the terminal's own textarea is fine.
      if (!terminalHasFocus(document.activeElement)) return;
      const step = stepPrefix(state, event, bindings);
      state = { armed: step.armed };
      setArmed(step.armed);
      if (!step.consumed) return;
      event.preventDefault();
      event.stopPropagation();
      if (!step.action) return;
      if (step.action === "pane.next" || step.action === "pane.previous") {
        const index = terminals.findIndex((item) => item.key === selected);
        if (index < 0 || terminals.length < 2) return;
        const delta = step.action === "pane.next" ? 1 : terminals.length - 1;
        session.select(terminals[(index + delta) % terminals.length]!.key);
      } else if (step.action === "input.settings") {
        setSettingsOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [bindings, canAct, recording, armed, terminals, selected]);

  // B17: the recorder takes the next chord (a bare modifier keeps waiting) and refuses the ones the
  // browser or the OS owns, so a binding never looks recorded and then never fires.
  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") { setRecording(null); setRecordNote(null); return; }
      const chord = chordFromEvent(event);
      if (!chord) return;
      const refusal = reservedReason(chord);
      if (refusal) { setRecordNote(refusal); return; }
      const next = setBinding(bindings, recording, chord);
      setBindings(next);
      saveBindings(next);
      setRecording(null);
      setRecordNote(null);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [recording, bindings]);

  // B12/rule 2: a read-only session still renders the composer's local row — quoting a selection,
  // the input settings, a draft that survives — with the read-only banner; only the sends are
  // closed (every send path checks `canAct`), so nothing here writes anywhere.
  const readOnly = hello?.scope === "read";

  const modeOptions: SegmentOption<SendMode | "choose">[] = [
    { value: "agent", label: `Agent (${meta?.agentName ?? "prompt"})`, disabled: blocked, icon: <Bot className="size-3" aria-hidden="true" /> },
    { value: "shell", label: "Shell Text", icon: <TerminalIcon className="size-3" aria-hidden="true" /> },
  ];
  const osc52Value = (OSC52_POLICIES as readonly string[]).includes(osc52) ? (osc52 as Osc52Policy) : "ask";

  // The queue orders presses behind whatever is in flight, so the row stays live: a tap during a
  // send joins the line instead of being refused.
  const keyRow = (
    <KeyBar canAct={canAct} onKey={keyPress} held={held} locked={locked} onToggleModifier={toggleModifier} disabledNote={readOnly ? "Observe-only session: keys are not sent." : undefined} />
  );

  if (keysOnly) {
    // One thin row under the terminal: the soft keyboard types into the pane, these add Esc, Tab,
    // Ctrl and the arrows it lacks, and ⌨ brings the keyboard up on the pane.
    return (
      <div ref={root} className="hv-keyrow flex items-center gap-1 border-t border-(--aui-border) bg-(--hv-rail) px-1.5 py-1" role="group" aria-label="Terminal keys">
        <div className="min-w-0 flex-1">{keyRow}</div>
        {onFocusTerminal && (
          <IconButton label="Keyboard" icon={<span className="text-[11px]">⌨</span>} size="sm" disabled={!canAct} onClick={onFocusTerminal} />
        )}
      </div>
    );
  }

  return (
    <div ref={root} data-composer-pane={key} className="hv-terminal-composer flex flex-col gap-2 border-t border-(--aui-border) bg-(--hv-rail) p-2.5" aria-label="Terminal input">
      {readOnly && (
        <div className="flex items-center justify-between gap-2 text-xs text-(--aui-muted)">
          <span>Read-only session (`scope: read`) — terminal size and focus stay untouched.</span>
          <Badge size="sm">observe</Badge>
        </div>
      )}
      {!canAct && !readOnly && <p className="m-0 text-xs text-(--aui-muted)">{syncStatus === "syncing" ? "Synchronizing… input paused" : "Input paused until the session is synchronized"}</p>}
      {blocked && (
        <div className="flex items-center gap-2 rounded-(--aui-radius-sm) border border-(--aui-warning)/35 bg-(--aui-warning-soft) px-2.5 py-1.5 text-xs text-(--aui-warning)">
          <Bot className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{mode ? "Agent waiting · replying in the pane" : "Agent waiting · choose Shell Text or a key to reply"}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {hasAgent && terminal.backend === "tui" && (
          <SegmentedControl
            aria-label="Input delivery mode"
            size="sm"
            variant="tray"
            options={modeOptions}
            value={mode ?? "choose"}
            onChange={(next) => { if (next !== "choose") setChoice({ mode: next, blocked }); }}
            disabled={!canAct || pending !== null}
          />
        )}
        <div className="ml-auto flex items-center gap-1">
          <span className="hidden items-center gap-1 text-[11px] text-(--aui-muted) sm:inline-flex">
            <Kbd keys={["mod", "enter"]} /> send
          </span>
          {onFocusTerminal && (
            <Tooltip content="Open the phone keyboard on the terminal (B05)">
              <IconButton label="Keyboard" icon={<span className="text-[11px]">⌨</span>} size="sm" disabled={!canAct}
                onClick={() => (allowsDirect ? onFocusTerminal?.() : field.current?.focus())} />
            </Tooltip>
          )}
          {getSelection && (
            <Tooltip content="Quote the selection into the draft (B12)">
              <IconButton label="Quote selection" icon={<span className="text-[11px]">❝</span>} size="sm" disabled={!hasSelection} onClick={quoteSelection} />
            </Tooltip>
          )}
          <Tooltip content="Input settings">
            <IconButton label="Input settings" icon={<Settings2 className="size-3.5" aria-hidden="true" />} size="sm" onClick={() => setSettingsOpen(true)} />
          </Tooltip>
        </div>
      </div>

      {/* The key row is for fingers only; a desk keyboard already has every key on it. */}
      {touch && keyRow}

      {queued > 0 && <p role="status" className="m-0 text-[11px] text-(--aui-muted)">queued: {queued}</p>}

      {unsent && (
        <UnsentText
          item={unsent}
          canAct={canAct}
          onRetry={() => { const text = unsent.text; setUnsent(null); setDraft(text); }}
          onDiscard={() => setUnsent(null)}
        />
      )}

      {osc52Ask && osc52Value === "ask" && (
        <div className="hv-osc52" role="group" aria-label="Clipboard request">
          <span>Program wants to copy to your clipboard:</span>
          <code title={osc52Ask.text}>{osc52Ask.text.slice(0, 60)}</code>
          <Button size="sm" variant="secondary" onClick={() => { setOsc52Ask(null); resolveOsc52(true); }}>Allow</Button>
          <Button size="sm" variant="ghost" onClick={() => { setOsc52Ask(null); resolveOsc52(false); }}>Deny</Button>
        </div>
      )}

      {pathOpen && (
        <div className="hv-path" role="group" aria-label="Insert path">
          <TextField
            aria-label="Path to insert"
            placeholder="/home/me/project or a file path"
            value={pathValue}
            onChange={(e) => setPathValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                insertPath(pathValue);
              }
            }}
          />
          <Button size="sm" variant="secondary" disabled={!pathValue.trim()} onClick={() => insertPath(pathValue)}>Insert</Button>
          <Button size="sm" variant="ghost" onClick={() => setPathOpen(false)}>Cancel</Button>
          {recent.length > 0 && (
            <div className="hv-path__recent" aria-label="Recent paths">
              {recent.map((path) => <button key={path} type="button" onClick={() => insertPath(path)}>{path}</button>)}
            </div>
          )}
        </div>
      )}

      <div className="flex items-end gap-2">
        <div className={`min-w-0 flex-1${secret ? " hv-secret" : ""}`} data-on={secret || undefined}>
          <TextArea
            ref={field}
            aria-label="Prompt or command"
            minRows={1}
            maxRows={5}
            maxLength={32 * 1024}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            readOnly={!canAct}
            spellCheck={mode === "agent" && !secret}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete={secret ? "off" : undefined}
            onBlur={() => { composing.current = false; }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            aria-keyshortcuts="Meta+Enter Control+Enter"
            onKeyDown={(e) => {
              // B06: an IME's Enter commits the preedit; only a real Enter sends.
              if (e.key !== "Enter" || composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
              if (e.metaKey || e.ctrlKey || (!e.shiftKey && !e.altKey && !draft.includes("\n"))) {
                e.preventDefault();
                if (!e.repeat) void sendNow();
              }
            }}
            placeholder={
              secret ? "Secret input — masked here, sent as typed"
                : mode === "agent"
                  ? `Prompt ${meta?.agentName ?? "agent"} on ${terminal.id}… (Enter or ⌘Enter)`
                  : blocked ? "Type a reply for the pane…" : `Send command to ${terminal.id}…`
            }
          />
          {secret && draft && <span className="hv-secret__mask" aria-hidden="true">{"•".repeat(Math.min(draft.length, 120))}</span>}
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            {terminal.backend === "tui" && (
              <Tooltip content="Insert a path (B14)">
                <IconButton label="Insert path" icon={<span className="text-[11px]">⌸</span>} size="sm" disabled={!canAct} onClick={() => setPathOpen((open) => !open)} />
              </Tooltip>
            )}
            <Tooltip content={secret ? "Stop masking this input" : "Mask this input (B15)"}>
              <IconButton
                label={secret ? "Secret input on" : "Secret input off"}
                icon={secret ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
                size="sm"
                disabled={!canAct}
                onClick={() => setSecret((on) => !on)}
              />
            </Tooltip>
          </div>
        </div>
        {(!readOnly || draft) && terminal.backend === "tui" && mode === "shell" && <Tooltip content="Paste into the pane without pressing Enter">
          <IconButton label="Paste without Enter" icon={<ClipboardPaste size={16} aria-hidden="true" />} size="md" disabled={!canAct || pending !== null || !draft} onClick={() => sendNow(false)} />
        </Tooltip>}
        {/* A read session draws the send affordances only once there is something to send (a draft
            the dock or a quote can still fill); they stay blocked — read never writes. */}
        {(!readOnly || draft) && (
          <Button
            variant="primary"
            size="md"
            loading={pending === "draft"}
            disabled={!canAct || !mode || pending !== null || !draft || (mode === "agent" && !draft.trim())}
            title={mode === "agent" ? "Send agent prompt" : "Send text and press Enter"}
            icon={<Send className="size-3.5" aria-hidden="true" />}
            onClick={() => sendNow()}
          >
            Send
          </Button>
        )}
      </div>

      {sendError && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{sendError}</p>}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen} title="Terminal input" description="Per-device: stored in this browser only." size="md">
        <div className="flex flex-col gap-3 text-sm">
          <label className="hv-input-modes">
            <span>Typing</span>
            <SegmentedControl
              aria-label="Input mode"
              size="sm"
              options={INPUT_MODES.map((value) => ({ value, label: value === "auto" ? "Auto (device)" : value === "line" ? "Input line" : "Type in terminal" }))}
              value={inputMode}
              onChange={(value) => { setInputModeState(value); setInputMode(value); }}
            />
          </label>
          <label>
            <span>Wheel speed: {wheelSpeed}×</span>
            <input
              type="range"
              aria-label="Wheel speed"
              min={1}
              max={10}
              step={1}
              value={storedRange(WHEEL_SPEED_PREF, wheelSpeed)}
              onChange={(e) => setWheelSpeed(Number(e.target.value))}
            />
          </label>
          {wakeAvailable === true && (
            <Switch label="Keep the screen awake while typing" checked={wakeLock} onChange={(e) => setWakeLock(e.target.checked)} placement="end" />
          )}
          {wakeAvailable === false && (
            <p className="m-0 text-xs text-(--aui-muted)">This browser grants no screen wake lock (Firefox refuses it), so the screen may sleep.</p>
          )}
          <div className="hv-input-modes">
            <span>Shortcuts</span>
            <Button size="sm" variant="secondary" onClick={() => { setSettingsOpen(false); setBindingsOpen(true); }}>Edit shortcuts…</Button>
          </div>
          <label className="hv-input-modes">
            <span>Clipboard from the pane (OSC 52)</span>
            <SegmentedControl
              aria-label="OSC 52 clipboard"
              size="sm"
              options={OSC52_POLICIES.map((value) => ({ value, label: value }))}
              value={osc52Value}
              onChange={(value) => setOsc52(value)}
            />
          </label>
          <p className="m-0 text-xs text-(--aui-muted)">
            Input mode applies to this device. `Auto` types straight into the terminal; `Line` keeps an input line instead.
          </p>
        </div>
      </Dialog>

      <Dialog open={bindingsOpen} onOpenChange={setBindingsOpen} title="Edit shortcuts" description="Herdr's prefix runs these while a terminal has the focus." size="md">
        <div className="flex flex-col gap-2 text-sm">
          {BIND_ACTIONS.map(({ id, label }) => {
            const binding = bindings.find((item) => item.action === id);
            return (
              <div key={id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-32 flex-1">{label}</span>
                <code className="text-xs">{binding?.chord ?? "unset"}</code>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={`Record ${label}`}
                  onClick={() => { setRecording(id); setRecordNote(null); }}
                >
                  {recording === id ? "Press keys…" : "Record"}
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Clear ${label}`} disabled={!binding} onClick={() => { const next = clearBinding(bindings, id); setBindings(next); saveBindings(next); }}>Clear</Button>
              </div>
            );
          })}
          {recordNote && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{recordNote}</p>}
          <p className="m-0 text-xs text-(--aui-muted)">
            A chord the browser or the OS owns (Ctrl+W/N/T/L, ⌘W…) cannot be taken by the page, so it is refused
            here. Explorer toggling stays in the toolbar: this slice does not own that state.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
