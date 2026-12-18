"use client";

/*
 * Sketch-A terminal key bar + inline composer (ticket 01 + ticket 10):
 *   - Keeps the Q6-frozen `FrameKeyRow` completely untouched (`TESTID.workbench.keyRow`).
 *   - Desktop: unchanged — ScrollableKeyRow + quick 1/2/3 + Shell/Text/Key mode switch + inline input.
 *   - Phone (ticket 10): idle shows ONE compact bottom row (≤ v1's 47px) — a single horizontal scroll
 *     wrapping FrameKeyRow + 1/2/3 with a ⌨ toggle button at its end. ⌨ opens the inline input above
 *     the row and focuses it; Shell/Text/Key and Session tools live in the input's "⋯" menu, with the
 *     current mode shown as a small label in the input. Closes on send-and-empty, ⌨ again, or Esc.
 */
import { Dialog } from "@tavrix/components/dialog";
import { DropdownMenu, type DropdownMenuItem } from "@tavrix/components/dropdown-menu";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { TESTID } from "../../../scripts/testids.ts";
import { planReply, REPLY_KINDS, type ReplyKind } from "@/components/agents/agents-model";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { realHost } from "@/lib/client/host-identity";
import { useHost } from "@/lib/client/hosts";
import { useBackLayer } from "@/lib/client/back-layers";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, readKeyBar } from "@/lib/client/keys";
import { getPref } from "@/lib/client/prefs";
import { SETTINGS_KEYS } from "@/lib/client/settings-data";
import { useT, type MessageKey } from "@/lib/i18n";
import type { Terminal, TerminalMeta } from "@/lib/model";
import { ArrowLeft01Icon, ArrowRight01Icon, Icon, KeyboardIcon, MoreHorizontalIcon } from "@/screens/app-shell";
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
import { QuickNotice } from "./QuickNotice";
import { QuickRow } from "./QuickRow";
import { QuickEditSheet } from "./QuickEditSheet";
import { useMachineFlag } from "@/ui/quick/use-machine-flag";
import { useQuickCommand } from "@/ui/quick/use-quick-command";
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

/** Phone quick-number buttons styled to match FrameKeyRow's 44px touch cell and 18px pill face. */
const PHONE_QUICK_KEY_CLASS = [
  "relative isolate box-border h-11 min-w-11 shrink-0 select-none border-0 bg-transparent px-1.5 font-mono text-[0.7rem] leading-none text-(--aui-ink) touch-none",
  "before:absolute before:inset-x-0 before:inset-y-[0.8125rem] before:-z-10 before:rounded-(--aui-radius-sm) before:border before:border-(--aui-border) before:bg-(--aui-surface) before:content-['']",
  "active:before:bg-(--aui-subtle) disabled:opacity-45",
  "focus-visible:rounded-(--aui-radius-sm) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--aui-focus)",
].join(" ");

function scrollFadeMask(edges: { left: boolean; right: boolean }, px: number): string | undefined {
  if (edges.left && edges.right) return `linear-gradient(to right, transparent, black ${px}px, black calc(100% - ${px}px), transparent)`;
  if (edges.right) return `linear-gradient(to right, black calc(100% - ${px}px), transparent)`;
  if (edges.left) return `linear-gradient(to right, transparent, black ${px}px)`;
  return undefined;
}

function useScrollEdges(getRow: () => HTMLElement | null, dep: number, wheel = false): { left: boolean; right: boolean } {
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const row = getRow();
    if (!row) return;
    const sync = (): void => {
      const left = row.scrollLeft > 2;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
      setEdges((cur) => (cur.left === left && cur.right === right ? cur : { left, right }));
    };
    const onWheel = (event: WheelEvent): void => {
      if (row.scrollWidth <= row.clientWidth) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      row.scrollLeft += delta;
      event.preventDefault();
    };
    sync();
    row.addEventListener("scroll", sync, { passive: true });
    if (wheel) row.addEventListener("wheel", onWheel, { passive: false });
    const ro = new ResizeObserver(sync);
    ro.observe(row);
    return () => {
      row.removeEventListener("scroll", sync);
      if (wheel) row.removeEventListener("wheel", onWheel);
      ro.disconnect();
    };
  }, [getRow, dep, wheel]);
  return edges;
}

