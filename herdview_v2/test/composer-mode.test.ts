// learn-01: the composer mode table — pure, no React. Every field × mode × context, the Enter rule, the pref reader.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { CHAT_MODES, composerModePresentation, enterSends, singleLineText, type ChatMode, type SendShortcut } from "../src/lib/client/composer-mode.ts";
import { readSendShortcut, SEND_SHORTCUT_PREF, writeSendShortcut } from "../src/lib/client/s7-prefs.ts";

const contexts = [
  { phone: false, native: true, sendShortcut: "enter" },
  { phone: false, native: false, sendShortcut: "mod-enter" },
  { phone: true, native: true, sendShortcut: "enter" },
  { phone: true, native: false, sendShortcut: "mod-enter" },
] as const;

test("the table: every field × mode × context", () => {
  for (const ctx of contexts) {
    const shell = composerModePresentation("shell", ctx);
    assert.deepEqual(shell, {
      monospace: true, multiline: false, spellcheck: false, sendAsAgentPrompt: false,
      sendLabelKey: "composer.send", placeholderKey: "composer.write", keyHint: false,
      showPasteOnly: ctx.native, sendShortcut: ctx.sendShortcut,
    }, `shell ${JSON.stringify(ctx)}`);
    const agent = composerModePresentation("agent", ctx);
    assert.deepEqual(agent, {
      monospace: false, multiline: !ctx.phone, spellcheck: true, sendAsAgentPrompt: true,
      sendLabelKey: "composer.sendPrompt", placeholderKey: "composer.write", keyHint: false,
      showPasteOnly: false, sendShortcut: ctx.sendShortcut,
    }, `agent ${JSON.stringify(ctx)}`);
    const key = composerModePresentation("key", ctx);
    assert.deepEqual(key, {
      monospace: true, multiline: false, spellcheck: false, sendAsAgentPrompt: false,
      sendLabelKey: "composer.send", placeholderKey: "composer.write", keyHint: true,
      showPasteOnly: false, sendShortcut: ctx.sendShortcut,
    }, `key ${JSON.stringify(ctx)}`);
  }
  // The phone never grows the field, whatever the mode
  assert.equal(composerModePresentation("agent", { phone: true, native: true, sendShortcut: "enter" }).multiline, false);
  // The phone is the only context that changes agent; shell and key are the same on both
  for (const mode of ["shell", "key"] as const) {
    assert.deepEqual(composerModePresentation(mode, contexts[0]), composerModePresentation(mode, { ...contexts[0], phone: true }));
  }
  assert.deepEqual(CHAT_MODES, ["shell", "agent", "key"]);
});

test("enterSends: one line sends on Enter, Shift+Enter and Mod+Enter", () => {
  const line = composerModePresentation("shell", contexts[0]);
  for (const shortcut of ["enter", "mod-enter"] as const) {
    for (const shiftKey of [false, true]) for (const modKey of [false, true]) {
      assert.equal(enterSends({ ...line, sendShortcut: shortcut }, { shiftKey, modKey }), true, `one line ${shortcut} shift=${shiftKey} mod=${modKey}`);
    }
  }
  const key = composerModePresentation("key", contexts[0]);
  assert.equal(enterSends(key, { shiftKey: true, modKey: true }), true);
});

test("enterSends: multiline sends only on the configured shortcut, without Shift", () => {
  const agent = composerModePresentation("agent", contexts[0]);
  assert.equal(agent.multiline, true);
  const table: Record<SendShortcut, Record<string, boolean>> = {
    enter: { "Enter": true, "Shift+Enter": false, "Mod+Enter": false, "Shift+Mod+Enter": false },
    "mod-enter": { "Enter": false, "Shift+Enter": false, "Mod+Enter": true, "Shift+Mod+Enter": false },
  };
  for (const shortcut of ["enter", "mod-enter"] as const) {
    for (const [name, expected] of Object.entries(table[shortcut])) {
      const keys = { shiftKey: name.includes("Shift"), modKey: name.includes("Mod") };
      assert.equal(enterSends({ ...agent, sendShortcut: shortcut }, keys), expected, `${shortcut}: ${name}`);
    }
  }
  // The phone's agent field is one line: everything sends there
  const phoneAgent = composerModePresentation("agent", { phone: true, native: true, sendShortcut: "mod-enter" });
  assert.equal(enterSends(phoneAgent, { shiftKey: true, modKey: false }), true);
});

test("singleLineText: pasted line breaks become one space", () => {
  assert.equal(singleLineText("git status\ngit log"), "git status git log");
  assert.equal(singleLineText("a\r\n\n  b"), "a b");
  assert.equal(singleLineText("plain"), "plain");
});

test("readSendShortcut: anything but \"mod-enter\" reads as \"enter\"; the writer validates the same way", () => {
  const store = new Map<string, string>();
  const g = globalThis as { localStorage?: Storage };
  const saved = g.localStorage;
  g.localStorage = { get length() { return store.size; }, clear() { store.clear(); }, getItem: (k) => store.get(k) ?? null,
    key: (i) => [...store.keys()][i] ?? null, removeItem: (k) => { store.delete(k); }, setItem: (k, v) => { store.set(k, String(v)); } } as Storage;
  try {
    assert.equal(readSendShortcut(), "enter", "default");
    store.set(`herdview.pref.${SEND_SHORTCUT_PREF}`, JSON.stringify("mod-enter"));
    assert.equal(readSendShortcut(), "mod-enter");
    store.set(`herdview.pref.${SEND_SHORTCUT_PREF}`, JSON.stringify("ctrl-enter"));
    assert.equal(readSendShortcut(), "enter", "an unknown value falls back");
    writeSendShortcut("mod-enter");
    assert.equal(readSendShortcut(), "mod-enter");
    assert.equal(SEND_SHORTCUT_PREF, "s7.composer.sendShortcut");
  } finally {
    if (saved) g.localStorage = saved; else delete g.localStorage;
  }
});

test("the i18n keys the table names exist in both languages", () => {
  const en = readFileSync(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");
  const vi = readFileSync(new URL("../src/lib/i18n.vi.ts", import.meta.url), "utf8");
  for (const key of ["composer.send", "composer.sendPrompt", "composer.write", "composer.shellText", "composer.agentMode", "composer.keyboard",
    "composer.sendShortcut", "composer.sendShortcut.hint", "composer.sendShortcut.enter", "composer.sendShortcut.modEnter", "composer.agentRunning",
    "composer.shellModeShort", "composer.agentModeShort"]) {
    assert.ok(en.includes(`"${key}":`), `en ${key}`);
    assert.ok(vi.includes(`"${key}":`), `vi ${key}`);
  }
  const modes: ChatMode[] = ["shell", "agent", "key"];
  assert.equal(modes.length, 3);
});
