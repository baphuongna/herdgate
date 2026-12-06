/*
 * B01/B02/B04: the phone's key row under the composer — Esc, Tab, Ctrl, Enter, the arrow pad,
 * PgUp/PgDn, Home/End — scrolled sideways, reorderable from a sheet, and with a hold-to-repeat
 * arrow/edit pad. Every key is a Herdr/hc key name that the session already knows how to send
 * (`session.sendKeys`), so the bar adds no RPC. In a `read` scope the row still renders but every
 * key is disabled and says why: an observe-only session must not send input.
 * (Layout and hold-to-repeat follow frontend/ovis/src/components/KeyBar.tsx, read-only.)
 */

import "@/styles/s3.css";
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { Check, RotateCcw, Settings2 } from "lucide-react";
import { Button } from "@tavrix/components/button/index";
import { Dialog } from "@tavrix/components/dialog/index";
import { IconButton } from "@tavrix/components/icon-button/index";
import { useT } from "@/lib/i18n";
import { useStoredPref } from "@/lib/client/input-mode";
import { createKeyRepeat, isRepeatableKey } from "@/lib/client/key-repeat";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, KEY_SPECS, keyAriaName, keyForLabel, moveKeyBar, readKeyBar, toggleKeyBar } from "@/lib/client/keys";

export type KeyBarProps = {
  /** False in a `read` session or while unsynced: the row renders, every key refuses. */
  canAct: boolean;
  /** One labeled press (or one repeat of a held key). */
  onKey(labels: string[]): void;
  /** Held Ctrl/Alt from the composer, shown pressed so the row reads like the keyboard. */
  held?: readonly string[];
  locked?: readonly string[];
  onToggleModifier?(label: string): void;
  /** Why the row refuses, shown once under it. */
  disabledNote?: string | null;
};

function KeyButton({ label, disabled, pressed, latched, onPress }: {
  label: string; disabled: boolean;
  /** A modifier's state shows on the key and a tap always toggles it; a plain key's `pressed` is just its look. */
  pressed: boolean; latched: boolean; onPress(repeat: boolean): void;
}) {
  const repeatable = isRepeatableKey(KEY_SPECS[label]?.keys[0] ?? label);
  const repeat = useRef<ReturnType<typeof createKeyRepeat> | null>(null);
  if (repeatable && repeat.current === null) repeat.current = createKeyRepeat(() => onPress(true));
  const down = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    // Keep the soft keyboard where it is: no press is a focus change, so the terminal keeps the
    // focus (and the phone its keyboard) whichever key is tapped, not only the repeating ones.
    event.preventDefault();
    if (!repeat.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    repeat.current.press(event.clientX, event.clientY);
  };
  const move = (event: ReactPointerEvent<HTMLButtonElement>): void => { repeat.current?.move(event.clientX, event.clientY); };
  const up = (): void => { repeat.current?.release(); };
  const cancel = (): void => { repeat.current?.cancel(); };
  return (
    <button
      type="button"
      className="hv-key"
      data-latched={latched || undefined}
      aria-pressed={latched ? true : undefined}
      aria-label={keyAriaName(label)}
      disabled={disabled}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerLeave={move}
      onPointerCancel={cancel}
      onClick={(event) => {
        // A held key already sent its repeats; the click that follows must not send again. A latched
        // modifier is pressed-looking on purpose, so its tap still toggles.
        if (repeat.current && !repeat.current.takeClick()) return;
        if (pressed && !latched) return;
        onPress(false);
      }}
    >
      {KEY_SPECS[label]?.label ?? label}
    </button>
  );
}

/** How far a press may travel before it becomes a drag of the row (matches the repeat's own slop). */
const DRAG_SLOP_PX = 8;

/**
 * The row scrolls sideways by dragging and by the wheel, whatever the pointer. A native touch pan
 * never starts reliably here: every key takes its press (preventDefault so the terminal keeps the
 * focus, pointer capture for hold-to-repeat), and a mouse or pen never pans an overflow box at all.
 * So the row moves itself: past DRAG_SLOP_PX sideways the press is a drag, the row follows the
 * pointer, the key's repeat stops on the same move (its own slop) and the click that ends the drag
 * is swallowed, so a drag never sends a key. A vertical wheel turns into sideways scroll.
 */
