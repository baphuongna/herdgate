/* Copied from Affect UI (components/review-center-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import "./index.css";

// Icons are Hugeicons Free (MIT, © Hugeicons, hugeicons.com).

export type ReviewFlag = { text: string; note: string; source?: string };
export type ReviewText = string | (string | ReviewFlag)[];
export type ReviewFile = { path: string; added?: number; removed?: number; diff?: ReviewText; start?: number };
export type ReviewStep = { title: ReviewText; tool?: string; icon?: ReactNode; detail?: ReviewText };
export type ReviewSource = { label: string; icon?: ReactNode; href?: string };
export type ReviewItem = {
  id: string;
  title: string;
  agent: string;
  model?: string;
  icon?: ReactNode;
  type: string;
  risk: "high" | "medium" | "low";
  confidence?: number;
  createdAt: number;
  reasoning?: string;
  fields?: { label: string; value: ReviewText }[];
  body?: ReviewText;
  bodyLabel?: string;
  format?: "text" | "code";
  files?: ReviewFile[];
  steps?: ReviewStep[];
  sources?: ReviewSource[];
};
export type ReviewResult = {
  decision: "approved" | "rejected" | "skipped";
  reason?: string;
  text?: string;
  fields?: Record<string, string>;
};
export type ReviewFilter = "all" | "high" | "unsure";
export type ReviewCenterHandle = {
  approve: () => void;
  reject: (reason?: string) => void;
  edit: () => void;
  setDraft: (text: string) => void;
  save: () => void;
  cancel: () => void;
  skip: () => void;
  next: () => void;
  previous: () => void;
  undo: () => void;
  peek: (index: number | null) => void;
  select: (id: string) => void;
};
export type ReviewCenterProps = {
  items?: ReviewItem[];
  reviewed?: number;
  total?: number;
  sla?: number;
  now?: number;
  lowConfidence?: number;
  reasons?: string[];
  order?: "risk" | "oldest" | "given";
  filter?: ReviewFilter;
  defaultFilter?: ReviewFilter;
  onFilterChange?: (filter: ReviewFilter) => void;
  onDecide?: (item: ReviewItem, result: ReviewResult) => void;
  onUndo?: (item: ReviewItem, result: ReviewResult) => void;
  onSkip?: (item: ReviewItem) => void;
  title?: string;
  className?: string;
};

const RISK = {
  high: { label: "High risk", rank: 0 },
  medium: { label: "Medium risk", rank: 1 },
  low: { label: "Low risk", rank: 2 },
} as const;
const FILTERS = [
  { id: "all", label: "All" },
  { id: "high", label: "High risk" },
  { id: "unsure", label: "Unsure" },
] as const;
const number = new Intl.NumberFormat("en");

const toArray = (value: ReviewText | undefined): (string | ReviewFlag)[] =>
  value === undefined ? [] : typeof value === "string" ? [value] : value;
const plain = (value: ReviewText | undefined) => toArray(value).map((p) => (typeof p === "string" ? p : p.text)).join("");
const flagCount = (value: ReviewText | undefined) => toArray(value).filter((p) => typeof p !== "string").length;
const pct = (value: number | undefined) => (Number.isFinite(value) ? `${Math.round(Math.max(0, Math.min(1, value ?? 0)) * 100)}%` : "unknown");
const initial = (value: string) => (value.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();

const waitText = (ms: number) => {
  if (!Number.isFinite(ms)) return "";
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
};
const slaTone = (ms: number, sla: number) => (ms >= sla ? "over" : ms >= sla * 0.75 ? "near" : undefined);

const KEYWORDS =
  /(\/\/.*|--\s.*|"[^"]*"|'[^']*'|`[^`]*`|\b(?:const|let|var|return|if|else|await|async|function|export|import|from|new|throw|for|of|in|try|catch|null|undefined|true|false|SELECT|FROM|WHERE|UPDATE|SET|ALTER|TABLE|ADD|DROP|COLUMN|CREATE|INDEX|ON|NOT|NULL|DEFAULT|BEGIN|COMMIT|AND|IS)\b|\b[a-z_]\w*(?=\()|\b[A-Z][A-Za-z]+\b)/;
const KEYWORD_ONLY = /^(?:const|let|var|return|if|else|await|async|function|export|import|from|new|throw|for|of|in|try|catch|null|undefined|true|false|[A-Z]{2,})$/;

function tint(source: string): ReactNode {
  return source.split(KEYWORDS).map((part, i) => {
    if (i % 2 === 0 || !part) return part;
    const token = /^(\/\/|--)/.test(part) ? "com" : /^["'`]/.test(part) ? "str" : KEYWORD_ONLY.test(part) ? "kw" : /^[A-Z]/.test(part) ? "type" : "fn";
    return <span key={i} data-tok={token}>{part}</span>;
  });
}

function splitLines(value: ReviewText | undefined): ReviewText[] {
  const lines: ReviewText[] = [[]];
  for (const part of toArray(value)) {
    if (typeof part !== "string") {
      (lines[lines.length - 1] as (string | ReviewFlag)[]).push(part);
      continue;
    }
    part.split("\n").forEach((segment, i) => {
      if (i) lines.push([]);
      if (segment) (lines[lines.length - 1] as (string | ReviewFlag)[]).push(segment);
    });
  }
  return lines;
}

type Tip = ReviewFlag & { key: number };

function Text({
  value,
  code,
  start = 1,
  tipKey,
  onTip,
}: {
  value: ReviewText | undefined;
  code?: boolean;
  start?: number;
  tipKey?: number;
  onTip: (tip: Tip | null) => void;
}) {
  const parts = (text: ReviewText | undefined, keyPrefix: string): ReactNode[] =>
    toArray(text).map((part, i) => {
      if (typeof part === "string") return <span key={`${keyPrefix}-${i}`}>{code ? tint(part) : part}</span>;
      const key = Number(`${keyPrefix.replace(/\D/g, "")}${i}`);
      const on = tipKey === key;
      return (
        <mark
          key={`${keyPrefix}-${i}`}
          className="ui-rvcc__flag"
          data-on={on ? "" : undefined}
          tabIndex={0}
          aria-describedby={on ? "ui-rvcc-tip" : undefined}
          aria-label={`${part.text} – the agent is unsure`}
          onFocus={() => onTip({ ...part, key })}
          onBlur={() => onTip(null)}
          onPointerEnter={() => onTip({ ...part, key })}
          onPointerLeave={() => onTip(null)}
        >
          {part.text}
        </mark>
      );
    });

  if (!code) return <>{parts(value, "t")}</>;

  let oldLine = start;
  let newLine = start;
  return (
    <>
      {splitLines(value).map((line, i) => {
        const raw = plain(line);
        if (raw.startsWith("@@")) {
          const match = /-(\d+)(?:,\d+)? \+(\d+)/.exec(raw);
          if (match) { oldLine = Number(match[1]); newLine = Number(match[2]); }
          return <span key={i} className="ui-rvcc__hunk">{raw}</span>;
        }
        const kind = raw.startsWith("+") ? "add" : raw.startsWith("-") ? "del" : "ctx";
        const source: (string | ReviewFlag)[] = typeof line === "string" ? [line] : [...line];
        if (kind !== "ctx" && typeof source[0] === "string") source[0] = source[0].slice(1);
        const number = kind === "add" ? newLine++ : kind === "del" ? oldLine++ : (oldLine++, newLine++);
        return (
          <span key={i} className="ui-rvcc__line" data-diff={kind}>
            <span className="ui-rvcc__ln">
              {kind !== "ctx" && <span className="ui-rvcc__sign">{kind === "add" ? "+" : "−"}</span>}
              {number}
            </span>
            <span className="ui-rvcc__src">{source.length ? parts(source, `l${i}`) : "\u200b"}</span>
          </span>
        );
      })}
    </>
  );
}

const Check = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>);
const Cross = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>);
const Pencil = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M16.42 4.61L17.41 3.62a2 2 0 012.83 2.83l-.99.99M16.42 4.61L9.77 11.26a4 4 0 00-1.04 1.84L8 16l2.9-.72a4 4 0 001.84-1.04l6.66-6.63M16.42 4.61l2.97 2.97" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.6" /><path d="M19 13.5v5a2.5 2.5 0 01-2.5 2.5h-5a4.5 4.5 0 01-4.5-4.5v-5a4.5 4.5 0 014.5-4.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>);
const Next = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6c0 0 6 4.42 6 6s-6 12-6 12" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>);
const Warning = () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.92 21h-3.85c-4.63 0-6.94 0-7.8-1.51-.85-1.5.94-3.5 4.3-7.5L6.9 8.75C9.18 4.92 10.31 3 12 3s2.82 1.92 5.1 5.75l1.92 3.25c3.37 4 5.17 6 4.31 7.5C22.58 21 20.54 21 13.92 21Z" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /><path d="M12 9v4M12 16.8v.2" stroke="currentColor" strokeLinecap="round" strokeWidth="2" /></svg>);
const Undo = () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 12a9 9 0 109-9 8.2 8.2 0 00-5.62 2.2M3.29 3l.18 2.05c.12 1.48.18 2.22.66 2.64.48.41 1.19.34 2.61.19l2.04-.21" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>);
const LinkIcon = () => (<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9.14 10.69l.21-.21a5.24 5.24 0 017.16 7.16l-2.87 2.87a5.24 5.24 0 01-7.42-7.42l.46-.47M17.05 11.11l.47-.47a5.24 5.24 0 00-7.42-7.42L7.48 6.35a5.24 5.24 0 007.42 7.42l.2-.2" stroke="currentColor" strokeLinecap="round" strokeWidth="2" /></svg>);
const Mark = ({ size = 16 }: { size?: number }) => (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 19h-1m0 0c-.62.62-1.75.46-2.55.46-.98 0-1.44.19-2.13.88-.6.59-1.4 1.66-2.32 1.66-.93 0-1.73-1.07-2.32-1.66-.69-.69-1.16-.88-2.14-.88-.79 0-1.92.16-2.54-.46-.63-.62-.47-1.76-.47-2.55 0-1.01-.22-1.47-.94-2.19C2.53 13.2 2 12.66 2 12c0-.67.53-1.2 1.6-2.26.64-.64.94-1.28.94-2.19 0-.79-.16-1.92.46-2.54.62-.63 1.76-.47 2.55-.47.91 0 1.55-.3 2.19-.95C10.8 2.53 11.34 2 12 2c.66 0 1.2.53 2.26 1.6.64.64 1.28.94 2.19.94.79 0 1.92-.15 2.54.47.63.62.47 1.75.47 2.55 0 1 .22 1.47.94 2.19 1.07 1.06 1.6 1.6 1.6 2.26 0 .66-.53 1.2-1.6 2.26-.72.72-.94 1.19-.94 2.19 0 .79.16 1.93-.46 2.55Z" stroke="currentColor" strokeWidth="1.6" /><path d="M9 12.89s1.2.65 1.8 1.61c0 0 1.8-3.75 5.2-5.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>);

const Avatar = ({ item }: { item: ReviewItem }) => (
  <span className="ui-rvcc__avatar" data-logo={item.icon ? "" : undefined} aria-hidden="true">{item.icon ?? initial(item.agent)}</span>
);

const Row = memo(function Row({
  item, current, focusable, wait, sla, skipped, onPick, setEl,
}: {
  item: ReviewItem;
  current: boolean;
  focusable: boolean;
  wait: string;
  sla?: string;
  skipped: boolean;
  onPick: (id: string) => void;
  setEl: (id: string, node: HTMLButtonElement | null) => void;
}) {
  return (
    <li className="ui-rvcc__item" data-risk={item.risk}>
      <button
        ref={(node) => setEl(item.id, node)}
        type="button"
        className="ui-rvcc__row"
        data-risk={item.risk}
        aria-current={current ? "true" : undefined}
        aria-label={`${item.title}. ${item.type}, ${RISK[item.risk].label.toLowerCase()}, ${pct(item.confidence)} confidence${wait === "now" ? ", just in" : `, waiting ${wait}`}${skipped ? ", skipped" : ""}`}
        tabIndex={focusable ? 0 : -1}
        onClick={() => onPick(item.id)}
      >
        <Avatar item={item} />
        <span className="ui-rvcc__row-main">
          <span className="ui-rvcc__row-top">
            <span className="ui-rvcc__row-title" dir="auto" title={item.title}>{item.title}</span>
            <span className="ui-rvcc__wait" data-sla={sla}>{wait}</span>
          </span>
          <span className="ui-rvcc__row-meta">
            <span className="ui-rvcc__tag" dir="auto" title={item.type}>{item.type}</span>
            {skipped && <span className="ui-rvcc__skipped">· skipped</span>}
          </span>
        </span>
      </button>
    </li>
  );
});

function Detail({
  item,
  editing,
  draft,
  fieldDrafts,
  onDraft,
  onFieldDraft,
  onTip,
  tipKey,
  decision,
}: {
  item: ReviewItem;
  editing: boolean;
  draft: string;
  fieldDrafts: Record<string, string>;
  onDraft: (text: string) => void;
  onFieldDraft: (label: string, text: string) => void;
  onTip: (tip: Tip | null) => void;
  tipKey?: number;
  decision?: ReviewResult["decision"];
}) {
  return (
    <div className="ui-rvcc__detail" data-decision={decision}>
      <div className="ui-rvcc__who">
        <Avatar item={item} />
        <div className="ui-rvcc__meta">
          <span className="ui-rvcc__name">
            <span className="ui-rvcc__agent" dir="auto" title={item.agent}>{item.agent}</span>
            {item.risk !== "low" && <span className="ui-rvcc__risk" data-risk={item.risk}>{RISK[item.risk].label}</span>}
          </span>
          {item.model && <span className="ui-rvcc__model" title={item.model}>{item.model}</span>}
        </div>
      </div>
      <div className="ui-rvcc__ask"><h3 className="ui-rvcc__title" dir="auto">{item.title}</h3></div>
      {item.reasoning && <p className="ui-rvcc__why" dir="auto"><b>Why </b>{item.reasoning}</p>}
      <section className="ui-rvcc__proposal" data-editing={editing ? "" : undefined} aria-label={`Proposal: ${item.type}`}>
        {!!item.fields?.length && (
          <dl className="ui-rvcc__fields">
            {item.fields.map((field, i) => {
              const key = `field:${field.label}`;
              const edited = fieldDrafts[key];
              const changed = edited !== undefined && edited !== plain(field.value);
              return (
                <div key={`${field.label}-${i}`}>
                  <dt>{field.label}</dt>
                  <dd dir="auto" title={edited ?? plain(field.value)}>
                    {editing ? (
                      <input className="ui-rvcc__input" value={edited ?? ""} aria-label={field.label} onChange={(e) => onFieldDraft(key, e.target.value)} />
                    ) : changed ? (
                      <span>{edited}</span>
                    ) : (
                      <Text value={field.value} tipKey={tipKey} onTip={onTip} />
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {item.body !== undefined && (
          <div className="ui-rvcc__body" data-format={item.format}>
            {item.bodyLabel && <span className="ui-rvcc__body-label">{item.bodyLabel}</span>}
            {editing ? (
              <div className="ui-rvcc__editor">
                <div className="ui-rvcc__mirror" aria-hidden="true"><Text value={draft} tipKey={tipKey} onTip={onTip} />{"\u200b"}</div>
                <textarea value={draft} aria-label={item.bodyLabel ?? "Proposal"} spellCheck={false} onChange={(e) => onDraft(e.target.value)} />
              </div>
            ) : item.format === "code" ? (
              <div className="ui-rvcc__code"><div className="ui-rvcc__diff"><Text value={item.body} code tipKey={tipKey} onTip={onTip} /></div></div>
            ) : (
              <p className="ui-rvcc__text" dir="auto"><Text value={item.body} tipKey={tipKey} onTip={onTip} /></p>
            )}
          </div>
        )}
        {!!item.files?.length && (
          <div className="ui-rvcc__code">
            {item.files.map((file, i) => (
              <div className="ui-rvcc__file" key={`${file.path}-${i}`}>
                <div className="ui-rvcc__file-head">
                  <span className="ui-rvcc__path" title={file.path}>
                    {file.path.includes("/") && <span className="ui-rvcc__dir">{file.path.slice(0, file.path.lastIndexOf("/") + 1)}</span>}
                    {file.path.slice(file.path.lastIndexOf("/") + 1)}
                  </span>
                  {file.added !== undefined && <span className="ui-rvcc__count-add">+{number.format(file.added)}</span>}
                  {file.removed !== undefined && <span className="ui-rvcc__count-del">−{number.format(file.removed)}</span>}
                </div>
                {file.diff !== undefined && (
                  <div className="ui-rvcc__diff"><Text value={file.diff} code start={file.start ?? 1} tipKey={tipKey} onTip={onTip} /></div>
                )}
              </div>
            ))}
          </div>
        )}
        {!!item.steps?.length && (
          <ol className="ui-rvcc__steps">
            {item.steps.map((step, i) => (
              <li className="ui-rvcc__step" key={i} data-flagged={flagCount(step.title) + flagCount(step.detail) ? "" : undefined}>
                <span className="ui-rvcc__step-n" aria-hidden="true">{i + 1}</span>
                <span className="ui-rvcc__step-main">
                  <span className="ui-rvcc__step-title" dir="auto"><Text value={step.title} tipKey={tipKey} onTip={onTip} /></span>
                  {step.tool && (
                    <span className="ui-rvcc__step-tool" title={step.tool}>
                      {step.icon && <span className="ui-rvcc__source-icon">{step.icon}</span>}
                      <span className="ui-rvcc__source-label">{step.tool}</span>
                    </span>
                  )}
                  {step.detail !== undefined && <span className="ui-rvcc__step-detail" dir="auto"><Text value={step.detail} tipKey={tipKey} onTip={onTip} /></span>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {!!item.sources?.length && (
          <div className="ui-rvcc__foot">
            <ul className="ui-rvcc__sources" aria-label="Sources">
              {item.sources.map((source, i) => {
                const inner = (
                  <>
                    <span className="ui-rvcc__source-icon">{source.icon ?? <LinkIcon />}</span>
                    <span className="ui-rvcc__source-label" dir="auto">{source.label}</span>
                  </>
                );
                return (
                  <li key={`${source.label}-${i}`} title={source.label}>
                    {source.href ? <a className="ui-rvcc__source" href={source.href} target="_blank" rel="noreferrer">{inner}</a> : <span className="ui-rvcc__source">{inner}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function ActionButton({
  kind, label, icon, shortcut, onClick, primary, danger, disabled, pressed,
}: {
  kind: string;
  label: string;
  icon: ReactNode;
  shortcut: string;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      className="ui-rvcc__btn"
      data-primary={primary ? "" : undefined}
      data-danger={danger ? "" : undefined}
      data-pressed={pressed ? "" : undefined}
      data-tone={danger ? "rejected" : primary ? "approved" : undefined}
      disabled={disabled}
      aria-keyshortcuts={shortcut.length === 1 ? shortcut.toUpperCase() : undefined}
      onClick={onClick}
      data-kind={kind}
    >
      {icon}
      <span>{label}</span>
      <kbd className="ui-rvcc__kbd">{shortcut}</kbd>
    </button>
  );
}

export const ReviewCenter = forwardRef<ReviewCenterHandle, ReviewCenterProps>(function ReviewCenter(
  {
    items = [],
    reviewed = 0,
    total,
    sla = 1800000,
    now,
    lowConfidence = 0.7,
    reasons = ["Wrong info", "Tone", "Not allowed", "Other"],
    order = "risk",
    filter,
    defaultFilter = "all",
    onFilterChange,
    onDecide,
    onUndo,
    onSkip,
    title = "Review center",
    className,
  },
  ref,
) {
  const [ownFilter, setOwnFilter] = useState<ReviewFilter>(defaultFilter);
  const activeFilter = filter ?? ownFilter;
  const [decided, setDecided] = useState<Record<string, ReviewResult>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<"view" | "reject" | "edit">("view");
  const [draft, setDraft] = useState("");
  const [fieldDrafts, setFieldDrafts] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [tip, setTip] = useState<Tip | null>(null);
  const [pressed, setPressed] = useState("");
  const [tick, setTick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const rows = useRef<Record<string, HTMLButtonElement | null>>({});
  const clock = now ?? Date.now() + tick * 10000;

  useEffect(() => {
    if (now !== undefined) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 10000);
    return () => window.clearInterval(id);
  }, [now]);

  const waiting = items.filter((item) => !decided[item.id]);
  const sorted = [...waiting].sort((a, b) => {
    if (order === "given") return 0;
    if (order === "oldest") return a.createdAt - b.createdAt;
    return RISK[a.risk].rank - RISK[b.risk].rank || a.createdAt - b.createdAt;
  });
  const counts: Record<ReviewFilter, number> = {
    all: waiting.length,
    high: waiting.filter((item) => item.risk === "high").length,
    unsure: waiting.filter((item) => (item.confidence ?? 1) < lowConfidence).length,
  };
  const visible = sorted.filter(
    (item) => activeFilter === "all" || (activeFilter === "high" ? item.risk === "high" : (item.confidence ?? 1) < lowConfidence),
  );
  const current = Math.max(0, Math.min(index, visible.length - 1));
  const item = visible[current];
  const decidedIds = Object.keys(decided);
  const last = decidedIds[decidedIds.length - 1];
  const lastResult = last ? decided[last] : undefined;
  const reviewedShown = reviewed + decidedIds.length;
  const totalShown = total ?? reviewed + items.length;
  const oldest = waiting.length ? Math.max(...waiting.map((w) => clock - w.createdAt)) : 0;

  const flash = (kind: string) => {
    setPressed(kind);
    window.setTimeout(() => setPressed(""), 260);
  };
  const changeFilter = (next: ReviewFilter) => {
    if (filter === undefined) setOwnFilter(next);
    onFilterChange?.(next);
    setIndex(0);
  };
  const select = (id: string) => {
    const at = visible.findIndex((entry) => entry.id === id);
    if (at >= 0) setIndex(at);
  };
  const decide = (result: ReviewResult) => {
    if (!item) return;
    setDecided((all) => ({ ...all, [item.id]: result }));
    flash(result.decision);
    onDecide?.(item, result);
    setNotice(`${result.decision} ${item.title}`);
    setMode("view");
    setDraft("");
    setFieldDrafts({});
    const next = visible.filter((entry) => entry.id !== item.id);
    setIndex(Math.min(current, Math.max(next.length - 1, 0)));
    rows.current[item.id]?.focus();
  };
  const skip = () => {
    if (!item || visible.length < 2) return;
    setSkipped((all) => ({ ...all, [item.id]: true }));
    onSkip?.(item);
    setNotice(`Skipped ${item.title}`);
    setMode("view");
    setIndex((current + 1) % visible.length);
  };
  const undo = () => {
    if (!last) return;
    const original = items.find((entry) => entry.id === last);
    if (!original || !lastResult) return;
    setDecided((all) => { const next = { ...all }; delete next[last]; return next; });
    setSkipped((all) => { const next = { ...all }; delete next[last]; return next; });
    onUndo?.(original, lastResult);
    setNotice(`Restored ${original.title}`);
    setMode("view");
    setIndex(Math.max(0, visible.findIndex((entry) => entry.id === last)));
  };
  const edit = () => {
    if (!item || (!item.body && !item.fields?.length)) return;
    setMode("edit");
    setDraft(typeof item.body === "string" ? item.body : plain(item.body));
  };
  const cancel = () => { setMode("view"); setTip(null); };
  const save = () => decide({ decision: "approved", text: draft || undefined, fields: Object.keys(fieldDrafts).length ? fieldDrafts : undefined });

  useImperativeHandle(ref, () => ({
    approve: () => decide({ decision: "approved" }),
    reject: (reason) => decide({ decision: "rejected", reason }),
    edit,
    setDraft,
    save,
    cancel,
    skip,
    next: () => setIndex((i) => Math.min(i + 1, visible.length - 1)),
    previous: () => setIndex((i) => Math.max(i - 1, 0)),
    undo,
    peek: (at) => setIndex(at === null ? visible.length - 1 : Math.max(0, Math.min(at, visible.length - 1))),
    select,
  }));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!root.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target && /^(INPUT|TEXTAREA)$/.test(target.tagName);
      if (typing) {
        if (event.key === "Escape") { cancel(); event.preventDefault(); }
        else if ((event.metaKey || event.ctrlKey) && event.key === "Enter") { event.preventDefault(); save(); }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); undo(); return; }
      switch (event.key.toLowerCase()) {
        case "a": decide({ decision: "approved" }); break;
        case "e": edit(); break;
        case "r": setMode((m) => (m === "reject" ? "view" : "reject")); break;
        case "s": skip(); break;
        case "j": case "arrowdown": event.preventDefault(); setIndex((i) => Math.min(i + 1, visible.length - 1)); break;
        case "k": case "arrowup": event.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); break;
        case "z": undo(); break;
        case "escape": cancel(); break;
        default:
          if (mode === "reject" && /^[1-4]$/.test(event.key)) decide({ decision: "rejected", reason: reasons[Number(event.key) - 1] });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const setRow = (id: string, node: HTMLButtonElement | null) => { rows.current[id] = node; };
  const button = (kind: string, label: string, icon: ReactNode, shortcut: string, onClick: () => void, opts: { primary?: boolean; danger?: boolean; disabled?: boolean } = {}) => (
    <ActionButton key={kind} kind={kind} label={label} icon={icon} shortcut={shortcut} onClick={onClick} pressed={pressed === kind} {...opts} />
  );
  const latestText = lastResult?.text || lastResult?.reason || (lastResult?.decision === "rejected" ? "Rejected" : "Approved");

  return (
    <div
      ref={root}
      className={["ui-rvcc", className].filter(Boolean).join(" ")}
      tabIndex={-1}
      onKeyDown={(e) => { if (e.target === root.current) root.current?.focus({ preventScroll: true }); }}
      style={{ "--ui-rvcc-height": "520px" } as CSSProperties}
    >
      <header className="ui-rvcc__head">
        <span className="ui-rvcc__mark" aria-hidden="true"><Mark /></span>
        <span className="ui-rvcc__heading" title={title}>{title}</span>
        <span className="ui-rvcc__progress">
          <span className="ui-rvcc__track" data-live={waiting.length ? "" : undefined} aria-hidden="true">
            <span className="ui-rvcc__fill" style={{ width: `${totalShown ? (reviewedShown / totalShown) * 100 : 0}%` }} />
          </span>
          <span className="ui-rvcc__count"><b>{number.format(reviewedShown)}</b> of {number.format(totalShown)} reviewed</span>
        </span>
        {waiting.length > 0 && (
          <span className="ui-rvcc__oldest">oldest <b data-sla={slaTone(oldest, sla)}>{waitText(oldest)}</b></span>
        )}
        {last && lastResult && (
          <div className="ui-rvcc__undo" data-decision={lastResult.decision} key={last}>
            <span className="ui-rvcc__undo-text">{lastResult.decision === "rejected" ? <Cross /> : <Check />}{latestText}</span>
            <button type="button" className="ui-rvcc__undo-btn" data-pressed={pressed === "undo" ? "" : undefined} onClick={undo} aria-keyshortcuts="Z">
              <Undo />Undo<kbd className="ui-rvcc__kbd">Z</kbd>
            </button>
          </div>
        )}
      </header>
      <div className="ui-rvcc__card">
        <div className="ui-rvcc__queue">
          <div className="ui-rvcc__queue-head">
            <div className="ui-rvcc__filters" role="group" aria-label="Filter the queue">
              {FILTERS.map(({ id, label }) => (
                <button key={id} type="button" className="ui-rvcc__filter" aria-pressed={activeFilter === id} onClick={() => changeFilter(id)}>
                  {label}<span className="ui-rvcc__filter-count">{number.format(counts[id])}</span>
                </button>
              ))}
            </div>
          </div>
          <ul className="ui-rvcc__list" aria-label="Queue">
            {visible.map((entry, i) => (
              <Row
                key={entry.id}
                item={entry}
                current={i === current}
                focusable={i === current || (!item && i === 0)}
                wait={waitText(clock - entry.createdAt)}
                sla={slaTone(clock - entry.createdAt, sla)}
                skipped={!!skipped[entry.id]}
                onPick={select}
                setEl={setRow}
              />
            ))}
            {!visible.length && <li className="ui-rvcc__none">{waiting.length ? "Nothing matches this filter" : "Nothing waiting"}</li>}
          </ul>
        </div>
        <div className="ui-rvcc__main">
          <div className="ui-rvcc__stage">
            {item ? (
              <Detail
                item={item}
                editing={mode === "edit"}
                draft={draft}
                fieldDrafts={fieldDrafts}
                onDraft={setDraft}
                onFieldDraft={(label, text) => setFieldDrafts((all) => ({ ...all, [label]: text }))}
                onTip={setTip}
                tipKey={tip?.key}
                decision={lastResult?.decision}
              />
            ) : (
              <div className="ui-rvcc__empty">
                <span className="ui-rvcc__empty-mark" aria-hidden="true"><Mark size={22} /></span>
                <b>{waiting.length ? "Nothing matches this filter" : "All caught up"}</b>
                <span>{waiting.length ? `${number.format(waiting.length)} more in the queue under All` : `${number.format(reviewedShown)} of ${number.format(totalShown)} reviewed – new items from your agents show up here`}</span>
              </div>
            )}
            {tip && (
              <div id="ui-rvcc-tip" role="tooltip" className="ui-rvcc__tip">
                <span className="ui-rvcc__tip-head"><Warning />Agent&apos;s note</span>
                <p>{tip.note}</p>
                {tip.source && <span className="ui-rvcc__tip-source">{tip.source}</span>}
              </div>
            )}
          </div>
          <div className="ui-rvcc__actions" data-mode={mode}>
            {mode === "view" && (
              <div className="ui-rvcc__btns">
                {button("approve", "Approve", <Check />, "A", () => decide({ decision: "approved" }), { primary: true, disabled: !item })}
                {button("edit", "Edit", <Pencil />, "E", edit, { disabled: !item || (!item.body && !item.fields?.length) })}
                {button("reject", "Reject", <Cross />, "R", () => setMode("reject"), { disabled: !item, danger: true })}
                {button("skip", "Skip", <Next />, "S", skip, { disabled: visible.length < 2 })}
              </div>
            )}
            {mode === "reject" && (
              <div className="ui-rvcc__btns" role="group" aria-label="Why reject it?">
                <span className="ui-rvcc__why-label">Why?</span>
                {reasons.map((reason, i) => (
                  <button key={reason} type="button" className="ui-rvcc__reason" data-pressed={pressed === `reason:${reason}` ? "" : undefined} onClick={() => decide({ decision: "rejected", reason })} aria-keyshortcuts={String(i + 1)}>
                    <kbd className="ui-rvcc__kbd">{i + 1}</kbd>{reason}
                  </button>
                ))}
                <button type="button" className="ui-rvcc__cancel" onClick={cancel} aria-label="Cancel">Esc</button>
              </div>
            )}
            {mode === "edit" && (
              <div className="ui-rvcc__btns">
                {button("save", "Approve with edits", <Check />, "⌘↵", save, { primary: true })}
                {button("cancel", "Cancel", <Cross />, "Esc", cancel)}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="ui-rvcc__sr" aria-live="polite" aria-atomic="true">{notice}</div>
    </div>
  );
});

export default ReviewCenter;
