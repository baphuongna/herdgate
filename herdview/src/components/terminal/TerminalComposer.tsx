/* The interactive composer for Herdr TUI panes (and the optional prompt bar for hc terminals). */
import { type Drafts, type SendMode, QUICK_KEYS, EXTRA_KEYS, errorText } from "./shared";
import { KeyBar, KeyPad } from "./KeyBar";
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
import { chordFor, keyForLabel } from "@/lib/client/keys";
import { displayTitle, type Terminal, type TerminalMeta } from "@/lib/model";
import { useT } from "@/lib/i18n";
import "@/styles/decision.css";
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

export function TerminalComposer({ terminal, meta, canAct, drafts, enqueue, onFocusTerminal, getSelection, hasSelection, ref }: {
  terminal: Terminal; meta?: TerminalMeta; canAct: boolean; drafts: Drafts;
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
  const { t } = useT();
  const title = displayTitle(terminal, meta);
  const writeTo = t("composer.write", { pane: title === terminal.id ? meta?.agentName ?? t("composer.pane") : title });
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
  const [moreKeys, setMoreKeys] = useState(false);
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

  return (
    <div className="hv-composer-stack">
      {readOnly && (
        <div className="flex items-center justify-between gap-2 text-xs text-(--aui-muted)">
          <span>Read-only session (`scope: read`) — terminal size and focus stay untouched.</span>
          <Badge size="sm">observe</Badge>
        </div>
      )}
      {!canAct && !readOnly && <p className="m-0 text-xs text-(--aui-muted)">{syncStatus === "syncing" ? "Synchronizing… input paused" : "Input paused until the session is synchronized"}</p>}
      <details className="hv-composer-controls" onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.preventDefault(); event.stopPropagation(); event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}>
        <summary aria-label={t("composer.controls")}><span className="hv-composer-controls__glyph" aria-hidden="true">☰</span><span className="hv-composer-controls__label">{t("composer.controls")}</span></summary>
        <div className="flex flex-col gap-1">
          {blocked && !mode && <p className="m-0">{t("composer.chooseReplyMode")}</p>}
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
            <div className="hv-terminal-keys" aria-label="Keys sent to the pane" role="group">
              {QUICK_KEYS.map((k) => (
                <Button key={k.label} size="sm" variant="secondary" disabled={!canAct || pending !== null} onClick={() => sendKeys(k.keys)}>
                  {k.label}
                </Button>
              ))}
              <Button size="sm" variant="ghost" aria-label="More terminal keys" aria-expanded={moreKeys} onClick={() => setMoreKeys((value) => !value)}>⋯</Button>
            </div>
            <span className="ml-auto hidden items-center gap-1 text-(length:--hv-text-micro) text-(--aui-muted) sm:inline-flex">
              <Kbd keys={["mod", "enter"]} /> {t("composer.send")}
            </span>
          </div>

          {moreKeys && <div className="hv-terminal-keys" role="group" aria-label="Extra terminal keys">
            {EXTRA_KEYS.map((k) => <Button key={k.label} size="sm" variant="secondary" disabled={!canAct || pending !== null} onClick={() => sendKeys(k.keys)}>{k.label}</Button>)}
          </div>}

          <div className="flex items-start gap-2">
            <KeyPad canAct={canAct} onKey={(labels) => void sendKeys(keyForLabel(labels[0] ?? "") ?? labels)} />
            <div className="ml-auto flex items-center gap-1">
              {onFocusTerminal && (
                <Tooltip content="Open the phone keyboard on the terminal (B05)">
                  <IconButton label={t("composer.keyboard")} icon={<span className="text-(length:--hv-text-micro)" aria-hidden="true">⌨</span>} size="sm" disabled={!canAct}
                    onClick={() => (allowsDirect ? onFocusTerminal?.() : field.current?.focus())} />
                </Tooltip>
              )}
              {getSelection && (
                <Tooltip content="Quote the selection into the draft (B12)">
                  <IconButton label="Quote selection" icon={<span className="text-(length:--hv-text-micro)" aria-hidden="true">❝</span>} size="sm" disabled={!hasSelection} onClick={quoteSelection} />
                </Tooltip>
              )}
              <Tooltip content="Input settings">
                <IconButton label="Input settings" icon={<Settings2 className="size-3.5" aria-hidden="true" />} size="sm" onClick={() => setSettingsOpen(true)} />
              </Tooltip>
            </div>
          </div>
        </div>
      </details>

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

      <div className="hv-terminal-composer" data-composer-pane={key}>
        <div className={`min-w-0 flex-1${secret ? " hv-secret" : ""}`} data-on={secret || undefined}>
          <TextArea
            ref={field}
            aria-label={writeTo}
            minRows={1}
            maxRows={1}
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
            placeholder={secret ? t("composer.secretPlaceholder") : writeTo}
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
            aria-busy={pending === "draft"}
            disabled={!canAct || !mode || pending !== null || !draft || (mode === "agent" && !draft.trim())}
            title={t(mode === "agent" ? "composer.sendPrompt" : "composer.sendText")}
            icon={<Send className="size-3.5" aria-hidden="true" />}
            onClick={() => sendNow()}
          >
            {t("composer.send")}
          </Button>
        )}
      </div>

      {/* Separate from the 32px composer; S1b owns the key bar's internals. */}
      <KeyBar canAct={canAct} onKey={keyPress} held={held} locked={locked} onToggleModifier={toggleModifier} disabledNote={readOnly ? "Observe-only session: keys are not sent." : undefined} />

      {sendError && <p role="alert" className="m-0 text-xs text-(--aui-danger)">{sendError}</p>}

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen} title={t("composer.keyboard")} description="Per-device: stored in this browser only." size="md">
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
            Input mode applies to this device. `Auto` keeps typing on the input line when the screen is touched.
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
