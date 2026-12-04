/* Adapted from Affect UI (components/pagination-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithRef, type CSSProperties } from "react";

/*
 * Pagination – a single self-contained file, clean style.
 * Moves through pages of rows: the range you see ("1–20 of 1,284"), previous and next, page numbers with … between
 * them and, when you give it sizes, a rows-per-page choice. The numbers keep a fixed count of slots and one width,
 * so nothing jumps from page to page, 1 page or 10,000. When the row gets too narrow for the numbers, only the range
 * and the arrows stay. The styles are injected below, so no extra files are needed.
 */

export type PaginationProps = Omit<ComponentPropsWithRef<"nav">, "children" | "onChange"> & {
  /** The page shown, from 1 */
  page: number;
  onPageChange: (page: number) => void;
  /** All rows – shows the range ("1–20 of 1,284") and works out the pages */
  total?: number;
  /** Rows on a page */
  pageSize?: number;
  /** The number of pages, when you don't know the total rows */
  pageCount?: number;
  /** Shows a rows-per-page choice with these sizes, e.g. [10, 20, 50] */
  pageSizes?: number[];
  /** A new size; the page that holds the first row you saw is passed to onPageChange as well */
  onPageSizeChange?: (pageSize: number) => void;
  /** Page numbers on each side of the current one */
  siblings?: number;
  /** Only the range and the arrows – no page numbers, e.g. under a small table */
  compact?: boolean;
  /** While rows load: shown, but nothing can be pressed */
  disabled?: boolean;
};

const fmt = new Intl.NumberFormat("en-US");

export function Pagination({
  page: pageProp,
  onPageChange,
  total,
  pageSize = 20,
  pageCount,
  pageSizes,
  onPageSizeChange,
  siblings = 1,
  compact = false,
  disabled = false,
  className,
  "aria-label": ariaLabel = "Pagination",
  ref,
  ...rest
}: PaginationProps) {
  const uid = useId();
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const rows = total != null && Number.isFinite(total) ? Math.max(0, Math.floor(total)) : null;
  const count = Math.max(1, rows != null ? Math.ceil(rows / size) : Math.floor(pageCount ?? 1) || 1);
  const page = Math.min(count, Math.max(1, Math.floor(pageProp) || 1));
  const sib = Math.max(0, Math.floor(siblings) || 0);

  // Too narrow for the numbers: only the range and the arrows (checked before paint, again when it gets wider)
  const nav = useRef<HTMLElement | null>(null);
  const [tight, setTight] = useState(false);
  const tightAt = useRef(0);
  // More pages (wider numbers) or other slots: measure again
  const sig = `${count}|${sib}|${compact}`;
  const [seen, setSeen] = useState(sig);
  if (seen !== sig) {
    setSeen(sig);
    setTight(false);
  }
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el || tight || compact) return;
    if (el.scrollWidth > el.clientWidth + 1) {
      tightAt.current = el.clientWidth;
      setTight(true);
    }
  });
  useEffect(() => {
    const el = nav.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth > tightAt.current + 1) setTight(false);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // After a number is pressed, the focus follows the page to its new slot
  const follow = useRef(false);
  useLayoutEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    nav.current?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.focus({ preventScroll: true });
  }, [page]);

  const go = (to: number, fromNumber = false) => {
    if (disabled) return;
    const next = Math.min(count, Math.max(1, to));
    if (next === page) return;
    follow.current = fromNumber && !!nav.current?.contains(document.activeElement);
    onPageChange(next);
  };

  const first = rows === 0 ? 0 : (page - 1) * size + 1;
  const last = rows == null ? 0 : Math.min(page * size, rows);
  const numbers = !compact && !tight;
  const sizes = pageSizes?.length ? [...new Set([...pageSizes, size])].filter((s) => s > 0).sort((a, b) => a - b) : null;

  return (
    <nav
      {...rest}
      ref={(el) => {
        nav.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
      aria-label={ariaLabel}
      className={["ui-pgnc", className].filter(Boolean).join(" ")}
      data-disabled={disabled || undefined}
      style={{ ...rest.style, "--ui-pgnc-digits": fmt.format(count).length } as CSSProperties}
    >

      <div className="ui-pgnc__info">
        {sizes && (
          <label className="ui-pgnc__size">
            <span className="ui-pgnc__size-label">Rows per page</span>
            <span className="ui-pgnc__select">
              <select
                id={`${uid}-size`}
                value={size}
                disabled={disabled}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  onPageSizeChange?.(next);
                  // Keep the first row you saw on screen
                  const keep = Math.floor(((page - 1) * size) / next) + 1;
                  if (keep !== page) onPageChange(keep);
                }}
              >
                {sizes.map((s) => (
                  <option key={s} value={s}>
                    {fmt.format(s)}
                  </option>
                ))}
              </select>
              <ChevronDownIcon />
            </span>
          </label>
        )}
        <span className="ui-pgnc__range" aria-live="polite" aria-atomic="true">
          {rows != null ? (
            rows === 0 ? (
              "0 of 0"
            ) : (
              <>
                {fmt.format(first)}–{fmt.format(last)} <span className="ui-pgnc__of">of</span> {fmt.format(rows)}
              </>
            )
          ) : (
            <>
              Page {fmt.format(page)} <span className="ui-pgnc__of">of</span> {fmt.format(count)}
            </>
          )}
        </span>
      </div>

      <ul className="ui-pgnc__pages">
        <li>
          <button
            type="button"
            className="ui-pgnc__step"
            aria-label="Previous page"
            aria-disabled={disabled || page <= 1 || undefined}
            onClick={() => go(page - 1)}
          >
            <ChevronIcon dir="left" />
          </button>
        </li>
        {numbers &&
          slots(page, count, sib).map((p, i) =>
            p === 0 ? (
              <li key={i} className="ui-pgnc__gap" aria-hidden="true">
                …
              </li>
            ) : (
              <li key={i}>
                <button
                  type="button"
                  className="ui-pgnc__num"
                  data-page={p}
                  aria-label={`Page ${fmt.format(p)}`}
                  aria-current={p === page ? "page" : undefined}
                  aria-disabled={disabled || undefined}
                  onClick={() => go(p, true)}
                >
                  {fmt.format(p)}
                </button>
              </li>
            ),
          )}
        <li>
          <button
            type="button"
            className="ui-pgnc__step"
            aria-label="Next page"
            aria-disabled={disabled || page >= count || undefined}
            onClick={() => go(page + 1)}
          >
            <ChevronIcon dir="right" />
          </button>
        </li>
      </ul>
    </nav>
  );
}

/**
 * The page numbers – always the same number of slots once there are more pages than fit (first, last, the current
 * with its siblings and a … on either side), so the row never changes width. 0 stands for …
 */
function slots(page: number, count: number, sib: number): number[] {
  const n = 2 * sib + 5;
  const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count <= n) return run(1, count);
  if (page - sib <= 3) return [...run(1, n - 2), 0, count];
  if (page + sib >= count - 2) return [1, 0, ...run(count - (n - 3), count)];
  return [1, 0, ...run(page - sib, page + sib), 0, count];
}

/* Icons: Hugeicons Free (MIT, © Hugeicons, hugeicons.com) */
function ChevronIcon({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
      <path d={dir === "left" ? "M15 6s-6 4.42-6 6 6 6 6 6" : "M9 6s6 4.42 6 6-6 6-6 6"} />
    </svg>
  );
}
function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
      <path d="M18 9s-4.42 6-6 6-6-6-6-6" />
    </svg>
  );
}
