/* Adapted from Affect UI (components/time-picker-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";

/*
 * Time Picker – a single self-contained file, clean style.
 * A time of day: a field in the Text Field's look you can type into ("9", "930", "9:30 pm", "21.30") or open for a
 * list of times every few minutes – the chosen one has a check, a soft highlight glides to where the pointer or the
 * arrow keys are. 12 or 24 hours follow the locale unless you set them. Times outside min / max aren't offered, and
 * anything that isn't a time puts the last good one back. The value is "HH:mm" (24 h), like a native time input.
 * The list sits in the top layer, so a card's overflow never cuts it. The styles are injected below, so no extra
 * files are needed.
 */

export type TimePickerProps = {
  /** The chosen time as "HH:mm" (24 h) – makes it controlled; null shows the placeholder */
  value?: string | null;
  /** Starting time when uncontrolled */
  defaultValue?: string | null;
  /** Called with "HH:mm", or null when the field is cleared */
  onChange?: (value: string | null) => void;
  /** Minutes between the times in the list – typing can still set any minute */
  step?: number;
  /** The earliest time, "HH:mm" – the list starts here */
  min?: string;
  /** The latest time, "HH:mm" */
  max?: string;
  /** 12 (9:30 PM) or 24 (21:30) hours – defaults to the locale's */
  hourCycle?: 12 | 24;
  /** BCP 47 locale for how times are written – defaults to the browser's */
  locale?: string;
  /** Shown while nothing is chosen – defaults to an example time in the right format */
  placeholder?: string;
  /** Shown above the field and tied to it */
  label?: ReactNode;
  /** A quiet line under the field – the error takes its place while there is one */
  hint?: ReactNode;
  /** Marks the field invalid and shows this under it, in place of the hint */
  error?: ReactNode;
  /** "Optional" next to the label */
  optional?: boolean;
  /** sm 28 · md 32 · lg 36 high */
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  /** Sends "HH:mm" with a form, through a hidden input */
  name?: string;
  required?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  ref?: Ref<HTMLInputElement>;
};

/* ---------- Times as minutes after midnight ---------- */