/** Shared phone horizontal scroller wrapping the frozen FrameKeyRow + 1/2/3 in one seamless drag/wheel strip. */
function PhoneKeyScroll({ children, count }: { readonly children: ReactNode; readonly count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  const getRow = useCallback(() => ref.current, []);
  const maskImage = scrollFadeMask(useScrollEdges(getRow, count, true), 14);

  return (
    <div
      ref={ref}
      data-testid={TESTID.workbench.phoneKeyScroll}
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      style={maskImage ? { maskImage, WebkitMaskImage: maskImage } : undefined}
      onPointerDownCapture={(event) => {
        if (event.button !== 0 || !ref.current) return;
        swallowClick.current = false;
        drag.current = { id: event.pointerId, x: event.clientX, left: ref.current.scrollLeft, moved: false };
      }}
      onPointerMoveCapture={(event) => {
        const state = drag.current;
        const row = ref.current;
        if (!state || !row || state.id !== event.pointerId) return;
        const dx = event.clientX - state.x;
        if (!state.moved && Math.abs(dx) <= 8) return;
        if (!state.moved) {
          state.moved = true;
          if (!(event.target as Element).hasPointerCapture?.(event.pointerId)) row.setPointerCapture?.(event.pointerId);
        }
        row.scrollLeft = state.left - dx;
      }}
      onPointerUpCapture={() => { if (drag.current?.moved) swallowClick.current = true; drag.current = null; }}
      onPointerCancelCapture={() => { drag.current = null; }}
      onClickCapture={(event) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {children}
    </div>
  );
}

/** Wraps the frozen `FrameKeyRow` with overflow detection, edge fade, and step buttons so every key is reachable without clipping. */
function ScrollableKeyRow({ keys, label, disabled, onKeys }: {
  keys: readonly string[];
  label: string;
  disabled: boolean;
  onKeys: (keys: string[]) => void;
}) {
  const { t } = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const getRow = useCallback(
    () => hostRef.current?.querySelector<HTMLElement>(`[data-testid="${TESTID.workbench.keyRow}"]`) ?? null,
    [],
  );
  const edges = useScrollEdges(getRow, keys.length);

  const step = (dir: -1 | 1): void => {
    const row = getRow();
    if (!row) return;
    row.scrollBy({ left: dir * Math.max(144, Math.floor(row.clientWidth * 0.7)), behavior: "smooth" });
  };

  const maskImage = scrollFadeMask(edges, 18);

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
  useBackLayer(sheetOpen, () => setSheetOpen(false), "chat-sheet"); // learn-4 ticket 03: one layer stack
  const [inputOpen, setInputOpen] = useState(false);
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const sheetField = useRef<HTMLTextAreaElement>(null);
  const sheetTrigger = useRef<HTMLButtonElement>(null);

  useChatShortcut(useCallback(() => setSheetOpen((open) => !open), []));

  const disabled = !canAct || !live;
  const sendDisabled = !canAct || chat.blockedReason !== null || busy || draft.trim() === "";

  const closePhoneInput = useCallback((): void => {
    setInputOpen(false);
    inlineInputRef.current?.blur();
  }, []);

  const togglePhoneInput = useCallback((): void => {
    if (inputOpen) {
      closePhoneInput();
      return;
    }
    flushSync(() => setInputOpen(true));
    inlineInputRef.current?.focus();
  }, [inputOpen, closePhoneInput]);

  const submit = async (): Promise<void> => {
    if (chrome.phone && draft.trim() === "") {
      closePhoneInput();
      return;
    }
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
      if (chrome.phone) {
        setInputOpen(false);
        inlineInputRef.current?.blur();
      } else {
        onFocusTerminal();
      }
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const [desktopKeyBar] = usePrefState<boolean>(SETTINGS_KEYS.desktopKeyBar, true);
  const [touchKeys] = usePrefState<boolean>(SETTINGS_KEYS.touchKeys, true);
  const showKeyBar = chrome.phone ? touchKeys : desktopKeyBar;
  const quickWorkspaceId = terminal.workspaceId ?? session.state.workspaces.find((item) => item.focused)?.id ?? "";
  const quick = useQuickCommand({ host: session, terminal, workspaceId: quickWorkspaceId });
  // The sheet belongs to the machine on screen; it closes by itself when that machine changes.
  const quickSheet = useMachineFlag(realHost(session).id);
  const keyBarKeys = readKeyBar(getPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]));

  const chatDialog = (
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
  );

  if (chrome.phone) {
    const phoneInputMenuItems: DropdownMenuItem[] = [
      ...REPLY_KINDS.map((mode) => ({
        label: t(MODE_LABEL[mode]),
        type: "radio" as const,
        checked: kind === mode,
        onSelect: () => {
          setKind(mode);
          inlineInputRef.current?.focus();
        },
      })),
      {
        label: t("workbench.sessionTools"),
        divider: true,
        onSelect: () => setSheetOpen(true),
      },
    ];

    return (
      <div data-testid={TESTID.workbench.phoneBar} className="flex shrink-0 flex-col bg-(--aui-page)">
        {inputOpen && (
          <div
            data-testid={TESTID.workbench.phoneInputBar}
            className="flex flex-col gap-1 border-t border-(--aui-border) bg-(--aui-page) px-2 py-1.5"
          >
            <form
              onSubmit={(event) => { event.preventDefault(); void submit(); }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !event.defaultPrevented) {
                  event.preventDefault();
                  event.stopPropagation();
                  closePhoneInput();
                }
              }}
              className="flex h-9 items-center gap-1.5 rounded-[9px] border border-(--aui-border-strong) bg-(--aui-surface) pl-2 pr-1"
            >
              <span
                data-testid={TESTID.workbench.inlineMode}
                data-mode={kind}
                className="shrink-0 rounded-(--aui-radius-sm) bg-(--aui-subtle) px-1.5 py-0.5 text-(length:--aui-text-11) leading-tight font-medium text-(--aui-ink)"
              >
                {t(MODE_LABEL[kind])}
              </span>
              <input
                ref={inlineInputRef}
                type="text"
                value={draft}
                disabled={!canAct || chat.blockedReason !== null || busy}
                onChange={(event) => setDraft(event.target.value)}
                data-testid={TESTID.workbench.inlineInput}
                aria-label={t("composer.terminalInput")}
                placeholder={chat.blockedReason ?? t("workbench.typeShort")}
                className="min-w-0 flex-1 bg-transparent text-(length:--aui-text-13) text-(--aui-ink) placeholder:text-(--aui-placeholder) focus:outline-none disabled:opacity-55"
              />
              <span data-testid={TESTID.workbench.chatRow} className="shrink-0">
                <DropdownMenu
                  align="end"
                  side="top"
                  aria-label={t("composer.controls")}
                  items={phoneInputMenuItems}
                  trigger={({ toggle, triggerProps }) => (
                    <button
                      ref={sheetTrigger}
                      type="button"
                      aria-label={t("composer.controls")}
                      title={t("composer.controls")}
                      {...triggerProps}
                      onClick={() => toggle()}
                      className="grid size-8 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
                    >
                      <Icon icon={MoreHorizontalIcon} size={15} />
                    </button>
                  )}
                />
              </span>
              <button
                type="submit"
                disabled={sendDisabled}
                data-testid={TESTID.workbench.inlineSend}
                className="h-7 shrink-0 rounded-(--aui-radius) bg-(--aui-primary) px-2.5 text-(length:--aui-text-12) font-medium text-(--aui-on-primary) disabled:opacity-45"
              >
                {t("workbench.sendToPane")}
              </button>
            </form>
            {error && (
              <p role="alert" className="m-0 text-(length:--aui-text-12) text-(--aui-danger)">
                {error}
              </p>
            )}
          </div>
        )}

        {/* wraps only while the Quick chips are open: they take a line under the keys then (QuickRow) */}
        <div className="flex flex-wrap gap-x-0.5 gap-y-1 px-1.5 items-center shadow-[inset_0_1px_0_var(--aui-border)]">
          <PhoneKeyScroll count={keyBarKeys.length}>
            {showKeyBar && (
              <>
                <div className="shrink-0">
                  <FrameKeyRow keys={keyBarKeys} label={t("keybar.keys")} disabled={disabled} onKeys={onSendKeys} />
                </div>
                <span aria-hidden="true" className="mx-0.5 h-4 w-px shrink-0 bg-(--aui-border)" />
              </>
            )}
            <div className="flex shrink-0 items-center gap-1">
              {QUICK_NUMBERS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={disabled}
                  data-testid={TESTID.workbench.quickKey}
                  data-key={digit}
                  aria-label={digit}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onSendKeys([digit])}
                  className={PHONE_QUICK_KEY_CLASS}
                >
                  {digit}
                </button>
              ))}
            </div>
          </PhoneKeyScroll>
          {/* beside the keyboard toggle, outside the scrolling strip: always in reach, and the row stays the one
              compact row this layout promises. Measured once, with the chip on a separate line below the keys:
              the bottom chrome was 70 px where v1 has 47, and the pane lost two rows. */}
          {showKeyBar && (
            <QuickRow host={session} disabled={disabled} busy={quick.busy} onRun={(command) => { quick.run(command); }} onEdit={quickSheet.show} />
          )}
          <button
            type="button"
            data-testid={TESTID.workbench.phoneKeyboard}
            aria-label={t("composer.keyboard")}
            aria-expanded={inputOpen}
            aria-pressed={inputOpen}
            onClick={togglePhoneInput}
            className={`grid size-11 shrink-0 place-items-center rounded-(--aui-radius-sm) transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-(--aui-focus) ${
              inputOpen
                ? "bg-(--aui-subtle) text-(--aui-ink)"
                : "text-(--aui-ink) hover:bg-(--aui-subtle)"
            }`}
          >
            <Icon icon={KeyboardIcon} size={16} />
          </button>
        </div>

        <QuickNotice busy={quick.busy} error={quick.error} onStop={quick.cancel} onClear={quick.clear} />
        {quickSheet.open && <QuickEditSheet host={session} onClose={quickSheet.hide} />}
        {chatDialog}
      </div>
    );
  }

  const quickNumbers = (
    <div className="flex shrink-0 items-center gap-1 border-l border-(--aui-border) pl-1.5">
      {QUICK_NUMBERS.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={disabled}
          data-testid={TESTID.workbench.quickKey}
          data-key={digit}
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
      <div className="flex min-w-0 items-center gap-2">
        {showKeyBar ? (
          <>
            <ScrollableKeyRow
              keys={keyBarKeys}
              label={t("keybar.keys")}
              disabled={disabled}
              onKeys={(keys) => { onSendKeys(keys); onFocusTerminal(); }}
            />
            <QuickRow host={session} disabled={disabled} busy={quick.busy} onRun={(command) => { quick.run(command); }} onEdit={quickSheet.show} />
          </>
        ) : (
          <span className="flex-1" />
        )}
        {quickNumbers}
        {modeSwitch}
      </div>
      <QuickNotice busy={quick.busy} error={quick.error} onStop={quick.cancel} onClear={quick.clear} />
      {quickSheet.open && <QuickEditSheet host={session} onClose={quickSheet.hide} />}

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
          placeholder={chat.blockedReason ?? t(PLACEHOLDER_KEY[kind])}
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
            className="grid size-7 place-items-center rounded-(--aui-radius-sm) text-(--aui-muted) hover:bg-(--aui-subtle) hover:text-(--aui-ink)"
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
          {`${t("workbench.sendToPane")} ⏎`}
        </button>
      </form>

      {error && (
        <p role="alert" className="m-0 text-(length:--aui-text-12) text-(--aui-danger)">
          {error}
        </p>
      )}

      {chatDialog}
    </div>
  );
}
