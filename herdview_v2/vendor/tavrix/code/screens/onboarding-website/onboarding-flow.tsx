/* Adapted from upstream (screens/onboarding-website), MIT. See /catalog/AFFECTUI-LICENSE.txt.
 * The onboarding flow upstream shares between the Onboarding Website, Brand, Tone and Ready screens
 * (one chunk, `ui-obw-*` classes, no AppShell): the page layout, the steps indicator, the chip field,
 * the live agent preview and the Website step. */
"use client";

import "./onboarding-flow.css";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { HugeiconsIcon, type HugeIcon } from "../app-shell/hugeicons";
import {
  Add01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Cancel01Icon,
  HelpCircleIcon,
  Logout03Icon,
  Message01Icon,
  SidebarLeftIcon,
} from "./icons";

export { ArrowRight02Icon };

/* ------------------------------------------------------------------ helpers */

/** "https://www.Northwind.com/docs?x" → "northwind.com" */
export const normalizeDomain = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");

/** True for a bare domain such as "northwind.com" or "help.north-wind.co.uk" */
export const isDomain = (value: string) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(value);

/** "north-wind.com" → "North Wind"; "" for no domain */
export const brandFromDomain = (domain?: string) =>
  (domain?.split(".")[0] ?? "")
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A Hugeicons icon as the flow draws it (16px, stroke 1.6, aria-hidden) */
export function ObwIcon({ icon, size = 16, stroke = 1.6 }: { icon: HugeIcon; size?: number; stroke?: number }) {
  return <HugeiconsIcon icon={icon} size={size} strokeWidth={stroke} aria-hidden={true} />;
}

/** The dark square with a name's first letter (workspace / domain mark) */
export function Monogram({ name, size = 14 }: { name: string; size?: number }) {
  return (
    <span className="ui-obw-mono" style={{ width: size, height: size, fontSize: size * 0.62 }} aria-hidden={true}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** The default product monogram */
export function LumenLogo({ size = 20 }: { size?: number }) {
  return <Monogram name="Lumen" size={size} />;
}

/* ------------------------------------------------------------------ layout */

export type OnboardingLayoutProps = {
  /** The step's content (steps indicator, title, form…), centred in the left half */
  children?: ReactNode;
  /** The decorative product preview on the right (usually <AgentPreview />) */
  preview?: ReactNode;
  /** Shown as "Logged in as <email>" */
  email?: string;
  /** Product name: the logo's label and the footer's "© 2026 <product>" */
  product?: string;
  /** Shows a "Back" button in the header when given */
  onBack?: () => void;
  onLogout?: () => void;
  /** Replaces the default logo */
  logo?: ReactNode;
  /** Focuses the step's `[data-autofocus]` element or first enabled input on mount */
  autoFocus?: boolean;
  /** Preview window look: "inset" (default) or "flat"; follows a `[data-shell="flat"]` ancestor when unset */
  layout?: "inset" | "flat";
  className?: string;
};

/** The onboarding page: header (logo, Back, account, Log out), the step, the preview and the footer */
export function OnboardingLayout({
  children,
  preview,
  email,
  product,
  onBack,
  onLogout,
  logo,
  autoFocus,
  layout,
  className,
}: OnboardingLayoutProps) {
  const stepRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoFocus)
      stepRef.current
        ?.querySelector<HTMLElement>("[data-autofocus], input:not([disabled])")
        ?.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <div className={`ui-obw${className ? ` ${className}` : ""}`} data-layout={layout}>
      <header className="ui-obw-top">
        <span className="ui-obw-logo" aria-label={product} role="img">
          {logo ?? (product ? <Monogram name={product} size={20} /> : <LumenLogo />)}
        </span>
        {onBack && (
          <button type="button" className="ui-obw-chip-btn" onClick={onBack}>
            <ObwIcon icon={ArrowLeft02Icon} size={14} />
            Back
          </button>
        )}
        <span className="ui-obw-account">
          Logged in as <b>{email}</b>
        </span>
        <button type="button" className="ui-obw-chip-btn" onClick={onLogout}>
          <ObwIcon icon={Logout03Icon} size={14} />
          Log out
        </button>
      </header>
      <div className="ui-obw-preview" aria-hidden={true}>
        {preview}
      </div>
      <main className="ui-obw-main">
        <div ref={stepRef} className="ui-obw-step">
          {children}
        </div>
      </main>
      <footer className="ui-obw-foot">
        <span>© 2026 {product}</span>
        <a href="#terms">Terms</a>
        <a href="#privacy">Privacy</a>
      </footer>
    </div>
  );
}

