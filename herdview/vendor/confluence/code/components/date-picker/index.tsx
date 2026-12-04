/* Adapted from Affect UI (components/date-picker-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import "./index.css";

/*
 * Date Picker – a single self-contained file, clean style.
 * One day: a field in the Text Field's look that opens a month in a small white card – under the field, or above it
 * when there is no room. Today is marked with a blue dot, the chosen day is a dark chip; days outside min / max or ones
 * you rule out stay visible but can't be picked. Arrow keys move day by day, PageUp / PageDown month by month (with
 * Shift a year), Home / End to the start or end of the week, Enter picks, Esc closes. Month names, weekdays and the
 * first day of the week follow the locale. Always six weeks high, so the card never jumps between months.
 * The card sits in the top layer, so a card's overflow never cuts it. The styles are injected below, so no extra
 * files are needed here; see index.css for the styles.
 */

export type DatePickerProps = {
  /** The chosen day – makes it controlled; null shows the placeholder */
  value?: Date | null;
  /** Starting day when uncontrolled */
  defaultValue?: Date | null;
  /** Called with the picked day (local midnight) */
  onChange?: (date: Date) => void;
  /** Days before this can't be picked */
  min?: Date;
  /** Days after this can't be picked */
  max?: Date;
  /** Rules out single days, e.g. weekends – they stay visible but can't be picked */
  isDateDisabled?: (date: Date) => boolean;
  /** BCP 47 locale for month names, weekdays and the shown value – defaults to the browser's */
  locale?: string;
  /** 0 = Sunday … 6 = Saturday – defaults to the locale's first day of the week */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Shown while nothing is chosen */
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
  /** Sends the day as YYYY-MM-DD with a form, through a hidden input */
  name?: string;
  required?: boolean;
  /** "Today" for the marker – defaults to the real today */
  today?: Date;
  /** Open the calendar right away (it doesn't take the focus) – nice for previews */
  defaultOpen?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  ref?: Ref<HTMLButtonElement>;
};

/* ---------- Days (local, no library) ---------- */

const valid = (d?: Date | null): d is Date => d instanceof Date && !Number.isNaN(d.getTime());
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
/** The same day n months on – Jan 31 + 1 month is Feb 28, not Mar 3 */
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), daysIn(d.getFullYear(), d.getMonth() + n)));
const same = (a?: Date | null, b?: Date | null) => !!a && !!b && a.getTime() === b.getTime();
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const clamp = (d: Date, min?: Date, max?: Date) => (min && d < min ? min : max && d > max ? max : d);
const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD in local time, what a form sends */
const iso = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Six weeks from the start of the week the month begins in – always 42 days, so the card never changes height */
function weeks(month: Date, weekStart: number) {
  const first = startOfMonth(month);
  const start = addDays(first, -((first.getDay() - weekStart + 7) % 7));
  return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
}

/** A locale the browser knows, or undefined (the browser's own) */
function safeLocale(locale?: string) {
  if (!locale) return undefined;
  try {
    return Intl.getCanonicalLocales(locale)[0];
  } catch {
    return undefined;
  }
}

/** Regions whose week starts on Sunday – only used where the browser can't tell (no Intl week info) */
const SUNDAY_FIRST = new Set(["US", "CA", "MX", "BR", "JP", "KR", "TW", "HK", "IL", "PH", "IN", "ZA", "SA", "PE", "CO", "VE", "GT", "PR"]);

/** 0 = Sunday … 6 = Saturday, from the locale's own week */
function localeWeekStart(locale?: string): number {
  try {
    type WeekLocale = Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const loc = new Intl.Locale(locale ?? new Intl.DateTimeFormat().resolvedOptions().locale) as WeekLocale;
    const info = loc.getWeekInfo?.() ?? loc.weekInfo;
    if (info && info.firstDay >= 1 && info.firstDay <= 7) return info.firstDay % 7;
    const region = loc.maximize().region;
    return region && SUNDAY_FIRST.has(region) ? 0 : 1;
  } catch {
    return 1;
  }
}

/* ---------- Picker ---------- */

