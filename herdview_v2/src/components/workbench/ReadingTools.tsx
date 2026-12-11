"use client";

/*
 * Reading tools (ticket 07; v1 `terminal/ReadingTools.tsx`): font size, family, line height, cursor, blink, scrollback,
 * wide-grid folding and screen-reader mode. They only WRITE the `s2.*` preferences; `TerminalView` already follows
 * `subscribePrefs` and calls `applyReading`/`setFontSize`, so nothing here touches the stream or the frozen frame.
 * Opened from the pane menu in a base `dialog` (a bottom sheet under 560 px). Native controls with kit tokens: the
 * values are the lib's clamped writers, so a stored value is always one a view can use.
 * Every visible word is a key (`rt.*`; cursor and scrollback reuse `set4.term.*`); the option lists below are tables.
 */
import { Button } from "@tavrix/components/button";
import { Dialog } from "@tavrix/components/dialog";
import { useSyncExternalStore } from "react";
import { subscribePrefs } from "@/lib/client/prefs";
import {
  FONT_FAMILIES, FONT_STEP, HISTORY_LINES, LINE_HEIGHT_MAX, LINE_HEIGHT_MIN, clampFontSize, readingOptions, subscribeReading,
  writeCursor, writeCursorBlink, writeFold, writeFontFamily, writeFontSize, writeHistoryLines, writeLineHeight, writeScreenReader,
  type CursorStyle, type FoldMode,
} from "@/lib/client/read-options";
import { useT, type MessageKey } from "@/lib/i18n";

const row = "flex items-center justify-between gap-3 text-sm";
const select = "h-8 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-field) px-2 text-sm text-(--aui-ink) focus-visible:outline-2 focus-visible:outline-(--aui-focus)";
const LINE_HEIGHT_STEP = 0.1;

/** The cursor and wide-grid choices as tables: one row per option, so the markup never repeats an English word. */
const CURSOR_CHOICES: ReadonlyArray<readonly [CursorStyle, MessageKey]> = [
  ["block", "set4.term.cursorBlock"], ["bar", "set4.term.cursorBar"], ["underline", "set4.term.cursorUnderline"],
];
const FOLD_CHOICES: ReadonlyArray<readonly [FoldMode, MessageKey]> = [
  ["auto", "rt.foldAuto"], ["on", "rt.foldOn"], ["off", "rt.foldOff"],
];

function Choice<T extends string>({ choices, value, onChange, label }: {
  choices: ReadonlyArray<readonly [T, MessageKey]>;
  value: T;
  onChange(value: T): void;
  label: string;
}) {
  const { t } = useT();
  return (
    <label className={row}>{label}
      <select className={select} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {choices.map(([option, key]) => <option key={option} value={option}>{t(key)}</option>)}
      </select>
    </label>
  );
}

export function ReadingTools({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const { t } = useT();
  const options = useSyncExternalStore((listener) => subscribeReading(listener, subscribePrefs), readingOptions, readingOptions);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t("rt.title")} size="sm" closeButton closeLabel={t("common.close")} closeOnBackdrop data-testid="workbench-reading">
      <div className="grid gap-3" data-testid="workbench-reading-body">
        <div className={row}>
          <span id="rt-font">{t("rt.fontSize")}</span>
          <span className="inline-flex items-center gap-2" role="group" aria-labelledby="rt-font">
            <Button type="button" size="sm" variant="secondary" aria-label={t("rt.fontSmaller")} data-testid="workbench-font-smaller" onClick={() => writeFontSize(clampFontSize(options.fontSize - FONT_STEP))}>A−</Button>
            <span aria-label={t("rt.fontPixels")} data-testid="workbench-font-value">{t("rt.px", { n: options.fontSize })}</span>
            <Button type="button" size="sm" variant="secondary" aria-label={t("rt.fontLarger")} data-testid="workbench-font-larger" onClick={() => writeFontSize(clampFontSize(options.fontSize + FONT_STEP))}>A+</Button>
          </span>
        </div>
        <label className={row}>{t("rt.family")}
          <select className={select} value={options.fontFamily} onChange={(event) => writeFontFamily(event.target.value)}>
            {FONT_FAMILIES.map((family) => <option key={family} value={family}>{family}</option>)}
          </select>
        </label>
        <label className={row}>{t("rt.lineHeightValue", { n: options.lineHeight })}
          <input type="range" min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={LINE_HEIGHT_STEP} value={options.lineHeight} aria-label={t("rt.lineHeight")} onChange={(event) => writeLineHeight(Number(event.target.value))} />
        </label>
        <label className={row}>{t("set4.term.scrollback")}
          <select className={select} value={String(options.historyLines)} onChange={(event) => writeHistoryLines(Number(event.target.value))}>
            {HISTORY_LINES.map((lines) => <option key={lines} value={lines}>{lines}</option>)}
          </select>
        </label>
        <Choice choices={CURSOR_CHOICES} value={options.cursor} onChange={writeCursor} label={t("set4.term.cursor")} />
        <Choice choices={FOLD_CHOICES} value={options.fold} onChange={writeFold} label={t("rt.fold")} />
        <label className={row}>{t("set4.term.blink")}
          <input type="checkbox" checked={options.cursorBlink} onChange={(event) => writeCursorBlink(event.target.checked)} />
        </label>
        <label className={row}>{t("rt.screenReader")}
          <input type="checkbox" checked={options.screenReader} onChange={(event) => writeScreenReader(event.target.checked)} />
        </label>
      </div>
    </Dialog>
  );
}
