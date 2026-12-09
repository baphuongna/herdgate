/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import "./index.css";

export type NetworkCallStatus = "queued" | "running" | "done" | "failed";
export type NetworkCallKind = "llm" | "tool";

export type NetworkCall = {
  id: string;
  agent: string;
  kind: NetworkCallKind;
  name: string;
  detail?: string;
  icon?: ReactNode;
  status: NetworkCallStatus;
  start?: number;
  end?: number;
  phases?: { queued?: number; waiting?: number };
  tokensIn?: number;
  tokensOut?: number;
  bytes?: number;
  code?: number | string;
  request?: unknown;
  response?: unknown;
  error?: string;
  retries?: Array<{ start?: number; duration?: number; code?: number | string; error?: string }>;
};

export type NetworkAgent = { id: string; name: string; color?: string };

export type ToolCallsNetworkProps = {
  calls: NetworkCall[];
  agents?: NetworkAgent[];
  now?: number;
  startedAt?: number;
  live?: boolean;
  openId?: string | null;
  defaultOpenId?: string | null;
  onOpenChange?: (id: string | null, call?: NetworkCall) => void;
  rows?: number;
  title?: string;
  className?: string;
};

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export const MS = 1000;
const ROW = 28;
const WINDOWS = [
  10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300, 450, 600, 900, 1200,
  1800, 2700, 3600, 5400, 7200, 10800, 21600, 43200, 86400,
].map((s) => s * MS);
const STEPS = [
  1, 2, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800,
  21600, 43200,
].map((s) => s * MS);
const LIVE_WINDOW = 36 * MS;
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const MARK_COLORS = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 160, 120, 0.85)",
  "rgba(242, 138, 46, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(20, 179, 240, 0.85)",
];
const MAX_CODE = 20000;

const FILTERS = [
  { id: "all", label: "All" },
  { id: "llm", label: "LLM" },
  { id: "tool", label: "Tools" },
  { id: "errors", label: "Errors" },
  { id: "retries", label: "Retries" },
] as const;

const TABS = [
  { id: "request", label: "Request" },
  { id: "response", label: "Response" },
  { id: "timing", label: "Timing" },
  { id: "retries", label: "Retries" },
] as const;