function useDragScroll(): {
  ref: RefObject<HTMLDivElement | null>;
  handlers: {
    onPointerDownCapture(event: ReactPointerEvent<HTMLDivElement>): void;
    onPointerMoveCapture(event: ReactPointerEvent<HTMLDivElement>): void;
    onPointerUpCapture(): void;
    onPointerCancelCapture(): void;
    onClickCapture(event: ReactMouseEvent<HTMLDivElement>): void;
  };
} {
  const ref = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const swallowClick = useRef(false);
  useEffect(() => {
    const row = ref.current;
    if (!row) return;
    const wheel = (event: WheelEvent): void => {
      if (row.scrollWidth <= row.clientWidth) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      row.scrollLeft += delta;
      event.preventDefault();
    };
    // Not passive: the wheel must not also scroll the page behind the row.
    row.addEventListener("wheel", wheel, { passive: false });
    return () => row.removeEventListener("wheel", wheel);
  }, []);
  return {
    ref,
    handlers: {
      onPointerDownCapture(event) {
        if (event.button !== 0 || !ref.current) return;
        swallowClick.current = false;
        drag.current = { id: event.pointerId, x: event.clientX, left: ref.current.scrollLeft, moved: false };
      },
      onPointerMoveCapture(event) {
        const state = drag.current;
        const row = ref.current;
        if (!state || !row || state.id !== event.pointerId) return;
        const dx = event.clientX - state.x;
        if (!state.moved && Math.abs(dx) <= DRAG_SLOP_PX) return;
        if (!state.moved) {
          state.moved = true;
          // Follow the pointer off the row too; a repeat key's own capture already does that.
          if (!(event.target as Element).hasPointerCapture?.(event.pointerId)) row.setPointerCapture?.(event.pointerId);
        }
        row.scrollLeft = state.left - dx;
      },
      onPointerUpCapture() {
        if (drag.current?.moved) swallowClick.current = true;
        drag.current = null;
      },
      onPointerCancelCapture() {
        drag.current = null;
      },
      onClickCapture(event) {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}

/** The KeyBar row and its editor sheet (B01, B02, B04). */
export function KeyBar({ canAct, onKey, held = [], locked = [], onToggleModifier, disabledNote }: KeyBarProps) {
  const { t } = useT();
  const [stored, setStored] = useStoredPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]);
  const labels = readKeyBar(stored);
  const [editing, setEditing] = useState(false);
  const save = (next: string[]): void => setStored(next);
  const modifier = (label: string): boolean => label === "Ctrl" || label === "Alt";
  const scroller = useDragScroll();
  return (
    <div className="hv-keybar" data-disabled={!canAct || undefined}>
      <div ref={scroller.ref} {...scroller.handlers} className="hv-keybar__row" role="toolbar" aria-label={t("keybar.keys")} aria-orientation="horizontal" data-testid="keybar">
        {labels.map((label) => (
          <KeyButton
            key={label}
            label={label}
            disabled={!canAct || (modifier(label) && !onToggleModifier)}
            pressed={modifier(label) ? held.includes(label) || locked.includes(label) : false}
            latched={modifier(label) ? held.includes(label) || locked.includes(label) : false}
            onPress={() => {
              if (modifier(label)) onToggleModifier?.(label);
              else onKey([label]);
            }}
          />
        ))}
        <IconButton
          size="sm"
          label={t("keybar.edit")}
          data-testid="keybar-edit"
          icon={<Settings2 className="size-3.5" aria-hidden="true" />}
          onClick={() => setEditing(true)}
        />
      </div>
      {disabledNote && <p className="hv-keybar__note">{disabledNote}</p>}
      <Dialog open={editing} onOpenChange={setEditing} title={t("keybar.edit")} description={t("keybar.editDesc")} size="sm">
        <div className="hv-keybar__editor" role="group" aria-label={t("keybar.available")}>
          {Object.keys(KEY_SPECS).map((label) => (
            <label key={label} className="hv-keybar__item">
              <input
                type="checkbox"
                checked={labels.includes(label)}
                onChange={() => save(toggleKeyBar(labels, label))}
              />
              <span>{KEY_SPECS[label]!.label}</span>
            </label>
          ))}
        </div>
        <div className="hv-keybar__order" role="group" aria-label={t("keybar.order")}>
          {labels.map((label, index) => (
            <span key={label} className="hv-keybar__ordered">
              <button type="button" aria-label={t("keybar.moveLeft", { key: label })} disabled={index === 0} onClick={() => save(moveKeyBar(labels, label, -1))}>←</button>
              <span>{KEY_SPECS[label]?.label ?? label}</span>
              <button type="button" aria-label={t("keybar.moveRight", { key: label })} disabled={index === labels.length - 1} onClick={() => save(moveKeyBar(labels, label, 1))}>→</button>
            </span>
          ))}
        </div>
        <p className="hv-keybar__preview" aria-live="polite">{t("keybar.preview", { keys: labels.map((label) => KEY_SPECS[label]?.label ?? label).join(" ") })}</p>
        <div className="hv-keybar__editor-actions">
          <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" aria-hidden="true" />} onClick={() => save([...DEFAULT_KEY_BAR])}>{t("keybar.reset")}</Button>
          <Button size="sm" variant="secondary" icon={<Check className="size-3.5" aria-hidden="true" />} onClick={() => setEditing(false)}>{t("keybar.done")}</Button>
        </div>
      </Dialog>
    </div>
  );
}

/** The arrow pad (B04): hold a key to repeat the move/edit, drag off to stop. */
export function KeyPad({ canAct, onKey }: { canAct: boolean; onKey(labels: string[]): void }) {
  const { t } = useT();
  const pad: Array<[string, boolean]> = [["←", false], ["↑", false], ["↓", false], ["→", false]];
  return (
    <div className="hv-keybar__pad" role="group" aria-label={t("keybar.arrows")}>
      {pad.map(([label]) => (
        <KeyButton key={label} label={label} disabled={!canAct} pressed={false} latched={false} onPress={() => onKey([label])} />
      ))}
    </div>
  );
}