/** "Step n of m" bars */
export function OnboardingSteps({ step, steps }: { step: number; steps: number }) {
  return (
    <div className="ui-obw-steps" role="img" aria-label={`Step ${step} of ${steps}`}>
      {Array.from({ length: steps }, (_, i) => (
        <i key={i} data-on={i < step || undefined} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ chip field */

export type ChipFieldProps = {
  /** The added values, shown as chips below the box (each must be unique – it is the key) */
  chips: string[];
  onRemove: (chip: string) => void;
  /** Name for the first chip's monogram (e.g. the brand); later chips use their own text */
  brand?: string;
  /** Rendered under the chips (e.g. a `ui-obw-hint` paragraph) */
  hint?: ReactNode;
  /** Show a monogram in each chip */
  mark?: boolean;
  /** aria-label of the chip list */
  label?: string;
  /** The box's content: input and buttons */
  children?: ReactNode;
};

/** The glowing input box with an animated chip list (chips slide to their new place – FLIP) */
export function ChipField({ chips, onRemove, brand, hint, mark = true, label = "Added domains", children }: ChipFieldProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const lefts = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const reduce = reducedMotion();
    const next = new Map<string, number>();
    for (const el of Array.from(list.children) as HTMLElement[]) {
      const key = el.dataset.chip ?? "";
      const left = el.getBoundingClientRect().left;
      next.set(key, left);
      const before = lefts.current.get(key);
      if (before === undefined || reduce || before === left) continue;
      el.animate([{ transform: `translateX(${before - left}px)` }, { transform: "translateX(0)" }], {
        duration: 420,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      });
    }
    lefts.current = next;
  }, [chips]);
  return (
    <div className="ui-obw-field">
      <div className="ui-obw-boxwrap">
        <span className="ui-obw-glow" aria-hidden={true} />
        <div className="ui-obw-box">{children}</div>
      </div>
      <ul ref={listRef} className="ui-obw-chips" aria-label={label}>
        {chips.map((chip, i) => (
          <li key={chip} data-chip={chip} className="ui-obw-chip">
            {mark && <Monogram name={(i === 0 && brand) || chip} />}
            <span className="ui-obw-chip__text" title={chip}>
              {chip}
            </span>
            <button type="button" className="ui-obw-chip__x" aria-label={`Remove ${chip}`} onClick={() => onRemove(chip)}>
              <ObwIcon icon={Cancel01Icon} size={12} stroke={2} />
            </button>
          </li>
        ))}
      </ul>
      {hint}
    </div>
  );
}

/* ------------------------------------------------------------------ agent mark */

const PIXEL_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** A symmetric 3×3 pixel pattern (≥ 5 pixels on) derived from an id */
const markPattern = (id: string): number[] => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (h >> i % 26) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const side = (bits >> (row * 2)) & 1;
      return [side, (bits >> (row * 2 + 1)) & 1, side];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

export type AgentMarkProps = {
  /** Seeds the pixel pattern */
  id?: string;
  /** Pixel colour (sets `--obw-mark`) */
  color?: string;
  /** Pixels pulse ("thinking") */
  busy?: boolean;
  /** All nine pixels on, in the ink colour (the user's mark) */
  full?: boolean;
};

/** The assistant's 3×3 pixel avatar */
export function AgentMark({ id = "agent", color, busy, full }: AgentMarkProps) {
  const cells = full ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : markPattern(id);
  return (
    <span
      className="ui-obw-agent-mark"
      data-busy={busy || undefined}
      data-full={full || undefined}
      style={color ? ({ "--obw-mark": color } as CSSProperties) : undefined}
      aria-hidden={true}
    >
      {cells.map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${PIXEL_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ agent preview */

export type AgentTone = "friendly" | "neutral" | "formal";
export type AgentLength = "short" | "balanced" | "detailed";
/** The preview section scrolled into view: KPIs (top), the assistant card, the knowledge table or the test chat */
export type PreviewFocus = "top" | "agent" | "table" | "chat";

const NAV_GROUPS = [[56, 48], [40, 56], [60, 52], [36, 44], [64, 50, 40], [52, 44], [60, 36, 48]];
const BARS = [
  0.32, 0.4, 0.36, 0.48, 0.44, 0.56, 0.5, 0.42, 0.6, 0.66, 0.58, 0.7, 0.64, 0.52, 0.6, 0.72, 0.78, 0.7, 0.62, 0.74,
  0.82, 0.76, 0.68, 0.8, 0.86, 0.78, 0.9, 0.84,
];
export const greeting = (name: string, tone: AgentTone) =>
  ({
    friendly: `Hey! I'm ${name} – what can I help you with today?`,
    neutral: `Hi, I'm ${name} – ask me anything about our products, plans or your account.`,
    formal: `Good day. I am ${name}. How may I assist you?`,
  })[tone];
export const sampleReplies: Record<AgentTone, Record<AgentLength, string>> = {
  friendly: {
    short: "Sure thing – any time!",
    balanced: "Sure thing! You can switch any time – we'll prorate the difference for you.",
    detailed:
      "Sure thing! You can switch any time under Settings → Plan. We'll prorate the difference, so you only pay for the days you spent on each plan.",
  },
  neutral: {
    short: "Yes, at any time.",
    balanced: "Yes. You can change your plan at any time; the difference is prorated.",
    detailed:
      "Yes. You can change your plan at any time under Settings → Plan. The difference is prorated, so you pay only for the days on each plan.",
  },
  formal: {
    short: "Certainly, at any time.",
    balanced: "Certainly. Your plan may be changed at any time, and the difference will be prorated accordingly.",
    detailed:
      "Certainly. Your plan may be changed at any time under Settings → Plan. The difference will be prorated, so that you are charged only for the days on each plan.",
  },
};
const TAB_LABELS = ["Overview", "Conversations", "Knowledge", "Settings"];

/** Last scroll offset of any preview, so the next step's preview starts where the previous one stopped */
let lastOffset: number | null = null;

export type AgentPreviewProps = {
  /** Workspace / company name; skeletons until set */
  brand?: string;
  /** Other names the assistant answers to (first three shown, then "+n") */
  aliases?: string[];
  /** Knowledge sources shown as "Learning" rows */
  domains?: string[];
  /** A domain being typed, shown as a faint "Queued" row */
  pending?: string;
  tone?: AgentTone;
  length?: AgentLength;
  /** Defaults to "<brand> Assistant" */
  agentName?: string;
  /** Shown as "Not sure? It hands over to <handoverTo>" */
  handoverTo?: string;
  /** The finished state: tab labels, KPI values, "Live" tag, no sheen */
  live?: boolean;
  /** Section scrolled into view (animated between steps) */
  focus?: PreviewFocus;
};

/** The product window that fills in as the user answers the onboarding steps */
export function AgentPreview({
  brand,
  aliases = [],
  domains = [],
  pending,
  tone = "neutral",
  length = "balanced",
  agentName,
  handoverTo,
  live,
  focus = "top",
}: AgentPreviewProps) {
  const winRef = useRef<HTMLDivElement>(null);
  // The reply "thinks" for 900 ms after mounting and whenever tone or length change
  const replyKey = `${tone}/${length}`;
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const busy = settledKey !== replyKey;
  useEffect(() => {
    const stop = window.setTimeout(() => setSettledKey(replyKey), 900);
    return () => window.clearTimeout(stop);
  }, [replyKey]);
  const offsetRef = useRef<number | null>(null);
  const name = agentName?.trim() || `${brand} Assistant`;
  const rows = [
    ...domains.map((d) => ({ d, faint: false })),
    ...(pending && !domains.includes(pending) ? [{ d: pending, faint: true }] : []),
  ];

  useLayoutEffect(() => {
    const win = winRef.current;
    const frame = win?.parentElement;
    if (!win || !frame) return;
    const target = win.querySelector<HTMLElement>(`[data-focus="${focus}"]`);
    let top = 0;
    for (let el: HTMLElement | null = target; el && el !== win; el = el.offsetParent as HTMLElement | null) top += el.offsetTop;
    const max = Math.max(0, win.offsetHeight - (frame.clientHeight - 24));
    const to = focus === "top" || !target ? 0 : Math.max(0, Math.min(top - 96, max));
    const reduce = reducedMotion();
    const from = offsetRef.current ?? lastOffset ?? 0;
    const settle = () => {
      offsetRef.current = to;
      lastOffset = to;
    };
    win.style.transition = "none";
    win.style.transform = `translateY(${-(reduce ? to : from)}px)`;
    if (reduce || from === to) return settle();
    const timer = window.setTimeout(
      () => {
        win.style.transition = "";
        win.style.transform = `translateY(${-to}px)`;
        settle();
      },
      from === 0 && to > 0 ? 700 : 120,
    );
    return () => window.clearTimeout(timer);
  }, [focus]);

  const head = (title: string, shown: unknown) => (
    <div className="ui-obw-head">
      {shown ? (
        <span className="ui-obw-text ui-obw-head__title">{title}</span>
      ) : (
        <span className="ui-obw-sk" style={{ width: 68, height: 12 }} />
      )}
      <span className="ui-obw-sk" style={{ width: 248 }} />
    </div>
  );
  const dotCell = (
    <span className="ui-obw-td ui-obw-td--dot">
      <span className="ui-obw-sk" style={{ width: 12, height: 8 }} />
    </span>
  );
  const kpis = live
    ? [
        ["Knowledge", `${domains.length} ${domains.length === 1 ? "source" : "sources"}`],
        ["Conversations", "0"],
        ["Status", "Live"],
      ]
    : null;

  return (
    <div ref={winRef} className="ui-obw-win" data-live={live || undefined}>
      <aside className="ui-obw-side">
        <div key={brand || "empty"} className="ui-obw-ws" data-on={brand ? "" : undefined}>
          {brand ? (
            <Monogram name={brand} size={16} />
          ) : (
            <span className="ui-obw-sk ui-obw-sk--sq" style={{ width: 16, height: 16, borderRadius: 4 }} />
          )}
          {brand ? <span className="ui-obw-ws__name">{brand}</span> : <span className="ui-obw-sk" style={{ width: 64 }} />}
          <span className="ui-obw-ws__dot" />
        </div>
        {NAV_GROUPS.map((group, g) => (
          <div key={g} className="ui-obw-nav">
            <span className="ui-obw-sk" style={{ width: 30, height: 6 }} />
            {group.map((w, r) => (
              <span key={r} className="ui-obw-nav__row">
                <span className="ui-obw-sk ui-obw-sk--sq" />
                <span className="ui-obw-sk" style={{ width: w + 20 }} />
              </span>
            ))}
          </div>
        ))}
      </aside>
      <section className="ui-obw-body">
        <div className="ui-obw-bar">
          <ObwIcon icon={SidebarLeftIcon} size={14} />
          {brand ? (
            <span className="ui-obw-text ui-obw-bar__title">Overview</span>
          ) : (
            <span className="ui-obw-sk" style={{ width: 88 }} />
          )}
          <span className="ui-obw-bar__tools">
            <span className="ui-obw-tool">
              <ObwIcon icon={Message01Icon} size={14} />
            </span>
            <span className="ui-obw-tool">
              <ObwIcon icon={HelpCircleIcon} size={14} />
            </span>
          </span>
        </div>
        <div className="ui-obw-tabs">
          {[96, 72, 112, 88].map((w, i) => (
            <span key={i} className="ui-obw-tab" data-on={live && i === 0 ? "" : undefined}>
              <span className="ui-obw-sk ui-obw-sk--sq" />
              {live ? (
                <span className="ui-obw-text ui-obw-tab__label">{TAB_LABELS[i]}</span>
              ) : (
                <span className="ui-obw-sk" style={{ width: w }} />
              )}
            </span>
          ))}
        </div>
        <div className="ui-obw-content">
          <div className="ui-obw-kpis" data-focus="top">
            {[64, 52, 72].map((w, i) => {
              const kpi = kpis?.[i];
              return (
                <div key={i} className="ui-obw-card ui-obw-kpi">
                  {kpi ? (
                    <span className="ui-obw-kpi__label" style={{ animationDelay: `${i * 90}ms` }}>
                      {kpi[0]}
                    </span>
                  ) : (
                    <span className="ui-obw-sk" style={{ width: w }} />
                  )}
                  {kpi ? (
                    <span className="ui-obw-kpi__value" style={{ animationDelay: `${120 + i * 90}ms` }}>
                      {i === 2 && <i className="ui-obw-live-dot" />}
                      {kpi[1]}
                    </span>
                  ) : (
                    <span className="ui-obw-sk" style={{ width: 44, height: 16, borderRadius: 5 }} />
                  )}
                </div>
              );
            })}
          </div>

          <div className="ui-obw-section" data-focus="agent">
            {head("Your assistant", brand)}
            <div className="ui-obw-card ui-obw-agent">
              <div className="ui-obw-agent__who">
                <AgentMark id={brand || "assistant"} />
                {brand ? <span className="ui-obw-text">{name}</span> : <span className="ui-obw-sk" style={{ width: 120 }} />}
                {live ? (
                  <span key="live" className="ui-obw-tag ui-obw-tag--green">
                    <i className="ui-obw-tag__dot" />
                    Live
                  </span>
                ) : (
                  <span key="draft" className="ui-obw-tag">
                    Draft
                  </span>
                )}
              </div>
              <div className="ui-obw-bubble">
                {brand ? (
                  <span key={tone} className="ui-obw-say">
                    {greeting(agentName?.trim() ? agentName.trim() : `the ${brand} assistant`, tone)}
                  </span>
                ) : (
                  <>
                    <span className="ui-obw-sk" style={{ width: "80%" }} />
                    <span className="ui-obw-sk" style={{ width: "52%" }} />
                  </>
                )}
              </div>
              <div className="ui-obw-agent__aka">
                {aliases.length ? (
                  <>
                    <span className="ui-obw-agent__label">Also answers to</span>
                    {aliases.slice(0, 3).map((alias) => (
                      <span key={alias} className="ui-obw-tag ui-obw-tag--blue" title={alias}>
                        {alias}
                      </span>
                    ))}
                    {aliases.length > 3 && <span className="ui-obw-tag">+{aliases.length - 3}</span>}
                  </>
                ) : (
                  <>
                    <span className="ui-obw-sk" style={{ width: 88 }} />
                    <span className="ui-obw-sk" style={{ width: 56, height: 16, borderRadius: 5 }} />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="ui-obw-section">
            {head("Conversations", brand)}
            <div className="ui-obw-card ui-obw-chart">
              <span className="ui-obw-chart__label">
                <span className="ui-obw-sk ui-obw-sk--sq" />
                <span className="ui-obw-sk" style={{ width: 88 }} />
              </span>
              <div className="ui-obw-chart__plot">
                <span className="ui-obw-chart__axis">
                  {Array.from({ length: 5 }, (_, i) => (
                    <span key={i} className="ui-obw-sk" style={{ width: 26 }} />
                  ))}
                </span>
                <div className="ui-obw-bars">
                  {BARS.map((h, i) => (
                    <i key={i} style={{ height: `${h * 100}%`, animationDelay: `${300 + i * 24}ms` }} />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="ui-obw-section" data-focus="table">
            {head("Knowledge", rows.length)}
            <div className="ui-obw-card ui-obw-table">
              <div className="ui-obw-tr" data-head={true}>
                {dotCell}
                {[56, 40, 72].map((w) => (
                  <span key={w} className="ui-obw-td">
                    <span className="ui-obw-sk" style={{ width: w }} />
                  </span>
                ))}
              </div>
              {Array.from({ length: Math.max(6, rows.length) }, (_, i) => {
                const row = rows[i];
                return (
                  <div
                    key={row ? (row.faint ? "pending" : row.d) : `sk${i}`}
                    className="ui-obw-tr"
                    data-filled={row ? "" : undefined}
                    data-faint={row?.faint || undefined}
                  >
                    {dotCell}
                    <span className="ui-obw-td">
                      {row ? (
                        <>
                          <Monogram name={i === 0 && brand ? brand : row.d} />
                          <span className="ui-obw-text">{row.d}</span>
                        </>
                      ) : (
                        <>
                          <span className="ui-obw-sk ui-obw-sk--sq" />
                          <span className="ui-obw-sk" style={{ width: 104 }} />
                        </>
                      )}
                    </span>
                    <span className="ui-obw-td">
                      {row ? (
                        row.faint ? (
                          <span className="ui-obw-tag">Queued</span>
                        ) : (
                          <span className="ui-obw-tag ui-obw-tag--blue">
                            <i className="ui-obw-tag__dot" />
                            Learning
                          </span>
                        )
                      ) : (
                        <>
                          <span className="ui-obw-sk ui-obw-sk--sq" />
                          <span className="ui-obw-sk" style={{ width: 52 }} />
                        </>
                      )}
                    </span>
                    <span className="ui-obw-td">
                      <span className="ui-obw-sk ui-obw-sk--sq" />
                      <span className="ui-obw-sk" style={{ width: 104 }} />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ui-obw-section" data-focus="chat">
            {head("Test chat", brand)}
            <div className="ui-obw-card ui-obw-chat">
              <div className="ui-obw-chat__msg">
                <AgentMark full />
                <span className="ui-obw-bubble ui-obw-bubble--q">Can I change my plan mid-month?</span>
              </div>
              <div className="ui-obw-chat__msg">
                <AgentMark id={brand || "assistant"} busy={busy} />
                <span className="ui-obw-chat__reply">
                  <span className="ui-obw-chat__name">{name}</span>
                  <span className="ui-obw-bubble">
                    <span key={tone + length} className="ui-obw-say">
                      {sampleReplies[tone][length]}
                    </span>
                  </span>
                </span>
              </div>
              <div className="ui-obw-chat__hand">
                {handoverTo ? (
                  <span key={handoverTo} className="ui-obw-say">
                    Not sure? It hands over to <span className="ui-obw-tag ui-obw-tag--blue">{handoverTo}</span>
                  </span>
                ) : (
                  <span key="none" className="ui-obw-say">
                    It answers everything itself
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="ui-obw-pair">
            {[0, 1].map((i) => (
              <div key={i} className="ui-obw-card ui-obw-kpi" style={{ height: 180 }}>
                <span className="ui-obw-sk" style={{ width: 88 }} />
                <span className="ui-obw-sk" style={{ width: 160 }} />
              </div>
            ))}
          </div>

          <div className="ui-obw-section">
            <div className="ui-obw-head">
              <span className="ui-obw-sk" style={{ width: 68, height: 12 }} />
              <span className="ui-obw-sk" style={{ width: 200 }} />
            </div>
            <div className="ui-obw-card ui-obw-table">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="ui-obw-tr">
                  {dotCell}
                  <span className="ui-obw-td">
                    <span className="ui-obw-sk ui-obw-sk--sq" />
                    <span className="ui-obw-sk" style={{ width: 120 }} />
                  </span>
                  <span className="ui-obw-td">
                    <span className="ui-obw-sk" style={{ width: 48 }} />
                  </span>
                  <span className="ui-obw-td">
                    <span className="ui-obw-sk" style={{ width: 88 }} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ Website step */

export type OnboardingWebsiteProps = Omit<OnboardingLayoutProps, "children" | "preview"> & {
  /** Domains already added (normalised; invalid ones are dropped) */
  defaultDomains?: string[];
  /** Types this domain into the empty field after ~0.9 s, then adds it (stops once the user types) */
  autoType?: string;
  /** Called with the domains on submit (a valid typed domain is included) */
  onContinue?: (domains: string[]) => void;
  /** Steps indicator: current step and count */
  step?: number;
  steps?: number;
};

/** Step 1 of the onboarding: the company's website and docs domains */
export function OnboardingWebsite({
  defaultDomains = [],
  autoType,
  onContinue,
  onBack,
  onLogout,
  email = "alex@northwind.com",
  product = "Lumen",
  logo,
  autoFocus,
  layout,
  step = 1,
  steps = 4,
  className,
}: OnboardingWebsiteProps) {
  const [domains, setDomains] = useState(() => defaultDomains.map(normalizeDomain).filter(isDomain));
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const touched = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const domainsRef = useRef(domains);
  useEffect(() => {
    domainsRef.current = domains;
  }, [domains]);

  useEffect(() => {
    if (!autoType || domainsRef.current.length) return;
    if (reducedMotion()) {
      setDomains([normalizeDomain(autoType)]);
      return;
    }
    let typed = 0;
    let timer = window.setTimeout(
      function tick() {
        if (touched.current) return;
        typed++;
        setDraft(autoType.slice(0, typed));
        timer =
          typed < autoType.length
            ? window.setTimeout(tick, 70 + Math.random() * 60)
            : window.setTimeout(() => {
                if (touched.current) return;
                setDomains((list) => (list.length ? list : [normalizeDomain(autoType)]));
                setDraft("");
              }, 700);
      },
      900,
    );
    return () => window.clearTimeout(timer);
  }, [autoType]);

  const typed = normalizeDomain(draft);
  const brand = brandFromDomain(domains[0] ?? (isDomain(typed) ? typed : undefined));

  /** Adds the typed domain; false (and an error) when it isn't one */
  const commit = () => {
    if (!typed) return true;
    if (!isDomain(typed)) {
      setError(true);
      return false;
    }
    setDomains((list) => (list.includes(typed) ? list : [...list, typed]));
    setDraft("");
    setError(false);
    return true;
  };
  const remove = (domain: string) => {
    setDomains((list) => list.filter((d) => d !== domain));
    inputRef.current?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!commit()) return;
    const all = typed && isDomain(typed) && !domains.includes(typed) ? [...domains, typed] : domains;
    if (all.length) onContinue?.(all);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    touched.current = true;
    if (e.key === "Enter" && draft.trim()) {
      e.preventDefault();
      commit();
      return;
    }
    if (e.key === "Backspace" && !draft && domains.length) setDomains((list) => list.slice(0, -1));
    if ((e.key === "," || e.key === " ") && draft) {
      e.preventDefault();
      commit();
    }
  };
  const canContinue = domains.length > 0 || isDomain(typed);

  return (
    <OnboardingLayout
      className={className}
      email={email}
      product={product}
      logo={logo}
      autoFocus={autoFocus}
      layout={layout}
      onBack={onBack}
      onLogout={onLogout}
      preview={<AgentPreview brand={brand} domains={domains} pending={isDomain(typed) ? typed : undefined} focus="table" />}
    >
      <OnboardingSteps step={step} steps={steps} />
      <h1 className="ui-obw-title">What&apos;s your company&apos;s website?</h1>
      <p className="ui-obw-sub">Your assistant learns from it. Add your docs or help center, too.</p>
      <form className="ui-obw-form" onSubmit={submit} noValidate>
        <ChipField
          chips={domains}
          onRemove={remove}
          brand={brand}
          hint={
            <p id={hintId} className="ui-obw-hint" data-error={error || undefined} aria-live="polite">
              {error ? "That doesn't look like a domain – try northwind.com" : " "}
            </p>
          }
        >
          <input
            ref={inputRef}
            className="ui-obw-input"
            value={draft}
            onChange={(e) => {
              touched.current = true;
              setDraft(e.target.value);
              setError(false);
            }}
            onKeyDown={onKeyDown}
            placeholder={domains.length ? "Add another domain" : "northwind.com"}
            aria-label="Website or docs domain"
            aria-invalid={error || undefined}
            aria-describedby={hintId}
            inputMode="url"
            autoComplete="url"
            autoCapitalize="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="ui-obw-btn"
            aria-label="Add domain"
            title="Add domain"
            onClick={() => commit()}
            disabled={!draft.trim()}
          >
            <ObwIcon icon={Add01Icon} size={14} />
          </button>
          <button type="submit" className="ui-obw-btn ui-obw-btn--go" aria-label="Continue" title="Continue" disabled={!canContinue}>
            <ObwIcon icon={ArrowRight02Icon} size={14} />
          </button>
        </ChipField>
      </form>
    </OnboardingLayout>
  );
}
