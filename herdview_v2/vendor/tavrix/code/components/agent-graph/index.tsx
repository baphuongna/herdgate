"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import "./index.css";

export type GraphKind = "agent" | "tool" | "user";
export type GraphStatus = "idle" | "working" | "waiting" | "error" | "done";

export type GraphNode = {
  id: string;
  name: string;
  kind: GraphKind;
  short?: string;
  icon?: ReactNode;
  detail?: string;
  status?: GraphStatus;
  doing?: string;
  cost?: number;
  lead?: boolean;
};

export type GraphCall = {
  id: string;
  from: string;
  to: string;
  at: number;
  status?: "pending" | "ok" | "error";
  label?: string;
  ms?: number;
};

export type AgentGraphProps = {
  nodes: GraphNode[];
  calls?: GraphCall[];
  edges?: [string, string][];
  now?: number;
  heatWindow?: number;
  onSelect?: (node: GraphNode | null) => void;
  height?: number;
  formatCost?: (amount: number) => string;
  title?: string;
  className?: string;
};

type Point = { x: number; y: number };
type Spot = Point & { ring: number };
type EdgePlan = { key: string; p: Spot; q: Spot; turn: string; op: number; oq: number };

const statusLabel: Record<GraphStatus, string> = { idle: "Idle", working: "Working", waiting: "Needs you", error: "Error", done: "Done" };
const kindLabel: Record<GraphKind, string> = { agent: "agent", tool: "tool", user: "you" };
const finite = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const costLabel = (amount: number) => {
  const abs = Math.abs(amount);
  const out = abs > 0 && abs < 0.005 ? "<$0.01" : `$${abs < 10 ? abs.toFixed(2) : Math.round(abs).toLocaleString("en-US")}`;
  return amount < 0 && out !== "$0.00" ? `-${out}` : out;
};
const pad = (value: number) => String(value).padStart(2, "0");
const duration = (ms: number) => {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return `${minutes}m ${pad(Math.floor(ms / 1000) % 60)}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h ${pad(minutes % 60)}m` : `${Math.floor(hours / 24)}d ${hours % 24}h`;
};
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? "")
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const TAU = Math.PI * 2;
const circularMean = (angles: number[]) => {
  let sin = 0;
  let cos = 0;
  for (const angle of angles) {
    sin += Math.sin(angle * TAU);
    cos += Math.cos(angle * TAU);
  }
  return ((Math.atan2(sin, cos) / TAU) % 1 + 1) % 1;
};
// Walks an ellipse in 240 steps so nodes can be spaced by arc length, not angle.
const ellipseWalker = (cx: number, cy: number, rx: number, ry: number) => {
  const lengths = [0];
  let ax = cx;
  let ay = cy - ry;
  for (let i = 1; i <= 240; i++) {
    const angle = -Math.PI / 2 + (i / 240) * TAU;
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    lengths.push(lengths[i - 1] + Math.hypot(x - ax, y - ay));
    ax = x;
    ay = y;
  }
  const total = lengths[240] || 1;
  return (fraction: number): Point => {
    const target = (((fraction % 1) + 1) % 1) * total;
    let i = 1;
    while (i < 240 && lengths[i] < target) i++;
    const t = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    const angle = -Math.PI / 2 + ((i - 1 + t) / 240) * TAU;
    return { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) };
  };
};

const sizes = {
  wide: { lead: 56, agent: 46, tool: 34, user: 34 },
  narrow: { lead: 42, agent: 34, tool: 28, user: 28 },
};

