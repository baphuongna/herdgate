/* Adapted from Affect UI (components/root-cause-tree-clean.tsx), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./index.css";

export type CauseStatus = "open" | "checking" | "ruled-out" | "confirmed";
export type Cause = {
  id: string;
  title: string;
  icon?: ReactNode;
  files?: string[];
  gate?: "or" | "and";
  status?: CauseStatus;
  verdict?: string;
  evidence?: { kind: string; source?: string; content: string };
  at?: number;
  children?: Cause[];
};
export type RootCauseTreeProps = {
  failure?: Cause & { detail?: string };
  onAction?: (cause: Cause, action: "fix" | "retry") => void;
  formatTime?: (ms: number) => string;
  title?: string;
  className?: string;
};

export const DEFAULT_FAILURE: Cause & { detail?: string } = {
  id: "failure", title: "Checkout tests failing", files: ["tests/checkout.test.ts"], detail: "4 of 12", gate: "or",
  children: [
    { id: "coupon", title: "Coupon ignored", files: ["app/checkout/coupon.ts", "app/cart/total.ts"], status: "confirmed", gate: "and", verdict: "The coupon is sent as an amount and dropped when the cart total is recalculated.", children: [
      { id: "amount", title: "Sent as amount", files: ["app/checkout/coupon.ts"], status: "confirmed", verdict: "The discount is sent as an amount instead of a percentage.", evidence: { kind: "Diff", source: "app/checkout/coupon.ts", content: "- amount_off\n+ percent_off" } },
      { id: "total", title: "Cart drops it", files: ["app/cart/total.ts", "app/cart/use-cart.ts"], status: "confirmed", verdict: "The cart recalculates the total without applying the coupon.", evidence: { kind: "Log", content: "cart.total = 18400 // coupon not applied" } },
    ] },
    { id: "stripe", title: "Stripe errors", files: ["logs/stripe.log"], status: "ruled-out", at: 177000, verdict: "Every Stripe call in the run came back fine – 14 of 14 with 200.", evidence: { kind: "Tool call", source: "stripe.logs.list", content: '{ "since": "14:02", "status": "error" }\n→ 0 results' } },
    { id: "fixtures", title: "Stale fixtures", files: ["fixtures/prices.json"], status: "ruled-out", at: 189000, verdict: "The fixtures were made this morning – every price ID still matches.", evidence: { kind: "Query", source: "fixtures/prices.json", content: "price_monthly   1900   ✓ in Stripe\nprice_yearly   18000   ✓ in Stripe" } },
  ],
};
const labels: Record<CauseStatus, string> = { open: "Not checked", checking: "Checking", "ruled-out": "Ruled out", confirmed: "Confirmed" };
const defaultTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

type Item = { cause: Cause; depth: number; parent?: Item; start: number; end: number; index: number; size: number };

export function RootCauseTree({ failure = DEFAULT_FAILURE, onAction, formatTime = defaultTime, title = "Root cause", className }: RootCauseTreeProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [focused, setFocused] = useState(failure.id);
  const [width, setWidth] = useState(680);
  const container = useRef<HTMLElement>(null);
  const tree = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const items: Item[] = [];
  let leaf = 0;
  function walk(cause: Cause, depth: number, index: number, size: number, parent?: Item) {
    const item: Item = { cause, depth, parent, start: leaf, end: leaf, index, size };
    items.push(item);
    if (cause.children?.length) cause.children.forEach((child, i) => walk(child, depth + 1, i, cause.children!.length, item));
    else leaf++;
    item.end = leaf;
  }
  walk(failure, 0, 0, 1);
  const path = new Set<string>();
  items.filter(({ cause }) => cause.status === "confirmed" && !cause.children?.length).forEach((item) => {
    for (let node: Item | undefined = item; node; node = node.parent) path.add(node.cause.id);
  });
  const active = items.find(({ cause }) => cause.id === selected)?.cause;
  const narrow = width < 480;
  const cardWidth = Math.min(160, (width - 12 * (leaf - 1)) / leaf);
  const center = (item: Item) => width * (item.start + item.end) / (2 * leaf);
  const top = (item: Item) => item.depth * 128;
  const height = Math.max(...items.map((item) => top(item))) + 84;
  const moveFocus = (index: number) => {
    const item = items[Math.max(0, Math.min(items.length - 1, index))];
    setFocused(item.cause.id);
    tree.current?.querySelectorAll<HTMLElement>('[role="treeitem"]')[items.indexOf(item)]?.focus();
  };
  const time = (cause: Cause) => cause.at == null ? "" : ` · ${formatTime(cause.at)}`;

  return <section ref={container} className={["ui-rctc", className].filter(Boolean).join(" ")} data-narrow={narrow || undefined} aria-label={title}>
    <header className="ui-rctc__head"><span className="ui-rctc__mark" aria-hidden="true">♣</span><h3 className="ui-rctc__title">{title}</h3><span className="ui-rctc__live" data-on={items.some(({ cause }) => cause.status === "checking") || undefined}>◌ Investigating</span><span className="ui-rctc__sum">{items.length - 1} hypotheses · {items.filter(({ cause }) => cause.status === "ruled-out").length} ruled out</span></header>
    <div ref={tree} className="ui-rctc__tree" role="tree" aria-label={`Why ${failure.title}`} style={narrow ? undefined : { height }} onKeyDown={(event) => {
      const index = items.findIndex(({ cause }) => cause.id === focused);
      if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); moveFocus(index + 1); }
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); moveFocus(index - 1); }
      else if (event.key === "Home" || event.key === "End") { event.preventDefault(); moveFocus(event.key === "Home" ? 0 : items.length - 1); }
      else if (event.key === "Escape") setSelected(null);
    }}>
      {!narrow && <svg className="ui-rctc__lines" width={width} height={height} aria-hidden="true">{items.filter((item) => item.parent).map((item) => {
        const parent = item.parent!; const x1 = center(parent); const x2 = center(item); const y1 = top(parent) + 84; const y2 = top(item); const mid = y1 + 22;
        const d = `M ${x1} ${y1} V ${mid - 7} Q ${x1} ${mid} ${x1 + Math.sign(x2 - x1) * 7} ${mid} H ${x2 - Math.sign(x2 - x1) * 7} Q ${x2} ${mid} ${x2} ${mid + 7} V ${y2}`;
        return <g key={item.cause.id}><path className="ui-rctc__line" data-status={item.cause.status} d={d}/>{path.has(item.cause.id) && <path className="ui-rctc__line ui-rctc__line--path" style={{ "--ui-rctc-step": item.depth } as CSSProperties} pathLength="1" d={d}/>}</g>;
      })}</svg>}
      {!narrow && items.filter(({ cause }) => cause.children?.length).map((item) => <span key={item.cause.id} className="ui-rctc__gate" data-path={path.has(item.cause.id) || undefined} style={{left:center(item),top:top(item)+97}}>{(item.cause.gate ?? "or").toUpperCase()}</span>)}
      {items.map((item) => { const {cause, depth} = item; const status = cause.status ?? "open"; const isRoot = depth === 0; return <div key={cause.id} role="treeitem" aria-level={depth + 1} aria-setsize={item.size} aria-posinset={item.index + 1} aria-selected={selected === cause.id} aria-label={`${cause.title}, ${isRoot ? "failed" : labels[status].toLowerCase()}`} tabIndex={focused === cause.id ? 0 : -1} className="ui-rctc__card" data-root={isRoot || undefined} data-path={path.has(cause.id) || undefined} data-status={status} style={narrow ? {"--ui-rctc-depth": depth} as CSSProperties : {left:center(item)-(isRoot ? 204 : cardWidth)/2,top:top(item),width:isRoot ? 204 : cardWidth}} onFocus={() => setFocused(cause.id)} onClick={() => setSelected((current) => current === cause.id ? null : cause.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected((current) => current === cause.id ? null : cause.id); } }}>
        <span className="ui-rctc__card-top"><span className="ui-rctc__tile" aria-hidden="true">{cause.icon ?? (isRoot ? "▣" : "◈")}</span><span className="ui-rctc__name" title={cause.title}>{cause.title}</span>{narrow && !!cause.children?.length && <span className="ui-rctc__gate ui-rctc__gate--inline">{(cause.gate ?? "or").toUpperCase()}</span>}</span>
        <span className="ui-rctc__files">{cause.files?.length ? <><span className="ui-rctc__file" title={cause.files.join("\n")}>▤ <span className="ui-rctc__file-name">{cause.files[0].split("/").pop()}</span></span>{cause.files.length > 1 && <span className="ui-rctc__file-more">+{cause.files.length - 1}</span>}</> : null}</span>
        <span className="ui-rctc__meta"><span className="ui-rctc__glyph" aria-hidden="true">{isRoot ? "△" : status === "ruled-out" ? "×" : status === "confirmed" ? "●" : "◌"}</span>{isRoot ? <><span className="ui-rctc__badge" data-kind="failed">Failed</span><span className="ui-rctc__detail">{failure.detail}</span>{path.size > 0 && <span className="ui-rctc__badge" data-kind="found">Cause found</span>}</> : <span className="ui-rctc__state" data-status={status}>{labels[status]}{time(cause)}</span>}</span>
      </div>; })}
    </div>
    <div className="ui-rctc__panel" aria-live="polite">{active ? <div className="ui-rctc__panel-in"><div className="ui-rctc__panel-head"><span className="ui-rctc__glyph" aria-hidden="true">◈</span><span className="ui-rctc__panel-name">{active.title}</span>{active.id !== failure.id && <span className="ui-rctc__panel-meta">{labels[active.status ?? "open"]}{time(active)}</span>}</div><p className="ui-rctc__verdict">{active.verdict ?? (active.status === "checking" ? "Checking this now…" : active.status === "open" || !active.status ? "Not checked yet." : "")}</p>{active.files?.length ? <ul className="ui-rctc__panel-files">{active.files.map((file) => <li className="ui-rctc__file" key={file}>▤ {file}</li>)}</ul> : null}{active.evidence && <div className="ui-rctc__evidence"><span className="ui-rctc__label">{active.evidence.kind}<span className="ui-rctc__source">{active.evidence.source}</span></span><pre className="ui-rctc__code" tabIndex={0}><code>{active.evidence.content}</code></pre></div>}{active.status === "confirmed" && !active.children?.length && onAction && <div className="ui-rctc__actions"><button className="ui-rctc__btn" type="button" onClick={() => onAction(active,"retry")}>Retry from here</button><button className="ui-rctc__btn ui-rctc__btn--primary" type="button" onClick={() => onAction(active,"fix")}>Fix it</button></div>}</div> : <p className="ui-rctc__panel-placeholder">Pick a hypothesis to see its evidence.</p>}</div>
  </section>;
}
