/*
 * B01/B02/B04: the phone's key row under the composer — Esc, Tab, Ctrl, Enter, the arrow pad,
 * PgUp/PgDn, Home/End — scrolled sideways, reorderable from a sheet, and with a hold-to-repeat
 * arrow/edit pad. Every key is a Herdr/hc key name that the session already knows how to send
 * (`session.sendKeys`), so the bar adds no RPC. In a `read` scope the row still renders but every
 * key is disabled and says why: an observe-only session must not send input.
 * (Layout and hold-to-repeat follow frontend/ovis/src/components/KeyBar.tsx, read-only.)
 */

import "@/styles/s3.css";
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Check, RotateCcw, Settings2 } from "lucide-react";
import { Button } from "@confluence/components/button/index";
import { Dialog } from "@confluence/components/dialog/index";
import { IconButton } from "@confluence/components/icon-button/index";
import { useStoredPref } from "@/lib/client/input-mode";
import { useT } from "@/lib/i18n";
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
  /** Why the row refuses, available without growing the band. */
  disabledNote?: string | null;
};

const ARROW_NAMES = { "←": "keybar.left", "↑": "keybar.up", "↓": "keybar.down", "→": "keybar.right" } as const;

function KeyButton({ label, disabled, pressed, latched, onPress }: {
  label: string; disabled: boolean;
  /** A modifier's state shows on the key and a tap always toggles it; a plain key's `pressed` is just its look. */
  pressed: boolean; latched: boolean; onPress(repeat: boolean): void;
}) {
  const { t } = useT();
  const arrowName = ARROW_NAMES[label as keyof typeof ARROW_NAMES];
  const repeatable = isRepeatableKey(KEY_SPECS[label]?.keys[0] ?? label);
  const currentPress = useRef(onPress);
  currentPress.current = onPress;
  const repeat = useRef<ReturnType<typeof createKeyRepeat> | null>(null);
  if (repeatable && repeat.current === null) repeat.current = createKeyRepeat(() => currentPress.current(true));
  useEffect(() => {
    if (disabled) repeat.current?.cancel();
    return () => { repeat.current?.cancel(); };
  }, [disabled]);
  const down = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (disabled || !repeat.current) return;
    // Keep the soft keyboard where it is: the press is not a focus change.
    event.preventDefault();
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
      data-key={label}
      data-latched={latched || undefined}
      aria-pressed={label === "Ctrl" || label === "Alt" ? latched : undefined}
      aria-label={arrowName ? t(arrowName) : keyAriaName(label)}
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

/** The KeyBar row and its editor sheet (B01, B02, B04). */
export function KeyBar({ canAct, onKey, held = [], locked = [], onToggleModifier, disabledNote }: KeyBarProps) {
  const { t } = useT();
  const [stored, setStored] = useStoredPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]);
  const labels = readKeyBar(stored);
  const scrollKeys = labels.filter((label) => label !== "Enter");
  const hasEnter = labels.includes("Enter");
  const [editing, setEditing] = useState(false);
  const noteId = useId();
  const save = (next: string[]): void => setStored(next);
  const modifier = (label: string): boolean => label === "Ctrl" || label === "Alt";
  return (
    <div className="hv-keybar" data-disabled={!canAct || undefined}>
      <div className="hv-keybar__row" role="toolbar" aria-label={t("keybar.keys")} aria-orientation="horizontal" aria-describedby={disabledNote ? noteId : undefined} title={disabledNote ?? undefined}>
        <div className="hv-keybar__scroll">
          {scrollKeys.map((label) => (
            <KeyButton
              key={label}
              label={label}
              disabled={!canAct || (modifier(label) && !onToggleModifier)}
              pressed={modifier(label) && (held.includes(label) || locked.includes(label))}
              latched={modifier(label) && (held.includes(label) || locked.includes(label))}
              onPress={() => {
                if (modifier(label)) onToggleModifier?.(label);
                else onKey([label]);
              }}
            />
          ))}
          <IconButton
            size="sm"
            className="hv-keybar__edit"
            label={t("keybar.edit")}
            icon={<Settings2 className="size-3.5" aria-hidden="true" />}
            onClick={(event) => { event.currentTarget.focus(); setEditing(true); }}
          />
        </div>
        <details className="hv-keybar__overflow" onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.preventDefault(); event.stopPropagation(); event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary aria-label={t("keybar.available")} title={t("keybar.available")}>⋯</summary>
          <div className="hv-keybar__overflow-panel" role="group" aria-label={t("keybar.available")}>
            {scrollKeys.map((label) => <KeyButton key={label} label={label}
              disabled={!canAct || (modifier(label) && !onToggleModifier)}
              pressed={modifier(label) && (held.includes(label) || locked.includes(label))}
              latched={modifier(label) && (held.includes(label) || locked.includes(label))}
              onPress={() => { if (modifier(label)) onToggleModifier?.(label); else onKey([label]); }} />)}
          </div>
        </details>
        {hasEnter && <KeyButton label="Enter" disabled={!canAct} pressed={false} latched={false} onPress={() => onKey(["Enter"])} />}
      </div>
      {disabledNote && <span className="sr-only" id={noteId}>{disabledNote}</span>}
      <Dialog open={editing} onOpenChange={setEditing} title={t("keybar.edit")} description={t("keybar.instructions")} size="sm">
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
          {scrollKeys.map((label, index) => (
            <span key={label} className="hv-keybar__ordered">
              <button type="button" aria-label={t("keybar.moveLeft", { key: label })} disabled={index === 0} onClick={() => save([...moveKeyBar(scrollKeys, label, -1), ...(hasEnter ? ["Enter"] : [])])}>←</button>
              <span>{KEY_SPECS[label]?.label ?? label}</span>
              <button type="button" aria-label={t("keybar.moveRight", { key: label })} disabled={index === scrollKeys.length - 1} onClick={() => save([...moveKeyBar(scrollKeys, label, 1), ...(hasEnter ? ["Enter"] : [])])}>→</button>
            </span>
          ))}
        </div>
        <p className="hv-keybar__preview" aria-live="polite">{t("keybar.preview", { keys: [...scrollKeys, ...(hasEnter ? ["Enter"] : [])].map((label) => KEY_SPECS[label]?.label ?? label).join(" ") })}</p>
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
  return (
    <div className="hv-keybar__pad" role="group" aria-label={t("keybar.arrows")}>
      {Object.keys(ARROW_NAMES).map((label) => (
        <KeyButton key={label} label={label} disabled={!canAct} pressed={false} latched={false} onPress={() => onKey([label])} />
      ))}
    </div>
  );
}