export function DatePicker({
  value: valueProp,
  defaultValue = null,
  onChange,
  min,
  max,
  isDateDisabled,
  locale,
  weekStartsOn,
  placeholder = "Pick a date",
  label,
  hint,
  error,
  optional = false,
  size = "md",
  disabled = false,
  name,
  required,
  today: todayProp,
  defaultOpen = false,
  id,
  className,
  "aria-label": ariaLabel,
  ref,
}: DatePickerProps) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const panelId = `${autoId}-panel`;
  const labelId = `${autoId}-label`;
  const titleId = `${autoId}-title`;
  const messageId = `${autoId}-message`;

  const loc = safeLocale(locale);
  const fmt = useMemo(() => {
    // Always the Gregorian calendar the grid is built on – fa-IR or th-TH would otherwise name other months
    const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc, { ...o, calendar: "gregory" });
    return {
      value: f({ weekday: "short", month: "short", day: "numeric", year: "numeric" }),
      month: f({ month: "long", year: "numeric" }),
      long: f({ weekday: "long", month: "long", day: "numeric", year: "numeric" }),
      /** Only the number – "9", not "9日" – in the locale's digits */
      day: (d: Date) => f({ day: "numeric" }).formatToParts(d).find((p) => p.type === "day")?.value ?? String(d.getDate()),
      wdShort: f({ weekday: "short" }),
      wdNarrow: f({ weekday: "narrow" }),
      wdLong: f({ weekday: "long" }),
    };
  }, [loc]);
  const wso = weekStartsOn != null && weekStartsOn >= 0 && weekStartsOn <= 6 ? Math.floor(weekStartsOn) : localeWeekStart(loc);

  const todayTime = valid(todayProp) ? day(todayProp).getTime() : undefined;
  const today = useMemo(() => (todayTime != null ? new Date(todayTime) : day(new Date())), [todayTime]);
  const minDay = valid(min) ? day(min) : undefined;
  const maxDay = valid(max) && (!minDay || day(max) >= minDay) ? day(max) : undefined;
  const blocked = (d: Date) => (!!minDay && d < minDay) || (!!maxDay && d > maxDay) || !!isDateDisabled?.(d);

  const [own, setOwn] = useState<Date | null>(() => (valid(defaultValue) ? day(defaultValue) : null));
  const value = valueProp !== undefined ? (valid(valueProp) ? day(valueProp) : null) : own;

  const startDay = () => clamp(value ?? today, minDay, maxDay);
  const [open, setOpen] = useState(defaultOpen && !disabled);
  const [focus, setFocus] = useState<Date>(startDay);
  const [month, setMonth] = useState<Date>(() => startOfMonth(startDay()));
  const [dir, setDir] = useState<1 | -1>(1);

  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  // Only an opening or the keys move the focus onto a day – not a press on the month arrows, not a preview
  const moveFocus = useRef(false);

  const invalid = Boolean(error);
  const message = shows(error) ? error : shows(hint) ? hint : null;
  const scale = SIZES.includes(size) ? size : "md";

  const show = () => {
    if (disabled) return;
    const d = startDay();
    setFocus(d);
    setMonth(startOfMonth(d));
    moveFocus.current = true;
    setOpen(true);
  };
  const hide = (focusBack = true) => {
    setOpen(false);
    moveFocus.current = false;
    if (focusBack) trigger.current?.focus({ preventScroll: true });
  };
  const pick = (d: Date) => {
    if (blocked(d)) return;
    if (valueProp === undefined) setOwn(d);
    if (!same(d, value)) onChange?.(d);
    hide();
  };
  const goMonth = (next: Date) => {
    const m = startOfMonth(next);
    if (m.getTime() !== month.getTime()) {
      setDir(m > month ? 1 : -1);
      setMonth(m);
    }
  };
  // The month arrows: the focus stays on the arrow, the roving day follows into the new month
  const shift = (n: number) => {
    moveFocus.current = false;
    const m = new Date(month.getFullYear(), month.getMonth() + n, 1);
    setFocus(clamp(addMonths(focus, n), minDay, maxDay));
    setDir(n > 0 ? 1 : -1);
    setMonth(m);
  };
  const canPrev = !minDay || startOfMonth(minDay) < month;
  const canNext = !maxDay || startOfMonth(maxDay) > month;

  // Into the top layer, next to the field – under it, or above when there is more room there; it follows on scroll
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    if ("showPopover" in el && !el.matches(":popover-open")) el.showPopover();
    const update = () => {
      const t = trigger.current;
      if (t) place(el, t);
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

  // The focus follows the focused day – after an opening or a key, before paint
  useLayoutEffect(() => {
    if (!open || !moveFocus.current) return;
    panel.current?.querySelector<HTMLButtonElement>(`[data-day="${focus.getTime()}"]`)?.focus({ preventScroll: true });
  }, [open, focus, month]);

  // A press anywhere else closes it, without taking the focus back
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const target = e.target as Node;
      if (trigger.current?.contains(target) || panel.current?.contains(target)) return;
      hide(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const side = rtl ? -1 : 1;
    let next: Date | null = null;
    switch (e.key) {
      case "ArrowLeft": next = addDays(focus, -side); break;
      case "ArrowRight": next = addDays(focus, side); break;
      case "ArrowUp": next = addDays(focus, -7); break;
      case "ArrowDown": next = addDays(focus, 7); break;
      case "PageUp": next = addMonths(focus, e.shiftKey ? -12 : -1); break;
      case "PageDown": next = addMonths(focus, e.shiftKey ? 12 : 1); break;
      case "Home": next = addDays(focus, -((focus.getDay() - wso + 7) % 7)); break;
      case "End": next = addDays(focus, 6 - ((focus.getDay() - wso + 7) % 7)); break;
      case "Enter":
      case " ":
        e.preventDefault();
        pick(focus);
        return;
      default:
        return;
    }
    e.preventDefault();
    next = clamp(next, minDay, maxDay);
    moveFocus.current = true;
    setFocus(next);
    goMonth(next);
  };

  const rows = weeks(month, wso);
  const visible = rows.flat();
  // The day that Tab lands on: the focused one, or the first in the month when it scrolled out of view
  const tabDay = visible.some((d) => same(d, focus)) ? focus : (visible.find((d) => sameMonth(d, month) && !blocked(d)) ?? visible.find((d) => sameMonth(d, month))!);
  const heads = rows[0].map((d) => {
    const short = fmt.wdShort.format(d).replace(/\.$/, "");
    // Latin scripts: two letters (Mo, Tu); others their short name, or the narrow one when that is long
    const text = /^\p{Script=Latin}/u.test(short) ? short.slice(0, 2) : short.length > 3 ? fmt.wdNarrow.format(d) : short;
    return { key: d.getDay(), text, long: fmt.wdLong.format(d) };
  });

  return (
    <div
      className={["ui-dpkc", className].filter(Boolean).join(" ")}
      data-size={scale}
      data-open={open || undefined}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      {label != null && (
        <div className="ui-dpkc__head">
          <label className="ui-dpkc__label" id={labelId} htmlFor={triggerId}>
            {label}
          </label>
          {optional && <span className="ui-dpkc__optional">Optional</span>}
        </div>
      )}
      <button
        ref={(el) => {
          trigger.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        id={triggerId}
        type="button"
        className="ui-dpkc__trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={ariaLabel ? `${ariaLabel}, ${value ? fmt.long.format(value) : placeholder}` : undefined}
        aria-labelledby={ariaLabel ? undefined : label != null ? `${labelId} ${triggerId}` : undefined}
        aria-describedby={message ? messageId : undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            show();
          } else if (open && e.key === "Escape") {
            e.preventDefault();
            hide();
          }
        }}
      >
        <span className="ui-dpkc__icon" aria-hidden="true">
          <CalendarIcon />
        </span>
        <span className="ui-dpkc__value" data-empty={value ? undefined : ""} key={value ? value.getTime() : "empty"}>
          {value ? fmt.value.format(value) : placeholder}
        </span>
        <span className="ui-dpkc__chevron" aria-hidden="true">
          <ChevronIcon />
        </span>
      </button>
      {name && <input type="hidden" name={name} value={value ? iso(value) : ""} />}

      {open && (
        <div
          ref={panel}
          id={panelId}
          className="ui-dpkc__panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          popover="manual"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              hide();
            }
          }}
          onBlur={(e) => {
            // Tabbing out of the card closes it (not into the field)
            const to = e.relatedTarget as Node | null;
            if (to && !panel.current?.contains(to) && !trigger.current?.contains(to)) hide(false);
          }}
        >
          <div className="ui-dpkc__nav">
            <button type="button" className="ui-dpkc__arrow" aria-label="Previous month" disabled={!canPrev} onClick={() => shift(-1)}>
              <ArrowIcon d="M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18" />
            </button>
            <div className="ui-dpkc__title" id={titleId} aria-live="polite">
              <span key={month.getTime()} data-dir={dir}>
                {fmt.month.format(month)}
              </span>
            </div>
            <button type="button" className="ui-dpkc__arrow" aria-label="Next month" disabled={!canNext} onClick={() => shift(1)}>
              <ArrowIcon d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18" />
            </button>
          </div>

          <div role="grid" aria-labelledby={titleId} className="ui-dpkc__grid" onKeyDown={onGridKey} onPointerDown={() => (moveFocus.current = false)}>
            <div role="row" className="ui-dpkc__weekdays">
              {heads.map((h) => (
                <span key={h.key} role="columnheader" aria-label={h.long} className="ui-dpkc__weekday">
                  <abbr title={h.long}>{h.text}</abbr>
                </span>
              ))}
            </div>
            <div className="ui-dpkc__weeks" key={month.getTime()} data-dir={dir}>
              {rows.map((week, wi) => (
                <div role="row" key={wi} className="ui-dpkc__week">
                  {week.map((d) => {
                    const chosen = same(d, value);
                    const off = blocked(d);
                    return (
                      <span key={d.getTime()} role="gridcell" aria-selected={chosen} className="ui-dpkc__cell">
                        <button
                          type="button"
                          className="ui-dpkc__day"
                          data-day={d.getTime()}
                          data-outside={!sameMonth(d, month) || undefined}
                          data-chosen={chosen || undefined}
                          tabIndex={same(d, tabDay) ? 0 : -1}
                          aria-label={fmt.long.format(d)}
                          aria-current={same(d, today) ? "date" : undefined}
                          aria-disabled={off || undefined}
                          onClick={() => pick(d)}
                          onFocus={() => same(d, focus) || setFocus(d)}
                        >
                          {fmt.day(d)}
                        </button>
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {message && (
        <p className="ui-dpkc__message" id={messageId} key={shows(error) ? "error" : "hint"} aria-live={shows(error) ? "polite" : undefined}>
          {message}
        </p>
      )}
    </div>
  );
}

const SIZES = ["sm", "md", "lg"];
/** Text or an element – not true, false, null or an empty string */
const shows = (v: ReactNode) => v != null && typeof v !== "boolean" && v !== "";

/** Under the field (or above it when there is more room there), at its start edge, always inside the window */
function place(el: HTMLElement, trigger: HTMLElement) {
  const r = trigger.getBoundingClientRect();
  const gap = 6;
  const edge = 8;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const below = vh - r.bottom - gap - edge;
  const above = r.top - gap - edge;
  const up = below < h && above > below;
  const rtl = getComputedStyle(trigger).direction === "rtl";
  const left = Math.min(Math.max(edge, rtl ? r.right - w : r.left), Math.max(edge, vw - edge - w));
  const top = up ? Math.max(edge, r.top - gap - h) : r.bottom + gap;
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.toggleAttribute("data-up", up);
}

/* Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) – Calendar 03, Arrow Left / Right / Down 01 */
function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 2V6M8 2V6" />
      <path d="M13 4H11C7.23 4 5.34 4 4.17 5.17C3 6.34 3 8.23 3 12V14C3 17.77 3 19.66 4.17 20.83C5.34 22 7.23 22 11 22H13C16.77 22 18.66 22 19.83 20.83C21 19.66 21 17.77 21 14V12C21 8.23 21 6.34 19.83 5.17C18.66 4 16.77 4 13 4Z" />
      <path d="M3 10H21" />
      <path d="M12 14H12.01M12 18H12.01M7.5 14H7.51M7.5 18H7.51M16.5 14H16.51" strokeWidth="2" />
    </svg>
  );
}
function ArrowIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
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
