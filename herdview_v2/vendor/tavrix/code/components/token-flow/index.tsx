/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Token Flow – where an agent's tokens and cost went, as a Sankey of cards: what filled the prompt,
 * which models read it, and what came of it.
 */

export type TokenApp = { name: string; path?: string; icon?: ReactNode; color?: string; tile?: string };
export type TokenSource = {
  id: string;
  label: string;
  kind?: string;
  color?: string;
  avatar?: string;
  file?: string;
  apps?: TokenApp[];
  total?: number;
};
export type TokenModel = { id: string; label: string; color?: string; price?: number; logo?: ReactNode };
export type TokenOutcome = { id: string; label: string; tone?: string; color?: string };
export type TokenLink = { from: string; to: string; tokens: number; cost?: number };

export type TokenFlowProps = {
  sources?: TokenSource[];
  models?: TokenModel[];
  outcomes?: TokenOutcome[];
  links?: TokenLink[];
  previous?: { tokens?: number; cost?: number };
  unit?: "tokens" | "cost";
  defaultUnit?: "tokens" | "cost";
  onUnitChange?: (unit: "tokens" | "cost") => void;
  streaming?: boolean;
  title?: string;
  height?: number;
  className?: string;
};

const KINDS = [`system`, `user`, `agent`, `tool`, `file`, `memory`] as const;
const TONES = [`delivered`, `retried`, `wasted`] as const;
const VAR = `--ui-tflc`;
const KIND_COLOR: Record<string, string> = {
  system: `var(${VAR}-k-system)`,
  user: `var(${VAR}-k-user)`,
  agent: `var(${VAR}-k-agent)`,
  tool: `var(${VAR}-k-tool)`,
  file: `var(${VAR}-k-file)`,
  memory: `var(${VAR}-k-memory)`,
};
const KIND_LABEL: Record<string, string> = {
  system: `System prompt`,
  user: `You`,
  agent: `Agent`,
  tool: `Tool results`,
  file: `Files`,
  memory: `Memory`,
};
const TONE_COLOR: Record<string, string> = {
  delivered: `var(${VAR}-t-delivered)`,
  retried: `var(${VAR}-t-retried)`,
  wasted: `var(${VAR}-t-wasted)`,
};

type Num = number | undefined | null;
const num = (v: Num): number => (typeof v === `number` && Number.isFinite(v) ? Math.max(0, v) : 0);
const str = (v: unknown): string => (typeof v === `string` ? v : ``);

const fmt = (v: number): string => {
  const n = Math.max(0, Math.round(v));
  return n < 1e3
    ? String(n)
    : n < 99950
      ? `${(n / 1e3).toFixed(1)}K`
      : n < 999500
        ? `${Math.round(n / 1e3)}K`
        : n < 999950000
          ? `${(n / 1e6).toFixed(1)}M`
          : `${(n / 1e9).toFixed(1)}B`;
};
const fmtK = (v: number): string => {
  const n = Math.max(0, Math.round(v));
  return n >= 1e3 && n < 1e6 ? `${Math.round(n / 1e3)}K` : fmt(n);
};
const money = (v: number): string => {
  const n = Math.max(0, v);
  return n === 0
    ? `$0`
    : n < 0.01
      ? `<$0.01`
      : n < 100
        ? `$${n.toFixed(2)}`
        : n < 1e4
          ? `$${Math.round(n).toLocaleString(`en-US`)}`
          : n < 1e6
            ? `$${(n / 1e3).toFixed(1).replace(/\.0$/, ``)}K`
            : `$${(n / 1e6).toFixed(1).replace(/\.0$/, ``)}M`;
};
const perK = (v: number): string => {
  const n = v / 1e3;
  return n <= 0 ? `–` : n < 1e-4 ? `<$0.0001` : `$${n.toFixed(n < 0.01 ? 4 : 3)}`;
};
const moneyShort = (v: number): string => {
  const n = Math.max(0, v);
  return n < 99.995 ? `$${n.toFixed(2)}` : money(n);
};
const pct = (v: number): string =>
  !Number.isFinite(v) || v <= 0
    ? `0%`
    : v < 0.01
      ? `<1%`
      : `${Math.round(v * 100)}%`;

const uniq = <T extends { id?: unknown }>(list: T[] | undefined | null): T[] =>
  (Array.isArray(list) ? list : []).filter(
    (item, at, all) =>
      !!item &&
      typeof item.id === `string` &&
      item.id !== `` &&
      all.findIndex((other) => other?.id === item.id) === at,
  );

