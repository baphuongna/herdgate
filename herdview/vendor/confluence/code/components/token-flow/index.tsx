/* Adapted from Affect UI (components/token-flow-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import "./index.css";

/*
 * Token Flow – where an agent's tokens and cost went, as a Sankey of cards: what filled the prompt,
 * which models read it, and what came of it.
 */

export type TokenSource = {
  id: string;
  label: string;
  kind?: string;
  color?: string;
  avatar?: ReactNode;
  apps?: { name: string; icon?: ReactNode }[];
  total?: number;
  file?: string;
};
export type TokenModel = { id: string; label: string; logo?: ReactNode; price?: number; color?: string };
export type TokenOutcome = { id: string; label: string; tone?: "delivered" | "retried" | "wasted"; color?: string };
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

const KIND_ICON: Record<string, string> = { system: "⚙", user: "◉", agent: "✦", tool: "⌘", file: "▤", memory: "◫" };
const KIND_COLOR: Record<string, string> = { system: "#a651f0", user: "#e8b000", agent: "#0190fe", tool: "#12a5c7", file: "#5fc88a", memory: "#ec4899" };
const OUTCOME_ICON: Record<string, string> = { delivered: "✓", retried: "↻", wasted: "×" };

const compact = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(Math.round(n));
};

const DEFAULT_SOURCES: TokenSource[] = [
  { id: "system", label: "System prompt", kind: "system" },
  { id: "you", label: "You", kind: "user" },
  { id: "turns", label: "Agent turns", kind: "agent" },
  { id: "tools", label: "Tool results", kind: "tool", apps: [{ name: "GitHub" }, { name: "PDF" }], total: 6 },
  { id: "files", label: "Files", kind: "file" },
  { id: "memory", label: "Memory", kind: "memory" },
];
const DEFAULT_MODELS: TokenModel[] = [
  { id: "sonnet", label: "Claude Sonnet 5.5", logo: "☀", price: 6, color: "#e8b000" },
  { id: "gpt", label: "GPT-5.5", logo: "◎", price: 5, color: "#0190fe" },
  { id: "flash", label: "Gemini 3 Flash", logo: "✦", price: 0.6, color: "#5fc88a" },
];
const DEFAULT_OUTCOMES: TokenOutcome[] = [
  { id: "done", label: "Answer delivered", tone: "delivered" },
  { id: "retry", label: "Retried", tone: "retried" },
  { id: "cancel", label: "Cancelled", tone: "wasted" },
];
const DEFAULT_LINKS: TokenLink[] = [
  { from: "system", to: "sonnet", tokens: 9500, cost: 0.06 },
  { from: "you", to: "sonnet", tokens: 4500, cost: 0.03 },
  { from: "turns", to: "sonnet", tokens: 426, cost: 0 },
  { from: "tools", to: "sonnet", tokens: 7400, cost: 0.04 },
  { from: "files", to: "sonnet", tokens: 11600, cost: 0.07 },
  { from: "memory", to: "gpt", tokens: 7300, cost: 0.04 },
  { from: "sonnet", to: "done", tokens: 38100, cost: 0.22 },
  { from: "gpt", to: "retry", tokens: 2200, cost: 0.01 },
];