function computeLayout(nodes: GraphNode[], pairs: [string, string][], width: number, height: number) {
  const narrow = width < 520;
  const size = narrow ? sizes.narrow : sizes.wide;
  const inset = narrow ? 28 : 48;
  const half = size.tool / 2;
  const side = half + inset;
  const top = half + (narrow ? 40 : 46);
  const bottom = half + (narrow ? 40 : 46);
  const cx = width / 2;
  const rx = Math.max(40, width / 2 - side);
  const ry = Math.max(40, (height - top - bottom) / 2);
  const cy = top + ry;
  const ix = 0.5;
  const iy = narrow ? 0.64 : 0.5;
  const outerAt = ellipseWalker(cx, cy, rx, ry);
  const innerAt = ellipseWalker(cx, cy, rx * ix, ry * iy);
  const agents = nodes.filter((node) => node.kind === "agent");
  const lead = (agents.find((node) => node.lead) ?? agents[0])?.id;
  const others = agents.filter((node) => node.id !== lead);
  const outer = nodes.filter((node) => node.kind !== "agent");
  const spots = new Map<string, Spot>();
  const measured = new Map<string, number>();
  const pop = new Map<string, number>();
  const draw = new Map<string, number>();

  if (lead) {
    spots.set(lead, { x: cx, y: cy, ring: 0 });
    measured.set(lead, 0);
    draw.set(lead, -1);
  }

  const fractions = new Map<string, number>();
  others.forEach((node, index) => {
    const fraction = others.length === 1 ? 0.5 : (index + 0.5) / others.length;
    fractions.set(node.id, fraction);
    spots.set(node.id, { ...innerAt(fraction), ring: 1 });
    draw.set(node.id, 140 + index * 90);
    pop.set(node.id, 140 + index * 90 + 260);
  });

  const adjacency = new Map<string, string[]>();
  for (const [a, b] of pairs) {
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
  }

  const ranked = outer.map((node, index) => {
    const linked = (adjacency.get(node.id) ?? []).map((id) => fractions.get(id)).filter((value): value is number => value !== undefined);
    const preference = linked.length ? circularMean(linked) : node.kind === "user" ? 0 : (index + 0.5) / Math.max(1, outer.length);
    return { id: node.id, preference, index };
  });
  ranked.sort((a, b) => a.preference - b.preference || a.index - b.index);
  const count = ranked.length;
  if (count) {
    const rotation = circularMean(ranked.map((node, index) => node.preference - index / count));
    ranked.forEach((node, index) => spots.set(node.id, { ...outerAt(rotation + index / count), ring: 2 }));
    [...ranked]
      .sort((a, b) => ((rotation + ranked.indexOf(a) / count) % 1) - ((rotation + ranked.indexOf(b) / count) % 1))
      .forEach((node, index) => {
        draw.set(node.id, 620 + index * 70);
        pop.set(node.id, 620 + index * 70 + 260);
      });
  }

  for (const node of nodes) measured.set(node.id, node.id === lead ? size.lead : size[node.kind]);

  const tolerance = Math.min(96, width * 0.12);
  const clear = narrow ? { x: 64, y: 76 } : { x: 96, y: 84 };
  const free = (id: string, point: Point) =>
    [...spots].every(([other, spot]) => other === id || Math.abs(spot.x - point.x) > clear.x * 0.8 || Math.abs(spot.y - point.y) > clear.y * 0.8);

  for (const node of outer) {
    const spot = spots.get(node.id);
    if (!spot || free(node.id, spot)) continue;
    const angle = Math.atan2(spot.y - cy, spot.x - cx);
    search: for (let radius = 8; radius <= 120; radius += 8) {
      for (const offset of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const candidate = { x: spot.x + Math.cos(angle + offset) * radius, y: spot.y + Math.sin(angle + offset) * radius };
        if (
          candidate.x >= side &&
          candidate.x <= width - side &&
          candidate.y >= top &&
          candidate.y <= height - bottom &&
          free(node.id, candidate)
        ) {
          spot.x = candidate.x;
          spot.y = candidate.y;
          break search;
        }
      }
    }
  }

  for (const node of outer) {
    const spot = spots.get(node.id);
    const linked = (adjacency.get(node.id) ?? []).map((id) => spots.get(id));
    const anchor = linked.find((item) => item?.ring === 1) ?? linked.find((item) => item?.ring === 0);
    if (!spot || !anchor) continue;
    const unobstructed = (point: Point) =>
      [...spots].every(([id, other]) => id === node.id || Math.abs(other.x - point.x) > clear.x || Math.abs(other.y - point.y) > clear.y);
    const dx = Math.abs(spot.x - anchor.x);
    const dy = Math.abs(spot.y - anchor.y);
    if (dx < 8 || (dx < tolerance && unobstructed({ x: anchor.x, y: spot.y }))) spot.x = anchor.x;
    else if (dy < 8 || (dy < tolerance && unobstructed({ x: spot.x, y: anchor.y }))) spot.y = anchor.y;
  }

  return { w: width, h: height, narrow, cx, cy, rx, ry, ix, iy, lead, spots, size: measured, pop, draw };
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const turnGap = 8;

function makeRoute(a: Point, b: Point, turn: string): { d: string; at: (fraction: number) => Point } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const radius = Math.min(turnGap, Math.abs(dx), Math.abs(dy));
  if (Math.abs(dx) < 1 || Math.abs(dy) < 1 || radius < 0.5)
    return { d: `M${round1(a.x)} ${round1(a.y)}L${round1(b.x)} ${round1(b.y)}`, at: (t) => ({ x: a.x + dx * t, y: a.y + dy * t }) };
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const corner = turn === "vh" ? { x: a.x, y: b.y } : { x: b.x, y: a.y };
  const before = turn === "vh" ? { x: corner.x, y: corner.y - sy * radius } : { x: corner.x - sx * radius, y: corner.y };
  const after = turn === "vh" ? { x: corner.x + sx * radius, y: corner.y } : { x: corner.x, y: corner.y + sy * radius };
  const d = `M${round1(a.x)} ${round1(a.y)}L${round1(before.x)} ${round1(before.y)}Q${round1(corner.x)} ${round1(corner.y)} ${round1(after.x)} ${round1(after.y)}L${round1(b.x)} ${round1(b.y)}`;
  const points: Point[] = [a, before];
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const u = 1 - t;
    points.push({
      x: u * u * before.x + 2 * u * t * corner.x + t * t * after.x,
      y: u * u * before.y + 2 * u * t * corner.y + t * t * after.y,
    });
  }
  points.push(b);
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const total = lengths[lengths.length - 1] || 1;
  return {
    d,
    at: (fraction) => {
      const target = clamp(fraction, 0, 1) * total;
      let i = 1;
      while (i < points.length - 1 && lengths[i] < target) i++;
      const t = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      return { x: points[i - 1].x + (points[i].x - points[i - 1].x) * t, y: points[i - 1].y + (points[i].y - points[i - 1].y) * t };
    },
  };
}

