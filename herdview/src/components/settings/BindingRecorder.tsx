/*
 * S2f: the rebindable half of a Key bindings row — "Change…", "Reset" and the recorder itself.
 * The recorder is key-bindings.ts's, not a second one: while recording, the next chord goes
 * chordFromEvent → reservedReason → setBinding, and the caller stores it through
 * saveBindings, exactly as the composer's "Edit shortcuts" dialog does — both surfaces edit the
 * one per-device table (`s3.bindings`), so a change here is live in the terminal immediately.
 * The chord chip itself stays in the row (`KeyBindingsSection`), so every row reads
 * [chord] [action] [Change…] [Reset] whether the chord is fixed or rebindable.
 */
import { useEffect, useState } from "react";
import { chordFromEvent, clearBinding, DEFAULT_BINDINGS, reservedReason, setBinding, type BindAction, type Binding } from "@/lib/client/key-bindings";
import { useT } from "@/lib/i18n";

export interface BindingRecorderProps {
  action: BindAction;
  bindings: readonly Binding[];
  /** Stores the next table (the parent owns the state and the save). */
  onBindings: (next: Binding[]) => void;
  /** The recorder's refusal note, hoisted to the section's one live region. */
  onNote: (note: string | null) => void;
}

export function BindingRecorder({ action, bindings, onBindings, onNote }: BindingRecorderProps) {
  const { t } = useT();
  const [recording, setRecording] = useState(false);

  // While recording, the next chord is taken (a bare modifier keeps waiting) and the ones the
  // browser or the OS owns are refused with the reason; Escape cancels. Every key is consumed, so
  // nothing types anywhere and the dialog's own Escape never closes the page mid-recording.
  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") {
        setRecording(false);
        onNote(null);
        return;
      }
      const chord = chordFromEvent(event);
      if (!chord) return;
      const refusal = reservedReason(chord);
      if (refusal) {
        onNote(refusal);
        return;
      }
      onBindings(setBinding(bindings, action, chord));
      setRecording(false);
      onNote(null);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [recording, bindings, action, onBindings, onNote]);

  const reset = () => {
    // Back to the shipped chord; an action with no default (input.settings) goes back to unset.
    const preset = DEFAULT_BINDINGS.find((item) => item.action === action);
    onBindings(preset ? setBinding(bindings, action, preset.chord) : clearBinding(bindings, action));
    setRecording(false);
    onNote(null);
  };

  return (
    <span className="hv-s8-kb-actions">
      <button
        type="button"
        className="hv-s8-button"
        aria-pressed={recording || undefined}
        data-testid={`s8-kb-change-${action}`}
        onClick={() => {
          setRecording((was) => !was);
          onNote(null);
        }}
      >
        {recording ? t("kb.recording") : t("kb.change")}
      </button>
      <button type="button" className="hv-s8-button" data-testid={`s8-kb-reset-${action}`} onClick={reset}>
        {t("kb.reset")}
      </button>
    </span>
  );
}