export function TokenFlow({
  sources = DEFAULT_SOURCES,
  models = DEFAULT_MODELS,
  outcomes = DEFAULT_OUTCOMES,
  links = DEFAULT_LINKS,
  previous,
  unit,
  defaultUnit = "tokens",
  onUnitChange,
  streaming = false,
  title = "Token flow",
  height = 400,
  className,
}: TokenFlowProps) {
  const [ownUnit, setOwnUnit] = useState<"tokens" | "cost">(defaultUnit);
  const [focus, setFocus] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const activeUnit = unit ?? ownUnit;
  const diagramRef = useRef<HTMLDivElement>(null);
  const gradientId = useId().replace(/:/g, "");
  const [geometry, setGeometry] = useState<{ width: number; height: number; cards: Record<string, { x: number; y: number; width: number; height: number }> } | null>(null);

  useEffect(() => {
    const diagram = diagramRef.current;
    if (!diagram) return;
    const measure = () => {
      const bounds = diagram.getBoundingClientRect();
      const cards: Record<string, { x: number; y: number; width: number; height: number }> = {};
      diagram.querySelectorAll<HTMLElement>("[data-node-id]").forEach((card) => {
        const rect = card.getBoundingClientRect();
        cards[card.dataset.nodeId!] = { x: rect.left - bounds.left, y: rect.top - bounds.top, width: rect.width, height: rect.height };
      });
      const next = { width: bounds.width, height: bounds.height, cards };
      setGeometry((old) => JSON.stringify(old) === JSON.stringify(next) ? old : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(diagram);
    diagram.querySelectorAll("[data-node-id]").forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [sources, models, outcomes]);
  const totalTokens = links.filter((l) => sources.some((s) => s.id === l.from)).reduce((n, l) => n + l.tokens, 0);
  const totalCost = links.filter((l) => sources.some((s) => s.id === l.from)).reduce((n, l) => n + (l.cost ?? 0), 0);

  const changeUnit = (next: "tokens" | "cost") => {
    if (unit === undefined) setOwnUnit(next);
    onUnitChange?.(next);
  };
  const measureLink = (link: TokenLink) => Math.max(0, activeUnit === "cost" ? link.cost ?? 0 : link.tokens);
  const bandsFor = (fromNodes: { id: string }[], toNodes: { id: string }[]) => {
    if (!geometry) return [];
    const relevant = links.filter((link) => fromNodes.some((node) => node.id === link.from) && toNodes.some((node) => node.id === link.to) && measureLink(link) > 0);
    const offsets = (id: string, side: "from" | "to", link: TokenLink, cardHeight: number) => {
      const group = relevant.filter((item) => item[side] === id);
      const total = group.reduce((sum, item) => sum + measureLink(item), 0);
      const before = group.slice(0, group.indexOf(link)).reduce((sum, item) => sum + measureLink(item), 0);
      return { top: cardHeight * (0.2 + 0.6 * before / total), height: cardHeight * 0.6 * measureLink(link) / total };
    };
    return relevant.flatMap((link, index) => {
      const from = geometry.cards[link.from];
      const to = geometry.cards[link.to];
      if (!from || !to) return [];
      const start = offsets(link.from, "from", link, from.height);
      const end = offsets(link.to, "to", link, to.height);
      const x1 = from.x + from.width, x2 = to.x, mid = (x1 + x2) / 2;
      const y1 = from.y + start.top, y2 = to.y + end.top;
      const source = sources.find((node) => node.id === link.from);
      const model = models.find((node) => node.id === link.from || node.id === link.to);
      const outcome = outcomes.find((node) => node.id === link.to);
      const fromColor = source ? source.color ?? KIND_COLOR[source.kind ?? ""] ?? "#a651f0" : model?.color ?? "#8a8f98";
      const toColor = outcome ? outcome.color ?? OUTCOME_COLOR[outcome.tone ?? ""] ?? "#8a8f98" : model?.color ?? "#8a8f98";
      return [{ ...link, key: `${link.from}-${link.to}-${index}`, fromColor, toColor, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2} L ${x2} ${y2 + end.height} C ${mid} ${y2 + end.height}, ${mid} ${y1 + start.height}, ${x1} ${y1 + start.height} Z` }];
    });
  };
  const bands = [...bandsFor(sources, models), ...bandsFor(models, outcomes)];

  const valueOf = (id: string, measure = activeUnit) => {
    const incoming = links.filter((l) => l.to === id);
    const outgoing = links.filter((l) => l.from === id);
    const set = incoming.length ? incoming : outgoing;
    return measure === "cost" ? set.reduce((n, l) => n + (l.cost ?? 0), 0) : set.reduce((n, l) => n + l.tokens, 0);
  };

  const card = (kind: "source" | "model" | "outcome", item: TokenSource | TokenModel | TokenOutcome, share: number) => {
    const id = item.id;
    const value = valueOf(id);
    const color = kind === "source" ? KIND_COLOR[(item as TokenSource).kind ?? ""] ?? "#a651f0" : kind === "model" ? (item as TokenModel).color ?? "#8a8f98" : OUTCOME_COLOR[(item as TokenOutcome).tone ?? ""];
    const label = item.label;
    return (
      <button
        key={id}
        type="button"
        className="ui-tflc__card"
        data-kind={kind}
        data-node-id={id}
        data-dim={focus && focus !== id || undefined}
        aria-label={`${label}, ${activeUnit === "cost" ? `$${value.toFixed(2)}` : `${compact(value)} tokens`}, ${Math.round(share * 100)}% of all`}
        aria-expanded={detail === id}
        onPointerEnter={() => setFocus(id)}
        onPointerLeave={() => setFocus(null)}
        onFocus={() => setFocus(id)}
        onBlur={() => setFocus(null)}
        onKeyDown={navigateCard}
        onClick={() => setDetail((d) => (d === id ? null : id))}
      >
        <span className="ui-tflc__card-top"><i style={{ background: color }} aria-hidden="true">{kind === "outcome" ? OUTCOME_ICON[(item as TokenOutcome).tone ?? ""] : kind === "model" ? (item as TokenModel).logo ?? label.slice(0, 1) : KIND_ICON[(item as TokenSource).kind ?? ""] ?? "•"}</i><b>{label}</b></span>
        <span className="ui-tflc__card-nums">
          <b>{activeUnit === "cost" ? `$${value.toFixed(2)}` : compact(value)}</b>
          {(item as TokenSource).apps ? <i>+{(item as TokenSource).total ?? (item as TokenSource).apps?.length}</i> : <span>{activeUnit === "cost" ? `${compact(valueOf(id, "tokens"))} tokens` : `$${valueOf(id, "cost").toFixed(2)}`}</span>}
        </span>
        <span className="ui-tflc__card-share"><i style={{ width: `${Math.min(share * 100, 100)}%`, background: color }} />{Math.round(share * 100)}% of all</span>
        {detail === id && (
          <span className="ui-tflc__detail">
            {kind === "model" && (item as TokenModel).price != null && <span>${(item as TokenModel).price! / 1000} / 1K tokens</span>}
            {kind === "source" && (item as TokenSource).file && <span>{(item as TokenSource).file}</span>}
            {links.filter((l) => l.from === id || l.to === id).slice(0, 4).map((l, i) => <span key={i}>{l.from === id ? "→" : "←"} {[...sources, ...models, ...outcomes].find((node) => node.id === (l.from === id ? l.to : l.from))?.label} {compact(l.tokens)}</span>)}
          </span>
        )}
      </button>
    );
  };

  return (
    <section className={["ui-tflc", className].filter(Boolean).join(" ")} aria-label={title} style={{ "--ui-tflc-h": `${height}px` } as CSSProperties} data-streaming={streaming || undefined}>
      <header className="ui-tflc__head">
        <div className="ui-tflc__head-row">
          <div><h3 className="ui-tflc__title">{title}</h3><p className="ui-tflc__headline"><b>{activeUnit === "cost" ? `$${totalCost.toFixed(2)}` : `${compact(totalTokens)}`}</b><span>{activeUnit === "cost" ? "spent" : "tokens"}</span><span>{activeUnit === "cost" ? `${compact(totalTokens)} tokens` : `$${totalCost.toFixed(2)}`}</span>{previous && <i>Last run {activeUnit === "cost" ? `$${previous.cost?.toFixed(2) ?? "0"}` : compact(previous.tokens ?? 0)}</i>}</p></div>
          <div className="ui-tflc__switch" role="radiogroup" aria-label="Unit">
            {(["tokens", "cost"] as const).map((u) => <button key={u} type="button" role="radio" aria-label={u === "tokens" ? "Tokens" : "Cost in dollars"} aria-checked={activeUnit === u} data-on={activeUnit === u || undefined} onClick={() => changeUnit(u)}>{u === "tokens" ? "Tokens" : "$"}</button>)}
          </div>
        </div>
      </header>

      <div className="ui-tflc__diagram" ref={diagramRef}>
        <svg className="ui-tflc__bands" viewBox={`0 0 ${geometry?.width || 1} ${geometry?.height || 1}`} aria-hidden="true">
          <defs>{bands.map((band, i) => <linearGradient id={`${gradientId}-${i}`} key={band.key}><stop stopColor={band.fromColor} /><stop offset="1" stopColor={band.toColor} /></linearGradient>)}</defs>
          {bands.map((band, i) => (
            <path key={band.key} d={band.d} fill={`url(#${gradientId}-${i})`} opacity="0.42" data-dim={focus && focus !== band.from && focus !== band.to || undefined} />
          ))}
        </svg>
        <div className="ui-tflc__columns">
          <div className="ui-tflc__column"><p>SOURCES</p>{sources.map((s) => card("source", s, valueOf(s.id) / ((activeUnit === "cost" ? totalCost : totalTokens) || 1)))}</div>
          <div className="ui-tflc__column"><p>MODELS</p>{models.map((m) => card("model", m, valueOf(m.id) / ((activeUnit === "cost" ? totalCost : totalTokens) || 1)))}</div>
          <div className="ui-tflc__column"><p>OUTCOME</p>{outcomes.map((o) => card("outcome", o, valueOf(o.id) / ((activeUnit === "cost" ? totalCost : totalTokens) || 1)))}</div>
        </div>
      </div>
    </section>
  );
}

const OUTCOME_COLOR: Record<string, string> = { delivered: "#1e8a4f", retried: "#e8b000", wasted: "#e5484d" };

/** Up/down walk a column, left/right keep the row across columns, Home/End jump within the column. */
function navigateCard(event: ReactKeyboardEvent<HTMLButtonElement>) {
  const key = event.key;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
  event.preventDefault();
  const card = event.currentTarget;
  const column = card.closest(".ui-tflc__column") as HTMLElement | null;
  const columns = Array.from(column?.parentElement?.querySelectorAll<HTMLElement>(".ui-tflc__column") ?? []);
  if (!column || columns.length === 0) return;
  const cardsOf = (col: HTMLElement) => Array.from(col.querySelectorAll<HTMLButtonElement>(".ui-tflc__card"));
  const cards = cardsOf(column);
  const ci = columns.indexOf(column);
  const ri = cards.indexOf(card);
  if (ri < 0) return;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const target = columns[ci + (key === "ArrowLeft" ? -1 : 1)];
    if (!target) return;
    const across = cardsOf(target);
    across[Math.min(ri, across.length - 1)]?.focus();
    return;
  }
  const next = key === "Home" ? 0
    : key === "End" ? cards.length - 1
      : key === "ArrowUp" ? Math.max(0, ri - 1)
        : Math.min(cards.length - 1, ri + 1);
  cards[next]?.focus();
}
