"use client";

/*
 * Reading tools (ticket 07; v1 `terminal/ReadingTools.tsx`): font size, family, line height, cursor, blink, scrollback,
 * wide-grid folding and screen-reader mode. They only WRITE the `s2.*` preferences; `TerminalView` already follows
 * `subscribePrefs` and calls `applyReading`/`setFontSize`, so nothing here touches the stream or the frozen frame.
 * Opened from the pane menu in a base `dialog` (a bottom sheet under 560 px). Native controls with kit tokens: the
 * values are the lib's clamped writers, so a stored value is always one a view can use.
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

const row = "flex items-center justify-between gap-3 text-sm";
const select = "h-8 rounded-(--aui-radius-sm) border border-(--aui-border) bg-(--aui-field) px-2 text-sm text-(--aui-ink) focus-visible:outline-2 focus-visible:outline-(--aui-focus)";

export function ReadingTools({ open, onOpenChange }: { open: boolean; onOpenChange(open: boolean): void }) {
  const options = useSyncExternalStore((listener) => subscribeReading(listener, subscribePrefs), readingOptions, readingOptions);
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Reading tools" size="sm" closeButton closeLabel="Close" closeOnBackdrop data-testid="workbench-reading">
      <div className="grid gap-3" data-testid="workbench-reading-body">
        <div className={row}>
          <span id="rt-font">Font size</span>
          <span className="inline-flex items-center gap-2" role="group" aria-labelledby="rt-font">
            <Button type="button" size="sm" variant="secondary" aria-label="Smaller font" data-testid="workbench-font-smaller" onClick={() => writeFontSize(clampFontSize(options.fontSize - FONT_STEP))}>A−</Button>
            <span aria-label="Font size in pixels" data-testid="workbench-font-value">{options.fontSize}px</span>
            <Button type="button" size="sm" variant="secondary" aria-label="Larger font" data-testid="workbench-font-larger" onClick={() => writeFontSize(clampFontSize(options.fontSize + FONT_STEP))}>A+</Button>
          </span>
        </div>
        <label className={row}>Family
          <select className={select} value={options.fontFamily} onChange={(event) => writeFontFamily(event.target.value)}>
            {FONT_FAMILIES.map((family) => <option key={family} value={family}>{family}</option>)}
          </select>
        </label>
        <label className={row}>Line height ({options.lineHeight})
          <input type="range" min={LINE_HEIGHT_MIN} max={LINE_HEIGHT_MAX} step={0.1} value={options.lineHeight} aria-label="Line height" onChange={(event) => writeLineHeight(Number(event.target.value))} />
        </label>
        <label className={row}>Scrollback
          <select className={select} value={String(options.historyLines)} onChange={(event) => writeHistoryLines(Number(event.target.value))}>
            {HISTORY_LINES.map((lines) => <option key={lines} value={lines}>{lines}</option>)}
          </select>
        </label>
        <label className={row}>Cursor
          <select className={select} value={options.cursor} onChange={(event) => writeCursor(event.target.value as CursorStyle)}>
            <option value="block">Block</option><option value="bar">Bar</option><option value="underline">Underline</option>
          </select>
        </label>
        <label className={row}>Wide grid
          <select className={select} value={options.fold} onChange={(event) => writeFold(event.target.value as FoldMode)}>
            <option value="auto">Auto</option><option value="on">Fold</option><option value="off">Original width</option>
          </select>
        </label>
        <label className={row}>Blinking cursor
          <input type="checkbox" checked={options.cursorBlink} onChange={(event) => writeCursorBlink(event.target.checked)} />
        </label>
        <label className={row}>Screen reader
          <input type="checkbox" checked={options.screenReader} onChange={(event) => writeScreenReader(event.target.checked)} />
        </label>
      </div>
    </Dialog>
  );
}