// The header mark: a 3x3 dot grid. The busy pattern is derived from a stable hash so a given
// source always flickers the same way.
const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const BUSY_CELLS = ((seed: string) => {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const bits = (hash >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const on = (bits >> (row * 2)) & 1;
      return [on, (bits >> (row * 2 + 1)) & 1, on];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
})(`agent`);
const FULL_CELLS = [1, 1, 1, 1, 1, 1, 1, 1, 1];

const Mark = ({ cells = BUSY_CELLS, busy, color }: { cells?: number[]; busy?: boolean; color?: string }) => (
  <span
    className="ui-tflc__mark"
    data-busy={busy ? `` : undefined}
    style={color ? ({ "--ui-tflc-mark": color } as CSSProperties) : undefined}
    aria-hidden="true"
  >
    {cells.map((on, i) => (
      <i key={i} data-on={on ? `` : undefined} style={{ animationDelay: `${MARK_DELAYS[i]}ms` }} />
    ))}
  </span>
);

const GLYPH_PATHS: Record<string, ReactNode> = {
  brain: (
    <>
      <path d="M16.998 7.12652C17.3182 7.04393 17.654 7 18 7C20.2091 7 22 8.79086 22 11C22 13.2091 20.2091 15 18 15C17.6451 15 17.3009 14.9538 16.9733 14.867M16.998 7.12652C16.9993 7.08451 17 7.04233 17 7C17 4.79086 15.2091 3 13 3C11.0824 3 9.47994 4.34939 9.09041 6.15043M16.998 7.12652C16.9769 7.80763 16.7854 8.44584 16.4649 9M16.9733 14.867C16.9909 14.7472 17 14.6247 17 14.5C17 13.2905 16.1411 12.2816 15 12.05M16.9733 14.867C16.7957 16.0737 15.756 17 14.5 17H14C11.7909 17 10 18.7909 10 21M9.09041 6.15043C8.74377 6.05243 8.37801 6 8 6C5.79086 6 4 7.79086 4 10C4 10.3886 4.05542 10.7643 4.15878 11.1195M9.09041 6.15043C10.1015 6.43625 10.9498 7.10965 11.4649 8M4.15878 11.1195C2.9114 11.4832 2 12.6352 2 14C2 15.6569 3.34315 17 5 17C6.30622 17 7.41746 16.1652 7.82929 15M4.15878 11.1195C4.24921 11.4303 4.37632 11.7255 4.53513 12" />
      <path d="M11.8361 11.7435C11.3257 12.2353 10.453 12.3202 9.70713 11.9008C8.9612 11.4814 8.58031 10.6917 8.73535 10" />
    </>
  ),
  settings: (
    <>
      <path d="M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z" />
      <path d="M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z" />
    </>
  ),
  done: (
    <>
      <path d="M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z" />
      <path d="M8 12.5L10.5 15L16 9" />
    </>
  ),
  retry: (
    <>
      <path d="M16.3884 3L17.3913 3.97574C17.8393 4.41165 18.0633 4.62961 17.9844 4.81481C17.9056 5 17.5888 5 16.9552 5H9.19422C5.22096 5 2 8.13401 2 12C2 13.4872 2.47668 14.8662 3.2895 16" />
      <path d="M7.61156 21L6.60875 20.0243C6.16074 19.5883 5.93673 19.3704 6.01557 19.1852C6.09441 19 6.4112 19 7.04478 19H14.8058C18.779 19 22 15.866 22 12C22 10.5128 21.5233 9.13383 20.7105 8" />
    </>
  ),
  cancel: (
    <>
      <path d="M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z" />
      <path d="M14.9994 15L9 9M9.00064 15L15 9" />
    </>
  ),
  wrench: (
    <>
      <path d="M20.3584 13.3567C19.1689 14.546 16.9308 14.4998 13.4992 14.4998C11.2914 14.4998 9.50138 12.7071 9.50024 10.4993C9.50024 7.07001 9.454 4.83065 10.6435 3.64138C11.8329 2.45212 12.3583 2.50027 17.6274 2.50027C18.1366 2.49809 18.3929 3.11389 18.0329 3.47394L15.3199 6.18714C14.6313 6.87582 14.6294 7.99233 15.3181 8.68092C16.0068 9.36952 17.1234 9.36959 17.8122 8.68109L20.5259 5.96855C20.886 5.60859 21.5019 5.86483 21.4997 6.37395C21.4997 11.6422 21.5479 12.1675 20.3584 13.3567Z" />
      <path d="M13.5 14.5L7.32842 20.6716C6.22386 21.7761 4.433 21.7761 3.32843 20.6716C2.22386 19.567 2.22386 17.7761 3.32843 16.6716L9.5 10.5" />
      <path d="M5.50896 18.5H5.5" />
    </>
  ),
};

const Glyph = ({ name }: { name: string }) => (
  <svg className="ui-tflc__glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {GLYPH_PATHS[name]}
  </svg>
);

const EXT_COLOR: Record<string, string> = {
  ts: `var(--ui-tflc-x-blue)`,
  tsx: `var(--ui-tflc-x-blue)`,
  js: `var(--ui-tflc-x-amber)`,
  jsx: `var(--ui-tflc-x-amber)`,
  json: `var(--ui-tflc-x-gray)`,
  md: `var(--ui-tflc-x-gray)`,
  txt: `var(--ui-tflc-x-gray)`,
  css: `var(--ui-tflc-x-purple)`,
  py: `var(--ui-tflc-x-teal)`,
  pdf: `var(--ui-tflc-x-red)`,
  csv: `var(--ui-tflc-x-green)`,
  sql: `var(--ui-tflc-x-pink)`,
};

const DocIcon = ({ ext }: { ext: string }) => {
  const key = ext.replace(/^\./, ``).toLowerCase().slice(0, 4);
  const label = (key || `doc`).toUpperCase();
  return (
    <svg className="ui-tflc__doc" viewBox="0 0 16 20" aria-hidden="true">
      <path className="ui-tflc__doc-page" d="M3 1.25h6.6l4.15 4.15V17.5a1.25 1.25 0 0 1-1.25 1.25H3A1.25 1.25 0 0 1 1.75 17.5v-15A1.25 1.25 0 0 1 3 1.25Z" />
      <path className="ui-tflc__doc-fold" d="M9.6 1.25v3.2a.95.95 0 0 0 .95.95h3.2" />
      <text
        className="ui-tflc__doc-ext"
        x="7.75"
        y="15.6"
        textAnchor="middle"
        fontSize={label.length > 3 ? 3.6 : 4.4}
        style={{ fill: EXT_COLOR[key] ?? `var(--ui-tflc-x-gray)` }}
      >
        {label}
      </text>
    </svg>
  );
};

const AppIcon = ({ app }: { app: TokenApp }) => (
  <span className="ui-tflc__app" style={app.tile ? { background: app.tile } : undefined}>
    {app.icon ? (
      <span className="ui-tflc__app-icon" aria-hidden="true">
        {app.icon}
      </span>
    ) : app.path ? (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={app.path} fill={app.color ?? `currentColor`} />
      </svg>
    ) : (
      <span className="ui-tflc__app-letter" aria-hidden="true">
        {(app.name.trim()[0] ?? `?`).toUpperCase()}
      </span>
    )}
  </span>
);

const appsOf = (source: TokenSource | undefined): TokenApp[] =>
  source && Array.isArray(source.apps)
    ? source.apps.filter((app) => app && typeof app.name === `string` && app.name.trim())
    : [];

const AppsStack = ({ source }: { source: TokenSource }) => {
  const apps = appsOf(source);
  const head = apps.slice(0, 3);
  const rest = Math.max(0, Math.round(num(source.total) || apps.length) - head.length);
  return head.length ? (
    <span className="ui-tflc__apps" aria-hidden="true">
      {head.map((app, i) => (
        <AppIcon key={`${app.name}${i}`} app={app} />
      ))}
      {rest > 0 && (
        <span className="ui-tflc__app-more">
          +{rest > 99 ? `99` : rest}
        </span>
      )}
    </span>
  ) : null;
};

const COL_W = 164;
const MODEL_W = 188;
const PAD_TOP = 12;
const MIN_WIDTH = 680;
const COMPACT_AT = 600;
const COMPACT_COL_W = 64;
const COMPACT_MODEL_W = 128;
const COMPACT_MIN_WIDTH = 264;
const CHART_PAD = 6;
const ANCHOR = 10;
const SCALE_SEED = 0.5;
const HEIGHT_SLACK = 72;
const GAP = 8;
const MAX_H = 64;
const MAX_H_FULL = 96;
const MAX_H_SLIM = 28;
const SLIM_AT = 7;
const MODEL_MIN_H = 72;
const COMPACT_MIN_H = 48;
const COMPACT_MODEL_MIN_H = 52;
const MODEL_MAX_H = 132;
const TAU_VALUE = 1e3;
const TAU_MIX = 260;
const TAU_NODE = 900;

const reducedMotion = () =>
  typeof window < `u` && !!window.matchMedia?.(`(prefers-reduced-motion: reduce)`).matches;

// One ribbon: a horizontal cubic band from x0 to x1 with thickness h.
const bandPath = (x0: number, y0: number, x1: number, y1: number, h: number): string => {
  const a = (x1 - x0) * 0.5;
  return `M${x0} ${y0}C${x0 + a} ${y0} ${x1 - a} ${y1} ${x1} ${y1}L${x1} ${y1 + h}C${x1 - a} ${y1 + h} ${x0 + a} ${y0 + h} ${x0} ${y0 + h}Z`;
};

type NodeBox = { x: number; y: number; w: number; h: number };

type Flow = {
  key: string;
  a: SrcNode | ModelNode;
  b: ModelNode | OutNode;
  tokens: number;
  cost: number;
};
type SrcNode = {
  key: string;
  id: string;
  col: 0;
  i: number;
  label: string;
  color: string;
  price: 0;
  src: TokenSource;
  kind: string;
};
type ModelNode = {
  key: string;
  id: string;
  col: 1;
  i: number;
  label: string;
  color: string;
  price: number;
  model: TokenModel;
};
type OutNode = {
  key: string;
  id: string;
  col: 2;
  i: number;
  label: string;
  color: string;
  price: 0;
  tone: string;
};
type AnyNode = SrcNode | ModelNode | OutNode;

/* The animation architecture is upstream's by design: a rAF loop writes animated values into a ref,
 * a tick counter state triggers re-renders, and render reads the ref to draw the frame. The
 * react-hooks/refs rule rejects that pattern wholesale, so it is disabled for this component. */
/* eslint-disable react-hooks/refs */
function TokenFlow({
  sources,
  models,
  outcomes,
  links,
  previous,
  unit,
  defaultUnit = `tokens`,
  onUnitChange,
  streaming = false,
  title = `Token flow`,
  height = 400,
  className,
}: TokenFlowProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, ``);
  const [unitState, setUnitState] = useState<"tokens" | "cost">(defaultUnit === `cost` ? `cost` : `tokens`);
  const shownUnit = unit === `cost` || unit === `tokens` ? unit : unitState;
  const setUnit = (next: "tokens" | "cost") => {
    if (unit === undefined) setUnitState(next);
    onUnitChange?.(next);
  };

  const srcNodes: SrcNode[] = uniq(sources).map((src, i) => {
    const kind = src.kind && src.kind in KIND_COLOR ? src.kind : KINDS[i % KINDS.length];
    return {
      key: `s:${src.id}`,
      id: src.id,
      col: 0,
      i,
      label: str(src.label).trim() || KIND_LABEL[kind],
      color: str(src.color) || KIND_COLOR[kind],
      price: 0,
      src,
      kind,
    };
  });
  const modelNodes: ModelNode[] = uniq(models).map((model, i) => ({
    key: `m:${model.id}`,
    id: model.id,
    col: 1,
    i,
    label: str(model.label).trim() || model.id,
    color: str(model.color) || `var(${VAR}-model)`,
    price: num(model.price),
    model,
  }));
  const outNodes: OutNode[] = uniq(outcomes).map((out, i) => {
    const tone = out.tone && out.tone in TONE_COLOR ? out.tone : TONES[i % TONES.length];
    return {
      key: `o:${out.id}`,
      id: out.id,
      col: 2,
      i,
      label: str(out.label).trim() || out.id,
      color: str(out.color) || TONE_COLOR[tone],
      price: 0,
      tone,
    };
  });

  const srcMap = new Map(srcNodes.map((n) => [n.id, n]));
  const modelMap = new Map(modelNodes.map((n) => [n.id, n]));
  const outMap = new Map(outNodes.map((n) => [n.id, n]));

  // Merge links per (from,to) pair – duplicate links add up.
  const flowMap = new Map<string, Flow>();
  for (const link of Array.isArray(links) ? links : []) {
    if (!link) continue;
    const from = str(link.from);
    const to = str(link.to);
    const ends =
      srcMap.has(from) && modelMap.has(to)
        ? [srcMap.get(from), modelMap.get(to)]
        : modelMap.has(from) && outMap.has(to)
          ? [modelMap.get(from), outMap.get(to)]
          : null;
    if (!ends) continue;
    const [a, b] = ends as [AnyNode, AnyNode];
    const tokens = num(link.tokens);
    const pricer = (a.col === 1 ? a : b) as ModelNode;
    const cost =
      typeof link.cost === `number` && Number.isFinite(link.cost)
        ? Math.max(0, link.cost)
        : (tokens * pricer.price) / 1e6;
    const key = `${a.key}>${b.key}`;
    const seen = flowMap.get(key);
    flowMap.set(
      key,
      seen
        ? { ...seen, tokens: seen.tokens + tokens, cost: seen.cost + cost }
        : { key, a, b, tokens, cost } as Flow,
    );
  }
  const flows = [...flowMap.values()];

  // Animated values live in a ref; a tick counter re-renders each frame.
  const anim = useRef<{
    tok: Map<string, number>;
    usd: Map<string, number>;
    ntok: Map<string, number>;
    nusd: Map<string, number>;
    mix: number;
    rtok: number;
    rusd: number;
    t: number;
  } | null>(null);
  const colMax = (list: Flow[], read: (flow: Flow) => number): number => {
    let left = 0;
    let right = 0;
    for (const flow of list) {
      if (flow.a.col === 0) left += read(flow);
      else right += read(flow);
    }
    return Math.max(left, right);
  };
  const refTotals = ((list: Flow[], withPrev: boolean) => ({
    tok: Math.max(colMax(list, (flow) => flow.tokens), withPrev ? num(previous?.tokens) : 0),
    usd: Math.max(colMax(list, (flow) => flow.cost), withPrev ? num(previous?.cost) : 0),
  }))(flows, streaming);
  anim.current ||= {
    tok: new Map(),
    usd: new Map(),
    ntok: new Map(),
    nusd: new Map(),
    mix: +(shownUnit === `cost`),
    rtok: refTotals.tok,
    rusd: refTotals.usd,
    t: 0,
  };
  const reduced = reducedMotion();
  if (reduced) {
    for (const flow of flows) {
      anim.current!.tok.set(flow.key, flow.tokens);
      anim.current!.usd.set(flow.key, flow.cost);
      anim.current!.ntok.set(flow.key, flow.tokens);
      anim.current!.nusd.set(flow.key, flow.cost);
    }
    anim.current!.mix = +(shownUnit === `cost`);
    anim.current!.rtok = refTotals.tok;
    anim.current!.rusd = refTotals.usd;
  }
  const latest = useRef({ flows, unit: shownUnit, ref: refTotals });
  latest.current = { flows, unit: shownUnit, ref: refTotals };
  const [, tick] = useState(0);
  const raf = useRef(0);
  const eps = (list: Flow[], read: (flow: Flow) => number): number =>
    Math.max(1e-6, list.reduce((acc, flow) => acc + read(flow), 0) * 2e-4);
  const settled = (): boolean => {
    const a = anim.current!;
    const { flows: list, unit: u } = latest.current;
    const eTok = eps(list, (flow) => flow.tokens);
    const eUsd = eps(list, (flow) => flow.cost);
    const near = (m: Map<string, number>, flow: Flow, target: number, e: number): boolean =>
      Math.abs((m.get(flow.key) ?? 0) - target) <= e;
    const totals = latest.current.ref;
    return (
      a.mix === +(u === `cost`) &&
      Math.abs(a.rtok - totals.tok) <= eTok &&
      Math.abs(a.rusd - totals.usd) <= eUsd &&
      list.every(
        (flow) =>
          near(a.tok, flow, flow.tokens, eTok) &&
          near(a.usd, flow, flow.cost, eUsd) &&
          near(a.ntok, flow, flow.tokens, eTok) &&
          near(a.nusd, flow, flow.cost, eUsd),
      )
    );
  };
  useEffect(() => {
    if (raf.current || settled()) return;
    // eslint-disable-next-line react-hooks/purity -- inside an effect, allowed; the rule over-fires
    anim.current!.t = performance.now();
    const step = (now: number) => {
      const a = anim.current!;
      const dt = Math.min(64, Math.max(0, now - a.t));
      a.t = now;
      const kValue = 1 - Math.exp(-dt / TAU_VALUE);
      const kMix = 1 - Math.exp(-dt / TAU_MIX);
      const kNode = 1 - Math.exp(-dt / TAU_NODE);
      const { flows: list, unit: u } = latest.current;
      const eTok = eps(list, (flow) => flow.tokens);
      const eUsd = eps(list, (flow) => flow.cost);
      const ease = (m: Map<string, number>, key: string, target: number, e: number, k = kValue, snapDown = false) => {
        const cur = m.get(key) ?? 0;
        m.set(key, Math.abs(target - cur) <= e || (snapDown && target < cur) ? target : cur + (target - cur) * k);
      };
      const totals = latest.current.ref;
      a.rtok = Math.abs(totals.tok - a.rtok) <= eTok ? totals.tok : a.rtok + (totals.tok - a.rtok) * kValue;
      a.rusd = Math.abs(totals.usd - a.rusd) <= eUsd ? totals.usd : a.rusd + (totals.usd - a.rusd) * kValue;
      for (const flow of list) {
        ease(a.tok, flow.key, flow.tokens, eTok);
        ease(a.usd, flow.key, flow.cost, eUsd);
        ease(a.ntok, flow.key, flow.tokens, eTok, kNode, true);
        ease(a.nusd, flow.key, flow.cost, eUsd, kNode, true);
      }
      const mixTarget = +(u === `cost`);
      a.mix = Math.abs(mixTarget - a.mix) < 0.004 ? mixTarget : a.mix + (mixTarget - a.mix) * kMix;
      tick((n) => n + 1);
      raf.current = settled() ? 0 : requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  });
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    },
    [],
  );

  const flowTok = (flow: Flow): number => anim.current!.tok.get(flow.key) ?? 0;
  const flowUsd = (flow: Flow): number => anim.current!.usd.get(flow.key) ?? 0;
  const total = (list: Flow[], read: (flow: Flow) => number): number => {
    let left = 0;
    let right = 0;
    for (const flow of list) {
      if (flow.a.col === 0) left += read(flow);
      else right += read(flow);
    }
    return Math.max(left, right);
  };
  const sumTok = total(flows, flowTok);
  const sumUsd = total(flows, flowUsd);
  const nodeTok = (flow: Flow): number => anim.current!.ntok.get(flow.key) ?? 0;
  const nodeUsd = (flow: Flow): number => anim.current!.nusd.get(flow.key) ?? 0;
  const nodeSumTok = total(flows, nodeTok);
  const nodeSumUsd = total(flows, nodeUsd);
  const mix = anim.current!.mix;
  const denomTok = Math.max(sumTok, anim.current!.rtok);
  const denomUsd = Math.max(sumUsd, anim.current!.rusd);
  // Weight of a flow: normalized tokens crossfaded with normalized cost.
  const weight = (flow: Flow): number =>
    (denomTok > 0 ? flowTok(flow) / denomTok : 0) * (1 - mix) + (denomUsd > 0 ? flowUsd(flow) / denomUsd : 0) * mix;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      setWidth(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    };
    measure();
    if (typeof ResizeObserver > `u`) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const compact = !!width && width < COMPACT_AT;
  const chartW = Math.max(compact ? COMPACT_MIN_WIDTH : MIN_WIDTH, width || 760);
  const colW = compact ? COMPACT_COL_W : COL_W;
  const modelColW = compact ? COMPACT_MODEL_W : MODEL_W;
  const cols: AnyNode[][] = [srcNodes, modelNodes, outNodes];
  const slim = cols.map((list, col) => col !== 1 && list.length > SLIM_AT);
  const minH = (col: number): number =>
    compact ? (col === 1 ? COMPACT_MODEL_MIN_H : COMPACT_MIN_H) : col === 1 ? MODEL_MIN_H : slim[col] ? MAX_H_SLIM : MAX_H;
  const innerH =
    Math.max(
      num(height) || 400,
      ...cols.map(
        (list, col) => list.length * minH(col) + Math.max(0, list.length - 1) * GAP + 12 + HEIGHT_SLACK,
      ),
    );
  let chartH = innerH - 12;
  const modelX = Math.round((chartW - modelColW) / 2);
  const xs = [0, modelX, chartW - colW];
  const ws = [colW, modelColW, colW];

  const outsOf = new Map<string, Flow[]>();
  const insOf = new Map<string, Flow[]>();
  for (const flow of flows) {
    outsOf.set(flow.a.key, [...(outsOf.get(flow.a.key) ?? []), flow]);
    insOf.set(flow.b.key, [...(insOf.get(flow.b.key) ?? []), flow]);
  }
  const sumBy = (list: Flow[] | undefined, read: (flow: Flow) => number): number =>
    (list ?? []).reduce((acc, flow) => acc + read(flow), 0);
  const demand = (node: AnyNode): number =>
    Math.max(sumBy(insOf.get(node.key), weight), sumBy(outsOf.get(node.key), weight));
  const maxH = (col: number): number =>
    compact ? (col === 1 ? 92 : 80) : col === 1 ? MODEL_MAX_H : slim[col] ? MAX_H_SLIM : MAX_H_FULL;
  const heightsFor = (scale: number, factors: number[] = [1, 1, 1]): number[][] =>
    cols.map((list, col) =>
      list.map((node) => Math.max(minH(col), Math.min(maxH(col), demand(node) * factors[col] * scale + PAD_TOP))),
    );
  const norms = cols.map((list) => {
    const totalDemand = list.reduce((acc, node) => acc + demand(node), 0);
    return totalDemand > 0 ? 1 / totalDemand : 1;
  });
  const fits = (scale: number): boolean =>
    heightsFor(scale, norms).every(
      (heights) =>
        heights.reduce((acc, h) => acc + h, 0) + GAP * Math.max(0, heights.length - 1) <=
        chartH + 0.01,
    );
  let scale = chartH * SCALE_SEED;
  for (const node of [...srcNodes, ...modelNodes, ...outNodes])
    if (demand(node) > 0) scale = Math.min(scale, (maxH(node.col) - PAD_TOP) / (demand(node) * norms[node.col]));
  if (scale > 0 && !fits(scale)) {
    let lo = 0;
    let hi = scale;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    scale = lo;
  }
  const finalHeights = heightsFor(scale);
  const boxes = new Map<string, NodeBox>();
  cols.forEach((list, col) => {
    const heights = finalHeights[col];
    const used = heights.reduce((acc, h) => acc + h, 0) + GAP * Math.max(0, list.length - 1);
    let y = CHART_PAD + Math.max(0, chartH - used) / 2;
    list.forEach((node, i) => {
      boxes.set(node.key, { x: xs[col], y, w: ws[col], h: heights[i] });
      y += heights[i] + GAP;
    });
  });
  if (boxes.size) {
    const tallest = Math.max(
      ...heightsFor(scale, norms).map(
        (heights) => heights.reduce((acc, h) => acc + h, 0) + GAP * Math.max(0, heights.length - 1),
      ),
    );
    const leftover = Math.max(0, chartH - tallest);
    for (const box of boxes.values()) box.y -= leftover / 2;
    chartH = Math.ceil(chartH - leftover);
  }

  const centerY = (node: AnyNode): number => {
    const box = boxes.get(node.key)!;
    return box.y + box.h / 2;
  };
  // Ribbon anchor offsets, stacked top-down from the first slot.
  const anchors = new Map<string, { y0: number; y1: number; w: number }>();
  for (const flow of flows) anchors.set(flow.key, { y0: 0, y1: 0, w: weight(flow) * scale });
  for (const node of [...srcNodes, ...modelNodes, ...outNodes]) {
    const box = boxes.get(node.key)!;
    const out = [...(outsOf.get(node.key) ?? [])].sort((a, b) => centerY(a.b as AnyNode) - centerY(b.b as AnyNode));
    let y = box.y + Math.max(0, box.h - sumBy(out, weight) * scale) / 2;
    for (const flow of out) {
      anchors.get(flow.key)!.y0 = y;
      y += weight(flow) * scale;
    }
    const ins = [...(insOf.get(node.key) ?? [])].sort((a, b) => centerY(a.a as AnyNode) - centerY(b.a as AnyNode));
    y = box.y + Math.max(0, box.h - sumBy(ins, weight) * scale) / 2;
    for (const flow of ins) {
      anchors.get(flow.key)!.y1 = y;
      y += weight(flow) * scale;
    }
  }
  const edgeX = (flow: Flow): { x0: number; x1: number } => {
    const a = boxes.get(flow.a.key)!;
    const b = boxes.get(flow.b.key)!;
    return { x0: a.x + a.w - ANCHOR, x1: b.x + ANCHOR };
  };
  const centers = new Map<string, number>(
    [...srcNodes, ...modelNodes, ...outNodes].map((node) => [node.key, centerY(node)]),
  );

  const [hover, setHover] = useState<{ type: `node` | `flow`; key: string } | null>(null);
  const [focus, setFocus] = useState<{ type: `node` | `flow`; key: string } | null>(null);
  const [pinned, setPinned] = useState<{ type: `node` | `flow`; key: string } | null>(null);
  const active = hover ?? focus ?? pinned;
  const rootRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!pinned) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setPinned(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === `Escape`) setPinned(null);
    };
    document.addEventListener(`pointerdown`, onDown);
    document.addEventListener(`keydown`, onKey);
    return () => {
      document.removeEventListener(`pointerdown`, onDown);
      document.removeEventListener(`keydown`, onKey);
    };
  }, [pinned]);

  // Highlight map: 1 = fully lit, (0,1) = partially lit neighbour, absent = dimmed.
  const lit = new Map<string, number>();
  const share = (part: number, whole: number): number => (whole > 0 ? Math.min(1, part / whole) : 0);
  const allNodes = [...srcNodes, ...modelNodes, ...outNodes];
  const byKey = (key: string): AnyNode | undefined => allNodes.find((node) => node.key === key);
  if (active?.type === `node`) {
    const node = byKey(active.key);
    if (node?.col === 1)
      for (const flow of [...(insOf.get(node.key) ?? []), ...(outsOf.get(node.key) ?? [])]) lit.set(flow.key, 1);
    if (node?.col === 0)
      for (const flow of outsOf.get(node.key) ?? []) {
        lit.set(flow.key, 1);
        const shareOf = share(weight(flow), sumBy(insOf.get(flow.b.key), weight));
        for (const sibling of outsOf.get(flow.b.key) ?? [])
          lit.set(sibling.key, Math.min(1, (lit.get(sibling.key) ?? 0) + shareOf));
      }
    if (node?.col === 2)
      for (const flow of insOf.get(node.key) ?? []) {
        lit.set(flow.key, 1);
        const shareOf = share(weight(flow), sumBy(outsOf.get(flow.a.key), weight));
        for (const sibling of insOf.get(flow.a.key) ?? [])
          lit.set(sibling.key, Math.min(1, (lit.get(sibling.key) ?? 0) + shareOf));
      }
  } else if (active?.type === `flow`) {
    const flow = flows.find((f) => f.key === active.key);
    if (flow) {
      lit.set(flow.key, 1);
      if (flow.a.col === 0) {
        const shareOf = share(weight(flow), sumBy(insOf.get(flow.b.key), weight));
        for (const sibling of outsOf.get(flow.b.key) ?? []) lit.set(sibling.key, shareOf);
      } else {
        const shareOf = share(weight(flow), sumBy(outsOf.get(flow.a.key), weight));
        for (const sibling of insOf.get(flow.a.key) ?? []) lit.set(sibling.key, shareOf);
      }
    }
  }
  const isDim = (node: AnyNode): boolean =>
    !active ||
    (active.type === `node` && active.key === node.key) ||
    [...(insOf.get(node.key) ?? []), ...(outsOf.get(node.key) ?? [])].some(
      (flow) => (lit.get(flow.key) ?? 0) > 0,
    );

  const waves = !reduced && flows.length > 0;
  const waveW = Math.round(chartW * 0.42);
  const waveDur = streaming ? 3.8 : 7;

  const cardRefs = useRef(new Map<string, HTMLButtonElement>());
  const centerOf = (node: AnyNode): number => centers.get(node.key) ?? 0;
  const move = (node: AnyNode, dCol: number, step: number) => {
    let next: AnyNode | undefined;
    if (step) next = cols[node.col][Math.max(0, Math.min(cols[node.col].length - 1, node.i + step))];
    else {
      const list = cols[Math.max(0, Math.min(2, node.col + dCol))];
      const at = centerOf(node);
      next = [...list].sort((a, b) => Math.abs(centerOf(a) - at) - Math.abs(centerOf(b) - at))[0];
    }
    if (next) cardRefs.current.get(next.key)?.focus();
  };
  const cardKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, node: AnyNode) => {
    if (event.key === `ArrowDown`) move(node, 0, 1);
    else if (event.key === `ArrowUp`) move(node, 0, -1);
    else if (event.key === `ArrowRight`) move(node, 1, 0);
    else if (event.key === `ArrowLeft`) move(node, -1, 0);
    else if (event.key === `Home`) cardRefs.current.get(allNodes[0].key)?.focus();
    else if (event.key === `End`) cardRefs.current.get(allNodes[allNodes.length - 1].key)?.focus();
    else if (event.key === `Enter` || event.key === ` `)
      setPinned((cur) => (cur?.type === `node` && cur.key === node.key ? null : { type: `node`, key: node.key }));
    else return;
    event.preventDefault();
  };
  const sectionKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === `Escape` && (pinned || focus || hover)) {
      setPinned(null);
      setFocus(null);
      setHover(null);
      event.stopPropagation();
    }
  };

  const flowTotals = { tokens: total(flows, (flow) => flow.tokens), cost: total(flows, (flow) => flow.cost) };
  const nodeTotals = (node: AnyNode) => {
    const read = (readFn: (flow: Flow) => number) => Math.max(sumBy(insOf.get(node.key), readFn), sumBy(outsOf.get(node.key), readFn));
    return { tokens: read((flow) => flow.tokens), cost: read((flow) => flow.cost) };
  };
  const nodeAnimated = (node: AnyNode) => {
    const read = (readFn: (flow: Flow) => number) => Math.max(sumBy(insOf.get(node.key), readFn), sumBy(outsOf.get(node.key), readFn));
    return { tokens: read(nodeTok), cost: read(nodeUsd) };
  };
  const cardLabel = (node: AnyNode): string => {
    const totals = nodeTotals(node);
    const neighbours = (node.col === 2 ? (insOf.get(node.key) ?? []) : (outsOf.get(node.key) ?? []))
      .filter((flow) => flow.tokens > 0 || flow.cost > 0)
      .map((flow) => `${(node.col === 2 ? flow.a : flow.b).label} ${fmt(flow.tokens)}`)
      .join(`, `);
    return `${node.label}, ${fmt(totals.tokens)} ${Math.round(totals.tokens) === 1 ? `token` : `tokens`}, ${money(totals.cost)}, ${pct(share(totals.tokens, flowTotals.tokens))} of all${node.col === 1 && (node as ModelNode).price ? `, ${perK((node as ModelNode).price)} per 1K tokens` : ``}${neighbours ? ` – ${node.col === 2 ? `from` : `to`} ${neighbours}` : ``}`;
  };

  const [badAvatars, setBadAvatars] = useState<Set<string>>(() => new Set());
  const nodeIcon = (node: AnyNode): ReactNode => {
    if (node.col === 1)
      return (
        <span className="ui-tflc__logo" aria-hidden="true">
          {(node as ModelNode).model?.logo ?? (
            <span className="ui-tflc__letter">{(node.label.trim()[0] ?? `?`).toUpperCase()}</span>
          )}
        </span>
      );
    if (node.col === 2)
      return (
        <span className="ui-tflc__icon" style={{ color: node.color }} aria-hidden="true">
          <Glyph name={(node as OutNode).tone === `retried` ? `retry` : (node as OutNode).tone === `wasted` ? `cancel` : `done`} />
        </span>
      );
    const src = (node as SrcNode).src;
    const avatar = str(src.avatar);
    return (
      <span className="ui-tflc__icon" style={{ color: node.color }} aria-hidden="true">
        {node.kind === `user` ? (
          avatar && !badAvatars.has(avatar) ? (
            <img
              className="ui-tflc__avatar"
              src={avatar}
              alt=""
              onError={() => setBadAvatars((cur) => new Set(cur).add(avatar))}
            />
          ) : (
            <Mark cells={FULL_CELLS} color={`var(${VAR}-ink)`} />
          )
        ) : node.kind === `agent` ? (
          <Mark color={node.color} busy={streaming && !reduced} />
        ) : node.kind === `file` ? (
          <DocIcon ext={str(src.file) || (/\.([a-z0-9]{1,4})$/i.exec(node.label)?.[1] ?? ``)} />
        ) : (
          <Glyph name={node.kind === `memory` ? `brain` : node.kind === `tool` ? `wrench` : `settings`} />
        )}
      </span>
    );
  };

  const cardValue = (node: AnyNode): string =>
    shownUnit === `cost` ? moneyShort(nodeAnimated(node).cost) : fmt(nodeAnimated(node).tokens);
  const cardAlt = (node: AnyNode): string =>
    shownUnit === `cost` ? `${fmt(nodeAnimated(node).tokens)} tokens` : moneyShort(nodeAnimated(node).cost);

  // Hover/focus tag (suppressed while a node is pinned).
  let tag: null | { x: number; y: number; side: `left` | `right`; title: string; tokens: number; cost: number } = null;
  if (active && !pinned) {
    if (active.type === `node`) {
      const node = byKey(active.key);
      const box = node && boxes.get(node.key);
      if (node && box && node.col === 1) {
        const totals = nodeTotals(node);
        const fitsRight = modelX + modelColW + 230 < chartW;
        tag = {
          x: fitsRight ? box.x + box.w + 10 : box.x - 10,
          y: box.y + box.h / 2,
          side: fitsRight ? `right` : `left`,
          title: node.label,
          tokens: totals.tokens,
          cost: totals.cost,
        };
      }
    } else {
      const flow = flows.find((f) => f.key === active.key);
      const anchor = flow && anchors.get(flow.key);
      if (flow && anchor) {
        const { x0, x1 } = edgeX(flow);
        const mid = (x0 + x1) / 2;
        const y = (anchor.y0 + anchor.y1) / 2 + anchor.w / 2;
        tag = {
          x: mid > chartW * 0.6 ? mid - 14 : mid + 14,
          y,
          side: mid > chartW * 0.6 ? `left` : `right`,
          title: `${flow.a.label} → ${flow.b.label}`,
          tokens: flow.tokens,
          cost: flow.cost,
        };
      }
    }
  }

  // Pinned node detail.
  const openNode = pinned?.type === `node` ? byKey(pinned.key) : undefined;
  const detailW = Math.min(256, chartW - 16);
  const detail = (() => {
    if (!openNode) return null;
    const totals = nodeAnimated(openNode);
    const box = boxes.get(openNode.key)!;
    const y = box.y + box.h / 2;
    const x = compact
      ? Math.round((chartW - detailW) / 2)
      : openNode.col === 0
        ? colW + 12
        : openNode.col === 2
          ? chartW - colW - 12 - detailW
          : modelX + modelColW + 12 + detailW < chartW
            ? modelX + modelColW + 12
            : modelX - 12 - detailW;
    const lists: { title: string; rows: { n: AnyNode; tokens: number; cost: number }[] }[] = [];
    if (openNode.col !== 0)
      lists.push({
        title: `From`,
        rows: (insOf.get(openNode.key) ?? []).map((flow) => ({ n: flow.a, tokens: nodeTok(flow), cost: nodeUsd(flow) })),
      });
    if (openNode.col !== 2)
      lists.push({
        title: `To`,
        rows: (outsOf.get(openNode.key) ?? []).map((flow) => ({ n: flow.b, tokens: nodeTok(flow), cost: nodeUsd(flow) })),
      });
    for (const list of lists)
      list.rows.sort((a, b) => (shownUnit === `cost` ? b.cost - a.cost : b.tokens - a.tokens));
    const rows = lists.reduce(
      (acc, list) => acc + Math.min(3, list.rows.length) + +(list.rows.length > 3),
      0,
    );
    const est = 104 + (openNode.col === 1 ? 44 : 0) + lists.length * 26 + rows * 26;
    const top = Math.max(4, Math.min(chartH - Math.min(est, chartH - 8) - 4, y - 56));
    return { n: openNode, v: totals, x, top, lists, min: Math.max(4, Math.min(top, 4)) };
  })();
  const detailRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = detailRef.current;
    if (!el || !detail) return;
    const h = el.offsetHeight;
    el.style.top = `${Math.max(detail.min, Math.min(detail.top, chartH - 4 - h))}px`;
  });

  const prev = previous ? num(shownUnit === `cost` ? previous.cost : previous.tokens) : 0;
  const grand = shownUnit === `cost` ? flowTotals.cost : flowTotals.tokens;
  const delta = !streaming && prev > 0 ? (grand - prev) / prev : null;
  const empty = allNodes.length === 0;

  return (
    <section
      ref={rootRef}
      className={[`ui-tflc`, className].filter(Boolean).join(` `)}
      aria-labelledby={`${uid}-t`}
      onKeyDown={sectionKeyDown}
    >
      <header className="ui-tflc__head">
        <div className="ui-tflc__head-row">
          <Mark busy={streaming && !reduced} />
          <span className="ui-tflc__title" id={`${uid}-t`} dir="auto">
            {title || `Token flow`}
          </span>
          <span className="ui-tflc__switch" role="radiogroup" aria-label="Show">
            {[`tokens`, `cost`].map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={shownUnit === u}
                tabIndex={shownUnit === u ? 0 : -1}
                className="ui-tflc__opt"
                data-unit={u}
                aria-label={u === `tokens` ? `Tokens` : `Cost in dollars`}
                onClick={() => setUnit(u as "tokens" | "cost")}
                onKeyDown={(event) => {
                  if (![`ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`].includes(event.key)) return;
                  event.preventDefault();
                  const next = u === `tokens` ? `cost` : `tokens`;
                  setUnit(next as "tokens" | "cost");
                  const el = event.currentTarget.parentElement?.querySelector(`[data-unit="${next}"]`) as HTMLElement | null;
                  el?.focus();
                }}
              >
                {u === `tokens` ? `Tokens` : `$`}
              </button>
            ))}
          </span>
        </div>
        <div className="ui-tflc__sum">
          <b className="ui-tflc__big">{shownUnit === `cost` ? money(nodeSumUsd) : fmtK(nodeSumTok)}</b>
          <span className="ui-tflc__unit">
            {shownUnit === `cost` ? `spent` : Math.round(nodeSumTok) === 1 ? `token` : `tokens`}
          </span>
          <span className="ui-tflc__other">{shownUnit === `cost` ? `${fmtK(nodeSumTok)} tokens` : money(nodeSumUsd)}</span>
          {streaming && prev > 0 && (
            <span className="ui-tflc__delta" data-flat="">
              Last run {shownUnit === `cost` ? money(prev) : fmt(prev)}
            </span>
          )}
          {delta !== null && Number.isFinite(delta) && (
            <span
              className="ui-tflc__delta"
              data-up={delta > 0.005 ? `` : undefined}
              data-flat={Math.abs(delta) <= 0.005 ? `` : undefined}
            >
              {Math.abs(delta) <= 0.005
                ? `Same as last run`
                : `${delta > 0 ? `+` : `−`}${Math.min(999, Math.round(Math.abs(delta) * 100))}% vs last run`}
            </span>
          )}
        </div>
      </header>
      <div ref={scrollRef} className="ui-tflc__scroll">
        {empty ? (
          <div className="ui-tflc__empty" style={{ height: Math.max(120, num(height) || 400) }}>
            No tokens yet
          </div>
        ) : (
          <div
            className="ui-tflc__chart"
            role="group"
            aria-label={`${title || `Token flow`}: sources, models and outcomes`}
            style={{ width: chartW, height: chartH }}
            onPointerLeave={() => setHover(null)}
          >
            <svg
              className="ui-tflc__svg"
              width={chartW}
              height={chartH}
              viewBox={`0 0 ${chartW} ${chartH}`}
              aria-hidden="true"
              data-active={active ? `` : undefined}
            >
              <defs>
                {flows.map((flow, i) => {
                  const { x0, x1 } = edgeX(flow);
                  const noModelColor = (n: AnyNode) => n.col === 1 && !str((n as ModelNode).model?.color);
                  const c0 = noModelColor(flow.a) ? flow.b.color : flow.a.color;
                  const c1 = noModelColor(flow.b) ? flow.a.color : flow.b.color;
                  return (
                    <linearGradient key={flow.key} id={`${uid}-g-${i}`} gradientUnits="userSpaceOnUse" x1={x0} y1={0} x2={x1} y2={0}>
                      <stop offset="0" style={{ stopColor: c0, stopOpacity: noModelColor(flow.a) ? 0.6 : 1 }} />
                      <stop offset="1" style={{ stopColor: c1, stopOpacity: noModelColor(flow.b) ? 0.6 : 1 }} />
                    </linearGradient>
                  );
                })}
                {waves && (
                  <>
                    <linearGradient id={`${uid}-front`} x1={0} y1={0} x2={1} y2={0}>
                      <stop offset="0" stopColor="#fff" stopOpacity="0" />
                      <stop offset="0.55" stopColor="#fff" stopOpacity="1" />
                      <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </linearGradient>
                    <mask
                      key={`${streaming}`}
                      id={`${uid}-wave`}
                      maskUnits="userSpaceOnUse"
                      x={0}
                      y={0}
                      width={chartW}
                      height={chartH}
                    >
                      {[0, 0.5].map((offset) => (
                        <rect
                          key={offset}
                          x={-waveW}
                          y={0}
                          width={waveW}
                          height={chartH}
                          fill={`url(#${uid}-front)`}
                        >
                          <animate
                            attributeName="x"
                            from={-waveW}
                            to={chartW}
                            dur={`${waveDur}s`}
                            begin={`${-offset * waveDur}s`}
                            repeatCount="indefinite"
                          />
                        </rect>
                      ))}
                    </mask>
                  </>
                )}
              </defs>
              <g className="ui-tflc__bands">
                {flows.map((flow, i) => {
                  const anchor = anchors.get(flow.key)!;
                  const { x0, x1 } = edgeX(flow);
                  const level = lit.get(flow.key) ?? 0;
                  const fill = `url(#${uid}-g-${i})`;
                  if (anchor.w < 0.05) return null;
                  return (
                    <g key={flow.key} className="ui-tflc__lane">
                      <path
                        className="ui-tflc__band"
                        d={bandPath(x0, anchor.y0, x1, anchor.y1, anchor.w)}
                        fill={fill}
                        stroke={fill}
                        data-dim={active && level < 1 ? `` : undefined}
                      />
                      {active && level > 0 && level < 1 && (
                        <path
                          className="ui-tflc__band-lit"
                          d={bandPath(x0, anchor.y0, x1, anchor.y1, anchor.w * level)}
                          fill={fill}
                          stroke={fill}
                        />
                      )}
                      {waves && (
                        <path
                          className="ui-tflc__wave"
                          d={bandPath(x0, anchor.y0, x1, anchor.y1, anchor.w)}
                          fill={fill}
                          mask={`url(#${uid}-wave)`}
                          data-dim={active && level === 0 ? `` : undefined}
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
            {allNodes.map((node) => {
              const box = boxes.get(node.key)!;
              const totals = nodeAnimated(node);
              const isSlim = slim[node.col];
              const style: CSSProperties = { left: box.x, top: box.y, width: box.w, height: box.h, "--ui-tflc-c": node.color } as CSSProperties;
              const plain = node.col !== 1 && !isSlim;
              const isModel = node.col === 1;
              const splits = isModel ? (outsOf.get(node.key) ?? []).filter((flow) => weight(flow) > 0) : [];
              const splitsSum = splits.reduce((acc, flow) => acc + weight(flow), 0);
              const shareOf = share(
                shownUnit === `cost` ? totals.cost : totals.tokens,
                shownUnit === `cost` ? nodeSumUsd : nodeSumTok,
              );
              return (
                <button
                  key={node.key}
                  ref={(el) => {
                    if (el) cardRefs.current.set(node.key, el);
                    else cardRefs.current.delete(node.key);
                  }}
                  type="button"
                  className="ui-tflc__card"
                  data-col={node.col}
                  data-slim={isSlim ? `` : undefined}
                  data-dim={isDim(node) ? undefined : ``}
                  data-on={active?.key === node.key ? `` : undefined}
                  data-open={openNode?.key === node.key ? `` : undefined}
                  style={style}
                  aria-label={cardLabel(node)}
                  title={node.label}
                  data-compact={compact ? `` : undefined}
                  aria-expanded={openNode?.key === node.key}
                  onPointerEnter={() => setHover({ type: `node`, key: node.key })}
                  onPointerLeave={() => setHover(null)}
                  onFocus={(event) =>
                    setFocus(
                      event.currentTarget.matches(`:focus-visible`)
                        ? { type: `node`, key: node.key }
                        : null,
                    )
                  }
                  onBlur={() => setFocus(null)}
                  onClick={() => setPinned((cur) => (cur?.key === node.key ? null : { type: `node`, key: node.key }))}
                  onKeyDown={(event) => cardKeyDown(event, node)}
                >
                  <span className="ui-tflc__card-in">
                    {nodeIcon(node)}
                    {compact && node.col !== 1 ? (
                      <span className="ui-tflc__meta">{cardValue(node)}</span>
                    ) : compact ? (
                      <span className="ui-tflc__text">
                        <span className="ui-tflc__name" dir="auto">
                          {node.label}
                        </span>
                        <span className="ui-tflc__meta">
                          <span>{cardValue(node)}</span>
                        </span>
                      </span>
                    ) : isSlim ? (
                      <>
                        <span className="ui-tflc__name" dir="auto">
                          {node.label}
                        </span>
                        <span className="ui-tflc__meta">{cardValue(node)}</span>
                      </>
                    ) : (
                      <span className="ui-tflc__text">
                        <span className="ui-tflc__name" dir="auto">
                          {node.label}
                        </span>
                        <span className="ui-tflc__meta">
                          <span>
                            {cardValue(node)}
                            {!(node.col === 0 && appsOf((node as SrcNode).src).length) && (
                              <>
                                <i className="ui-tflc__sep" aria-hidden="true" />
                                {cardAlt(node)}
                              </>
                            )}
                          </span>
                          {node.col === 0 && node.src && <AppsStack source={(node as SrcNode).src} />}
                        </span>
                        {plain && (
                          <span className="ui-tflc__extra">
                            <span className="ui-tflc__share" aria-hidden="true">
                              <i style={{ width: `${shareOf * 100}%` }} />
                            </span>
                            <span className="ui-tflc__per">{pct(shareOf)} of all</span>
                          </span>
                        )}
                        {isModel && (
                          <span className="ui-tflc__extra">
                            <span className="ui-tflc__split" aria-hidden="true">
                              {splits.map((flow) => (
                                <i
                                  key={flow.key}
                                  style={{ flexGrow: weight(flow) / (splitsSum || 1), background: (flow.b as OutNode).color }}
                                />
                              ))}
                            </span>
                            <span className="ui-tflc__per">
                              {perK(
                                (node as ModelNode).price ||
                                  (totals.tokens > 0 ? (totals.cost / totals.tokens) * 1e6 : 0),
                              )}
                              {" / 1K"}
                            </span>
                          </span>
                        )}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            {tag && (
              <div
                className="ui-tflc__tag"
                data-side={tag.side}
                style={{ left: tag.x, top: Math.max(30, Math.min(chartH - 30, tag.y)) }}
                aria-hidden="true"
              >
                <span className="ui-tflc__tag-title" dir="auto">
                  {tag.title}
                </span>
                <span className="ui-tflc__tag-meta">
                  <b>{fmt(tag.tokens)}</b> tokens · <b>{money(tag.cost)}</b> · {pct(share(tag.tokens, flowTotals.tokens))}
                </span>
              </div>
            )}
            {detail && (
              <div
                key={detail.n.key}
                ref={detailRef}
                className="ui-tflc__detail"
                role="dialog"
                aria-label={`${detail.n.label} details`}
                style={{ left: detail.x, top: detail.top, width: detailW, maxHeight: chartH - 8 }}
              >
                <div className="ui-tflc__detail-head">
                  {nodeIcon(detail.n)}
                  <span className="ui-tflc__detail-title" dir="auto">
                    {detail.n.label}
                  </span>
                </div>
                <dl className="ui-tflc__stats">
                  <div>
                    <dt>Tokens</dt>
                    <dd>{fmt(detail.v.tokens)}</dd>
                  </div>
                  <div>
                    <dt>Cost</dt>
                    <dd>{money(detail.v.cost)}</dd>
                  </div>
                  <div>
                    <dt>Share</dt>
                    <dd>
                      {pct(
                        share(
                          shownUnit === `cost` ? detail.v.cost : detail.v.tokens,
                          shownUnit === `cost` ? nodeSumUsd : nodeSumTok,
                        ),
                      )}
                    </dd>
                  </div>
                  {detail.n.col === 1 && (
                    <div>
                      <dt>$ / 1K</dt>
                      <dd>
                        {perK(
                          (detail.n as ModelNode).price ||
                            (detail.v.tokens > 0 ? (detail.v.cost / detail.v.tokens) * 1e6 : 0),
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
                {detail.lists.map((list) => {
                  const listTotal = list.rows.reduce(
                    (acc, row) => acc + (shownUnit === `cost` ? row.cost : row.tokens),
                    0,
                  );
                  return (
                    <div key={list.title} className="ui-tflc__list">
                      <span className="ui-tflc__list-title">{list.title}</span>
                      <ul>
                        {list.rows.slice(0, 3).map((row) => {
                          const value = shownUnit === `cost` ? row.cost : row.tokens;
                          return (
                            <li key={row.n.key} style={{ "--ui-tflc-c": row.n.color } as CSSProperties}>
                              {nodeIcon(row.n)}
                              <span className="ui-tflc__list-name" dir="auto">
                                {row.n.label}
                              </span>
                              <span className="ui-tflc__bar" aria-hidden="true">
                                <i style={{ width: `${Math.max(2, share(value, listTotal) * 100)}%` }} />
                              </span>
                              <span className="ui-tflc__list-num">
                                {shownUnit === `cost` ? money(row.cost) : fmt(row.tokens)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                      {list.rows.length > 3 && (
                        <span className="ui-tflc__list-more">
                          and {list.rows.length - 3} more
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* eslint-enable react-hooks/refs */

export { TokenFlow };
