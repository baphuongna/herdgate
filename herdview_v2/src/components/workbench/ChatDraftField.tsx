"use client";

/*
 * learn-01: the one chat field the chat sheet and the chat view share. Everything that differs between Shell / Agent /
 * Key comes from the composer mode table (`lib/client/composer-mode.ts`): font, growth, spellcheck, placeholder and
 * the Enter rule — a difference that is not a table field is a bug, never a branch here. The field only writes
 * `chat.setDraft`; sends go through `chat.send` (K11: typed into the pane). The secret mask (B15) is drawn over it as
 * before. Base: text-area. Kit: none.
 */
import { TextArea } from "@tavrix/components/text-area";
import { useLayoutEffect, type CSSProperties, type RefObject } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { composerModePresentation, enterSends, singleLineText, type ChatMode, type ComposerModeContext } from "@/lib/client/composer-mode";
import { KEY_SPECS } from "@/lib/client/keys";
import { SEND_SHORTCUT_PREF } from "@/lib/client/s7-prefs";
import { useT, type Translator } from "@/lib/i18n";
import { usePrefState } from "@/ui/settings/shared";
import type { ChatState } from "./use-chat-state";

/** The most one draft may carry (a paste, not a document transport). */
export const DRAFT_MAX_BYTES = 32 * 1024;
const SECRET_MASK_MAX = 120;
const KEY_PLACEHOLDER_COUNT = 4;

/** The modes in the order every switch offers them. */
export const CHAT_MODE_ORDER: readonly ChatMode[] = ["shell", "agent", "key"];

/** One name per mode, the same in the sheet's buttons and the view's chip; `short` drops the agent's name for the phone row. */
export const chatModeLabel = (t: Translator["t"], mode: ChatMode, agentName: string | undefined, short = false): string =>
  mode === "shell" ? t(short ? "composer.shellModeShort" : "composer.shellText")
    : mode === "agent" ? (short ? t("composer.agentModeShort") : t("composer.agentMode", { name: agentName ?? t("composer.agentFallback") }))
      : t("composer.keyboard");

/** The table's context as both fields see it: the frame, the backend, and the device's Send shortcut pref (live). */
export function useComposerModeContext(native: boolean): ComposerModeContext {
  const chrome = useShellChrome();
  const [stored] = usePrefState<string>(SEND_SHORTCUT_PREF, "enter");
  return { phone: chrome.phone, native, sendShortcut: stored === "mod-enter" ? "mod-enter" : "enter" };
}

/** learn-02: the caret each pane's draft was left at (in memory only; Paseo's editing session, one step short). */
const carets = new Map<string, [number, number]>();

export function ChatDraftField({ chat, paneName, paneKey, field, ctx, testId, disabled, flat, className }: {
  chat: ChatState;
  paneName: string;
  /** The pane's key: with it the field puts the caret back where this pane's draft was left (a pane switch). */
  paneKey?: string;
  /** The sheet's `initialFocus` target; the view focuses it after an insertion. */
  field: RefObject<HTMLTextAreaElement | null>;
  ctx: ComposerModeContext;
  testId: string;
  disabled?: boolean;
  /** Inside the view's own bordered row: the kit box's ring is turned off and one row stays 34 px. */
  flat?: boolean;
  className?: string;
}) {
  const { t } = useT();
  const { secret, draft, mode } = chat;
  const presentation = composerModePresentation(mode, ctx);
  const placeholder = chat.blockedReason ?? (secret ? t("composer.secretPlaceholder")
    : presentation.keyHint ? Object.keys(KEY_SPECS).slice(0, KEY_PLACEHOLDER_COUNT).join(" ")
      : t(presentation.placeholderKey, { pane: paneName }));
  const style = {
    ...(flat ? { "--lh": "20px" } : {}),
    ...(secret ? { color: "transparent", caretColor: "var(--aui-ink)" } : {}),
  } as CSSProperties;
  // learn-02: a pane switch swaps the text under the same element; the caret goes back to where this pane left it.
  useLayoutEffect(() => {
    const el = field.current;
    const at = paneKey ? carets.get(paneKey) : undefined;
    if (!el || !draft || !at) return;
    const end = Math.min(at[1], draft.length);
    el.setSelectionRange(Math.min(at[0], end), end);
  }, [paneKey, field]); // eslint-disable-line react-hooks/exhaustive-deps -- on a pane switch only
  const rememberCaret = (): void => {
    const el = field.current;
    if (paneKey && el) carets.set(paneKey, [el.selectionStart, el.selectionEnd]);
  };
  return (
    <div className={["relative", className].filter(Boolean).join(" ")} data-on={secret || undefined}>
      <TextArea
        ref={field} aria-label={t("composer.terminalInput")} placeholder={placeholder} value={draft}
        minRows={1} maxRows={presentation.multiline ? 8 : 1} maxLength={DRAFT_MAX_BYTES}
        className={flat ? "[&>div]:shadow-none!" : undefined}
        inputClassName={presentation.monospace ? "font-mono!" : undefined}
        style={style}
        autoComplete={secret ? "off" : undefined} spellCheck={presentation.spellcheck && !secret}
        disabled={disabled}
        data-testid={testId}
        onSelect={rememberCaret}
        onBlur={rememberCaret}
        onChange={(event) => chat.setDraft(presentation.multiline ? event.target.value : singleLineText(event.target.value))}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (!enterSends(presentation, { shiftKey: event.shiftKey, modKey: event.metaKey || event.ctrlKey })) return;
          event.preventDefault();
          void chat.send(true);
        }}
      />
      {secret && draft && (
        <span
          aria-hidden="true" data-testid={TESTID.workbench.secretMask}
          className={`pointer-events-none absolute inset-0 flex items-start overflow-hidden whitespace-nowrap font-mono text-sm text-(--aui-ink) ${flat ? "px-2.5 py-[7px]" : "px-3 py-2"}`}
        >
          {"•".repeat(Math.min(draft.length, SECRET_MASK_MAX))}
        </span>
      )}
    </div>
  );
}
