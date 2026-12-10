"use client";

/*
 * The phone key row of the frozen terminal frame (v1 `terminal/KeyBar.tsx` + `styles/terminal-frame.css`), rebuilt
 * here because the kit `KeyBar` is a plain button row and the frame is final (owner, Q6): one row that scrolls
 * sideways, keys 2.25rem x 1.9rem with a 0.5rem inline pad and 0.78rem type, a latched modifier in the accent,
 * and an arrow / page key that repeats while it is held (`client/key-repeat.ts`, 400 ms then 50 ms). A press that
 * travels more than the repeat slop is a drag of the row, not a key. The soft keyboard keeps its place: a press
 * never takes the focus (`preventDefault` on pointer down). Bytes are not made here: a label goes out through
 * `onKeys` as the key names `session.sendKeys` already takes (`client/keys.ts` is untouched).
 * Base: none (a `button` row; the base has no key bar). Kit: not `KeyBar`, for the reason above.
 */
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createKeyRepeat, isRepeatableKey } from "@/lib/client/key-repeat";
import { KEY_SPECS, chordFor, keyAriaName, keyForLabel } from "@/lib/client/keys";
import { TESTID } from "../../../scripts/testids.ts";

export interface FrameKeyRowProps {
  keys: readonly string[];
  /** One press (or one repeat) as Herdr/hc key names. */
  onKeys: (keys: string[]) => void;
  disabled: boolean;
  label: string;
}

// The signed-off phone key row (v1 phone-compact.css): a 44 px cell whose drawn face is an 18 px pill, 0.7rem text.
const KEY_CLASS = [
  "relative isolate box-border h-11 min-w-11 shrink-0 select-none border-0 bg-transparent px-1.5 text-[0.7rem] leading-none text-(--aui-ink) touch-none",
  "before:absolute before:inset-x-0 before:inset-y-[0.8125rem] before:-z-10 before:rounded-(--aui-radius-sm) before:border before:border-(--aui-border) before:bg-(--aui-surface) before:content-['']",
  "active:before:bg-(--aui-subtle) data-latched:font-semibold data-latched:before:border-(--aui-focus) disabled:opacity-45",
  "focus-visible:rounded-(--aui-radius-sm) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--aui-focus)",
].join(" ");

interface KeyProps {
  name: string;
  disabled: boolean;
  latched: boolean;
  onPress: (name: string) => void;
}

function FrameKey({ name, disabled, latched, onPress }: KeyProps) {
  const repeatable = isRepeatableKey(KEY_SPECS[name]?.keys[0] ?? name);
  const repeat = useRef<ReturnType<typeof createKeyRepeat> | null>(null);
  if (repeatable && repeat.current === null) repeat.current = createKeyRepeat(() => onPress(name));
  const down = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    event.preventDefault();
    if (!repeat.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    repeat.current.press(event.clientX, event.clientY);
  };
  return (
    <button
      type="button"
      className={KEY_CLASS}
      data-testid={TESTID.workbench.key}
      data-key={name}
      data-latched={latched || undefined}
      aria-pressed={name === "Ctrl" || name === "Alt" ? latched : undefined}
      aria-label={keyAriaName(name)}
      disabled={disabled}
      onPointerDown={down}
      onPointerMove={(event) => { repeat.current?.move(event.clientX, event.clientY); }}
      onPointerUp={() => { repeat.current?.release(); }}
      onPointerLeave={(event) => { repeat.current?.move(event.clientX, event.clientY); }}
      onPointerCancel={() => { repeat.current?.cancel(); }}
      onClick={() => {
        // A held key already sent its repeats; the click that follows must not send a second one.
        if (repeat.current && !repeat.current.takeClick()) return;
        onPress(name);
      }}
    >
      {KEY_SPECS[name]?.label ?? name}
    </button>
  );
}

export function FrameKeyRow({ keys, onKeys, disabled, label }: FrameKeyRowProps) {
  const [mods, setMods] = useState({ ctrl: false, alt: false });
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);

  const press = (name: string): void => {
    if (name === "Ctrl" || name === "Alt") {
      setMods((current) => (name === "Ctrl" ? { ...current, ctrl: !current.ctrl } : { ...current, alt: !current.alt }));
      return;
    }
    const latched = mods.ctrl || mods.alt;
    const chord = latched ? chordFor(name, mods.ctrl, mods.alt) : keyForLabel(name);
    if (!chord) return;
    // A modifier is armed for one key: it clears once the next key has gone.
    setMods({ ctrl: false, alt: false });
    onKeys(chord);
  };

  return (
    <div
      ref={row}
      role="toolbar"
      aria-label={label}
      data-testid={TESTID.workbench.keyRow}
      className="flex items-center gap-1 overflow-x-auto overscroll-x-contain py-px [scrollbar-width:none]"
      onWheel={(event) => { if (row.current && event.deltaY !== 0) row.current.scrollLeft += event.deltaY; }}
      onPointerDown={(event) => { drag.current = { x: event.clientX, left: row.current?.scrollLeft ?? 0 }; }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start && row.current && Math.abs(event.clientX - start.x) > 8) row.current.scrollLeft = start.left - (event.clientX - start.x);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      {keys.filter((name) => Object.hasOwn(KEY_SPECS, name)).map((name) => (
        <FrameKey
          key={name}
          name={name}
          disabled={disabled}
          latched={(name === "Ctrl" && mods.ctrl) || (name === "Alt" && mods.alt)}
          onPress={press}
        />
      ))}
    </div>
  );
}