const STATUS_LABELS: Record<NetworkCallStatus, string> = {
  queued: "Queued",
  running: "Running",
  done: "Done",
  failed: "Failed",
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const pos = (v: unknown) => Math.max(0, num(v) ?? 0);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const formatTokens = (v: unknown) => {
  const t = pos(v);
  if (t < 1e3) return String(Math.round(t));
  const steps: Array<[number, string]> = [
    [1e3, "K"],
    [1e6, "M"],
    [1e9, "B"],
    [0xe8d4a51000, "T"],
  ];
  let i = 0;
  while (i < steps.length - 1 && t / steps[i][0] >= 999.95) i++;
  return `${(t / steps[i][0]).toFixed(1).replace(/\.0$/, "")}${steps[i][1]}`;
};

const formatBytes = (v: unknown) => {
  const t = pos(v);
  if (t < 1e3) return `${Math.round(t)} B`;
  const units = ["KB", "MB", "GB", "TB", "PB"];
  let i = 0;
  let value = t / 1e3;
  while (i < units.length - 1 && value >= 999.95) {
    value /= 1e3;
    i++;
  }
  return `${value.toFixed(1).replace(/\.0$/, "")} ${units[i]}`;
};

const formatDuration = (v: unknown) => {
  const t = pos(v);
  if (t < MS) return `${Math.round(t)}ms`;
  if (t < 10 * MS) return `${(t / MS).toFixed(1)}s`;
  const total = Math.round(t / MS);
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};

const formatAxis = (v: number) => {
  const t = Math.round(v / MS);
  if (t < 60) return `${t}s`;
  if (t >= 3600)
    return t % 3600
      ? `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m`
      : `${t / 3600}h`;
  return t % 60
    ? `${Math.floor(t / 60)}m ${t % 60}s`
    : `${t / 60}m`;
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const callName = (call: NetworkCall) => call.name?.trim() || "Untitled call";

/** Deterministic 3x3 pixel pattern from the agent id. */
const markPattern = (id: string) => {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((col) => {
      const a = (bits >> (col * 2)) & 1;
      return [a, (bits >> (col * 2 + 1)) & 1, a];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
};

const prettyCache = new WeakMap<object, string>();
const stringCache = new Map<string, string>();

const prettyJson = (value: unknown): string => {
  if (value == null) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^[{[]/.test(trimmed)) {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return value; // not valid JSON after all — show the raw string
      }
    }
    return value;
  }
  try {
    return (
      JSON.stringify(
        value,
        (_key, v) => (typeof v === "bigint" ? String(v) : v),
        2,
      ) ?? String(value)
    );
  } catch {
    return String(value);
  }
};

const pretty = (value: unknown): string => {
  if (typeof value === "object" && value) {
    let cached = prettyCache.get(value);
    if (cached === undefined) prettyCache.set(value, (cached = prettyJson(value)));
    return cached;
  }
  if (typeof value !== "string" || value.length < 2000) return prettyJson(value);
  let cached = stringCache.get(value);
  if (cached === undefined) {
    if (stringCache.size > 16) stringCache.clear();
    stringCache.set(value, (cached = prettyJson(value)));
  }
  return cached;
};

const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

/** Tokenize JSON into key/string/literal spans for coloring. */
const highlightJson = (text: string): ReactNode[] => {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(JSON_TOKEN)) {
    const at = match.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const isKey = match[2] !== undefined;
    let content = match[1] ?? match[0];
    if (!isKey && match[1] && content.includes("\\n")) {
      const lineStart = text.slice(text.lastIndexOf("\n", at) + 1, at);
      const indent = " ".repeat((/^ */.exec(lineStart)?.[0].length ?? 0) + 2);
      content = content.replace(/\\n/g, `\n${indent}`);
    }
    out.push(
      <span key={key++} data-t={isKey ? "key" : match[1] ? "str" : "lit"}>
        {content}
      </span>,
    );
    if (match[2]) out.push(match[2]);
    last = at + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
};

type Item = {
  c: NetworkCall;
  i: number;
  first: number;
  start: number;
  end: number;
  dur: number;
  q: number;
  w: number;
  rest: number;
  running: boolean;
  failed: boolean;
  retried: boolean;
  tokens: number;
  size: number;
};

const normalizeCall = (call: NetworkCall, index: number, now: number): Item => {
  const start = num(call.start) ?? 0;
  const pending = call.status === "running" || call.status === "queued";
  const end = Math.max(start, num(call.end) ?? (pending ? Math.max(now, start) : start));
  const dur = end - start;
  const q = call.status === "queued" ? dur : clamp(pos(call.phases?.queued), 0, dur);
  const w =
    call.kind === "llm"
      ? call.status === "running" && call.phases?.waiting === undefined
        ? dur - q
        : clamp(pos(call.phases?.waiting), 0, dur - q)
      : 0;
  const tries = (call.retries ?? []).filter((t) => num(t.start) !== undefined);
  const first = Math.min(start, ...tries.map((t) => t.start as number));
  const tokens = pos(call.tokensIn) + pos(call.tokensOut);
  return {
    c: call,
    i: index,
    first,
    start,
    end,
    dur,
    q,
    w,
    rest: Math.max(0, dur - q - w),
    running: pending,
    failed: call.status === "failed",
    retried: tries.length > 0,
    tokens,
    size: call.kind === "llm" ? tokens * 4 : pos(call.bytes),
  };
};

const SearchIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M17.5 17.5L22 22" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path
      d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

const CloseIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M19 5L5 19M5 5L19 19" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
  </svg>
);

const ArrowDownIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 4V20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path
      d="M17 15C17 15 13.3176 20 12 20C10.6824 20 7 15 7 15"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const ChevronIcon = () => (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CopyIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M9 15C9 12.1716 9 10.7574 9.87868 9.87868C10.7574 9 12.1716 9 15 9L16 9C18.8284 9 20.2426 9 21.1213 9.87868C22 10.7574 22 12.1716 22 15V16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22H15C12.1716 22 10.7574 22 9.87868 21.1213C9 20.2426 9 18.8284 9 16L9 15Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16.9999 9C16.9975 6.04291 16.9528 4.51121 16.092 3.46243C15.9258 3.25989 15.7401 3.07418 15.5376 2.90796C14.4312 2 12.7875 2 9.5 2C6.21252 2 4.56878 2 3.46243 2.90796C3.25989 3.07417 3.07418 3.25989 2.90796 3.46243C2 4.56878 2 6.21252 2 9.5C2 12.7875 2 14.4312 2.90796 15.5376C3.07417 15.7401 3.25989 15.9258 3.46243 16.092C4.51121 16.9528 6.04291 16.9975 9 16.9999"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CheckIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CallsIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M19 9H6.65856C5.65277 9 5.14987 9 5.02472 8.69134C4.89957 8.38268 5.25517 8.01942 5.96637 7.29289L8.21091 5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5 15H17.3414C18.3472 15 18.8501 15 18.9753 15.3087C19.1004 15.6173 18.7448 15.9806 18.0336 16.7071L15.7891 19"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const FailedIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M14.5 9.5L9.5 14.5M9.5 9.5L14.5 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const TokensIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <ellipse cx="12" cy="6.5" rx="7.5" ry="3" stroke="currentColor" strokeWidth="1.8" />
    <path d="M4.5 6.5V12C4.5 13.66 7.86 15 12 15C16.14 15 19.5 13.66 19.5 12V6.5" stroke="currentColor" strokeWidth="1.8" />
    <path d="M4.5 12V17.5C4.5 19.16 7.86 20.5 12 20.5C16.14 20.5 19.5 19.16 19.5 17.5V12" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

const TimeIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 8V12L14.5 14.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function AgentMark({ id, color, busy }: { id: string; color?: string; busy?: boolean }) {
  return (
    <span
      className="ui-tcnc__mark"
      data-busy={busy ? "" : undefined}
      style={color ? ({ "--ui-tcnc-c": color } as Vars) : undefined}
      aria-hidden="true"
    >
      {markPattern(id).map((on, i) => (
        <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${MARK_DELAYS[i]}ms` }} />
      ))}
    </span>
  );
}

type RowHandle = {
  click: (id: string) => void;
  focus: (id: string) => void;
  key: (event: ReactKeyboardEvent<HTMLDivElement>, id: string) => void;
  el: (id: string, el: HTMLDivElement | null) => void;
};

const Row = memo(
  function Row({
    it,
    index,
    who,
    open,
    focusable,
    enter,
    on,
  }: {
    it: Item;
    index: number;
    who: { name: string; color?: string; busy: boolean };
    open: boolean;
    focusable: boolean;
    enter: number | undefined;
    on: React.RefObject<RowHandle>;
  }) {
    const call = it.c;
    const [enterDelay] = useState(enter);
    const tries = (call.retries ?? []).filter((t) => num(t.start) !== undefined);
    const state = call.status === "failed" ? "failed" : it.retried ? "retried" : call.status;
    const sizeLabel =
      call.kind === "llm"
        ? it.tokens > 0
          ? `${formatTokens(it.tokens)} tok`
          : undefined
        : num(call.bytes) === undefined
          ? undefined
          : formatBytes(call.bytes);
    const badge =
      call.status === "failed"
        ? String(call.code ?? "Error")
        : it.retried
          ? `×${tries.length + 1}`
          : undefined;
    return (
      <div
        ref={(el) => on.current?.el(call.id, el)}
        className="ui-tcnc__row"
        role="row"
        aria-rowindex={index + 2}
        aria-selected={open}
        aria-label={`${callName(call)}${call.detail ? ` ${call.detail}` : ""}, ${call.kind === "llm" ? "LLM call" : "Tool call"} by ${who.name}, ${STATUS_LABELS[call.status]}${call.code === undefined ? "" : ` ${call.code}`}${it.retried ? `, retried ${tries.length}×` : ""}, ${formatDuration(it.dur)}`}
        tabIndex={focusable ? 0 : -1}
        data-kind={call.kind}
        data-state={state}
        data-open={open ? "" : undefined}
        data-enter={enterDelay === undefined ? undefined : ""}
        style={{ top: index * ROW, animationDelay: enterDelay ? `${enterDelay}ms` : undefined }}
        onClick={() => on.current?.click(call.id)}
        onFocus={(e) => e.target === e.currentTarget && on.current?.focus(call.id)}
        onKeyDown={(e) => on.current?.key(e, call.id)}
      >
        <span className="ui-tcnc__cell ui-tcnc__state" role="gridcell" aria-hidden="true">
          <span className="ui-tcnc__dot" data-state={state} />
        </span>
        <span className="ui-tcnc__cell ui-tcnc__name" role="gridcell">
          <span className="ui-tcnc__icon">
            {call.icon ??
              (call.kind === "llm" ? (
                <AgentMark id={call.agent} color={who.color} busy={it.running} />
              ) : (
                <span className="ui-tcnc__swatch" />
              ))}
          </span>
          <span className="ui-tcnc__label" title={`${callName(call)}${call.detail ? ` · ${call.detail}` : ""}`}>
            <span className="ui-tcnc__title" dir="auto" data-live={call.status === "running" ? "" : undefined}>
              {callName(call)}
            </span>
            {call.detail && (
              <span className="ui-tcnc__detail" dir="auto">
                {call.detail}
              </span>
            )}
          </span>
          {badge && (
            <span className="ui-tcnc__badge" data-state={state}>
              {badge}
            </span>
          )}
        </span>
        <span className="ui-tcnc__cell ui-tcnc__agent" role="gridcell" data-col="agent" title={who.name}>
          <AgentMark id={call.agent} color={who.color} busy={who.busy} />
          <span dir="auto">{who.name}</span>
        </span>
        <span className="ui-tcnc__cell ui-tcnc__num" role="gridcell" data-col="size" data-none={sizeLabel ? undefined : ""}>
          {sizeLabel ?? "–"}
        </span>
        <span className="ui-tcnc__cell ui-tcnc__num" role="gridcell" data-col="time">
          <span className="ui-tcnc__amount" data-live={it.running ? "" : undefined}>
            {formatDuration(it.dur)}
          </span>
        </span>
        <span className="ui-tcnc__cell ui-tcnc__track" role="gridcell" aria-hidden="true">
          {tries.map((t, i) => {
            const nextStart = i + 1 < tries.length ? (tries[i + 1].start as number) : it.start;
            const tryEnd = (t.start as number) + pos(t.duration);
            return (
              <span key={i}>
                <span className="ui-tcnc__try" style={{ "--s": t.start, "--w": pos(t.duration) } as Vars} />
                {nextStart > tryEnd && (
                  <span className="ui-tcnc__gap" style={{ "--s": tryEnd, "--w": nextStart - tryEnd } as Vars} />
                )}
              </span>
            );
          })}
          {it.q > 0 && <span className="ui-tcnc__queue" style={{ "--s": it.start, "--w": it.q } as Vars} />}
          {call.status !== "queued" && (
            <span
              className="ui-tcnc__bar"
              data-kind={call.kind}
              data-status={call.status}
              style={
                {
                  "--s": it.start + it.q,
                  "--w": it.w + it.rest,
                  "--wp": `${it.w + it.rest > 0 ? (it.w / (it.w + it.rest)) * 100 : 0}%`,
                  animationDelay: enterDelay ? `${enterDelay + 60}ms` : undefined,
                } as Vars
              }
            />
          )}
        </span>
      </div>
    );
  },
  (a, b) =>
    a.it.c === b.it.c &&
    a.it.dur === b.it.dur &&
    a.index === b.index &&
    a.open === b.open &&
    a.focusable === b.focusable &&
    a.who.name === b.who.name &&
    a.who.color === b.who.color &&
    a.who.busy === b.who.busy &&
    a.on === b.on,
);

const CodeBlock = memo(function CodeBlock({ text, bad, label }: { text: string; bad?: boolean; label: string }) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const truncated = !showAll && text.length > MAX_CODE;
  const shown = truncated ? text.slice(0, MAX_CODE) : text;
  return (
    <div className="ui-tcnc__code" data-bad={bad ? "" : undefined}>
      <pre tabIndex={0} aria-label={label}>
        <code>{text.length > 200000 ? shown : highlightJson(shown)}</code>
        {truncated && "\n…"}
      </pre>
      <button
        type="button"
        className="ui-tcnc__copy"
        aria-label={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
        onClick={() => {
          navigator.clipboard?.writeText(text).then(
            () => setCopied(true),
            () => undefined,
          );
        }}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
      {truncated && (
        <button type="button" className="ui-tcnc__more" onClick={() => setShowAll(true)}>
          Show all {formatBytes(text.length)}
        </button>
      )}
    </div>
  );
});

export function ToolCallsNetwork({
  calls,
  agents = [],
  now,
  startedAt,
  live,
  openId,
  defaultOpenId = null,
  onOpenChange,
  rows = 12,
  title = "Tool calls",
  className,
}: ToolCallsNetworkProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const rowEls = useRef(new Map<string, HTMLDivElement>());

  const ROWS = Math.max(3, Math.round(num(rows) ?? 12));
  const hasPending = calls.some((c) => c.status === "running" || c.status === "queued");
  const isLive = live ?? hasPending;
  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    if (now !== undefined || startedAt === undefined || !isLive) return;
    const timer = window.setInterval(() => setTick(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [isLive, now, startedAt]);

  const maxEnd = Math.max(0, ...calls.map((c) => num(c.end) ?? num(c.start) ?? 0));
  const nowMs = Math.max(0, num(now) ?? (startedAt !== undefined && isLive ? tick - startedAt : maxEnd));
  const items = calls.map((c, i) => normalizeCall(c, i, nowMs));
  const busyAgents = new Set(items.filter((it) => it.running).map((it) => it.c.agent));

  const agentCache = useRef(new Map<string, { name: string; color?: string; busy: boolean }>());
  const agentOf = (id: string) => {
    const index = agents.findIndex((a) => a.id === id);
    const found = agents[index];
    const next = {
      name: found?.name?.trim() || id || "Agent",
      color: found?.color ?? (index > 0 ? MARK_COLORS[(index - 1) % MARK_COLORS.length] : undefined),
      busy: busyAgents.has(id),
    };
    const prev = agentCache.current.get(id);
    if (prev && prev.name === next.name && prev.color === next.color && prev.busy === next.busy) return prev;
    agentCache.current.set(id, next);
    return next;
  };

  const horizon = Math.max(isLive ? nowMs : 0, ...items.map((it) => it.end));
  const target = Math.max(10 * MS, horizon * 1.08);
  const timeWindow = WINDOWS.find((w) => w >= target) ?? Math.ceil(target / 864e5) * 864e5;

  const [stripWidth, setStripWidth] = useState(0);
  const tickTarget = Math.min(8, Math.max(2, Math.round((stripWidth || 600) / 110)));
  const step = STEPS.find((s) => timeWindow / s <= tickTarget) ?? timeWindow / tickTarget;
  const ticks: number[] = [];
  for (let t = step; t < timeWindow - step * 0.35 && ticks.length < 12; t += step) ticks.push(t);

  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [brush, setBrush] = useState<[number, number] | null>(null);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "start", dir: 1 });

  const needle = query.trim().toLowerCase();
  const matchesQuery = (it: Item) =>
    !needle ||
    [
      callName(it.c),
      it.c.detail,
      agentOf(it.c.agent).name,
      it.c.code === undefined ? "" : String(it.c.code),
    ].some((v) => v?.toLowerCase().includes(needle));
  const inBrush = (it: Item) => !brush || (it.first <= brush[1] && it.end >= brush[0]);
  const matchesFilter = (it: Item, id: string) =>
    id === "all" ||
    (id === "llm"
      ? it.c.kind === "llm"
      : id === "tool"
        ? it.c.kind === "tool"
        : id === "errors"
          ? it.failed
          : it.retried);

  const filterCounts = Object.fromEntries(
    FILTERS.map((f) => [f.id, items.filter((it) => matchesFilter(it, f.id)).length]),
  ) as Record<string, number>;

  const filtered = items.filter((it) => matchesFilter(it, filter) && matchesQuery(it) && inBrush(it));
  const sortValue = (it: Item) => (sort.key === "time" ? it.dur : sort.key === "size" ? it.size : it.first);
  const sorted =
    sort.key === "name"
      ? [...filtered].sort((a, b) => sort.dir * callName(a.c).localeCompare(callName(b.c)) || a.i - b.i)
      : [...filtered].sort(
          (a, b) => sort.dir * (sortValue(a) - sortValue(b)) || sort.dir * (a.first - b.first) || a.i - b.i,
        );
  const defaultOrder = sort.key === "start" && sort.dir === 1;
  const cycleSort = (key: string) =>
    setSort((prev) =>
      prev.key === key
        ? key === "start" && prev.dir === -1
          ? { key: "start", dir: 1 }
          : { key, dir: prev.dir === 1 ? -1 : 1 }
        : { key, dir: key === "time" || key === "size" ? -1 : 1 },
    );

  // Animated timeline window (range/from/span CSS vars).
  const pinnedRef = useRef(true);
  const shrink = isLive && !brush && timeWindow > LIVE_WINDOW && pinnedRef.current;
  const span = brush ? Math.max(1, brush[1] - brush[0]) : shrink ? LIVE_WINDOW : timeWindow;
  const from = brush ? brush[0] : shrink ? Math.max(0, nowMs + LIVE_WINDOW * 0.08 - LIVE_WINDOW) : 0;
  const animRef = useRef([timeWindow, from, span]);
  const targetRef = useRef([timeWindow, from, span]);
  targetRef.current = [timeWindow, from, span];
  const rafRef = useRef(0);
  const lastAnimRef = useRef(0);
  const firstAnimRef = useRef(true);
  const draggingRef = useRef(false);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const apply = (v: number[]) => {
      animRef.current = v;
      root.style.setProperty("--ui-tcnc-range", String(v[0]));
      root.style.setProperty("--ui-tcnc-from", String(v[1]));
      root.style.setProperty("--ui-tcnc-span", String(v[2]));
    };
    if (firstAnimRef.current || prefersReducedMotion() || draggingRef.current || document.hidden) {
      firstAnimRef.current = false;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      apply(targetRef.current);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!rafRef.current || performance.now() - lastAnimRef.current < 500) return;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      apply(targetRef.current);
    }, 600);
    const clear = () => window.clearTimeout(timer);
    if (rafRef.current && performance.now() - lastAnimRef.current < 400) return clear;
    cancelAnimationFrame(rafRef.current);
    let start = performance.now();
    lastAnimRef.current = start;
    const frame = (t: number) => {
      lastAnimRef.current = performance.now();
      const ease = 1 - Math.exp(-Math.max(0, t - start) / 110);
      start = t;
      const current = animRef.current;
      const goal = targetRef.current;
      const next = current.map((v, i) => v + (goal[i] - v) * ease);
      const settled = next.every((v, i) => Math.abs(v - goal[i]) < Math.max(1, goal[i] / 4000));
      apply(settled ? goal : next);
      rafRef.current = settled ? 0 : requestAnimationFrame(frame);
    };
    rafRef.current = requestAnimationFrame(frame);
    return clear;
  }, [timeWindow, from, span]);
  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  // Lane packing for the overview strip.
  const laneMap = useRef(new Map<string, number>());
  const laneEnds: number[] = [];
  const pad = timeWindow / 160;
  const byFirst = [...items].sort((a, b) => a.first - b.first || a.i - b.i);
  const laneOf = new Map<string, number>();
  for (const it of byFirst) {
    let lane = laneMap.current.get(it.c.id);
    if (lane === undefined || (laneEnds[lane] ?? -Infinity) > it.first) {
      lane = laneEnds.findIndex((end) => end <= it.first);
      if (lane < 0) lane = laneEnds.length;
      laneMap.current.set(it.c.id, lane);
    }
    laneEnds[lane] = it.running ? Infinity : Math.max(laneEnds[lane] ?? 0, it.end + pad);
    laneOf.set(it.c.id, lane);
  }
  if (laneMap.current.size > items.length * 2 + 64)
    for (const id of [...laneMap.current.keys()]) if (!laneOf.has(id)) laneMap.current.delete(id);
  const laneCount = Math.max(4, laneEnds.length);

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const observer = new ResizeObserver(() => setStripWidth(strip.offsetWidth));
    observer.observe(strip);
    return () => observer.disconnect();
  }, []);

  // Time-range brush.
  const dragRef = useRef<{ mode: "new" | "a" | "b" | "move"; x0: number; t0: number; was: [number, number] | null } | null>(null);
  const timeAt = (clientX: number) => {
    const rect = stripRef.current!.getBoundingClientRect();
    return clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1) * animRef.current[0];
  };
  const pxPerMs = () => (stripRef.current?.getBoundingClientRect().width ?? 1) / Math.max(1, animRef.current[0]);
  const minSpan = timeWindow / 60;
  const onStripDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const t = timeAt(e.clientX);
    const threshold = 8 / pxPerMs();
    let mode: "new" | "a" | "b" | "move" = "new";
    if (brush && Math.abs(t - brush[0]) <= threshold) mode = "a";
    else if (brush && Math.abs(t - brush[1]) <= threshold) mode = "b";
    else if (brush && t > brush[0] && t < brush[1]) mode = "move";
    dragRef.current = { mode, x0: e.clientX, t0: t, was: brush };
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onStripMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const t = timeAt(e.clientX);
    const range = animRef.current[0];
    if (drag.mode === "new") {
      if (Math.abs(e.clientX - drag.x0) < 4) return;
      setBrush([Math.min(drag.t0, t), Math.max(drag.t0, t)]);
    } else if (drag.mode === "move" && drag.was) {
      const width = drag.was[1] - drag.was[0];
      const start = clamp(drag.was[0] + (t - drag.t0), 0, range - width);
      setBrush([start, start + width]);
    } else if (drag.was) {
      const [a, b] = drag.mode === "a" ? [t, drag.was[1]] : [drag.was[0], t];
      setBrush([Math.min(a, b), Math.max(a, b)]);
    }
  };
  const onStripUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    draggingRef.current = false;
    if (!drag) return;
    if (drag.mode === "new" && Math.abs(e.clientX - drag.x0) < 4) return setBrush(null);
    setBrush((prev) =>
      prev && prev[1] - prev[0] < minSpan ? [prev[0], Math.min(animRef.current[0], prev[0] + minSpan)] : prev,
    );
  };
  const onStripKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const stepMs = timeWindow / 50;
    if (e.key === "Escape" || e.key === "Backspace" || e.key === "Delete")
      return brush ? (e.preventDefault(), setBrush(null)) : undefined;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const dir = e.key === "ArrowLeft" ? -1 : 1;
    const base: [number, number] = brush ?? [0, timeWindow / 5];
    if (!brush) return setBrush(base);
    if (e.shiftKey) return setBrush([base[0], clamp(base[1] + dir * stepMs, base[0] + minSpan, timeWindow)]);
    const width = base[1] - base[0];
    const start = clamp(base[0] + dir * stepMs, 0, timeWindow - width);
    setBrush([start, start + width]);
  };

  // Open call details.
  const [ownOpen, setOwnOpen] = useState<string | null>(defaultOpenId);
  const open = openId === undefined ? ownOpen : openId;
  const openItem = open ? items.find((it) => it.c.id === open) : undefined;
  const setOpen = (id: string | null) => {
    setOwnOpen(id);
    onOpenChange?.(id, id ? calls.find((c) => c.id === id) : undefined);
  };
  const [tab, setTab] = useState<string>("request");
  const [closing, setClosing] = useState<Item | null>(null);
  const prevOpenRef = useRef<Item | undefined>(undefined);
  useLayoutEffect(() => {
    const prev = prevOpenRef.current;
    prevOpenRef.current = openItem;
    if (prev && !openItem && !prefersReducedMotion()) {
      setClosing(prev);
      const timer = window.setTimeout(() => setClosing(null), 180);
      return () => window.clearTimeout(timer);
    }
    if (openItem) setClosing(null);
  }, [openItem?.c.id]);
  const panelItem = openItem ?? closing ?? undefined;

  const [wide, setWide] = useState(true);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => setWide(root.offsetWidth > 480));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Auto-scroll / new-call tracking.
  const [scrollTop, setScrollTop] = useState(0);
  const atBottomRef = useRef(true);
  const cooldownRef = useRef(0);
  const [newIds, setNewIds] = useState<string[]>([]);
  const isAtBottom = (el: HTMLDivElement) => el.scrollHeight - el.scrollTop - el.clientHeight < ROW / 2;
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    setScrollTop(el.scrollTop);
    const bottom = isAtBottom(el);
    if (performance.now() < cooldownRef.current && !bottom) return;
    atBottomRef.current = bottom;
    if (bottom) setNewIds((ids) => (ids.length ? [] : ids));
  };
  const scrollToBottom = (smooth: boolean) => {
    const el = scrollRef.current;
    if (!el) return;
    cooldownRef.current = performance.now() + 700;
    atBottomRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth && !prefersReducedMotion() ? "smooth" : "auto" });
    setNewIds([]);
  };
  const knownIdsRef = useRef<Set<string> | null>(null);
  const newAtRef = useRef(new Map<string, number>());
  const mountedAtRef = useRef(0);
  const callIds = calls.map((c) => c.id);
  const idsKey = callIds.join("");
  useLayoutEffect(() => {
    if (!knownIdsRef.current) {
      knownIdsRef.current = new Set(callIds);
      mountedAtRef.current = performance.now();
      if (defaultOrder) scrollToBottom(false);
      return;
    }
    const fresh = callIds.filter((id) => !knownIdsRef.current!.has(id));
    knownIdsRef.current = new Set(callIds);
    if (!fresh.length) return;
    const stamp = performance.now();
    for (const id of fresh) newAtRef.current.set(id, stamp);
    for (const [id, at] of newAtRef.current) if (stamp - at > 2000) newAtRef.current.delete(id);
    const shown = fresh.filter((id) => sorted.some((it) => it.c.id === id));
    if (shown.length && defaultOrder && scrollRef.current) {
      if (atBottomRef.current && !prevOpenRef.current) scrollToBottom(true);
      else setNewIds((ids) => [...ids, ...shown.filter((id) => !ids.includes(id))]);
    }
  }, [idsKey]);
  const viewKey = `${filter}|${needle}|${brush ? "b" : ""}|${sort.key}${sort.dir}`;
  const viewKeyRef = useRef(viewKey);
  useLayoutEffect(() => {
    if (viewKeyRef.current === viewKey) return;
    viewKeyRef.current = viewKey;
    setNewIds([]);
    const el = scrollRef.current;
    if (el) {
      if (defaultOrder) scrollToBottom(false);
      else {
        atBottomRef.current = false;
        el.scrollTop = 0;
      }
    }
  });
  const defaultOrderRef = useRef(defaultOrder);
  defaultOrderRef.current = defaultOrder;
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let height = el.clientHeight;
    const observer = new ResizeObserver(() => {
      if (el.clientHeight !== height && atBottomRef.current && defaultOrderRef.current)
        el.scrollTop = el.scrollHeight;
      height = el.clientHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  pinnedRef.current = atBottomRef.current && defaultOrder;

  // Virtualized rows.
  const total = sorted.length;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW) - 6);
  const endIdx = Math.min(total, Math.ceil((scrollTop + ROWS * ROW) / ROW) + 6);
  const [focusId, setFocusId] = useState<string | null>(null);
  const focusIdx = sorted.findIndex((it) => it.c.id === focusId);
  const focusIndex = focusIdx >= 0 ? focusIdx : clamp(Math.ceil(scrollTop / ROW), 0, Math.max(0, total - 1));
  const focusRowId = sorted[focusIndex]?.c.id;
  const focusRef = useRef<string | null>(null);
  const revealRow = (index: number) => {
    const el = scrollRef.current;
    if (!el) return;
    const top = index * ROW;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW - el.clientHeight;
    setScrollTop(el.scrollTop);
  };
  const moveFocus = (index: number) => {
    const it = sorted[clamp(index, 0, sorted.length - 1)];
    if (!it) return;
    setFocusId(it.c.id);
    revealRow(sorted.indexOf(it));
    focusRef.current = it.c.id;
    if (openItem) setOpen(it.c.id);
  };
  useLayoutEffect(() => {
    const id = focusRef.current;
    if (!id) return;
    const el = rowEls.current.get(id);
    if (el) {
      focusRef.current = null;
      el.focus({ preventScroll: true });
    }
  });
  const toggleOpen = (id: string) => {
    setFocusId(id);
    setOpen(open === id ? null : id);
  };
  const closeAndFocus = (id: string) => {
    setOpen(null);
    const index = sorted.findIndex((it) => it.c.id === id);
    if (index < 0) return;
    setFocusId(id);
    revealRow(index);
    focusRef.current = id;
  };
  const tabFocusRef = useRef(false);
  useEffect(() => {
    if (tabFocusRef.current && openItem) {
      tabFocusRef.current = false;
      panelRef.current?.querySelector<HTMLElement>("[role='tab'][aria-selected='true']")?.focus();
    }
  });
  const handle = useRef<RowHandle>({
    click: (id) => toggleOpen(id),
    focus: (id) => setFocusId(id),
    key: (e, id) => {
      if (e.target !== e.currentTarget) return;
      const index = sorted.findIndex((it) => it.c.id === id);
      const page = ROWS - 1;
      const actions: Record<string, () => void> = {
        ArrowDown: () => moveFocus(index + 1),
        ArrowUp: () => moveFocus(index - 1),
        PageDown: () => moveFocus(index + page),
        PageUp: () => moveFocus(index - page),
        Home: () => moveFocus(0),
        End: () => moveFocus(total - 1),
        Enter: () => {
          if (!wide && open !== id) tabFocusRef.current = true;
          toggleOpen(id);
        },
        " ": () => toggleOpen(id),
        Escape: () => open && setOpen(null),
      };
      if (actions[e.key]) {
        e.preventDefault();
        actions[e.key]();
      }
    },
    el: (id, el) => {
      if (el) rowEls.current.set(id, el);
      else rowEls.current.delete(id);
    },
  });
  const slice = sorted.slice(startIdx, endIdx);
  if (focusRowId && focusIndex < startIdx) slice.unshift(sorted[focusIndex]);
  if (focusRowId && focusIndex >= endIdx) slice.push(sorted[focusIndex]);
  const age = performance.now() - mountedAtRef.current;
  const enterDelay = (it: Item, offset: number): number | undefined => {
    if (!knownIdsRef.current || age < 50) return Math.min(360, offset * 22);
    const stamped = newAtRef.current.get(it.c.id);
    return stamped !== undefined && performance.now() - stamped < 900 ? 0 : undefined;
  };

  const failedCount = items.filter((it) => it.failed).length;
  const allTokens = items.reduce((sum, it) => sum + it.tokens, 0);
  const shownTokens = filtered.reduce((sum, it) => sum + it.tokens, 0);
  const isFiltered = filtered.length !== items.length;
  const totalMs = isLive
    ? nowMs
    : Math.max(0, ...items.map((it) => it.end)) - Math.min(0, ...items.map((it) => it.first));
  const shownFailed = isFiltered ? filtered.filter((it) => it.failed).length : failedCount;
  const stats = [
    {
      id: "calls",
      icon: <CallsIcon />,
      text: isFiltered
        ? `${filtered.length.toLocaleString("en-US")}/${items.length.toLocaleString("en-US")}`
        : items.length.toLocaleString("en-US"),
      unit: items.length === 1 ? "call" : "calls",
    },
    { id: "failed", icon: <FailedIcon />, text: `${shownFailed.toLocaleString("en-US")} failed`, bad: shownFailed > 0 },
    { id: "tokens", icon: <TokensIcon />, text: formatTokens(isFiltered ? shownTokens : allTokens), unit: "tokens" },
    { id: "time", icon: <TimeIcon />, text: formatDuration(totalMs), live: isLive },
  ];

  const renderPanel = (it: Item) => {
    const call = it.c;
    const agent = agentOf(call.agent);
    const tries = (call.retries ?? []).filter((t) => num(t.start) !== undefined);
    const request = pretty(call.request);
    const response = pretty(call.response);
    const phaseName = call.kind === "llm" ? "Streaming" : "Tool exec";
    const phases = [
      { id: "queued", label: "Queued", ms: it.q, at: it.start },
      ...(call.kind === "llm"
        ? [{ id: "waiting", label: "Waiting (TTFT)", ms: it.w, at: it.start + it.q }]
        : []),
      {
        id: call.kind === "llm" ? "streaming" : "exec",
        label: phaseName,
        ms: it.rest,
        at: it.start + it.q + it.w,
      },
    ];
    const totalFor = Math.max(1, it.dur);
    const tokPerSec =
      call.kind === "llm" && it.rest > 300 && pos(call.tokensOut) > 0
        ? Math.round(pos(call.tokensOut) / (it.rest / MS))
        : undefined;
    const meta = [
      call.kind === "llm" ? "LLM call" : "Tool call",
      agent.name,
      call.code === undefined ? undefined : String(call.code),
      formatDuration(it.dur),
    ]
      .filter(Boolean)
      .join(" · ");
    const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      const index = TABS.findIndex((t) => t.id === tab);
      const next =
        e.key === "ArrowRight"
          ? index + 1
          : e.key === "ArrowLeft"
            ? index - 1
            : e.key === "Home"
              ? 0
              : e.key === "End"
                ? TABS.length - 1
                : null;
      if (next === null) return;
      e.preventDefault();
      const id = TABS[(next + TABS.length) % TABS.length].id;
      setTab(id);
      panelRef.current?.querySelector<HTMLElement>(`#${uid}-tab-${id}`)?.focus();
    };
    return (
      <div
        ref={panelRef}
        className="ui-tcnc__panel"
        role="region"
        aria-label={`${callName(call)} details`}
        data-closing={openItem ? undefined : ""}
        onKeyDown={(e) => {
          e.key === "Escape" && (e.stopPropagation(), closeAndFocus(call.id));
        }}
      >
        <div className="ui-tcnc__panel-head">
          <span className="ui-tcnc__icon ui-tcnc__icon--lg">
            {call.icon ??
              (call.kind === "llm" ? (
                <AgentMark id={call.agent} color={agent.color} busy={it.running} />
              ) : (
                <span className="ui-tcnc__swatch" data-kind={call.kind} />
              ))}
          </span>
          <span className="ui-tcnc__panel-who">
            <span className="ui-tcnc__panel-name" dir="auto" title={callName(call)}>
              {callName(call)}
              {call.detail && <span> {call.detail}</span>}
            </span>
            <span className="ui-tcnc__panel-meta">{meta}</span>
          </span>
          <span className="ui-tcnc__pill" data-status={call.status}>
            {STATUS_LABELS[call.status]}
          </span>
          <button type="button" className="ui-tcnc__close" aria-label="Close details" onClick={() => closeAndFocus(call.id)}>
            <CloseIcon />
          </button>
        </div>
        <div className="ui-tcnc__tabs" role="tablist" aria-label="Call details">
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`${uid}-tab-${t.id}`}
              type="button"
              role="tab"
              className="ui-tcnc__seg"
              aria-selected={tab === t.id}
              aria-controls={`${uid}-tabpanel`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={onTabKey}
            >
              {t.label}
              {t.id === "retries" && tries.length > 0 && <span className="ui-tcnc__count">{tries.length}</span>}
            </button>
          ))}
        </div>
        <div
          className="ui-tcnc__panel-body"
          id={`${uid}-tabpanel`}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-${tab}`}
        >
          {tab === "request" &&
            (request ? (
              <CodeBlock text={request} label="Request" />
            ) : (
              <p className="ui-tcnc__empty-note">
                {call.status === "queued" ? "Not sent yet – the call is queued." : "No request body."}
              </p>
            ))}
          {tab === "response" &&
            (call.status === "failed" ? (
              <>
                {call.error && (
                  <p className="ui-tcnc__error" dir="auto">
                    {call.error}
                  </p>
                )}
                {response ? (
                  <CodeBlock text={response} label="Response" bad />
                ) : (
                  !call.error && <p className="ui-tcnc__empty-note">The call failed without a response.</p>
                )}
              </>
            ) : response ? (
              <CodeBlock text={response} label="Response" />
            ) : (
              <p className="ui-tcnc__empty-note">{it.running ? "Waiting for the response…" : "No response body."}</p>
            ))}
          {tab === "timing" && (
            <div className="ui-tcnc__timing">
              <span className="ui-tcnc__timing-start">Started at +{formatDuration(it.start)} into the run</span>
              {phases.map((phase) => (
                <div
                  key={phase.id}
                  className="ui-tcnc__phase"
                  data-phase={phase.id}
                  data-kind={call.kind}
                  data-status={call.status}
                >
                  <span className="ui-tcnc__phase-label">{phase.label}</span>
                  <span className="ui-tcnc__phase-track">
                    <span
                      className="ui-tcnc__phase-bar"
                      style={{ "--a": (phase.at - it.start) / totalFor, "--b": phase.ms / totalFor } as Vars}
                    />
                  </span>
                  <span className="ui-tcnc__phase-ms">
                    <span
                      className="ui-tcnc__amount"
                      data-live={
                        it.running && phase.ms === phases[phases.length - 1].ms && phase.id === phases[phases.length - 1].id
                          ? ""
                          : undefined
                      }
                    >
                      {formatDuration(phase.ms)}
                    </span>
                  </span>
                </div>
              ))}
              <div className="ui-tcnc__phase ui-tcnc__phase--total">
                <span className="ui-tcnc__phase-label">Total</span>
                <span className="ui-tcnc__phase-note">
                  {call.kind === "llm" && it.tokens > 0
                    ? `${formatTokens(call.tokensIn)} in · ${formatTokens(call.tokensOut)} out${tokPerSec ? ` · ${formatTokens(tokPerSec)} tok/s` : ""}`
                    : call.kind === "tool" && num(call.bytes) !== undefined
                      ? formatBytes(call.bytes)
                      : ""}
                </span>
                <span className="ui-tcnc__phase-ms">{formatDuration(it.dur)}</span>
              </div>
            </div>
          )}
          {tab === "retries" &&
            (tries.length ? (
              <ol className="ui-tcnc__tries">
                {[
                  ...tries.map((t) => ({
                    start: t.start as number,
                    duration: pos(t.duration),
                    code: t.code,
                    error: t.error,
                    last: false,
                  })),
                  {
                    start: it.start,
                    duration: it.dur,
                    code: call.code,
                    error: call.status === "failed" ? call.error : undefined,
                    last: true,
                  },
                ].map((entry, i, all) => {
                  const next = all[i + 1];
                  const waited = next ? next.start - (entry.start + entry.duration) : 0;
                  const bad = !entry.last || call.status === "failed";
                  return (
                    <li key={i}>
                      <span className="ui-tcnc__try-n">{i + 1}</span>
                      <span className="ui-tcnc__try-main">
                        <span className="ui-tcnc__try-line">
                          <span className="ui-tcnc__badge" data-state={bad ? (entry.last ? "failed" : "retried") : "ok"}>
                            {entry.code ?? (bad ? "Error" : entry.last && it.running ? "…" : "OK")}
                          </span>
                          <span className="ui-tcnc__try-what" dir="auto">
                            {entry.error ??
                              (entry.last
                                ? it.running
                                  ? "In flight"
                                  : call.status === "failed"
                                    ? "Failed"
                                    : "Went through"
                                : "Failed")}
                          </span>
                        </span>
                        <span className="ui-tcnc__try-when">
                          +{formatDuration(entry.start)} · took {formatDuration(entry.duration)}
                          {waited > 0 ? ` · waited ${formatDuration(waited)}` : ""}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="ui-tcnc__empty-note">No retries – it went through on the first try.</p>
            ))}
        </div>
      </div>
    );
  };

  const tickEls = ticks.map((t) => (
    <span key={t} className="ui-tcnc__tick" style={{ "--v": t } as Vars}>
      <span>{formatAxis(t)}</span>
    </span>
  ));

  const headCell = (key: string | null, label: string, col?: string) => {
    if (!key)
      return (
        <span className="ui-tcnc__th" role="columnheader" data-col={col}>
          {label}
        </span>
      );
    const active = sort.key === key;
    return (
      <span
        className="ui-tcnc__th"
        role="columnheader"
        data-col={col}
        aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
      >
        <button
          type="button"
          className="ui-tcnc__sort"
          data-on={active ? "" : undefined}
          data-dir={sort.dir === 1 ? "up" : "down"}
          onClick={() => cycleSort(key)}
        >
          {label}
          <ChevronIcon />
        </button>
      </span>
    );
  };

  return (
    <div
      ref={rootRef}
      className={["ui-tcnc", className].filter(Boolean).join(" ")}
      data-live={isLive ? "" : undefined}
      data-panel={openItem ? "" : undefined}
      style={{ "--ui-tcnc-at": nowMs, "--ui-tcnc-rows": ROWS } as Vars}
    >
      <div className="ui-tcnc__toolbar">
        <div
          className="ui-tcnc__filters"
          role="radiogroup"
          aria-label="Show"
          onKeyDown={(e) => {
            const index = FILTERS.findIndex((f) => f.id === filter);
            const next =
              e.key === "ArrowRight" || e.key === "ArrowDown"
                ? index + 1
                : e.key === "ArrowLeft" || e.key === "ArrowUp"
                  ? index - 1
                  : null;
            if (next === null) return;
            e.preventDefault();
            const id = FILTERS[(next + FILTERS.length) % FILTERS.length].id;
            setFilter(id);
            e.currentTarget.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
          }}
        >
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              data-id={f.id}
              className="ui-tcnc__seg"
              aria-checked={filter === f.id}
              tabIndex={filter === f.id ? 0 : -1}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="ui-tcnc__count">{filterCounts[f.id].toLocaleString("en-US")}</span>
            </button>
          ))}
        </div>
        <label className="ui-tcnc__search">
          <SearchIcon />
          <input
            type="search"
            placeholder="Filter calls"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter calls by name or agent"
            onKeyDown={(e) => e.key === "Escape" && query && (e.preventDefault(), setQuery(""))}
          />
          {query && (
            <button type="button" className="ui-tcnc__clear" aria-label="Clear filter" onClick={() => setQuery("")}>
              <CloseIcon size={12} />
            </button>
          )}
        </label>
      </div>
      <div className="ui-tcnc__overview">
        <div
          ref={stripRef}
          className="ui-tcnc__strip"
          role="group"
          tabIndex={0}
          aria-label={
            brush
              ? `Time range ${formatAxis(brush[0])} to ${formatAxis(brush[1])} – arrows move it, Shift arrows resize it, Escape clears it`
              : "Timeline – drag to pick a time range, or press an arrow key"
          }
          data-brush={brush ? "" : undefined}
          onPointerDown={onStripDown}
          onPointerMove={onStripMove}
          onPointerUp={onStripUp}
          onPointerCancel={onStripUp}
          onKeyDown={onStripKey}
        >
          <div className="ui-tcnc__bins" aria-hidden="true">
            {tickEls}
            {byFirst.map((it) => (
              <span
                key={it.c.id}
                className="ui-tcnc__line"
                data-kind={it.c.kind}
                data-status={it.failed ? "failed" : it.running ? "running" : undefined}
                style={
                  {
                    "--s": it.first,
                    "--w": it.end - it.first,
                    "--l": laneOf.get(it.c.id) ?? 0,
                    "--n": laneCount,
                  } as Vars
                }
              />
            ))}
            {shrink && <span className="ui-tcnc__window" />}
            {isLive && <span className="ui-tcnc__now" />}
          </div>
          {brush && (
            <>
              <span className="ui-tcnc__shade" data-side="a" style={{ "--a": brush[0], "--b": brush[1] } as Vars} aria-hidden="true" />
              <span className="ui-tcnc__shade" data-side="b" style={{ "--a": brush[0], "--b": brush[1] } as Vars} aria-hidden="true" />
              <span className="ui-tcnc__brush" style={{ "--a": brush[0], "--b": brush[1] } as Vars} aria-hidden="true">
                <span className="ui-tcnc__grip" data-side="a" />
                <span className="ui-tcnc__grip" data-side="b" />
              </span>
            </>
          )}
        </div>
        {brush && (
          <button
            type="button"
            className="ui-tcnc__chip"
            onClick={() => setBrush(null)}
            aria-label={`Clear time range ${formatAxis(brush[0])} to ${formatAxis(brush[1])}`}
          >
            <span>
              {formatAxis(brush[0])} – {formatAxis(brush[1])}
            </span>
            <span className="ui-tcnc__chip-x">
              Clear
              <CloseIcon size={11} />
            </span>
          </button>
        )}
      </div>
      <div className="ui-tcnc__body">
        <div className="ui-tcnc__grid" role="treegrid" aria-label={title} aria-rowcount={total + 1} aria-colcount={6}>
          <div className="ui-tcnc__head" role="row" aria-rowindex={1}>
            <span className="ui-tcnc__th" role="columnheader" aria-label="Status" />
            {headCell("name", "Name")}
            {headCell(null, "Agent", "agent")}
            {headCell("size", "Size", "size")}
            {headCell("time", "Time", "time")}
            <span
              className="ui-tcnc__th ui-tcnc__th--wf"
              role="columnheader"
              aria-sort={sort.key === "start" ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
            >
              <button
                type="button"
                className="ui-tcnc__sort"
                data-on={sort.key === "start" ? "" : undefined}
                data-dir={sort.dir === 1 ? "up" : "down"}
                onClick={() => cycleSort("start")}
                aria-describedby={`${uid}-legend`}
              >
                Waterfall
                <ChevronIcon />
              </button>
            </span>
          </div>
          <div ref={scrollRef} className="ui-tcnc__scroll" role="rowgroup" onScroll={onScroll}>
            <div className="ui-tcnc__rows" style={{ height: total * ROW }}>
              {slice.map((it) => {
                const index = sorted.indexOf(it);
                return (
                  <Row
                    key={it.c.id}
                    it={it}
                    index={index}
                    who={agentOf(it.c.agent)}
                    open={open === it.c.id}
                    focusable={focusRowId === it.c.id}
                    enter={enterDelay(it, index - startIdx)}
                    on={handle}
                  />
                );
              })}
            </div>
            {total === 0 && (
              <div className="ui-tcnc__empty">
                {items.length === 0 ? (
                  <>
                    <b>No calls yet</b>
                    <span>Calls show up here as the agents make them.</span>
                  </>
                ) : (
                  <>
                    <b>No calls match</b>
                    <button
                      type="button"
                      className="ui-tcnc__button"
                      onClick={() => {
                        setFilter("all");
                        setQuery("");
                        setBrush(null);
                      }}
                    >
                      Clear filters
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
        <span className="ui-tcnc__legend" id={`${uid}-legend`} role="tooltip">
          <span data-phase="queued">Queued</span>
          <span data-phase="waiting">Waiting / TTFT</span>
          <span data-phase="streaming">Streaming</span>
          <span data-phase="exec">Tool exec</span>
          <span data-phase="error">Failed</span>
        </span>
        {newIds.length > 0 && !openItem && (
          <button type="button" className="ui-tcnc__new" onClick={() => scrollToBottom(true)}>
            <ArrowDownIcon />
            {newIds.length.toLocaleString("en-US")}
            {` new`}
          </button>
        )}
        {panelItem && renderPanel(panelItem)}
      </div>
      <div className="ui-tcnc__foot">
        <span className="ui-tcnc__summary" aria-live="polite">
          {stats.map((stat) => (
            <span key={stat.id} className="ui-tcnc__stat" data-bad={stat.bad ? "" : undefined}>
              {stat.icon}
              <span className={stat.live ? "ui-tcnc__amount" : undefined} data-live={stat.live ? "" : undefined}>
                {stat.text}
                {stat.unit && (
                  <span className="ui-tcnc__unit">
                    {" "}
                    {stat.unit}
                  </span>
                )}
              </span>
            </span>
          ))}
        </span>
        {isLive && (
          <span className="ui-tcnc__pill ui-tcnc__live" data-status="running" title="Live">
            <span className="ui-tcnc__pulse" aria-hidden="true" />
            <span className="ui-tcnc__live-label">Live</span>
          </span>
        )}
      </div>
    </div>
  );
}
