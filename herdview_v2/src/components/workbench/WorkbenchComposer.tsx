"use client";

/*
 * Sketch-A terminal key bar + inline composer (ticket 01, sketches/a.html + p1.html):
 *   - Keeps the Q6-frozen `FrameKeyRow` completely untouched (`TESTID.workbench.keyRow`).
 *   - Adds quick 1 / 2 / 3 buttons alongside the Shell / Text / Key mode switch and inline input
 *     wired directly to `planReply` + `session.sendPromptOrText` / `session.sendKeys`.
 *   - Keeps the full `ChatSheet` dialog (secret mask, roles, attach, peek, new session) reachable
 *     via Mod+J or the compact session-tools trigger without taking an extra row below the input.
 */
import { Dialog } from "@tavrix/components/dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { planReply, REPLY_KINDS, type ReplyKind } from "@/components/agents/agents-model";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { useHost } from "@/lib/client/hosts";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, readKeyBar } from "@/lib/client/keys";
import { getPref } from "@/lib/client/prefs";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { useT, type MessageKey } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { ArrowLeft01Icon, ArrowRight01Icon, Icon, MoreHorizontalIcon } from "@/screens/app-shell";
import { usePrefState } from "@/ui/settings/shared";
import {
  ComposerSection,
  ExtrasSection,
  ManifestsSection,
  NewSessionSection,
  OutcomeSection,
  PeekSection,
  RepliesSection,
} from "./ChatSections";
import { FrameKeyRow } from "./FrameKeyRow";
import { useChatShortcut, type ChatState } from "./use-chat-state";

const QUICK_NUMBERS = ["1", "2", "3"] as const;

const MODE_LABEL: Readonly<Record<ReplyKind, MessageKey>> = {
  shell: "workbench.modeShell",
  text: "workbench.modeText",
  key: "workbench.modeKey",
};

const PLACEHOLDER_KEY: Readonly<Record<ReplyKind, MessageKey>> = {
  shell: "workbench.typeShell",
  text: "workbench.typeText",
  key: "workbench.typeKey",
};

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Wraps the frozen `FrameKeyRow` with overflow detection, edge fade, and step buttons so every key is reachable without clipping. */
function ScrollableKeyRow({
  keys,
  label,
  disabled,
  onKeys,
}: {
  keys: readonly string[];
  label: string;
  disabled: boolean;
  onKeys: (keys: string[]) => void;
}) {
  const { t } = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const host = hostRef.current;
    const row = host?.querySelector<HTMLElement>(`[data-testid="${TESTID.workbench.keyRow}"]`);
    if (!row) return;
    const sync = (): void => {
      const left = row.scrollLeft > 2;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setEdges((cur) => (cur.left === left && cur.right === right ? cur : { left, right }));
    };
    sync();
    row.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(row);
    return () => {
      row.removeEventListener("scroll", sync);
      ro.disconnect();
    };
  }, [keys.length]);

  const step = (dir: -1 | 1): void => {
    const row = hostRef.current?.querySelector<HTMLElement>(`[data-testid="${TESTID.workbench.keyRow}"]`);
    if (!row) return;
    const delta = Math.max(144, Math.floor(row.clientWidth * 0.7));
    row.scrollBy({ left: dir * delta, behavior: "smooth" });
  };

  const maskImage = edges.left && edges.right
    ? "linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent)"
    : edges.right
      ? "linear-gradient(to right, black calc(100% - 18px), transparent)"
      : edges.left
        ? "linear-gradient(to right, transparent, black 18px)"
        : undefined;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {edges.left && (
        <button
          type="button"
          aria-label={t("keybar.scrollLeft")}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => step(-1)}
          className="grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) text-(--aui-ink) hover:bg-(--aui-subtle)"
        >
          <Icon icon={ArrowLeft01Icon} size={14} />
        </button>
      )}
      <div
        ref={hostRef}
        className="min-w-0 flex-1"
        style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
      >
        <FrameKeyRow keys={keys} label={label} disabled={disabled} onKeys={onKeys} />
      </div>
      {edges.right && (
        <button
          type="button"
          aria-label={t("keybar.scrollRight")}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => step(1)}
          className="grid size-7 shrink-0 place-items-center rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) text-(--aui-ink) hover:bg-(--aui-subtle)"
        >
          <Icon icon={ArrowRight01Icon} size={14} />
        </button>
      )}
    </div>
  );
}

interface WorkbenchComposerProps {
  readonly terminal: Terminal;
  readonly meta?: TerminalMeta;
  readonly paneTitle: string;
  readonly live: boolean;
  readonly canAct: boolean;
  readonly chat: ChatState;
  readonly onSendKeys: (keys: string[]) => void;
  readonly onFocusTerminal: () => void;
}

