/*
 * learn-01: what differs between the chat composer's modes is one table row, never a branch in a component
 * (Paseo's `composer/input-mode.ts` presentation table, read and re-worded; Orca's rule that a swap's space is
 * reserved). Pure: no React, no storage, no i18n runtime — only message keys — so the whole table is unit-tested
 * in Node (`test/composer-mode.test.ts`). `WorkbenchChatView` and the chat sheet render the same field from it.
 *
 * The terminal inline composer under the terminal (`WorkbenchComposer.tsx`: Shell / Text / Key = how text is
 * delivered, one line by design) is a different control and does not use this table.
 */
import type { MessageKey } from "../i18n.ts";

/** How the chat sends: `shell` types text + Enter, `agent` sends a prompt to the agent, `key` sends named keys. */
export type ChatMode = "shell" | "agent" | "key";
export const CHAT_MODES: readonly ChatMode[] = ["shell", "agent", "key"];
/** Which key sends in a multiline field; the other one, with Shift, makes a line break. */
export type SendShortcut = "enter" | "mod-enter";

export interface ComposerModeContext {
  /** The phone frame: one line, no growth (the 36 px row is kept). */
  phone: boolean;
  /** The `tui` backend: Agent mode exists only there; "Paste" (text without Enter) only there. */
  native: boolean;
  sendShortcut: SendShortcut;
}

export interface ComposerModePresentation {
  monospace: boolean;
  /** Grows with the text to 8 rows; when false the field is one line and line breaks are not kept. */
  multiline: boolean;
  spellcheck: boolean;
  sendAsAgentPrompt: boolean;
  sendLabelKey: MessageKey;
  /** The message used as the placeholder when `keyHint` is false. */
  placeholderKey: MessageKey;
  /** Key mode: the placeholder is the first few key names, built by the field. */
  keyHint: boolean;
  /** The "Paste" button (the text without Enter) beside Send. */
  showPasteOnly: boolean;
  /** Carried for `enterSends`; a table field like the rest so the rule lives in one place. */
  sendShortcut: SendShortcut;
}

const ONE_LINE_SHELL = {
  monospace: true,
  multiline: false,
  spellcheck: false,
  sendAsAgentPrompt: false,
  sendLabelKey: "composer.send",
  placeholderKey: "composer.write",
  keyHint: false,
} as const;

/** The presentation of `mode` under `ctx`: every difference between two modes is a row of this table. */
export function composerModePresentation(mode: ChatMode, ctx: ComposerModeContext): ComposerModePresentation {
  switch (mode) {
    case "agent":
      return {
        monospace: false,
        multiline: !ctx.phone,
        spellcheck: true,
        sendAsAgentPrompt: true,
        sendLabelKey: "composer.sendPrompt",
        placeholderKey: "composer.write",
        keyHint: false,
        showPasteOnly: false,
        sendShortcut: ctx.sendShortcut,
      };
    case "key":
      return { ...ONE_LINE_SHELL, keyHint: true, showPasteOnly: false, sendShortcut: ctx.sendShortcut };
    case "shell":
      return { ...ONE_LINE_SHELL, showPasteOnly: ctx.native, sendShortcut: ctx.sendShortcut };
  }
}

/** The Enter keys as the field sees them: Shift held, Mod (⌘ or Ctrl) held. */
export interface EnterKeys {
  shiftKey: boolean;
  modKey: boolean;
}

/**
 * Whether an Enter press (the caller has already ruled out an IME composition) sends. One line: Enter, Shift+Enter
 * and Mod+Enter all send — a one-line field has no line break to make. Multiline: the configured shortcut sends
 * (Enter, or Mod+Enter); every other Enter — Shift held, or the other key — is left to the browser (a line break).
 */
export function enterSends(presentation: ComposerModePresentation, keys: EnterKeys): boolean {
  if (!presentation.multiline) return true;
  if (keys.shiftKey) return false;
  return keys.modKey ? presentation.sendShortcut === "mod-enter" : presentation.sendShortcut === "enter";
}

/** A one-line field never keeps a line break: pasted or dropped newlines become one space. */
export function singleLineText(value: string): string {
  return value.replace(/\s*\r?\n\s*/g, " ");
}
