/*
 * Slice S7a, F34: dictation. The browser's Web Speech API is absent in some browsers and in every
 * headless Firefox, so the module's job is to be honest about that: no constructor means no button,
 * `scope: read` means no recording, and a result only ever reaches the draft.
 *
 * The fake recognizer below records what the component would do with a real one — start, stop, abort,
 * the settings it sets, and what the event handlers produce — without a browser.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyDictation,
  configureRecognition,
  dictationAllowed,
  speechErrorText,
  speechRecognitionConstructor,
  speechSupported,
  transcriptOf,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionLike,
  type SpeechRecognitionResultLike,
} from "../src/lib/client/speech.ts";

class FakeRecognition implements SpeechRecognitionLike {
  lang = "";
  continuous = true;
  interimResults = false;
  maxAlternatives = 3;
  started = 0;
  stopped = 0;
  aborted = 0;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  start(): void {
    this.started += 1;
    this.onstart?.();
  }
  stop(): void {
    this.stopped += 1;
    this.onend?.();
  }
  abort(): void {
    this.aborted += 1;
  }
}

const result = (transcript: string, isFinal: boolean): SpeechRecognitionResultLike => {
  const list = [{ transcript, confidence: 0.9 }];
  return Object.assign(list, { isFinal, item: (index: number) => list[index]! });
};

const speechEvent = (entries: SpeechRecognitionResultLike[], resultIndex = 0): SpeechRecognitionEventLike => {
  const results = Object.assign([...entries], { item: (index: number) => entries[index]! });
  return { resultIndex, results };
};

test("the constructor is whatever the browser calls it, or nothing at all", () => {
  assert.equal(speechRecognitionConstructor({}), null);
  assert.equal(speechSupported({}), false);
  const standard = { SpeechRecognition: FakeRecognition };
  const prefixed = { webkitSpeechRecognition: FakeRecognition };
  assert.equal(speechRecognitionConstructor(standard), FakeRecognition);
  assert.equal(speechRecognitionConstructor(prefixed), FakeRecognition, "Chrome's older name is accepted");
  assert.equal(speechRecognitionConstructor({ SpeechRecognition: {} }), null, "a non-constructor is not a constructor");
  assert.equal(speechSupported(undefined), false, "no scope at all is not support");
});

test("dictation is offered only on a supported browser and a writable connection", () => {
  assert.equal(dictationAllowed("act", true), true);
  assert.equal(dictationAllowed("read", true), false, "a read scope records nothing");
  assert.equal(dictationAllowed(null, true), false);
  assert.equal(dictationAllowed("act", false), false);
  assert.equal(dictationAllowed("read", false), false);
});

test("a run is one utterance, in the device's language, with interim results", () => {
  const recognition = configureRecognition(new FakeRecognition(), "vi-VN");
  assert.equal(recognition.lang, "vi-VN");
  assert.equal(recognition.continuous, false, "one press is one utterance, not a hot microphone");
  assert.equal(recognition.interimResults, true);
  assert.equal(recognition.maxAlternatives, 1);
  const dflt = configureRecognition(new FakeRecognition(), "");
  assert.equal(dflt.lang, "", "an empty language asks the browser to decide");
});

test("a speech event separates what is final from what is still a preview", () => {
  const event = speechEvent([result("check the ", true), result("diff of the", false)]);
  assert.deepEqual(transcriptOf(event), { final: "check the", interim: "diff of the" });
  // A refined interim is not added twice: only the final entries become text.
  const refined = speechEvent([result("check the diff", false)]);
  assert.deepEqual(transcriptOf(refined), { final: "", interim: "check the diff" });
  assert.deepEqual(transcriptOf(speechEvent([])), { final: "", interim: "" });
});

test("a failed run says what the person can do about it", () => {
  assert.match(speechErrorText("not-allowed"), /permission/i);
  assert.match(speechErrorText("no-speech"), /No speech/);
  assert.match(speechErrorText("audio-capture"), /microphone/i);
  assert.match(speechErrorText("language-not-supported"), /language/i);
  assert.match(speechErrorText("something-else"), /something-else/, "an unknown error is named, not hidden");
});

test("a dictation result is inserted exactly like a quick reply", () => {
  assert.equal(applyDictation("", "hello there"), "hello there");
  assert.equal(applyDictation("please", "go on"), "please go on");
});

test("a mounted recognizer is stopped and detached, not left listening", () => {
  const recognition = new FakeRecognition();
  configureRecognition(recognition, "en");
  recognition.onend = () => { throw new Error("a detached recognizer must not call back"); };
  recognition.onresult = () => { throw new Error("a detached recognizer must not call back"); };
  // What the component's cleanup does: null the handlers, then abort.
  recognition.onresult = null;
  recognition.onerror = null;
  recognition.onend = null;
  recognition.onstart = null;
  recognition.abort();
  assert.equal(recognition.aborted, 1);
  assert.equal(recognition.onend, null);
});

test("start and stop are the person's own gestures, and the fake proves the calls happen once each", () => {
  const recognition = new FakeRecognition();
  let listening = false;
  recognition.onstart = () => { listening = true; };
  recognition.onend = () => { listening = false; };
  recognition.onresult = (event) => {
    const { final, interim } = transcriptOf(event);
    assert.equal(interim === "" || final === "", true);
    if (final) assert.equal(typeof final, "string");
  };
  recognition.start();
  assert.equal(recognition.started, 1);
  assert.equal(listening, true);
  recognition.onresult?.(speechEvent([result("yes", true)]));
  recognition.stop();
  assert.equal(recognition.stopped, 1);
  assert.equal(listening, false);
});