function planEdges(keys: string[], spots: Map<string, Spot>, sizes: Map<string, number>, center: Point, gap: number) {
  const plans: EdgePlan[] = [];
  const sides = new Map<string, { plan: EdgePlan; end: "p" | "q"; order: number }[]>();
  const crossings = (points: Point[], excluded: string[]) => {
    let count = 0;
    for (const [id, spot] of spots) {
      if (excluded.includes(id)) continue;
      const margin = (sizes.get(id) ?? 34) / 2 + 6;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        if (
          Math.min(a.x, b.x) - margin < spot.x &&
          spot.x < Math.max(a.x, b.x) + margin &&
          Math.min(a.y, b.y) - margin < spot.y &&
          spot.y < Math.max(a.y, b.y) + margin
        )
          count++;
      }
    }
    return count;
  };
  const add = (id: string, side: string, entry: { plan: EdgePlan; end: "p" | "q"; order: number }) => {
    const key = `${id}:${side}`;
    sides.set(key, [...(sides.get(key) ?? []), entry]);
  };

  for (const key of keys) {
    const [first, second] = key.split("|");
    const from = spots.get(first);
    const to = spots.get(second);
    if (!from || !to) continue;
    const forward = from.ring < to.ring || (from.ring === to.ring && first < second);
    const [startId, endId] = forward ? [first, second] : [second, first];
    const p = forward ? from : to;
    const q = forward ? to : from;
    let turn: string;
    if (Math.abs(q.x - p.x) < 1) turn = "v";
    else if (Math.abs(q.y - p.y) < 1) turn = "h";
    else {
      const aligned = Math.sign(q.x - p.x) === Math.sign(p.x - center.x) || Math.abs(p.x - center.x) < 1;
      const preferred = p.ring === 0 ? "vh" : p.ring === q.ring || aligned ? "hv" : "vh";
      const alternative = preferred === "vh" ? "hv" : "vh";
      const pointsFor = (direction: string) => [p, direction === "vh" ? { x: p.x, y: q.y } : { x: q.x, y: p.y }, q];
      turn = crossings(pointsFor(preferred), [startId, endId]) > crossings(pointsFor(alternative), [startId, endId]) ? alternative : preferred;
    }
    const plan: EdgePlan = { key, p, q, turn, op: 0, oq: 0 };
    plans.push(plan);
    const vertical = turn === "v" || turn === "vh";
    const fromVertical = turn === "v" || turn === "hv";
    const long = Math.abs(vertical ? q.y - p.y : q.x - p.x);
    const short = Math.abs(vertical ? q.x - p.x : q.y - p.y);
    const outSign = turn === "v" || turn === "h" ? 0 : Math.sign(vertical ? q.x - p.x : q.y - p.y);
    const inSign = turn === "v" || turn === "h" ? 0 : Math.sign(fromVertical ? p.x - q.x : p.y - q.y);
    add(startId, vertical ? (q.y > p.y ? "bottom" : "top") : q.x > p.x ? "right" : "left", {
      plan,
      end: "p",
      order: outSign * (1e5 - long),
    });
    add(endId, fromVertical ? (p.y > q.y ? "bottom" : "top") : p.x > q.x ? "right" : "left", {
      plan,
      end: "q",
      order: inSign * (1e5 - short),
    });
  }

  for (const [key, entries] of sides) {
    if (entries.length < 2) continue;
    const size = sizes.get(key.slice(0, key.lastIndexOf(":"))) ?? 34;
    const spacing = Math.min(gap, (size * 0.6) / (entries.length - 1));
    entries.sort((a, b) => a.order - b.order);
    entries.forEach((entry, index) => {
      const offset = (index - (entries.length - 1) / 2) * spacing;
      if (entry.end === "p") entry.plan.op = offset;
      else entry.plan.oq = offset;
    });
  }

  const routes = new Map<string, ReturnType<typeof makeRoute>>();
  for (const { key, p, q, turn, op, oq } of plans) {
    if (turn === "v") {
      const x = p.x + (op || oq);
      routes.set(key, makeRoute({ x, y: p.y }, { x, y: q.y }, "vh"));
    } else if (turn === "h") {
      const y = p.y + (op || oq);
      routes.set(key, makeRoute({ x: p.x, y }, { x: q.x, y }, "hv"));
    } else if (turn === "vh") {
      routes.set(key, makeRoute({ x: p.x + op, y: p.y }, { x: q.x, y: q.y + oq }, "vh"));
    } else {
      routes.set(key, makeRoute({ x: p.x, y: p.y + op }, { x: q.x + oq, y: q.y }, "hv"));
    }
  }
  return routes;
}

const easeTravel = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const SVG_NS = "http://www.w3.org/2000/svg";
const RIPPLE = 720;

function NetworkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 8.4 3.2 4M8 8.4l5-4.2M8 8.4l4.4 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5" />
      <circle cx="8" cy="8.4" r="2.4" fill="currentColor" />
      <circle cx="3.2" cy="4" r="1.6" fill="currentColor" />
      <circle cx="13" cy="4.2" r="1.6" fill="currentColor" />
      <circle cx="12.4" cy="12.4" r="1.6" fill="currentColor" />
    </svg>
  );
}
function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.57757 15.4816C5.1628 16.324 1.45336 18.0441 3.71266 20.1966C4.81631 21.248 6.04549 22 7.59087 22H16.4091C17.9545 22 19.1837 21.248 20.2873 20.1966C22.5466 18.0441 18.8372 16.324 17.4224 15.4816C14.1048 13.5061 9.89519 13.5061 6.57757 15.4816Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.5 6.5C16.5 8.98528 14.4853 11 12 11C9.51472 11 7.5 8.98528 7.5 6.5C7.5 4.01472 9.51472 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5Z" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M19 5L5 19M5 5L19 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ArrowRight() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 12L4 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15 17C15 17 20 13.3176 20 12C20 10.6824 15 7 15 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ArrowLeft() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12L20 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 17C9 17 4 13.3176 4 12C4 10.6824 9 7 9 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function DoneIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 14L8.5 17.5L19 6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" /></svg>;
}
function WaitIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 7V13" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
      <path d="M12 17.5V17.6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3.4" />
    </svg>
  );
}
function ErrorIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 6.5V12L15 14.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.8" />
    </svg>
  );
}
function Spinner() {
  return (
    <svg className="ui-aggc__spin" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}

type Pulse = {
  call: string;
  from: string;
  to: string;
  kind: "req" | "res" | "ask" | "askres" | "err";
  start: number;
  dur: number;
  then?: string;
  el?: SVGGElement;
  live?: boolean;
};
type Ripple = { node: string; kind: Pulse["kind"]; start: number; el?: SVGRectElement };
type Body = Point & { vx: number; vy: number };

export function AgentGraph({
  nodes,
  calls = [],
  edges = [],
  now,
  heatWindow = 20000,
  onSelect,
  height,
  formatCost = costLabel,
  title = "Agent graph",
  className,
}: AgentGraphProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pulseLayer = useRef<SVGGElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  const [width, setWidth] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [tick, setTick] = useState(() => Date.now());

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    setWidth(node.offsetWidth);
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth));
    observer.observe(node);
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => {
      observer.disconnect();
      query.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (now !== undefined) return;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [now]);

  const clock = now ?? tick;
  const previous = useRef(new Map<string, GraphNode>());
  const [leaving, setLeaving] = useState<GraphNode[]>([]);
  const ids = new Set(nodes.map((node) => node.id));
  const outgoing = leaving.filter((node) => !ids.has(node.id));
  const leavingIds = new Set(outgoing.map((node) => node.id));

  useLayoutEffect(() => {
    const gone = [...previous.current.values()].filter((node) => !ids.has(node.id));
    previous.current = new Map(nodes.map((node) => [node.id, node]));
    if (!gone.length) return;
    const goneIds = new Set(gone.map((node) => node.id));
    setLeaving((current) => [...current.filter((node) => !goneIds.has(node.id)), ...gone]);
    window.setTimeout(() => setLeaving((current) => current.filter((node) => !goneIds.has(node.id))), 460);
  });

  const rendered = [...nodes, ...outgoing];
  const byId = new Map(rendered.map((node) => [node.id, node]));
  const pairs = new Map<string, [string, string]>();
  const addPair = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return;
    const key = edgeKey(a, b);
    if (!pairs.has(key)) pairs.set(key, a < b ? [a, b] : [b, a]);
  };
  edges.forEach(([a, b]) => addPair(a, b));
  calls.forEach((call) => Number.isFinite(call.at) && addPair(call.from, call.to));
  const pairList = [...pairs.entries()];

  const panelHeight = height ?? Math.round(width < 520 ? clamp(width * 1.7, 380, 640) : clamp(width * 0.6, 360, 520)) + 32;
  const layoutKey = JSON.stringify([
    width,
    panelHeight,
    nodes.map((node) => [node.id, node.kind, +!!node.lead]),
    pairList.filter(([, [a, b]]) => ids.has(a) && ids.has(b)).map(([key]) => key),
  ]);
  const layout = useMemo(
    () => computeLayout(nodes, pairList.filter(([, [a, b]]) => ids.has(a) && ids.has(b)).map(([, pair]) => pair), width, panelHeight),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layoutKey],
  );

  const nodeEls = useRef(new Map<string, HTMLDivElement>());
  const edgeEls = useRef(new Map<string, SVGPathElement>());
  const frameRef = useRef<(time: number, dt: number) => void>(() => {});
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const pairsRef = useRef(pairList);
  pairsRef.current = pairList;
  const kindRef = useRef(byId);
  kindRef.current = byId;

  // A frame writes positions, routes and pulses straight to the DOM.
  const state = useRef({
    bodies: new Map<string, Body>(),
    drawn: new Map<string, Spot>(),
    rings: new Map<string, number>(),
    pulses: [] as Pulse[],
    seq: 0,
    ripples: [] as Ripple[],
    flashes: [] as { el: Element; attr: string; until: number }[],
    arrived: new Set<string>(),
    live: new Map<string, number>(),
    readyAt: 0,
    routes: new Map<string, ReturnType<typeof makeRoute>>(),
    routeSig: "",
  });

  for (const [id, spot] of layout.spots) state.current.rings.set(id, spot.ring);

  const flash = (el: Element | undefined | null, attr: string, until: number) => {
    if (!el) return;
    el.setAttribute(attr, "");
    state.current.flashes.push({ el, attr, until });
  };
  const release = (key: string) => {
    const current = (state.current.live.get(key) ?? 1) - 1;
    if (current > 0) state.current.live.set(key, current);
    else {
      state.current.live.delete(key);
      edgeEls.current.get(key)?.removeAttribute("data-live");
    }
  };
  const answer = (call: GraphCall, from: string, to: string, status: string | undefined, start: number) => {
    const asked = kindRef.current.get(to)?.kind === "user";
    state.current.pulses.push({
      call: call.id,
      from: to,
      to: from,
      kind: status === "error" ? "err" : asked ? "askres" : "res",
      start,
      dur: 0,
    });
  };

  const frame = (time: number, dt: number) => {
    const s = state.current;
    const l = layoutRef.current;
    if (!l.w) return;
    s.readyAt ||= time;
    const still = reducedRef.current;
    for (const [id, el] of nodeEls.current) {
      const target = l.spots.get(id);
      let body = s.bodies.get(id);
      if (!body) {
        let initial = target;
        if (time - s.readyAt > 200 && !still) {
          for (const [, [a, b]] of pairsRef.current) {
            const linked = a === id ? b : b === id ? a : null;
            const drawn = linked ? s.drawn.get(linked) : undefined;
            if (drawn) {
              initial = drawn;
              break;
            }
          }
        }
        if (!initial) continue;
        body = { x: initial.x, y: initial.y, vx: 0, vy: 0 };
        s.bodies.set(id, body);
      }
      if (target) {
        if (still) {
          body.x = target.x;
          body.y = target.y;
          body.vx = body.vy = 0;
        } else if (dt > 0) {
          body.vx += (49 * (target.x - body.x) - 14 * body.vx) * dt;
          body.vy += (49 * (target.y - body.y) - 14 * body.vy) * dt;
          body.x += body.vx * dt;
          body.y += body.vy * dt;
        }
      }
      s.drawn.set(id, { x: round1(body.x), y: round1(body.y), ring: s.rings.get(id) ?? 2 });
      el.style.transform = `translate3d(${round1(body.x)}px, ${round1(body.y)}px, 0)`;
    }
    for (const id of [...s.bodies.keys()]) {
      if (!nodeEls.current.has(id)) {
        s.bodies.delete(id);
        s.drawn.delete(id);
      }
    }

    const center = { x: l.cx, y: l.cy };
    const keys = [...edgeEls.current.keys()];
    let signature = `${l.w}:${l.h}:${keys.join(",")}`;
    for (const [id, spot] of s.drawn) signature += `|${id}:${round1(spot.x)},${round1(spot.y)}`;
    if (signature !== s.routeSig) {
      s.routeSig = signature;
      s.routes = planEdges(keys, s.drawn, l.size, center, l.narrow ? 6 : turnGap);
      for (const [key, el] of edgeEls.current) {
        const route = s.routes.get(key);
        if (route) el.setAttribute("d", route.d);
      }
    }

    const routeOf = (from: string, to: string) => s.routes.get(edgeKey(from, to)) ?? null;
    const layer = pulseLayer.current;
    const pending: Pulse[] = [];
    for (const pulse of s.pulses) {
      const a = s.drawn.get(pulse.from);
      const b = s.drawn.get(pulse.to);
      const key = edgeKey(pulse.from, pulse.to);
      const edge = edgeEls.current.get(key);
      if (!a || !b || !layer || !edge) {
        pulse.el?.remove();
        if (pulse.live) release(key);
        continue;
      }
      pulse.dur ||= clamp((Math.hypot(b.x - a.x, b.y - a.y) * 1.15) / 0.3, 520, 1200);
      const progress = (time - pulse.start) / pulse.dur;
      if (progress < 0) {
        pending.push(pulse);
        continue;
      }
      if (!pulse.el) {
        const group = document.createElementNS(SVG_NS, "g");
        group.setAttribute("class", "ui-aggc__pulse");
        group.setAttribute("data-kind", pulse.kind);
        const gradient = document.createElementNS(SVG_NS, "linearGradient");
        gradient.id = `${uid.replace(/:/g, "")}-s${++s.seq}`;
        gradient.setAttribute("gradientUnits", "userSpaceOnUse");
        for (const [offset, opacity] of [
          ["0", "0"],
          ["1", "1"],
        ]) {
          const stop = document.createElementNS(SVG_NS, "stop");
          stop.setAttribute("offset", offset);
          stop.setAttribute("stop-opacity", opacity);
          stop.setAttribute("class", "ui-aggc__stop");
          gradient.appendChild(stop);
        }
        const glow = document.createElementNS(SVG_NS, "path");
        glow.setAttribute("class", "ui-aggc__streak-glow");
        glow.setAttribute("stroke", `url(#${gradient.id})`);
        glow.setAttribute("filter", `url(#${uid}-blur)`);
        const streak = document.createElementNS(SVG_NS, "path");
        streak.setAttribute("class", "ui-aggc__streak");
        streak.setAttribute("stroke", `url(#${gradient.id})`);
        group.append(gradient, glow, streak);
        layer.appendChild(group);
        pulse.el = group;
        pulse.live = true;
        s.live.set(key, (s.live.get(key) ?? 0) + 1);
        edge.setAttribute("data-live", "");
      }
      if (progress >= 1) {
        pulse.el.remove();
        release(key);
        s.ripples.push({ node: pulse.to, kind: pulse.kind, start: time });
        if (pulse.kind === "err") flash(edgeEls.current.get(key), "data-error", time + 1500);
        if (pulse.kind === "req" || pulse.kind === "ask") {
          if (pulse.then) {
            const call = calls.find((item) => item.id === pulse.call);
            if (call) answer(call, pulse.from, pulse.to, pulse.then, time + 90);
          } else {
            s.arrived.add(pulse.call);
            if (s.arrived.size > 400) s.arrived.delete(s.arrived.values().next().value as string);
          }
        }
        continue;
      }

      const route = routeOf(pulse.from, pulse.to);
      if (!route) {
        pending.push(pulse);
        continue;
      }
      const forward = a.ring < b.ring || (a.ring === b.ring && pulse.from < pulse.to);
      const eased = easeTravel(progress);
      const tail = Math.min(0.3, 36 / (Math.hypot(b.x - a.x, b.y - a.y) * 1.15 || 1));
      const head = eased * (1 + tail);
      const from = Math.max(0, head - tail);
      const to = Math.min(1, head);
      const points: Point[] = [];
      for (let i = 0; i <= 16; i++) points.push(route.at(forward ? from + ((to - from) * i) / 16 : 1 - (from + ((to - from) * i) / 16)));
      const [gradient, glow, streak] = pulse.el.children as unknown as [SVGLinearGradientElement, SVGPathElement, SVGPathElement];
      const d = `M${points.map((point) => `${round1(point.x)} ${round1(point.y)}`).join("L")}`;
      streak.setAttribute("d", d);
      glow.setAttribute("d", d);
      gradient.setAttribute("x1", String(round1(points[0].x)));
      gradient.setAttribute("y1", String(round1(points[0].y)));
      gradient.setAttribute("x2", String(round1(points[16].x)));
      gradient.setAttribute("y2", String(round1(points[16].y)));
      (pulse.el as SVGGElement).style.opacity = String(Math.min(1, progress * 7, (1 - progress) * 4));
      pending.push(pulse);
    }
    s.pulses = pending;

    const ripples: Ripple[] = [];
    for (const ripple of s.ripples) {
      const spot = s.drawn.get(ripple.node);
      const progress = (time - ripple.start) / RIPPLE;
      if (!spot || progress >= 1 || !layer) {
        ripple.el?.remove();
        continue;
      }
      if (!ripple.el) {
        ripple.el = document.createElementNS(SVG_NS, "rect");
        ripple.el.setAttribute("class", "ui-aggc__ripple");
        ripple.el.setAttribute("data-kind", ripple.kind);
        layer.appendChild(ripple.el);
      }
      const half = (l.size.get(ripple.node) ?? 34) / 2;
      const eased = easeOut(progress);
      const radius = half + 1 + eased * (l.narrow ? 9 : 13);
      ripple.el.setAttribute("cx", String(round1(spot.x)));
      ripple.el.setAttribute("cy", String(round1(spot.y)));
      ripple.el.setAttribute("r", String(round1(radius)));
      ripple.el.setAttribute("x", String(round1(spot.x - radius)));
      ripple.el.setAttribute("y", String(round1(spot.y - radius)));
      ripple.el.setAttribute("width", String(round1(radius * 2)));
      ripple.el.setAttribute("height", String(round1(radius * 2)));
      ripple.el.setAttribute("rx", String(round1(half * 0.5 + 1 + eased * 4)));
      ripple.el.style.opacity = String(0.55 * (1 - eased));
      ripples.push(ripple);
    }
    s.ripples = ripples;
    s.flashes = s.flashes.filter((item) => {
      if (time < item.until) return true;
      item.el.removeAttribute(item.attr);
      return false;
    });
  };
  frameRef.current = frame;

  useEffect(() => {
    if (reduced) return;
    let handle = 0;
    let previousTime = performance.now();
    let visible = true;
    const loop = (time: number) => {
      const dt = Math.min(0.05, Math.max(0, (time - previousTime) / 1000));
      previousTime = time;
      frameRef.current(time, dt);
      handle = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const restart = () => {
      if (handle || !visible || document.hidden) return;
      previousTime = performance.now();
      handle = requestAnimationFrame(loop);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      restart();
    });
    if (rootRef.current) observer.observe(rootRef.current);
    document.addEventListener("visibilitychange", restart);
    handle = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(handle);
      observer.disconnect();
      document.removeEventListener("visibilitychange", restart);
    };
  }, [reduced]);

  useLayoutEffect(() => frameRef.current(performance.now(), 0));

  const recent = useRef(new Map<string, string>());
  useLayoutEffect(() => {
    const first = recent.current.size === 0;
    if (first) recent.current = new Map();
    const statuses = recent.current;
    const time = performance.now();
    for (const call of calls) {
      const status = call.status ?? "ok";
      const previousStatus = statuses.get(call.id);
      if (
        previousStatus === status ||
        (!first && call.at > clock + 1) ||
        (statuses.set(call.id, status), first || (previousStatus === undefined && call.at < clock - 4000))
      )
        continue;
      const key = edgeKey(call.from, call.to);
      if (reduced) {
        flash(edgeEls.current.get(key), "data-live", time + 900);
        if (status === "error") flash(edgeEls.current.get(key), "data-error", time + 1500);
        window.setTimeout(() => frameRef.current(performance.now(), 0), 1600);
        continue;
      }
      if (previousStatus === undefined) {
        const asked = kindRef.current.get(call.to)?.kind === "user";
        state.current.pulses.push({
          call: call.id,
          from: call.from,
          to: call.to,
          kind: asked ? "ask" : "req",
          start: time,
          dur: 0,
          then: status === "pending" ? undefined : status,
        });
      } else {
        const outbound = state.current.pulses.find((pulse) => pulse.call === call.id && (pulse.kind === "req" || pulse.kind === "ask"));
        if (outbound) outbound.then = status;
        else answer(call, call.to, call.from, status, time);
      }
    }
    if (statuses.size > calls.length * 2 + 100) {
      const live = new Set(calls.map((call) => call.id));
      for (const id of [...statuses.keys()]) if (!live.has(id)) statuses.delete(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calls]);

  const [hovered, setHovered] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const selected = open ? byId.get(open) : undefined;
  const focusId = hovered ?? (selected ? open : null);
  const near = new Set<string>();
  if (focusId) {
    near.add(focusId);
    for (const [, [a, b]] of pairList) {
      if (a === focusId) near.add(b);
      if (b === focusId) near.add(a);
    }
  }
  const select = (id: string | null) => {
    setOpen(id);
    onSelect?.(id ? byId.get(id) ?? null : null);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!cardRef.current?.contains(target) && !target.closest?.("[data-agg-node]")) select(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  });

  useEffect(() => {
    if (open && !byId.has(open)) select(null);
  });

  useLayoutEffect(() => {
    const card = cardRef.current;
    const spot = open ? layout.spots.get(open) : undefined;
    if (!card || !spot || layout.narrow) return;
    const half = (layout.size.get(open!) ?? 40) / 2;
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    const left = spot.x < layout.w / 2;
    card.style.left = `${clamp(left ? spot.x + half + 18 : spot.x - half - 18 - cardWidth, 8, layout.w - cardWidth - 8)}px`;
    card.style.top = `${clamp(spot.y - cardHeight / 2, 8, layout.h - cardHeight - 8)}px`;
  });

  const recentCalls = new Map<string, GraphCall[]>();
  const counts = new Map<string, number>();
  const outgoingCounts = new Map<string, Map<string, number>>();
  let totalCalls = 0;
  const heat = new Map<string, { n: number; last: number }>();
  for (const call of calls) {
    if (call.from === call.to || !byId.has(call.from) || !byId.has(call.to) || !Number.isFinite(call.at)) continue;
    if (call.at > clock) continue;
    for (const id of [call.from, call.to]) {
      const list = recentCalls.get(id) ?? [];
      list.push(call);
      if (list.length > 4) list.shift();
      recentCalls.set(id, list);
      if (call.at > clock - 60000) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    if (call.at > clock - 60000) {
      const map = outgoingCounts.get(call.from) ?? new Map<string, number>();
      map.set(call.to, (map.get(call.to) ?? 0) + 1);
      outgoingCounts.set(call.from, map);
      totalCalls++;
    }
    const key = edgeKey(call.from, call.to);
    const entry = heat.get(key) ?? { n: 0, last: 0 };
    if (call.at > clock - heatWindow) entry.n++;
    entry.last = Math.max(entry.last, call.at);
    heat.set(key, entry);
  }

  const shown = layout.w > 0;
  const delays = useRef(new Map<string, number>());
  const settled = useRef(false);
  if (layout.w > 0) {
    for (const node of rendered) if (!delays.current.has(node.id)) delays.current.set(node.id, settled.current ? 0 : layout.pop.get(node.id) ?? 0);
    for (const [key, [a, b]] of pairList) if (!delays.current.has(key)) delays.current.set(key, settled.current ? 0 : Math.max(layout.draw.get(a) ?? 0, layout.draw.get(b) ?? 0));
    for (const key of [...delays.current.keys()]) if (!byId.has(key) && !pairs.has(key)) delays.current.delete(key);
  }
  useEffect(() => {
    if (layout.w) settled.current = true;
  }, [layout.w]);

  const nodeCalls = (id: string) => [...(recentCalls.get(id) ?? [])].reverse();
  const nodeCount = (id: string) => counts.get(id) ?? 0;

  const renderNode = (node: GraphNode) => {
    const size = layout.size.get(node.id) ?? 34;
    const gone = leavingIds.has(node.id);
    const isLead = node.id === layout.lead;
    const narrow = layout.narrow;
    const label = narrow ? node.short ?? node.name : node.name;
    const status = node.status ?? "idle";
    const detail = node.kind !== "agent" || narrow ? undefined : status === "waiting" || status === "error" ? statusLabel[status] : node.detail;
    const delay = delays.current.get(node.id) ?? 0;
    const spot = layout.spots.get(node.id);
    const above = !!spot && (node.kind === "agent" ? narrow && spot.ring === 1 && spot.y < layout.cy : spot.y < layout.cy - layout.ry * 0.45);
    return (
      <div
        key={node.id}
        className="ui-aggc__node"
        data-kind={node.kind}
        data-lead={isLead ? "" : undefined}
        data-status={status}
        data-leaving={gone ? "" : undefined}
        data-dim={focusId && !near.has(node.id) ? "" : undefined}
        data-open={open === node.id ? "" : undefined}
        style={{ "--d": `${size}px`, zIndex: open === node.id || hovered === node.id ? 3 : isLead ? 2 : 1 } as CSSProperties}
        ref={(el) => {
          if (el) nodeEls.current.set(node.id, el);
          else nodeEls.current.delete(node.id);
        }}
      >
        <div className="ui-aggc__body" style={{ animationDelay: `${delay}ms` }}>
          <span className="ui-aggc__ring" aria-hidden="true" />
          <button
            type="button"
            className="ui-aggc__disc"
            data-agg-node=""
            data-logo={node.icon ? "" : undefined}
            title={[node.name, node.detail].filter(Boolean).join(" · ") || undefined}
            tabIndex={gone ? -1 : undefined}
            aria-label={`${node.name}, ${kindLabel[node.kind]}${node.status ? `, ${statusLabel[status].toLowerCase()}` : ""}${node.doing ? `: ${node.doing}` : ""}. ${nodeCount(node.id)} ${nodeCount(node.id) === 1 ? "call" : "calls"} in the last minute`}
            aria-haspopup="dialog"
            aria-expanded={open === node.id}
            aria-controls={open === node.id ? uid : undefined}
            onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(node.id)}
            onPointerLeave={() => setHovered((current) => (current === node.id ? null : current))}
            onFocus={() => setHovered(node.id)}
            onBlur={() => setHovered((current) => (current === node.id ? null : current))}
            onClick={() => select(open === node.id ? null : node.id)}
          >
            {node.icon ?? (node.kind === "user" ? <PersonIcon /> : <span className="ui-aggc__initials">{initials(node.name)}</span>)}
          </button>
          <span className="ui-aggc__stroke" aria-hidden="true" />
          {(status === "waiting" || status === "error" || status === "done") && node.kind === "agent" && (
            <span className="ui-aggc__badge" data-status={status} aria-hidden="true">
              {status === "waiting" ? <WaitIcon /> : status === "error" ? <ErrorIcon /> : <DoneIcon />}
            </span>
          )}
          {(label || detail) && (
            <span className="ui-aggc__label" data-above={above ? "" : undefined} aria-hidden="true">
              {label && <span className="ui-aggc__name" dir="auto">{label}</span>}
              {detail && <span className="ui-aggc__line" dir="auto" data-status={status === "waiting" || status === "error" ? status : undefined}>{detail}</span>}
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderCard = () => {
    if (!selected) return null;
    const node = selected;
    const status = node.status ?? "idle";
    const recent = nodeCalls(node.id);
    const count = nodeCount(node.id);
    const collaborators = pairList
      .filter(([, [a, b]]) => a === node.id || b === node.id)
      .map(([, [a, b]]) => byId.get(a === node.id ? b : a));
    const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Escape") return;
      const id = node.id;
      select(null);
      nodeEls.current.get(id)?.querySelector("button")?.focus();
    };
    return (
      <div ref={cardRef} id={uid} className="ui-aggc__card" role="dialog" aria-label={node.name} onKeyDown={onKey}>
        <div className="ui-aggc__card-head">
          <span className="ui-aggc__card-icon" data-kind={node.kind}>
            {node.icon ?? (node.kind === "user" ? <PersonIcon /> : initials(node.name))}
          </span>
          <span className="ui-aggc__card-who">
            <span className="ui-aggc__card-name" dir="auto" title={node.name}>{node.name}</span>
            {node.detail && <span className="ui-aggc__card-detail" dir="auto" title={node.detail}>{node.detail}</span>}
          </span>
          {node.status && <span className="ui-aggc__pill" data-status={status}>{statusLabel[status]}</span>}
          <button type="button" className="ui-aggc__close" aria-label="Close" autoFocus onClick={() => select(null)}>
            <CloseIcon />
          </button>
        </div>
        {node.doing ? (
          <p className="ui-aggc__doing" dir="auto">{node.doing}</p>
        ) : (
          collaborators.length > 0 && (
            <p className="ui-aggc__doing">
              {node.kind === "agent" ? "Works with " : "Used by "}
              {collaborators.map((item) => item?.name).join(", ")}
            </p>
          )
        )}
        {recent.length > 0 && (
          <ul className="ui-aggc__calls" aria-label="Latest calls">
            {recent.map((call) => {
              const outbound = call.from === node.id;
              const other = byId.get(outbound ? call.to : call.from);
              const callStatus = call.status ?? "ok";
              return (
                <li key={call.id} className="ui-aggc__call" data-status={callStatus}>
                  <span className="ui-aggc__call-dir">
                    {outbound ? <ArrowRight /> : <ArrowLeft />}
                    <span className="ui-aggc__sr">{outbound ? "To" : "From"}</span>
                  </span>
                  <span className="ui-aggc__call-icon" aria-hidden="true">
                    {other?.icon ?? (other?.kind === "user" ? <PersonIcon /> : initials(other?.name ?? ""))}
                  </span>
                  <span className="ui-aggc__call-text" dir="auto" title={`${other?.name ?? ""}${call.label ? ` · ${call.label}` : ""}`}>
                    <span className="ui-aggc__call-who">{other?.name ?? (outbound ? call.to : call.from)}</span>
                    {call.label && <span className="ui-aggc__call-label"> · {call.label}</span>}
                  </span>
                  <span className="ui-aggc__call-end">
                    {callStatus === "pending" ? (
                      <Spinner />
                    ) : callStatus === "error" ? (
                      "Failed"
                    ) : finite(call.ms) === undefined ? (
                      "OK"
                    ) : (
                      duration(Math.max(0, call.ms!))
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="ui-aggc__card-foot">
          {finite(node.cost) !== undefined && <span className="ui-aggc__card-cost">{formatCost(node.cost!)}</span>}
          <span>{count} {count === 1 ? "call" : "calls"} in the last minute</span>
        </div>
      </div>
    );
  };

  const agents = nodes.filter((node) => node.kind === "agent");
  const tools = nodes.filter((node) => node.kind === "tool");
  const cost = nodes.reduce((sum, node) => sum + (finite(node.cost) ?? 0), 0);
  const waiting = nodes.filter((node) => node.status === "waiting");
  const errors = nodes.filter((node) => node.status === "error");

  return (
    <div className={["ui-aggc", className].filter(Boolean).join(" ")} data-narrow={layout.narrow ? "" : undefined} data-focus={focusId ? "" : undefined}>
      <header className="ui-aggc__bar">
        <span className="ui-aggc__mark"><NetworkIcon /></span>
        <span className="ui-aggc__title" title={title}>{title}</span>
        {(waiting.length > 0 || errors.length > 0) && (
          <div className="ui-aggc__alerts" aria-live="polite">
            {(layout.narrow ? waiting.slice(0, 1) : waiting).map((node) => (
              <button key={node.id} type="button" className="ui-aggc__chip" data-kind="waiting" onClick={() => select(node.id)}>
                <WaitIcon />
                {layout.narrow ? (waiting.length > 1 ? `${waiting.length} need you` : "Needs you") : `${node.short ?? node.name} needs you`}
              </button>
            ))}
            {(layout.narrow ? errors.slice(0, 1) : errors).map((node) => (
              <button key={node.id} type="button" className="ui-aggc__chip" data-kind="error" onClick={() => select(node.id)}>
                <ErrorIcon />
                {layout.narrow ? "Failed" : `${node.short ?? node.name} failed`}
              </button>
            ))}
          </div>
        )}
        <span className="ui-aggc__sum">
          <span><b>{agents.length}</b> {agents.length === 1 ? "agent" : "agents"}</span>
          <span><b>{tools.length}</b> {tools.length === 1 ? "tool" : "tools"}</span>
          <span><b>{totalCalls.toLocaleString("en-US")}</b> calls/min</span>
          <span className="ui-aggc__sum-cost">{formatCost(cost)}</span>
        </span>
      </header>
      <div className="ui-aggc__panel">
        <div
          ref={rootRef}
          className="ui-aggc__stage"
          style={{ height: shown ? panelHeight : undefined }}
          role="group"
          aria-label={`${title}: ${agents.length} agents and ${tools.length} tools`}
        >
          {shown && (
            <svg className="ui-aggc__svg" width={layout.w} height={layout.h} aria-hidden="true">
              <defs>
                <radialGradient id={`${uid}-glow`}>
                  <stop offset="0" style={{ stopColor: "var(--ui-aggc-glow)" }} />
                  <stop offset="1" style={{ stopColor: "var(--ui-aggc-glow)", stopOpacity: 0 }} />
                </radialGradient>
                <filter id={`${uid}-blur`} x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="1.5" />
                </filter>
              </defs>
              <ellipse className="ui-aggc__halo" cx={layout.cx} cy={layout.cy} rx={layout.rx * layout.ix * 0.9} ry={layout.ry * layout.iy * 0.9} fill={`url(#${uid}-glow)`} />
              <g>
                {pairList.map(([key, [a, b]]) => {
                  const from = byId.get(a);
                  const to = byId.get(b);
                  const ask = (from?.status === "waiting" && to?.kind === "user") || (to?.status === "waiting" && from?.kind === "user");
                  const gone = leavingIds.has(a) || leavingIds.has(b);
                  return (
                    <path
                      key={key}
                      ref={(el) => {
                        if (el) {
                          if (!edgeEls.current.has(key)) state.current.routeSig = "";
                          edgeEls.current.set(key, el);
                        } else edgeEls.current.delete(key);
                      }}
                      className="ui-aggc__edge"
                      pathLength={1}
                      data-ask={ask ? "" : undefined}
                      data-leaving={gone ? "" : undefined}
                      data-near={focusId && near.has(a) && near.has(b) && (a === focusId || b === focusId) ? "" : undefined}
                      style={{ animationDelay: `${delays.current.get(key) ?? 0}ms` }}
                    />
                  );
                })}
              </g>
              <g ref={pulseLayer} />
            </svg>
          )}
          {shown && <div className="ui-aggc__nodes">{rendered.map(renderNode)}</div>}
          {renderCard()}
        </div>
        <div className="ui-aggc__legend" aria-hidden="true">
          {([
            ["call", "Call"],
            ["answer", "Answer"],
            ["ask", "Needs you"],
            ["error", "Failed"],
          ] as const).map(([kind, label]) => (
            <span key={kind}>
              <svg width="20" height="8" viewBox="0 0 20 8">
                <defs>
                  <linearGradient id={`${uid.replace(/:/g, "")}-lg-${kind}`} gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="18" y2="4">
                    <stop offset="0" stopOpacity="0" className="ui-aggc__legend-stop" data-kind={kind} />
                    <stop offset="1" className="ui-aggc__legend-stop" data-kind={kind} />
                  </linearGradient>
                </defs>
                <path d="M2 4H18" className="ui-aggc__legend-streak" stroke={`url(#${uid.replace(/:/g, "")}-lg-${kind})`} />
              </svg>
              {label}
            </span>
          ))}
        </div>
      </div>
      <ul className="ui-aggc__sr">
        {nodes.map((node) => {
          const callsMap = new Map<string, number>();
          for (const [target, count] of outgoingCounts.get(node.id) ?? []) callsMap.set(target, count);
          return (
            <li key={node.id}>
              {node.name} ({kindLabel[node.kind]}{node.status ? `, ${statusLabel[node.status].toLowerCase()}` : ""}){node.doing ? `: ${node.doing}` : ""}.
              {callsMap.size > 0 && ` Calls in the last minute: ${[...callsMap].map(([id, count]) => `${byId.get(id)?.name ?? id} ${count}`).join(", ")}.`}
              {finite(node.cost) !== undefined && ` Cost ${formatCost(node.cost!)}.`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default AgentGraph;
