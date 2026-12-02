/*
 * Slice S2's reading tools (A05 fold, A15 history length, A19 font and line height, A23 screen reader,
 * A27 cursor): one small popover in a pane's toolbar. Every control writes a per-device preference
 * through `read-options.ts`; the views subscribe and redraw. Nothing here talks to a backend, so a
 * read-scope pane gets the same tools as an act-scope one.
 */
import { useState, useSyncExternalStore } from "react";
import { Settings2 } from "lucide-react";
import { IconButton } from "@confluence/components/icon-button/index";
import { Popover } from "@confluence/components/popover/index";
import "@confluence/components/popover/index.css";
import { SegmentedControl, type SegmentOption } from "@confluence/components/segmented-control/index";
import "@confluence/components/segmented-control/index.css";
import { Select } from "@confluence/components/select/index";
import "@confluence/components/select/index.css";
import { Switch } from "@confluence/components/switch/index";
import "@confluence/components/switch/index.css";
import { Tooltip } from "@confluence/components/tooltip/index";
import { subscribePrefs } from "@/lib/client/prefs";
import {
  FONT_FAMILIES,
  FONT_MAX,
  fontMinFor,
  FONT_STEP,
  HISTORY_LINES,
  LINE_HEIGHT_MAX,
  LINE_HEIGHT_MIN,
  readingOptions,
  subscribeReading,
  writeCursor,
  writeCursorBlink,
  writeFontFamily,
  writeFontSize,
  writeHistoryLines,
  writeLineHeight,
  writeScreenReader,
  type CursorStyle,
  type ReadingOptions,
} from "@/lib/client/read-options";
import "@/styles/s2.css";

/** The preferences, re-read whenever any preference changes (one store, no per-control state). */
const subscribeToReading = (listener: () => void): (() => void) => subscribeReading(listener, subscribePrefs);

export function useReadingOptions(): ReadingOptions {
  return useSyncExternalStore(subscribeToReading, readingOptions, readingOptions);
}

const CURSORS: SegmentOption<CursorStyle>[] = [
  { value: "block", label: "Block" },
  { value: "bar", label: "Bar" },
  { value: "underline", label: "Underline" },
];

/** A05: the two widths a mirror can draw; the toggle reports the other one. */
const FOLD_CHOICES: SegmentOption<"original" | "fold">[] = [
  { value: "original", label: "Original width" },
  { value: "fold", label: "Fold" },
];

/** A19: the sizes offered by the font stepper; the pinch can land on any half pixel between them. */
export function fontSizes(): number[] {
  const sizes: number[] = [];
  for (let size = fontMinFor(); size <= FONT_MAX + 1e-9; size += FONT_STEP * 2) sizes.push(Math.round(size * 10) / 10);
  return sizes;
}

const STEP: SegmentOption<"smaller" | "larger">[] = [
  { value: "smaller", label: "A−" },
  { value: "larger", label: "A+" },
];

/**
 * The toolbar's reading menu. `showHistory` hides the line-count choice where the pane has no history
 * (the hc live view reads a stream, not `pane.read`); `fold` is the mirror's A05 state, owned by the
 * view that knows its container width, so the toggle reports the explicit mode it wants.
 */
export function ReadingTools({ showHistory = false, fold, onFold, historyLines, onHistoryLines }: {
  showHistory?: boolean;
  fold?: boolean;
  onFold?(): void;
  /** A15: the view owns the re-read, so the chosen count comes back to it. */
  historyLines?: number;
  onHistoryLines?(lines: number): void;
}) {
  const [open, setOpen] = useState(false);
  const options = useReadingOptions();
  const step = (direction: "smaller" | "larger"): void =>
    writeFontSize(options.fontSize + (direction === "larger" ? FONT_STEP : -FONT_STEP));
  return (
    <span className="hv-s2-tools">
      <Tooltip content="Reading tools">
        <IconButton
          size="sm"
          label="Reading tools"
          pressed={open}
          icon={<Settings2 className="size-3.5" aria-hidden="true" />}
          onClick={() => setOpen((value) => !value)}
        />
      </Tooltip>
      <Popover open={open} onClose={() => setOpen(false)} title="Reading tools" width={280} className="hv-s2-popover">
        {onFold && (
          <div className="hv-s2-row">
            <span className="hv-s2-label">Wrap</span>
            <SegmentedControl
              aria-label="Wrap wide grid"
              size="sm"
              options={FOLD_CHOICES}
              value={fold ? "fold" : "original"}
              onChange={() => onFold()}
            />
          </div>
        )}
        <div className="hv-s2-row">
          <span className="hv-s2-label" id="hv-s2-font-label">Font</span>
          <div className="hv-s2-inline">
            <SegmentedControl aria-label="Font size" size="sm" options={STEP} value={""} onChange={(value) => step(value as "smaller" | "larger")} />
            <span className="hv-s2-value" aria-label="Font size in pixels">{options.fontSize}px</span>
          </div>
        </div>
        <label className="hv-s2-row">
          <span className="hv-s2-label">Family</span>
          <Select
            aria-label="Terminal font family"
            size="sm"
            value={options.fontFamily}
            options={FONT_FAMILIES.map((family) => ({ value: family, label: family }))}
            onChange={(value) => writeFontFamily(value)}
          />
        </label>
        <label className="hv-s2-row">
          <span className="hv-s2-label">Line height</span>
          <input
            className="hv-s2-range"
            type="range"
            aria-label="Line height"
            min={LINE_HEIGHT_MIN}
            max={LINE_HEIGHT_MAX}
            step={0.1}
            value={options.lineHeight}
            onChange={(event) => writeLineHeight(Number(event.target.value))}
          />
          <span className="hv-s2-value">{options.lineHeight.toFixed(1)}</span>
        </label>
        {showHistory && (
          <div className="hv-s2-row">
            <span className="hv-s2-label">History</span>
            <SegmentedControl
              aria-label="History lines"
              size="sm"
              options={HISTORY_LINES.map((lines) => ({ value: String(lines), label: String(lines) }))}
              value={String(historyLines ?? options.historyLines)}
              onChange={(value) => (onHistoryLines ?? writeHistoryLines)(Number(value))}
            />
          </div>
        )}
        <div className="hv-s2-row">
          <span className="hv-s2-label">Cursor</span>
          <SegmentedControl aria-label="Cursor shape" size="sm" options={CURSORS} value={options.cursor} onChange={(value) => writeCursor(value as CursorStyle)} />
        </div>
        <Switch
          size="sm"
          placement="end"
          label="Blinking cursor"
          checked={options.cursorBlink}
          onChange={(event) => writeCursorBlink(event.target.checked)}
        />
        <Switch
          size="sm"
          placement="end"
          label="Screen reader"
          description="Read the terminal's rows aloud"
          checked={options.screenReader}
          onChange={(event) => writeScreenReader(event.target.checked)}
        />
      </Popover>
    </span>
  );
}