const DAY = 24 * 60;
const pad = (n: number) => String(n).padStart(2, "0");
/** "HH:mm" (seconds allowed) → minutes, or null */
const fromValue = (v?: string | null) => {
  const m = typeof v === "string" ? v.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/) : null;
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  return h < 24 && mi < 60 ? h * 60 + mi : null;
};
const toValue = (t: number) => `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
const norm = (s: string) => s.toLowerCase().replace(/[.\s\u00a0\u202f]/g, "");
/** The zeros of the digit sets people type times in (Arabic-Indic, Persian, Devanagari, Bengali, Thai, full-width …) */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0xf20, 0x1040, 0x17e0, 0x1810, 0xff10];
/** "٩:٣٠" → "9:30" */
const latinDigits = (s: string) =>
  s.replace(/\p{Nd}/gu, (c) => {
    const cp = c.codePointAt(0)!;
    const zero = ZEROS.find((z) => cp >= z && cp <= z + 9);
    return zero == null ? c : String(cp - zero);
  });

/** A locale the browser knows, or undefined (the browser's own) */
function safeLocale(locale?: string) {
  if (!locale) return undefined;
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
}

/**
 * What people type: "9", "930", "9:30", "09.30", "9h30", "9:30 pm", "9p", "21:30", "2130" – and the locale's own day
 * periods, before or after ("下午3:30", "오후 3:30"). Without a period the hour is read as 24 h.
 */
function parseTime(text: string, am: Set<string>, pm: Set<string>): number | null {
  const t = latinDigits(text).trim().toLowerCase();
  if (!t) return null;
  let pre = "";
  let post = "";
  let h: number;
  let mi = 0;
  const a = t.match(/^(\D*?)\s*(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\s*(\D*)$/);
  const b = a ? null : t.match(/^(\D*?)\s*(\d{3,4})\s*(\D*)$/);
  if (a) {
    [, pre, , , post] = a;
    h = Number(a[2]);
    mi = a[3] ? Number(a[3]) : 0;
  } else if (b) {
    [, pre, , post] = b;
    h = Number(b[2].slice(0, -2));
    mi = Number(b[2].slice(-2));
  } else return null;
  const before = norm(pre);
  const after = norm(post);
  if (before && after) return null;
  const word = before || after;
  const period = !word ? null : am.has(word) ? "am" : pm.has(word) ? "pm" : undefined;
  if (period === undefined || mi > 59) return null;
  if (period) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (period === "pm" ? 12 : 0);
  } else if (h === 24 && mi === 0) h = 0;
  else if (h > 23) return null;
  return h * 60 + mi;
}

/* ---------- Picker ---------- */

export function TimePicker({
  value: valueProp,
  defaultValue = null,
  onChange,
  step: stepProp = 15,
  min,
  max,
  hourCycle,
  locale,
  placeholder,
  label,
  hint,
  error,
  optional = false,
  size = "md",
  disabled = false,
  name,
  required,
  id,
  className,
  "aria-label": ariaLabel,
  ref,
}: TimePickerProps) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const listId = `${autoId}-list`;
  const labelId = `${autoId}-label`;
  const messageId = `${autoId}-message`;
  const optionId = (i: number) => `${autoId}-option-${i}`;

  const loc = safeLocale(locale);
  const { format, am, pm } = useMemo(() => {
    const twelve = hourCycle === 12 || hourCycle === 24 ? hourCycle === 12 : /h1[12]/.test(new Intl.DateTimeFormat(loc, { hour: "numeric" }).resolvedOptions().hourCycle ?? "");
    const f = new Intl.DateTimeFormat(loc, { hour: twelve ? "numeric" : "2-digit", minute: "2-digit", hourCycle: twelve ? "h12" : "h23" });
    // The locale's own words for before and after noon, so "下午3:30" or "3:30 nachm." can be typed too
    const period = (h: number) => {
      const part = new Intl.DateTimeFormat(loc, { hour: "numeric", hourCycle: "h12" }).formatToParts(new Date(2000, 0, 1, h)).find((p) => p.type === "dayPeriod");
      return part ? norm(part.value) : "";
    };
    return {
      format: (t: number) => f.format(new Date(2000, 0, 1, Math.floor(t / 60), t % 60)),
      am: new Set(["a", "am", period(1)].filter(Boolean)),
      pm: new Set(["p", "pm", period(13)].filter(Boolean)),
    };
  }, [loc, hourCycle]);

  const step = Number.isFinite(stepProp) ? Math.min(DAY, Math.max(1, Math.round(stepProp))) : 15;
  const minT = fromValue(min) ?? 0;
  const maxRaw = fromValue(max);
  const maxT = maxRaw != null && maxRaw >= minT ? maxRaw : DAY - 1;
  const times = useMemo(() => {
    const out: number[] = [];
    for (let t = minT; t <= maxT; t += step) out.push(t);
    return out;
  }, [minT, maxT, step]);

  const [own, setOwn] = useState<number | null>(() => fromValue(defaultValue));
  const value = valueProp !== undefined ? fromValue(valueProp) : own;
  const shown = value != null ? format(value) : "";

  const [text, setText] = useState(shown);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [glow, setGlow] = useState<{ top: number; height: number } | null>(null);
  const navigated = useRef(false);
  const center = useRef(false);

  const input = useRef<HTMLInputElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const list = useRef<HTMLDivElement | null>(null);

  // While not typing, the field shows the chosen time in the locale's format
  const fieldText = editing ? text : shown;
  const invalid = Boolean(error);
  const message = shows(error) ? error : shows(hint) ? hint : null;
  const scale = SIZES.includes(size) ? size : "md";

  /** The list row closest to a time (the first one at or after it, else the last) */
  const nearest = (t: number) => {
    const i = times.findIndex((x) => x >= t);
    return i < 0 ? times.length - 1 : i;
  };
  const now = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };

  const show = (at?: number) => {
    if (disabled || !times.length) return;
    const exact = value != null ? times.indexOf(value) : -1;
    setActive(at ?? (exact >= 0 ? exact : nearest(value ?? now())));
    navigated.current = false;
    center.current = true;
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
    setGlow(null);
  };
  const commit = (t: number | null) => {
    if (valueProp === undefined) setOwn(t);
    if (t !== value) onChange?.(t == null ? null : toValue(t));
    setEditing(false);
  };
  const pick = (i: number) => {
    if (i < 0 || i >= times.length) return;
    commit(times[i]);
    hide();
  };
  /** The typed text: a time inside min / max is kept, an empty field clears, anything else puts the last time back */
  const settle = () => {
    if (!editing) return;
    const t = text.trim() ? parseTime(text, am, pm) : null;
    if (!text.trim()) commit(null);
    else if (t != null && t >= minT && t <= maxT) commit(t);
    else setEditing(false);
  };

  const type = (next: string) => {
    setText(next);
    setEditing(true);
    navigated.current = false;
    if (!times.length) return;
    // The list follows what is typed: the time it reads as, or the first row that starts with it
    const t = next.trim() ? parseTime(next, am, pm) : null;
    const q = norm(latinDigits(next));
    const hit = t != null ? nearest(t) : q ? times.findIndex((x) => norm(latinDigits(format(x))).startsWith(q)) : -1;
    if (!open) {
      center.current = true;
      setOpen(true);
    }
    if (hit >= 0) setActive(hit);
  };

  // Into the top layer, under the field (or above it when there is more room there); it follows on scroll
  useLayoutEffect(() => {
    const el = list.current;
    if (!open || !el) return;
    if ("showPopover" in el && !el.matches(":popover-open")) el.showPopover();
    const update = (e?: Event) => {
      // The list's own scrolling doesn't move it
      if (e?.type === "scroll" && e.target instanceof Node && el.contains(e.target)) return;
      if (box.current) place(el, box.current);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      if ("hidePopover" in el && el.isConnected && el.matches(":popover-open")) el.hidePopover();
    };
  }, [open]);

  // The highlight glides to the active time; the list keeps it in view (centred when it opens)
  useLayoutEffect(() => {
    if (!open || active < 0) return;
    const el = list.current;
    const row = el?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!el || !row) return;
    setGlow({ top: row.offsetTop, height: row.offsetHeight });
    if (center.current) {
      el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2;
      center.current = false;
    } else row.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  // A press anywhere else closes it; what was typed is settled when the field loses the focus
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const target = e.target as Node;
      if (box.current?.contains(target) || list.current?.contains(target)) return;
      hide();
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]);

  const move = (by: number) => {
    if (!open) return show();
    navigated.current = true;
    setActive((a) => Math.min(times.length - 1, Math.max(0, (a < 0 ? 0 : a) + by)));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const page = Math.max(1, Math.round(60 / step));
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (e.altKey && !open) show();
        else move(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        move(-1);
        break;
      case "PageDown":
        if (!open) return;
        e.preventDefault();
        move(page);
        break;
      case "PageUp":
        if (!open) return;
        e.preventDefault();
        move(-page);
        break;
      case "Enter":
        if (open && navigated.current && active >= 0) {
          e.preventDefault();
          pick(active);
        } else if (editing || open) {
          e.preventDefault();
          settle();
          hide();
        }
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          e.stopPropagation();
          hide();
        } else if (editing) {
          e.preventDefault();
          setEditing(false);
        }
        break;
      case "Tab":
        hide();
        break;
    }
  };

  const ph = placeholder ?? format(9 * 60);

  return (
    <div
      className={["ui-tpkc", className].filter(Boolean).join(" ")}
      data-size={scale}
      data-open={open || undefined}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      {label != null && (
        <div className="ui-tpkc__head">
          <label className="ui-tpkc__label" id={labelId} htmlFor={inputId}>
            {label}
          </label>
          {optional && <span className="ui-tpkc__optional">Optional</span>}
        </div>
      )}
      <div ref={box} className="ui-tpkc__box" onClick={() => input.current?.focus()}>
        <span className="ui-tpkc__icon" aria-hidden="true">
          <ClockIcon />
        </span>
        <input
          ref={(el) => {
            input.current = el;
            if (typeof ref === "function") ref(el);
            else if (ref) ref.current = el;
          }}
          id={inputId}
          className="ui-tpkc__input"
          type="text"
          role="combobox"
          inputMode="text"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          aria-label={ariaLabel}
          aria-describedby={message ? messageId : undefined}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          placeholder={ph}
          disabled={disabled}
          value={fieldText}
          onChange={(e) => type(e.target.value)}
          onKeyDown={onKeyDown}
          onPointerDown={() => !open && show()}
          onBlur={() => {
            settle();
            hide();
          }}
        />
        <button
          type="button"
          className="ui-tpkc__toggle"
          tabIndex={-1}
          aria-label={open ? "Hide times" : "Show times"}
          disabled={disabled}
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            input.current?.focus();
            if (open) hide();
            else show();
          }}
        >
          <ChevronIcon />
        </button>
      </div>
      {name && <input type="hidden" name={name} value={value != null ? toValue(value) : ""} />}
      {open && (
        <div
          ref={list}
          id={listId}
          className="ui-tpkc__list"
          role="listbox"
          aria-labelledby={label != null ? labelId : undefined}
          aria-label={label == null ? ariaLabel ?? "Times" : undefined}
          popover="manual"
        >
          {glow && <span className="ui-tpkc__glow" aria-hidden="true" style={tailwindStyle({ transform: `translateY(${glow.top}px)`, height: glow.height })} />}
          {times.map((t, i) => (
            <div
              key={t}
              id={optionId(i)}
              className="ui-tpkc__option"
              role="option"
              data-index={i}
              aria-selected={t === value}
              data-active={i === active || undefined}
              onPointerMove={() => {
                navigated.current = true;
                if (i !== active) setActive(i);
              }}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
            >
              <span className="ui-tpkc__time">{format(t)}</span>
              <span className="ui-tpkc__check" aria-hidden="true">
                {t === value && <CheckIcon />}
              </span>
            </div>
          ))}
        </div>
      )}
      {message && (
        <p className="ui-tpkc__message" id={messageId} key={shows(error) ? "error" : "hint"} aria-live={shows(error) ? "polite" : undefined}>
          {message}
        </p>
      )}
    </div>
  );
}

const SIZES = ["sm", "md", "lg"];
/** Text or an element – not true, false, null or an empty string */
const shows = (v: ReactNode) => v != null && typeof v !== "boolean" && v !== "";

/** Under the field (or above it when there is more room there), as wide as the field, always inside the window */
function place(el: HTMLElement, field: HTMLElement) {
  const r = field.getBoundingClientRect();
  const gap = 4;
  const edge = 8;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(Math.max(r.width, 120), vw - 2 * edge);
  el.style.setProperty("--aui-tw-width", `${width}px`);
  const want = Math.min(el.scrollHeight, 264);
  const below = vh - r.bottom - gap - edge;
  const above = r.top - gap - edge;
  const up = below < Math.min(want, 160) && above > below;
  const room = Math.max(120, Math.min(264, up ? above : below));
  el.style.setProperty("--aui-tw-max-height", `${room}px`);
  const h = Math.min(want, room);
  el.style.setProperty("--aui-tw-left", `${Math.round(Math.min(Math.max(edge, r.left), vw - edge - width))}px`);
  el.style.setProperty("--aui-tw-top", `${Math.round(up ? r.top - gap - h : r.bottom + gap)}px`);
  el.toggleAttribute("data-up", up);
}

/* Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) – Clock 01, Arrow Down 01, Tick 02 */
function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8V12L14 14" />
    </svg>
  );
}
function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="ui-tpkc__tick" d="M5 14L8.5 17.5L19 6.5" pathLength={1} />
    </svg>
  );
}

// Only runtime values are set inline; Tailwind owns the declarations.
function tailwindStyle(style: import("react").CSSProperties | undefined): import("react").CSSProperties | undefined {
  if (!style) return style;
  const bindings: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(style)) {
    if (value == null) continue;
    switch (key) {
      case "height": bindings["--aui-tw-height"] = typeof value === "number" ? `${value}px` : value; break;
      case "transform": bindings["--aui-tw-transform"] = value; break;
      default: bindings[key] = value;
    }
  }
  return bindings as import("react").CSSProperties;
}