export function WorkbenchComposer({
  terminal,
  meta,
  paneTitle,
  live,
  canAct,
  chat,
  onSendKeys,
  onFocusTerminal,
}: WorkbenchComposerProps) {
  const { t } = useT();
  const session = useHost();
  const chrome = useShellChrome();
  const [kind, setKind] = useState<ReplyKind>("shell");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetField = useRef<HTMLTextAreaElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);

  useChatShortcut(useCallback(() => setSheetOpen((open) => !open), []));

  const disabled = !canAct || !live;
  const sendDisabled = !canAct || chat.blockedReason !== null || busy || draft.trim() === "";

  const submit = async (): Promise<void> => {
    const plan = planReply(kind, draft);
    if (!plan || !canAct || chat.blockedReason !== null || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (plan.via === "keys") {
        await session.sendKeys(terminal, plan.keys);
      } else {
        await session.sendPromptOrText(terminal, plan.text, { asAgentPrompt: false, submit: plan.via === "line" });
      }
      setDraft("");
      onFocusTerminal();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const [desktopKeyBar] = usePrefState<boolean>(SETTINGS_KEYS.desktopKeyBar, true);
  const [touchKeys] = usePrefState<boolean>(SETTINGS_KEYS.touchKeys, true);
  const showKeyBar = chrome.phone ? touchKeys : desktopKeyBar;
  const keyBarKeys = readKeyBar(getPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]));

  const quickNumbers = (
    <div className={`flex shrink-0 items-center gap-1 ${chrome.phone ? "" : "border-l border-(--aui-border) pl-1.5"}`}>
      {QUICK_NUMBERS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          aria-label={digit}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => { onSendKeys([digit]); onFocusTerminal(); }}
          className="inline-grid h-6 min-w-7 place-items-center rounded-(--aui-radius-sm) border border-(--aui-border-strong) bg-(--aui-surface) px-1.5 font-mono text-(length:--aui-text-12) text-(--aui-ink) hover:bg-(--aui-subtle) disabled:opacity-45"
        >
          {digit}
        </button>
      ))}
    </div>
  );

  const modeSwitch = (
    <div
      role="radiogroup"
      aria-label={t("composer.deliveryMode")}
      data-testid={TESTID.workbench.inlineMode}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-(--aui-radius) border border-(--aui-border) bg-(--aui-subtle) p-0.5"
    >
      {REPLY_KINDS.map((mode) => (
        <button
          key={mode}
          type="button"
          role="radio"
          aria-checked={kind === mode}
          onClick={() => setKind(mode)}
          className={`h-6 rounded-(--aui-radius-sm) px-2 text-(length:--aui-text-12) font-medium transition-colors ${
            kind === mode
              ? "bg-(--aui-surface) text-(--aui-ink) shadow-(--aui-shadow-card)"
              : "text-(--aui-muted) hover:text-(--aui-ink)"
          }`}
        >
          {t(MODE_LABEL[mode])}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-t border-(--aui-border) bg-(--aui-page) px-3 py-2">
      <div className={chrome.phone ? "flex min-w-0 flex-col gap-1" : "flex min-w-0 items-center gap-2"}>
        {showKeyBar ? (
          <ScrollableKeyRow
            keys={keyBarKeys}
            label={t("keybar.keys")}
            disabled={disabled}
            onKeys={(keys) => { onSendKeys(keys); onFocusTerminal(); }}
          />
        ) : (
          <span className="flex-1" />
        )}
        {chrome.phone ? (
          <div className="flex min-w-0 items-center justify-between gap-2">
            {quickNumbers}
            {modeSwitch}
          </div>
        ) : (
          <>
            {quickNumbers}
            {modeSwitch}
          </>
        )}
      </div>

      <form
        onSubmit={(event) => { event.preventDefault(); void submit(); }}
        className="flex h-[38px] items-center gap-1.5 rounded-[9px] border border-(--aui-border-strong) bg-(--aui-surface) pl-3 pr-1.5"
      >
        <input
          type="text"
          value={draft}
          disabled={!canAct || chat.blockedReason !== null || busy}
          onChange={(event) => setDraft(event.target.value)}
          data-testid={TESTID.workbench.inlineInput}
          aria-label={t("composer.terminalInput")}
          placeholder={chat.blockedReason ?? t(chrome.phone ? "workbench.typeShort" : PLACEHOLDER_KEY[kind])}
          className="min-w-0 flex-1 bg-transparent text-(length:--aui-text-13) text-(--aui-ink) placeholder:text-(--aui-placeholder) focus:outline-none disabled:opacity-55"
        />
        <span data-testid={TESTID.workbench.chatRow} className="shrink-0">
          <button
            ref={sheetTrigger}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            aria-label={t("workbench.sessionTools")}
            title={t("dockOpen")}
            onClick={() => setSheetOpen(true)}
            className={`grid place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink) ${
              chrome.phone ? "size-9" : "size-7"
            }`}
          >
            <Icon icon={MoreHorizontalIcon} size={15} />
          </button>
        </span>
        <button
          type="submit"
          disabled={sendDisabled}
          data-testid={TESTID.workbench.inlineSend}
          className="h-7 shrink-0 rounded-(--aui-radius) bg-(--aui-primary) px-3 text-(length:--aui-text-12) font-medium text-(--aui-on-primary) disabled:opacity-45"
        >
          {chrome.phone ? t("workbench.sendToPane") : `${t("workbench.sendToPane")} ⏎`}
        </button>
      </form>

      {error && (
        <p role="alert" className="m-0 text-(length:--aui-text-12) text-(--aui-danger)">
          {error}
        </p>
      )}

      <Dialog
        open={sheetOpen}
        onOpenChange={(next) => {
          setSheetOpen(next);
          if (!next) sheetTrigger.current?.focus({ preventScroll: true });
        }}
        title={t("dockTitle", { pane: paneTitle })}
        size="md"
        closeButton
        closeLabel={t("dockClose")}
        closeOnBackdrop
        initialFocus={sheetField}
        data-testid={TESTID.workbench.chatSheet}
      >
        <div className="grid gap-3">
          <OutcomeSection terminal={terminal} live={live} />
          <ComposerSection chat={chat} terminal={terminal} meta={meta} field={sheetField} />
          <RepliesSection chat={chat} field={sheetField} />
          <ExtrasSection chat={chat} terminal={terminal} field={sheetField} />
          <PeekSection chat={chat} paneName={paneTitle} />
          <NewSessionSection chat={chat} />
          <ManifestsSection chat={chat} />
        </div>
      </Dialog>
    </div>
  );
}
