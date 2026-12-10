/*
 * F34 dictation: the browser's own speech recognition, inserted into the draft, never sent.
 *
 * Web Speech is not on every browser and is never on by default (Firefox does not implement it at
 * all), so everything here is behind a capability probe and a user gesture. The types are declared
 * here rather than taken from `lib.dom`, which does not ship them: only the fields this slice uses
 * are described, and nothing is assumed about fields the browser may not have.
 *
 * A result arrives as an interim transcript while the person speaks and a final transcript when the
 * engine finalizes, so the caller applies the interim as a preview and the final as an insertion. The
 * recognizer is owned by the component that mounted it and stopped on unmount.
 */

import { insertIntoDraft, readDictationLang } from "./s7-prefs.ts";

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}
export interface SpeechRecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  item(index: number): SpeechRecognitionAlternativeLike;
  [index: number]: SpeechRecognitionAlternativeLike;
}
export interface SpeechRecognitionResultListLike {
  readonly length: number;
  item(index: number): SpeechRecognitionResultLike;
  [index: number]: SpeechRecognitionResultLike;
}
export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}
export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface SpeechWindow {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

/**
 * The constructor this browser offers, or null. Firefox ships neither name, so a headless Firefox
 * check asserts that the microphone is simply absent rather than disabled.
 */
export function speechRecognitionConstructor(scope: unknown = globalThis): SpeechRecognitionConstructor | null {
  const box = (scope ?? {}) as SpeechWindow;
  const candidate = box.SpeechRecognition ?? box.webkitSpeechRecognition;
  return typeof candidate === "function" ? candidate : null;
}

export function speechSupported(scope: unknown = globalThis): boolean {
  return speechRecognitionConstructor(scope) !== null;
}

/**
 * Whether this connection may start dictation at all. A `read` scope observes a pane without sending
 * anything to it, so the microphone is not offered there: the result could only ever sit in a draft
 * on a pane that refuses it, and a device judge would have to accept a recording of nothing.
 */
export function dictationAllowed(scope: "read" | "act" | null | undefined, supported = speechSupported()): boolean {
  return supported && scope === "act";
}

/** F34: the recognizer settings for one run; `lang` comes from the device's preference. */
export function configureRecognition(recognition: SpeechRecognitionLike, lang = readDictationLang()): SpeechRecognitionLike {
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

/**
 * The one place a speech event becomes text. Interim results are a preview (the composer shows them
 * without committing them), final results are what the draft receives; concatenating everything the
 * engine sent would double-count the phrases it re-sends as they are refined.
 */
export function transcriptOf(event: SpeechRecognitionEventLike): { final: string; interim: string } {
  let final = "";
  let interim = "";
  for (let index = 0; index < event.results.length; index += 1) {
    const result = event.results[index] ?? event.results.item(index);
    if (!result) continue;
    const text = result[0]?.transcript ?? result.item(0)?.transcript ?? "";
    if (!text) continue;
    if (result.isFinal) final += text;
    else interim += text;
  }
  return { final: final.trim(), interim: interim.trim() };
}

/** The message a failed run shows: the browser's own name, and what it means for the person. */
export function speechErrorText(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was refused. Allow it in the browser, then try again.";
    case "no-speech":
      return "No speech was heard.";
    case "audio-capture":
      return "No microphone was found.";
    case "network":
      return "Speech recognition needs a network connection.";
    case "aborted":
      return "Dictation stopped.";
    case "language-not-supported":
      return "This browser's speech engine does not know that language.";
    default:
      return `Dictation failed: ${error}`;
  }
}

/** F34: apply a dictation result to the draft exactly as a quick reply applies its text. */
export function applyDictation(draft: string, text: string): string {
  return insertIntoDraft(draft, text);
}
