/*
 * F34: dictation into the draft. The button exists only where the browser implements Web Speech
 * (`SpeechRecognition`/`webkitSpeechRecognition`) and the connection may write to the pane (`act`);
 * Firefox implements neither, so the phone check asserts the button is absent rather than disabled.
 *
 * Recognition starts on the person's own gesture (the button's click), never on mount, and every
 * result lands in the draft through the same insertion a quick reply uses: nothing here sends. The
 * recognizer is stopped and detached on unmount, and an interim transcript is shown as a preview so a
 * refined phrase does not appear twice.
 */
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { IconButton } from "@confluence/components/icon-button/index";
import { Tooltip } from "@confluence/components/tooltip/index";
import {
  configureRecognition,
  dictationAllowed,
  speechErrorText,
  speechRecognitionConstructor,
  transcriptOf,
  type SpeechRecognitionLike,
} from "@/lib/client/speech.ts";
import "@/styles/s7.css";

/** The entities the button may sit in: the dock passes these, the panel shows the same state. */
export interface DictationState {
  supported: boolean;
  allowed: boolean;
  listening: boolean;
  interim: string;
  error: string | null;
}

export function Dictation({ onInsert, onPreview, scope, disabled }: {
  /** F34: the finalized transcript goes into the draft; it is never sent from here. */
  onInsert(text: string): void;
  /** An interim transcript, so the composer can show it without committing it. */
  onPreview?(text: string): void;
  /** `read` observes a pane; it records nothing (see `dictationAllowed`). */
  scope: "read" | "act" | null;
  disabled?: boolean;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);

  // The probe runs after mount so server-rendered HTML and the first paint never claim a microphone;
  // Firefox answers null here and the button is simply not rendered.
  useEffect(() => {
    setSupported(speechRecognitionConstructor() !== null);
  }, []);

  // One recognizer per mounted dock, stopped on the way out — including while it is running.
  useEffect(() => () => {
    const current = recognition.current;
    recognition.current = null;
    if (!current) return;
    current.onresult = null;
    current.onerror = null;
    current.onend = null;
    current.onstart = null;
    try {
      current.abort();
    } catch {
      /* already stopped */
    }
  }, []);

  const allowed = dictationAllowed(scope, supported);
  if (!supported) return null;

  const start = (): void => {
    if (disabled || !allowed || listening) return;
    const Constructor = speechRecognitionConstructor();
    if (!Constructor) return;
    setError(null);
    const next = configureRecognition(new Constructor());
    recognition.current = next;
    next.onstart = () => setListening(true);
    next.onresult = (event) => {
      const { final, interim: preview } = transcriptOf(event);
      setInterim(preview);
      onPreview?.(preview);
      if (final) onInsert(final);
    };
    next.onerror = (event) => {
      setError(speechErrorText(event.error));
      setInterim("");
      onPreview?.("");
    };
    next.onend = () => {
      setListening(false);
      setInterim("");
      onPreview?.("");
      if (recognition.current === next) recognition.current = null;
    };
    try {
      next.start();
    } catch (thrown) {
      setError(speechErrorText(thrown instanceof Error ? thrown.message : String(thrown)));
      recognition.current = null;
    }
  };
  const stop = (): void => {
    const current = recognition.current;
    if (!current) return;
    try {
      current.stop();
    } catch {
      /* already stopped */
    }
  };

  return (
    <span className="hv-s7-row" data-testid="s7-dictation">
      <Tooltip content={allowed ? (listening ? "Stop dictation" : "Dictate into the draft") : "Dictation needs an interactive connection"}>
        <IconButton
          size="sm"
          label={listening ? "Stop dictation" : "Dictate"}
          pressed={listening}
          disabled={disabled || !allowed}
          icon={listening ? <MicOff className="size-3.5" aria-hidden="true" /> : <Mic className="size-3.5" aria-hidden="true" />}
          onClick={() => (listening ? stop() : start())}
        />
      </Tooltip>
      {listening && <span className="hv-s7-note" role="status">{interim || "Listening…"}</span>}
      {!allowed && scope !== "act" && <span className="hv-s7-note">Dictation is off on a read-only connection.</span>}
      {error && <span className="hv-s7-error" role="alert">{error}</span>}
    </span>
  );
}
