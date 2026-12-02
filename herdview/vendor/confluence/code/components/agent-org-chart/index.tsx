/* Adapted from Affect UI (components/agent-org-chart-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

/*
 * Agent Org Chart (clean style) — people and agents in one tree, with live status,
 * tools and sub-agents on the cards. Escalations travel up the lines to the nearest
 * person and can be answered from that person's details. Self-contained: the
 * stylesheet is hoisted by React from the <style> tag below (one file, no deps).
 */

/* Escalation lights and layout are timed imperatively, exactly as in the source:
 * start times and measured card boxes live in refs and are read while rendering
 * so a new request starts travelling in the very frame it appears. */
/* eslint-disable react-hooks/refs, react-hooks/purity */

export type OrgKind = "person" | "agent";
export type OrgStatus = "working" | "waiting" | "idle";

export type OrgTool = {
  name: string;
  logo?: ReactNode;
};

export type OrgNode = {
  /** Stable id — lines and escalations follow it. */
  id: string;
  kind: OrgKind;
  name?: string;
  /** The manager, owner, or agent that a sub-agent runs under. */
  parent?: string;
  role?: string;
  avatar?: string;
  model?: string;
  logo?: ReactNode;
  tools?: OrgTool[];
  status?: OrgStatus;
  task?: string;
  color?: string;
};

export type OrgEscalation = {
  id: string;
  /** The agent asking. */
  from: string;
  /** Defaults to the nearest person above the agent. */
  to?: string;
  label?: string;
};

export type AgentOrgChartProps = {
  nodes?: OrgNode[];
  escalations?: OrgEscalation[];
  onApprove?: (escalation: OrgEscalation) => void;
  onReply?: (escalation: OrgEscalation) => void;
  title?: string;
  className?: string;
};

type Point = [number, number];
type Box = { x: number; y: number; w: number; h: number };
type Metrics = { key: string; boxes: Map<string, Box>; w: number; h: number };
type PlacedEscalation = OrgEscalation & { to: string; path: string[] };
type Edge = { id: string; parent: string; i: number; d: string; head: string; dot: Point; on: boolean };

const DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const FULL_CELLS = [1, 1, 1, 1, 1, 1, 1, 1, 1];
const PALETTE = [
  "var(--ui-aocc-p1)",
  "var(--ui-aocc-p2)",
  "var(--ui-aocc-p3)",
  "var(--ui-aocc-p4)",
  "var(--ui-aocc-p5)",
  "var(--ui-aocc-p6)",
];
const STATUS: Record<OrgStatus, string> = { working: "Working", waiting: "Waiting", idle: "Idle" };

const NODE_W = 160;
const MAX_W = 200;
const f = 14;
const WIDE_GAP = 8;
const FIT_MIN = 0.7;
const LIST_AT = 480;
const h = 16;
const ESC_MS = 1400;
const LIGHT_EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

function ease(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function reducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function cellsOf(id: string): number[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let round = 0; round < 64; round++) {
    const bits = (seed >> (round % 26)) & 63;
    const cells = [0, 1, 2].flatMap((group) => {
      const bit = (bits >> (group * 2)) & 1;
      return [bit, (bits >> (group * 2 + 1)) & 1, bit];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

function roundedPath(points: Point[], radius = 8) {
  if (points.length < 2) return "";
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let idx = 1; idx < points.length - 1; idx++) {
    const [px, py] = points[idx - 1];
    const [x, y] = points[idx];
    const [nx, ny] = points[idx + 1];
    const before = Math.hypot(x - px, y - py);
    const after = Math.hypot(nx - x, ny - y);
    const cut = Math.min(radius, before / 2, after / 2);
    if (!before || !after || !cut) {
      d += ` L${x},${y}`;
      continue;
    }
    d += ` L${x - ((x - px) / before) * cut},${y - ((y - py) / before) * cut} Q${x},${y} ${x + ((nx - x) / after) * cut},${y + ((ny - y) / after) * cut}`;
  }
  const [lastX, lastY] = points[points.length - 1];
  return `${d} L${lastX},${lastY}`;
}

function arrowPath([x, y]: Point, direction: "down" | "right") {
  return direction === "down"
    ? `M${x - 4},${y - 7}L${x},${y}L${x + 4},${y - 7}Z`
    : `M${x - 7},${y - 4}L${x},${y}L${x - 7},${y + 4}Z`;
}

function Mark({ cells, busy }: { cells: number[]; busy?: boolean }) {
  return (
    <span className="ui-aocc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {cells.map((on, index) => (
        <i data-on={on ? "" : undefined} style={{ animationDelay: `${DELAYS[index]}ms` }} key={index} />
      ))}
    </span>
  );
}

function Roll({ n }: { n: number }) {
  const [initial] = useState(n);
  return (
    <span className="ui-aocc__roll">
      <span data-still={n === initial ? "" : undefined} key={n}>{n}</span>
    </span>
  );
}

function Avatar({ src }: { src: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return failedSrc === src ? (
    <Mark cells={FULL_CELLS} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" draggable={false} onError={() => setFailedSrc(src)} />
  );
}

function Trail({ d, p }: { d: string; p: number }) {
  const pathRef = useRef<SVGPathElement>(null);
  const [length, setLength] = useState(0);
  // The path length is measured after mount and written back once, then it stabilises.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const total = pathRef.current?.getTotalLength?.() ?? 0;
    if (Math.abs(total - length) > 0.5) setLength(total);
  });
  return (
    <path
      ref={pathRef}
      d={d}
      className="ui-aocc__trail"
      style={length ? { strokeDasharray: length, strokeDashoffset: length * (1 - p) } : { opacity: 0 }}
    />
  );
}

function Light({ d }: { d: string }) {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  useLayoutEffect(() => {
    const elements = paths.current.filter((element): element is SVGPathElement => !!element);
    if (!elements.length || typeof elements[0].animate !== "function" || reducedMotion()) return;
    const total = elements[0].getTotalLength();
    const arrival = ESC_MS / 2300;
    const animations = elements.map((element, index) => {
      const dash = (96 * (index + 1)) / 8;
      element.style.strokeDasharray = `${dash} ${total + 192}`;
      return element.animate(
        [
          { strokeDashoffset: dash, easing: LIGHT_EASE },
          { strokeDashoffset: -(total + 96) + dash, offset: arrival },
          { strokeDashoffset: -(total + 96) + dash },
        ],
        { duration: 2300, iterations: Infinity, fill: "both" },
      );
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [d]);
  return (
    <g className="ui-aocc__light">
      {Array.from({ length: 8 }, (_, index) => (
        <path ref={(element) => { paths.current[index] = element; }} d={d} key={index} />
      ))}
    </g>
  );
}

export function AgentOrgChart({
  nodes,
  escalations,
  onApprove,
  onReply,
  title = "Org chart",
  className,
}: AgentOrgChartProps) {
  const uid = useId();

  // Guard against bad ids, duplicate ids and cycles before building the tree.
  const list = (Array.isArray(nodes) ? nodes : []).filter(
    (node, index, all) =>
      node &&
      typeof node.id === "string" &&
      node.id &&
      (node.kind === "person" || node.kind === "agent") &&
      all.findIndex((other) => other?.id === node.id) === index,
  );
  const byId = new Map(list.map((node) => [node.id, node]));
  const parentOf = new Map<string, string | undefined>();
  for (const node of list) {
    let parent =
      typeof node.parent === "string" && byId.has(node.parent) && node.parent !== node.id
        ? node.parent
        : undefined;
    const seen = new Set([node.id]);
    for (let current = parent; current; current = byId.get(current)?.parent) {
      if (seen.has(current)) {
        parent = undefined;
        break;
      }
      seen.add(current);
      if (!byId.has(current)) break;
    }
    parentOf.set(node.id, parent);
  }

  const children = new Map<string, OrgNode[]>();
  const roots: OrgNode[] = [];
  for (const node of list) {
    const parent = parentOf.get(node.id);
    if (parent) children.set(parent, [...(children.get(parent) ?? []), node]);
    else roots.push(node);
  }

  const order: OrgNode[] = [];
  const level = new Map<string, number>();
  const walk = (node: OrgNode, depth: number) => {
    order.push(node);
    level.set(node.id, depth);
    for (const child of children.get(node.id) ?? []) walk(child, depth + 1);
  };
  roots.forEach((node) => walk(node, 1));

  const chain = (id: string) => {
    const path: string[] = [];
    for (let current: string | undefined = id; current; current = parentOf.get(current)) path.push(current);
    return path;
  };
  const agents = order.filter((node) => node.kind === "agent");
  const colors = new Map(agents.map((node, index) => [node.id, text(node.color) || PALETTE[index % PALETTE.length]]));
  const ownedAgents = (id: string): OrgNode[] =>
    (children.get(id) ?? []).flatMap((child) => (child.kind === "agent" ? [child, ...ownedAgents(child.id)] : []));
  const toolsOf = (node: OrgNode) =>
    Array.isArray(node.tools) ? node.tools.filter((tool) => tool && text(tool.name)) : [];

  // Place every escalation on the path from its agent up to a person.
  const asks: PlacedEscalation[] = (Array.isArray(escalations) ? escalations : [])
    .filter(
      (ask, index, all) =>
        ask &&
        typeof ask.id === "string" &&
        ask.id &&
        byId.get(ask.from)?.kind === "agent" &&
        all.findIndex((other) => other?.id === ask.id) === index,
    )
    .map((ask) => {
      const path = chain(ask.from);
      const to =
        typeof ask.to === "string" && path.slice(1).includes(ask.to)
          ? ask.to
          : path.slice(1).find((id) => byId.get(id)?.kind === "person");
      return to ? { ...ask, to, path: path.slice(0, path.indexOf(to) + 1) } : null;
    })
    .filter((ask): ask is PlacedEscalation => !!ask);

  const statusOf = (node: OrgNode): OrgStatus =>
    asks.some((ask) => ask.from === node.id)
      ? "waiting"
      : node.status === "working" || node.status === "waiting"
        ? node.status
        : "idle";
  const asksTo = (id: string) => asks.filter((ask) => ask.to === id);

  // New escalations animate once; the light keeps looping while they are open.
  const seenAsks = useRef(new Set<string>());
  const starts = useRef(new Map<string, number>());
  const firstRender = useRef(true);
  for (const ask of asks) {
    if (!seenAsks.current.has(ask.id)) {
      seenAsks.current.add(ask.id);
      if (!firstRender.current && !reducedMotion()) starts.current.set(ask.id, performance.now());
    }
  }
  for (const id of starts.current.keys()) {
    if (!asks.some((ask) => ask.id === id)) starts.current.delete(id);
  }

  const [, tick] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => {
    firstRender.current = false;
  });
  const animating = starts.current.size > 0;
  useEffect(() => {
    if (!animating) return;
    let frame = 0;
    const loop = () => {
      const now = performance.now();
      for (const [id, start] of starts.current) {
        if (now - start >= ESC_MS) starts.current.delete(id);
      }
      tick((count) => count + 1);
      if (starts.current.size) frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  });

  const latest = asks[asks.length - 1];
  useEffect(() => {
    if (!latest) return;
    const from = byId.get(latest.from);
    const to = byId.get(latest.to);
    if (from && to) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- announce the newest request once
      setAnnouncement(
        `${text(from.name) || "An agent"} asks ${text(to.name) || "its owner"}${text(latest.label) ? `: ${text(latest.label)}` : ""}`,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest?.id]);

  const now = performance.now();
  const progress = (id: string) => {
    const start = starts.current.get(id);
    return start === undefined ? 1 : ease((now - start) / ESC_MS);
  };

  const rootRef = useRef<HTMLElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const leaves = order.filter((node) => !(children.get(node.id) ?? []).length).length;
  const available = width - 32;
  const gaps = Math.max(0, leaves - 1);
  const gap = leaves * NODE_W + gaps * f <= available ? f : WIDE_GAP;
  const cardWidth = Math.floor(Math.min(MAX_W, Math.max(NODE_W, leaves ? (available - gaps * gap) / leaves : MAX_W)));
  const fit = Math.min(1, available / Math.max(1, leaves * cardWidth + gaps * gap));
  const mode = width && (width < LIST_AT || fit < FIT_MIN) ? "list" : "tree";
  const zoom = mode === "tree" && fit < 1 ? fit : 1;

  const cardEls = useRef(new Map<string, HTMLDivElement>());
  const [metrics, setMetrics] = useState<Metrics>({ key: "", boxes: new Map(), w: 0, h: 0 });
  // Runs after every render: card positions can change without any prop changing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const boxes = new Map<string, Box>();
    for (const [id, card] of cardEls.current) {
      boxes.set(id, { x: card.offsetLeft, y: card.offsetTop, w: card.offsetWidth, h: card.offsetHeight });
    }
    const key = `${mode}|${element.offsetWidth}x${element.offsetHeight}|${[...boxes]
      .map(([id, box]) => `${id}:${box.x},${box.y},${box.w},${box.h}`)
      .join(";")}`;
    if (key !== metrics.key) setMetrics({ key, boxes, w: element.offsetWidth, h: element.offsetHeight });
  });

  const edgePoints = (from: Box, to: Box): Point[] => {
    if (mode === "tree") {
      const x1 = from.x + from.w / 2;
      const y1 = from.y + from.h;
      const x2 = to.x + to.w / 2;
      const y2 = to.y;
      const middle = y1 + (y2 - y1) / 2;
      return Math.abs(x1 - x2) < 0.5
        ? [[x1, y1], [x2, y2]]
        : [[x1, y1], [x1, middle], [x2, middle], [x2, y2]];
    }
    const x = Math.min(from.x + 25, to.x - 14);
    const y = to.y + 26;
    return [[x, from.y + from.h], [x, y], [to.x, y]];
  };
  const trimEnd = (points: Point[]): Point[] => {
    const copy = points.map((point) => [...point] as Point);
    const last = copy[copy.length - 1];
    if (mode === "tree") last[1] -= 6;
    else last[0] -= 6;
    return copy;
  };
  const escalationPoints = (path: string[]): Point[] => {
    const points: Point[] = [];
    for (let index = 0; index < path.length - 1; index++) {
      const from = metrics.boxes.get(path[index]);
      const to = metrics.boxes.get(path[index + 1]);
      if (!from || !to) return [];
      points.push(...edgePoints(to, from).reverse());
    }
    return points.filter(
      (point, index) =>
        index === 0 || point[0] !== points[index - 1][0] || point[1] !== points[index - 1][1],
    );
  };

  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; focus: boolean } | null>(null);
  const selected = open && byId.has(open.id) ? byId.get(open.id) : undefined;
  const highlight = hovered ?? focused ?? (selected ? selected.id : null);
  const litChain = new Set(highlight && byId.has(highlight) ? chain(highlight) : []);
  const roving = active && byId.has(active) ? active : (order[0]?.id ?? null);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!cardEls.current.get(open.id)?.contains(target) && !popRef.current?.contains(target)) setOpen(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
  useEffect(() => {
    if (open?.focus) popRef.current?.querySelector<HTMLElement>("[data-primary]")?.focus();
  }, [open]);

  const focusCard = (id?: string) => {
    if (id) {
      setActive(id);
      cardEls.current.get(id)?.focus();
    }
  };
  const toggle = (id: string, focus: boolean) =>
    setOpen((current) => (current?.id === id ? null : { id, focus }));
  const close = () => {
    const id = open?.id;
    setOpen(null);
    if (id) cardEls.current.get(id)?.focus();
  };
  const answer = (node: OrgNode, callback: () => void) => {
    callback();
    cardEls.current.get(node.id)?.focus();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, node: OrgNode) => {
    const index = order.findIndex((item) => item.id === node.id);
    const parent = parentOf.get(node.id);
    const child = children.get(node.id)?.[0]?.id;
    const siblings = order.filter((item) => level.get(item.id) === level.get(node.id));
    const position = siblings.findIndex((item) => item.id === node.id);
    const tree = mode === "tree";
    if (event.key === (tree ? "ArrowUp" : "ArrowLeft")) focusCard(parent);
    else if (event.key === (tree ? "ArrowDown" : "ArrowRight")) focusCard(child);
    else if (event.key === (tree ? "ArrowLeft" : "ArrowUp"))
      focusCard(tree ? siblings[position - 1]?.id : order[index - 1]?.id);
    else if (event.key === (tree ? "ArrowRight" : "ArrowDown"))
      focusCard(tree ? siblings[position + 1]?.id : order[index + 1]?.id);
    else if (event.key === "Home") focusCard(order[0]?.id);
    else if (event.key === "End") focusCard(order[order.length - 1]?.id);
    else if (event.key === "Enter" || event.key === " ") toggle(node.id, true);
    else if (event.key === "Escape" && open) setOpen(null);
    else return;
    event.preventDefault();
  };

  useLayoutEffect(() => {
    const pop = popRef.current;
    const box = selected ? metrics.boxes.get(selected.id) : undefined;
    const root = rootRef.current;
    const chart = chartRef.current;
    if (!pop || !box || !root || !chart) return;
    const chartX = chart.offsetLeft;
    const chartY = chart.offsetTop;
    const popWidth = pop.offsetWidth;
    const popHeight = pop.offsetHeight;
    const left = Math.max(
      8,
      Math.min(root.clientWidth - popWidth - 8, chartX + (box.x + box.w / 2) * zoom - popWidth / 2),
    );
    const below = chartY + (box.y + box.h) * zoom + 8;
    const above = chartY + box.y * zoom - popHeight - 8;
    let topBound = 0;
    let bottomBound = window.innerHeight;
    for (let element = root.parentElement; element; element = element.parentElement) {
      const computed = getComputedStyle(element);
      if (computed.overflowY === "visible" && computed.overflowX === "visible") continue;
      const rect = element.getBoundingClientRect();
      topBound = Math.max(topBound, rect.top);
      bottomBound = Math.min(bottomBound, rect.bottom);
    }
    const rootTop = root.getBoundingClientRect().top;
    const roomBelow = bottomBound - 8 - (rootTop + below);
    const roomAbove = rootTop + above + popHeight - (topBound + 8);
    const flip = roomBelow < popHeight && (roomAbove >= popHeight || roomAbove > roomBelow);
    pop.style.left = `${left}px`;
    pop.style.top = `${flip ? above : below}px`;
    pop.dataset.side = flip ? "above" : "below";
  });

  const people = order.filter((node) => node.kind === "person").length;
  const working = agents.filter((node) => statusOf(node) === "working").length;
  const waiting = agents.filter((node) => statusOf(node) === "waiting").length;
  const nameOf = (node?: OrgNode) =>
    node ? text(node.name) || (node.kind === "agent" ? "Agent" : "Someone") : "";
  const subOf = (node: OrgNode) =>
    node.kind === "agent" ? text(node.model) || "Agent" : text(node.role) || "Person";

  const Lead = (node: OrgNode, size: "card" | "small" | "tiny" | "stack" = "card") => {
    const status = node.kind === "agent" ? statusOf(node) : undefined;
    const dot =
      size === "card" &&
      (node.kind === "agent" ? status === "waiting" : asksTo(node.id).length > 0);
    return (
      <span
        className="ui-aocc__lead"
        data-kind={node.kind}
        data-size={size}
        data-idle={status === "idle" ? "" : undefined}
        style={node.kind === "agent" ? ({ "--ui-aocc-c": colors.get(node.id) } as CSSProperties) : undefined}
      >
        {node.kind === "person" && text(node.avatar) ? (
          <Avatar src={text(node.avatar)} />
        ) : (
          <Mark
            cells={node.kind === "agent" ? cellsOf(node.id) : FULL_CELLS}
            busy={status === "working" && size !== "tiny"}
          />
        )}
        {dot && <span className="ui-aocc__dot" />}
      </span>
    );
  };

  const Tiles = (tools: OrgTool[], max = 3) => (
    <span className="ui-aocc__tiles" aria-hidden="true">
      {tools.slice(0, max).map((tool, index) => (
        <span className="ui-aocc__tile" style={{ zIndex: max - index }} key={`${tool.name}-${index}`}>
          {tool.logo ?? <b>{Array.from(text(tool.name))[0]?.toUpperCase()}</b>}
        </span>
      ))}
      {tools.length > max && <span className="ui-aocc__more">+{Math.min(99, tools.length - max)}</span>}
    </span>
  );

  const Card = (node: OrgNode, index: number) => {
    const kids = children.get(node.id) ?? [];
    const parent = parentOf.get(node.id);
    const siblings = parent ? (children.get(parent) ?? []) : roots;
    const owned = node.kind === "person" ? ownedAgents(node.id) : [];
    const reports = node.kind === "person" ? kids.filter((child) => child.kind === "person") : [];
    const status = node.kind === "agent" ? statusOf(node) : undefined;
    const tools = node.kind === "agent" ? toolsOf(node) : [];
    const requests = asksTo(node.id);
    const arrived = requests.find((ask) => progress(ask.id) >= 1);
    return (
      <div
        ref={(element) => {
          if (element) cardEls.current.set(node.id, element);
          else cardEls.current.delete(node.id);
        }}
        className="ui-aocc__card"
        data-kind={node.kind}
        data-dim={highlight && !litChain.has(node.id) ? "" : undefined}
        data-on={highlight === node.id ? "" : undefined}
        data-open={open?.id === node.id ? "" : undefined}
        data-ask={arrived ? "" : undefined}
        role="treeitem"
        aria-level={level.get(node.id)}
        aria-setsize={siblings.length}
        aria-posinset={siblings.findIndex((item) => item.id === node.id) + 1}
        aria-expanded={kids.length ? true : undefined}
        aria-selected={open?.id === node.id}
        aria-haspopup="dialog"
        aria-label={[
          nameOf(node),
          subOf(node),
          status
            ? STATUS[status]
            : owned.length
              ? `owns ${owned.length} ${owned.length === 1 ? "agent" : "agents"}`
              : reports.length
                ? `leads ${reports.length}`
                : "",
          tools.length ? `uses ${tools.map((tool) => text(tool.name)).join(", ")}` : "",
          requests.length ? `${requests.length} ${requests.length === 1 ? "request" : "requests"} waiting` : "",
        ]
          .filter(Boolean)
          .join(", ")}
        tabIndex={node.id === roving ? 0 : -1}
        style={
          {
            "--ui-aocc-i": index,
            "--ui-aocc-c": node.kind === "agent" ? colors.get(node.id) : undefined,
          } as CSSProperties
        }
        onMouseEnter={() => setHovered(node.id)}
        onMouseLeave={() => setHovered((current) => (current === node.id ? null : current))}
        onFocus={(event) => {
          setActive(node.id);
          if (event.currentTarget.matches(":focus-visible")) setFocused(node.id);
        }}
        onBlur={() => setFocused(null)}
        onKeyDown={(event) => onKeyDown(event, node)}
        onClick={() => toggle(node.id, false)}
      >
        <span className="ui-aocc__top">
          {Lead(node)}
          <span className="ui-aocc__text">
            <span className="ui-aocc__name" dir="auto">{nameOf(node)}</span>
            <span className="ui-aocc__sub" dir="auto">
              {node.kind === "agent" && node.logo ? (
                <span className="ui-aocc__logo" aria-hidden="true">{node.logo}</span>
              ) : null}
              <span className="ui-aocc__sub-text">{subOf(node)}</span>
            </span>
          </span>
        </span>
        <span className="ui-aocc__foot">
          {node.kind === "agent" ? (
            <>
              {tools.length ? Tiles(tools) : <span className="ui-aocc__none">No tools</span>}
              <span className="ui-aocc__status" data-status={status}>{status ? STATUS[status] : null}</span>
            </>
          ) : arrived ? (
            <span className="ui-aocc__asking" key={arrived.id}>
              {Lead(byId.get(arrived.from)!, "tiny")}
              <span className="ui-aocc__asking-text" dir="auto">{nameOf(byId.get(arrived.from))} asks</span>
              {requests.length > 1 && <span className="ui-aocc__more">+{requests.length - 1}</span>}
              <span className="ui-aocc__asking-go" aria-hidden="true">→</span>
            </span>
          ) : owned.length || reports.length ? (
            <>
              <span className="ui-aocc__stack" aria-hidden="true">
                {(owned.length ? owned : reports)
                  .slice(0, 3)
                  .map((item, itemIndex) => (
                    <span style={{ zIndex: 3 - itemIndex }} key={item.id}>{Lead(item, "stack")}</span>
                  ))}
              </span>
              <span className="ui-aocc__owns">
                {owned.length
                  ? `Owns ${owned.length} ${owned.length === 1 ? "agent" : "agents"}`
                  : `Leads ${reports.length} ${reports.length === 1 ? "person" : "people"}`}
              </span>
            </>
          ) : (
            <span className="ui-aocc__none">No reports</span>
          )}
        </span>
      </div>
    );
  };

  // The pre-order index drives the staggered entrance of cards and lines.
  const Branch = (node: OrgNode) => {
    const kids = children.get(node.id) ?? [];
    const index = order.findIndex((item) => item.id === node.id);
    return (
      <div className="ui-aocc__branch" role="none" key={node.id}>
        {Card(node, index)}
        {kids.length > 0 && (
          <div className="ui-aocc__kids" role="group" data-deep={(level.get(node.id) ?? 1) >= 3 ? "" : undefined}>
            {kids.map(Branch)}
          </div>
        )}
      </div>
    );
  };

  const edges: Edge[] = order
    .filter((node) => parentOf.get(node.id))
    .map((node, index) => {
      const parent = parentOf.get(node.id)!;
      const fromBox = metrics.boxes.get(parent);
      const toBox = metrics.boxes.get(node.id);
      if (!fromBox || !toBox) return null;
      const points = edgePoints(fromBox, toBox);
      return {
        id: node.id,
        parent,
        i: index,
        d: roundedPath(trimEnd(points)),
        head: arrowPath(points[points.length - 1], mode === "tree" ? "down" : "right"),
        dot: points[0],
        on: litChain.has(node.id),
      };
    })
    .filter((edge): edge is Edge => !!edge);
  const ports = [...new Map(edges.map((edge) => [edge.parent, edge])).values()];
  const escFrom = new Set(asks.flatMap((ask) => ask.path.slice(0, -1)));
  const escTo = new Set(asks.flatMap((ask) => ask.path.slice(1)));

  function Details(node: OrgNode) {
    const manager = byId.get(parentOf.get(node.id) ?? "");
    const owner =
      node.kind === "agent"
        ? chain(node.id)
            .map((id) => byId.get(id))
            .find((item) => item?.kind === "person")
        : undefined;
    const subs =
      node.kind === "person"
        ? ownedAgents(node.id)
        : (children.get(node.id) ?? []).filter((child) => child.kind === "agent");
    const status = node.kind === "agent" ? statusOf(node) : undefined;
    const ask = node.kind === "agent" ? asks.find((item) => item.from === node.id) : undefined;
    const requests = asksTo(node.id);
    const tools = node.kind === "agent" ? toolsOf(node) : [];
    const facts: [string, ReactNode][] = [];
    const who = (item?: OrgNode) => (
      <span className="ui-aocc__who">
        {item ? Lead(item, "tiny") : null}
        <span dir="auto">{nameOf(item)}</span>
      </span>
    );
    if (node.kind === "agent") {
      if (owner && owner.id !== manager?.id) facts.push(["Owner", who(owner)]);
      if (manager) facts.push([manager.kind === "agent" ? "Runs under" : "Owner", who(manager)]);
      if (text(node.task)) facts.push(["Now", text(node.task)]);
      if (ask) {
        facts.push(["Asks", `${nameOf(byId.get(ask.to))}${text(ask.label) ? ` – ${text(ask.label)}` : ""}`]);
      }
    } else if (manager) {
      facts.push(["Reports to", who(manager)]);
    }

    let primaryUsed = false;
    const primary = () => {
      if (primaryUsed) return undefined;
      primaryUsed = true;
      return "";
    };
    return (
      <>
        <span className="ui-aocc__pop-head">
          {Lead(node, "small")}
          <span className="ui-aocc__pop-text">
            <span className="ui-aocc__pop-name" dir="auto">{nameOf(node)}</span>
            <span className="ui-aocc__pop-sub" dir="auto">
              {node.kind === "agent" && node.logo ? (
                <span className="ui-aocc__logo" aria-hidden="true">{node.logo}</span>
              ) : null}
              <span className="ui-aocc__sub-text">{subOf(node)}</span>
            </span>
          </span>
          {status && (
            <span className="ui-aocc__status" data-status={status} data-badge="">{STATUS[status]}</span>
          )}
        </span>
        {requests.map((item) => {
          const from = byId.get(item.from);
          return (
            <div className="ui-aocc__ask" key={item.id}>
              <span className="ui-aocc__ask-head">
                {from ? Lead(from, "tiny") : null}
                <span className="ui-aocc__ask-from" dir="auto">{nameOf(from)} asks</span>
              </span>
              <span className="ui-aocc__ask-text" dir="auto">{text(item.label) || "Needs a hand"}</span>
              {(onReply || onApprove) && (
                <span className="ui-aocc__actions">
                  {onReply && (
                    <button
                      type="button"
                      className="ui-aocc__btn"
                      data-primary={onApprove ? undefined : primary()}
                      onClick={() =>
                        answer(node, () =>
                          onReply({ id: item.id, from: item.from, to: item.to, label: item.label }),
                        )
                      }
                    >
                      Reply
                    </button>
                  )}
                  {onApprove && (
                    <button
                      type="button"
                      className="ui-aocc__btn ui-aocc__btn--primary"
                      data-primary={primary()}
                      onClick={() =>
                        answer(node, () =>
                          onApprove({ id: item.id, from: item.from, to: item.to, label: item.label }),
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                </span>
              )}
            </div>
          );
        })}
        {facts.length > 0 && (
          <dl className="ui-aocc__facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="auto">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {tools.length > 0 && (
          <>
            <span className="ui-aocc__pop-label">Uses</span>
            <ul className="ui-aocc__pop-tools">
              {tools.slice(0, 8).map((tool, index) => (
                <li key={`${tool.name}-${index}`}>
                  {Tiles([tool], 1)}
                  <span className="ui-aocc__pop-item" dir="auto">{text(tool.name)}</span>
                </li>
              ))}
            </ul>
            {tools.length > 8 && <span className="ui-aocc__pop-more">and {tools.length - 8} more</span>}
          </>
        )}
        {subs.length > 0 && (
          <>
            <span className="ui-aocc__pop-label">
              {node.kind === "person"
                ? `Owns ${subs.length} ${subs.length === 1 ? "agent" : "agents"}`
                : `${subs.length} ${subs.length === 1 ? "sub-agent" : "sub-agents"}`}
            </span>
            <ul className="ui-aocc__pop-list">
              {subs.slice(0, 5).map((sub) => (
                <li key={sub.id}>
                  {Lead(sub, "tiny")}
                  <span className="ui-aocc__pop-item" dir="auto">{nameOf(sub)}</span>
                  {sub.logo ? <span className="ui-aocc__logo" aria-hidden="true">{sub.logo}</span> : null}
                  <span className="ui-aocc__status" data-status={statusOf(sub)}>{STATUS[statusOf(sub)]}</span>
                </li>
              ))}
            </ul>
            {subs.length > 5 && <span className="ui-aocc__pop-more">and {subs.length - 5} more</span>}
          </>
        )}
      </>
    );
  }

  return (
    <section
      ref={rootRef}
      className={["ui-aocc", className].filter(Boolean).join(" ")}
      aria-labelledby={uid}
      data-mode={mode}
      style={{ "--ui-aocc-w": `${cardWidth}px`, "--ui-aocc-gap": `${gap}px` } as CSSProperties}
    >
      <style href="ui-agent-org-chart-clean" precedence="default">{css}</style>
      <header className="ui-aocc__bar">
        <span className="ui-aocc__title" id={uid} dir="auto">{title || "Org chart"}</span>
        <span className="ui-aocc__state">
          {waiting > 0 && (
            <span className="ui-aocc__badge"><Roll n={waiting} /> waiting</span>
          )}
          {order.length > 0 && (
            <span className="ui-aocc__count">
              {people > 0 && `${people} ${people === 1 ? "person" : "people"}`}
              {people > 0 && agents.length > 0 && " · "}
              {agents.length > 0 && <><Roll n={working} />/{agents.length} working</>}
            </span>
          )}
        </span>
      </header>
      <div
        ref={chartRef}
        className="ui-aocc__chart"
        role="tree"
        aria-labelledby={uid}
        data-active={highlight ? "" : undefined}
        style={zoom < 1 ? { zoom } : undefined}
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          className="ui-aocc__lines"
          width={metrics.w}
          height={metrics.h}
          viewBox={`0 0 ${Math.max(1, metrics.w)} ${Math.max(1, metrics.h)}`}
          aria-hidden="true"
        >
          {edges.map((edge) => (
            <g
              className="ui-aocc__edge"
              data-on={edge.on ? "" : undefined}
              style={{ "--ui-aocc-i": edge.i } as CSSProperties}
              key={`${edge.id}-${mode}`}
            >
              <path d={edge.d} pathLength={1} />
            </g>
          ))}
          <g className="ui-aocc__lit">
            {edges.filter((edge) => edge.on).map((edge) => (
              <g className="ui-aocc__edge" data-on="" key={edge.id}>
                <path d={edge.d} />
              </g>
            ))}
          </g>
          {asks.map((ask) => {
            const d = roundedPath(escalationPoints(ask.path));
            return d ? (
              <g className="ui-aocc__esc" key={ask.id}>
                <Trail d={d} p={progress(ask.id)} />
                <Light d={d} />
              </g>
            ) : null;
          })}
          {edges.map((edge) => (
            <g
              className="ui-aocc__edge ui-aocc__tip"
              data-on={edge.on ? "" : undefined}
              data-esc={escFrom.has(edge.id) ? "" : undefined}
              style={{ "--ui-aocc-i": edge.i } as CSSProperties}
              key={`${edge.id}-${mode}`}
            >
              <path className="ui-aocc__head" d={edge.head} />
            </g>
          ))}
        </svg>
        <svg
          className="ui-aocc__lines ui-aocc__dots"
          width={metrics.w}
          height={metrics.h}
          viewBox={`0 0 ${Math.max(1, metrics.w)} ${Math.max(1, metrics.h)}`}
          aria-hidden="true"
        >
          {ports.map((edge) => (
            <circle
              cx={edge.dot[0]}
              cy={edge.dot[1]}
              r={3.25}
              className="ui-aocc__port"
              data-on={edges.some((other) => other.on && other.parent === edge.parent) ? "" : undefined}
              data-dim={highlight && !litChain.has(edge.parent) ? "" : undefined}
              data-esc={escTo.has(edge.parent) ? "" : undefined}
              key={`${edge.parent}-${mode}`}
            />
          ))}
        </svg>
        {roots.length === 0 && <p className="ui-aocc__empty">No one here yet</p>}
        <div className="ui-aocc__roots" role="none">{roots.map(Branch)}</div>
      </div>
      {selected && (
        <div
          ref={popRef}
          className="ui-aocc__pop"
          role="dialog"
          aria-label={`${nameOf(selected)} – details`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              close();
            }
          }}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (next && !popRef.current?.contains(next) && !cardEls.current.get(selected.id)?.contains(next)) {
              setOpen(null);
            }
          }}
          key={selected.id}
        >
          {Details(selected)}
        </div>
      )}
      <span className="ui-aocc__sr" role="status" aria-live="polite">{announcement}</span>
    </section>
  );
}

export default AgentOrgChart;

/* The original stylesheet, inlined so the component stays a single file. */
const css = `.ui-aocc{--ui-aocc-card: var(--aui-surface, #ffffff);--ui-aocc-strong: var(--aui-ink, #000000);--ui-aocc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88));--ui-aocc-text: var(--aui-muted, rgba(0, 0, 0, 0.61));--ui-aocc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45));--ui-aocc-faint: rgba(0, 0, 0, 0.27);--ui-aocc-edge: color-mix(in srgb, #000000 22%, var(--ui-aocc-card));--ui-aocc-edge-strong: color-mix(in srgb, #000000 55%, var(--ui-aocc-card));--ui-aocc-edge-dim: color-mix(in srgb, #000000 10%, var(--ui-aocc-card));--ui-aocc-esc: color-mix(in srgb, var(--ui-aocc-amber) 60%, var(--ui-aocc-card));--ui-aocc-line: rgba(0, 0, 0, 0.06);--ui-aocc-node: #ffffff;--ui-aocc-tray: #f4f4f5;--ui-aocc-subtle: rgba(0, 0, 0, 0.025);--ui-aocc-blue: rgba(0, 96, 226, 0.78);--ui-aocc-amber: #e08a00;--ui-aocc-amber-text: #b25e00;--ui-aocc-sheen: rgba(0, 0, 0, 0.9);--ui-aocc-focus: rgba(0, 96, 226, 0.7);--ui-aocc-p1: var(--aui-blue, #0190fe);--ui-aocc-p2: var(--aui-purple, #a651f0);--ui-aocc-p3: var(--aui-teal, #13b3a0);--ui-aocc-p4: var(--aui-pink, #ee3e9e);--ui-aocc-p5: var(--aui-green, #5fc88a);--ui-aocc-p6: var(--aui-cyan, #14b3f0);--ui-aocc-tile-edge: rgba(0, 0, 0, 0.1);--ui-aocc-shadow: 0 0 0 0.5px var(--aui-border, rgba(0, 0, 0, 0.06)), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-aocc-node-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);--ui-aocc-node-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 6px 16px -6px rgba(0, 0, 0, 0.16), 0 2px 4px -1px rgba(0, 0, 0, 0.05);--ui-aocc-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 16px 36px -12px rgba(0, 0, 0, 0.22), 0 4px 10px -4px rgba(0, 0, 0, 0.08);--ui-aocc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);position: relative;box-sizing: border-box;display: grid;width: 100%;min-width: 0;padding: 14px ${h}px ${h}px;border-radius: var(--aui-radius-lg, 10px);background: none;font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);font-size: 13px;font-weight: 400;line-height: 20px;color: var(--ui-aocc-text);text-align: left;-webkit-font-smoothing: antialiased}.ui-aocc *, .ui-aocc *::before, .ui-aocc *::after{box-sizing: border-box}.ui-aocc ul, .ui-aocc dl, .ui-aocc dd, .ui-aocc p{margin: 0;padding: 0;list-style: none}.ui-aocc__bar{display: flex;align-items: center;gap: 8px;min-width: 0;min-height: 20px;margin-bottom: 18px}.ui-aocc__title{flex: 0 0 auto;max-width: 60%;min-width: 0;overflow: hidden;font-weight: 500;color: var(--ui-aocc-strong);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__state{display: flex;flex: 0 1 auto;align-items: center;gap: 8px;min-width: 0;margin-left: auto}.ui-aocc__count{min-width: 0;overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-aocc-muted);font-variant-numeric: tabular-nums;white-space: nowrap;text-overflow: ellipsis}.ui-aocc__badge{flex: none;height: 20px;padding: 0 7px;border-radius: calc(var(--aui-radius-sm, 5px) + 1px);background: color-mix(in srgb, var(--ui-aocc-amber) 14%, transparent);font-size: 12px;font-weight: 500;line-height: 20px;color: var(--ui-aocc-amber-text);font-variant-numeric: tabular-nums;white-space: nowrap;animation: ui-aocc-fade 240ms ease both}.ui-aocc__roll{display: inline-flex;overflow: hidden;vertical-align: top}.ui-aocc__roll > span{display: block;animation: ui-aocc-roll 360ms var(--ui-aocc-ease) both}.ui-aocc__roll > span[data-still]{animation: none}.ui-aocc__mark{display: grid;flex: none;grid-template-columns: repeat(3, 3px);grid-auto-rows: 3px;gap: 1.5px;place-content: center;width: 16px;height: 16px}.ui-aocc__mark i{border-radius: 0.75px;background: var(--ui-aocc-c, var(--ui-aocc-blue));opacity: 0}.ui-aocc__mark i[data-on]{opacity: 1}.ui-aocc__mark[data-busy] i[data-on]{animation: ui-aocc-pixel 1.2s ease-in-out infinite both}.ui-aocc__chart{position: relative;min-width: 0}.ui-aocc__lines{position: absolute;top: 0;left: 0;z-index: 0;overflow: visible;pointer-events: none}.ui-aocc__dots{z-index: 4}.ui-aocc__edge{color: var(--ui-aocc-edge);transition: color 240ms ease, opacity 240ms ease}.ui-aocc__edge path{fill: none;stroke: currentColor;stroke-width: 1.5;stroke-linecap: round;stroke-linejoin: round}.ui-aocc__edge > path:first-child:not(.ui-aocc__head){stroke-dasharray: 1;animation: ui-aocc-draw 620ms var(--ui-aocc-ease) calc(160ms + var(--ui-aocc-i, 0) * 60ms) backwards}.ui-aocc__edge path.ui-aocc__head{fill: currentColor;stroke: none;animation: ui-aocc-fade 200ms ease calc(640ms + var(--ui-aocc-i, 0) * 60ms) backwards}.ui-aocc__edge[data-on]{color: var(--ui-aocc-edge-strong)}.ui-aocc__chart[data-active] .ui-aocc__edge:not([data-on]){color: var(--ui-aocc-edge-dim)}.ui-aocc__lit .ui-aocc__edge path, .ui-aocc__lit .ui-aocc__edge path.ui-aocc__head{animation: none}.ui-aocc__port{fill: var(--ui-aocc-node);stroke: var(--ui-aocc-edge);stroke-width: 1.5;transition: stroke 240ms ease, opacity 240ms ease;animation: ui-aocc-fade 240ms ease 200ms backwards}.ui-aocc__port[data-on]{stroke: var(--ui-aocc-edge-strong)}.ui-aocc__port[data-dim]{opacity: 0.5}.ui-aocc .ui-aocc__chart .ui-aocc__tip[data-esc]{color: var(--ui-aocc-esc)}.ui-aocc__port[data-esc]{stroke: var(--ui-aocc-esc);opacity: 1}.ui-aocc__trail{fill: none;stroke: var(--ui-aocc-esc);stroke-width: 1.5;stroke-linecap: round;stroke-linejoin: round}.ui-aocc__light path{fill: none;stroke: var(--ui-aocc-amber);stroke-width: 1.5;stroke-linecap: butt;stroke-opacity: 0.4;stroke-dasharray: 0 10000}.ui-aocc__roots, .ui-aocc__kids{position: static;display: flex;gap: var(--ui-aocc-gap, ${f}px)}.ui-aocc[data-mode="tree"] .ui-aocc__roots{justify-content: center}.ui-aocc[data-mode="tree"] .ui-aocc__branch{display: flex;flex-direction: column;align-items: center}.ui-aocc[data-mode="tree"] .ui-aocc__kids{margin-top: 36px}.ui-aocc[data-mode="list"] .ui-aocc__roots, .ui-aocc[data-mode="list"] .ui-aocc__kids{flex-direction: column;gap: 8px}.ui-aocc[data-mode="list"] .ui-aocc__kids{margin-top: 8px;padding-left: 36px}.ui-aocc[data-mode="list"] .ui-aocc__kids[data-deep]{padding-left: 22px}.ui-aocc__empty{padding: 24px 0;font-size: 13px;color: var(--ui-aocc-muted);text-align: center}.ui-aocc__card{position: relative;z-index: 1;display: grid;flex: none;grid-template-rows: 52px 28px;width: var(--ui-aocc-w);border-radius: 10px;background: var(--ui-aocc-tray);box-shadow: var(--ui-aocc-node-shadow);outline: none;cursor: pointer;user-select: none;transition: opacity 240ms ease, box-shadow 240ms ease, transform 240ms var(--ui-aocc-ease);animation: ui-aocc-in 420ms var(--ui-aocc-ease) calc(var(--ui-aocc-i, 0) * 50ms) backwards}.ui-aocc[data-mode="list"] .ui-aocc__card{width: 100%}.ui-aocc__card[data-kind="agent"] .ui-aocc__top{background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--ui-aocc-c) var(--ui-aocc-wash, 10%), transparent), transparent 70%), radial-gradient(70% 120% at 100% 100%, color-mix(in srgb, var(--ui-aocc-c) calc(var(--ui-aocc-wash, 10%) * 0.6), transparent), transparent 70%), var(--ui-aocc-node);box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ui-aocc-c) 26%, transparent), 0 1px 2px 0 rgba(0, 0, 0, 0.05)}.ui-aocc__card:hover, .ui-aocc__card[data-on], .ui-aocc__card[data-open]{z-index: 3;box-shadow: var(--ui-aocc-node-hover)}.ui-aocc[data-mode="tree"] .ui-aocc__card:hover, .ui-aocc[data-mode="tree"] .ui-aocc__card[data-open]{transform: translateY(-1px)}.ui-aocc__card[data-dim]{opacity: 0.45}.ui-aocc__card:focus-visible{outline: 2px solid var(--ui-aocc-focus);outline-offset: 2px}.ui-aocc__card[data-ask]::after{content: "";position: absolute;inset: 0;border-radius: inherit;pointer-events: none;animation: ui-aocc-ring 1400ms ease-out both}.ui-aocc__top{display: flex;align-items: center;gap: 9px;min-width: 0;padding: 0 10px;border-radius: 10px;background: var(--ui-aocc-node);box-shadow: 0 0 0 0.5px var(--ui-aocc-line), 0 1px 2px 0 rgba(0, 0, 0, 0.04)}.ui-aocc__text{display: grid;flex: 1 1 auto;min-width: 0}.ui-aocc__name{overflow: hidden;font-size: 13px;font-weight: 500;line-height: 17px;color: var(--ui-aocc-strong);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__sub{display: flex;align-items: center;gap: 4px;min-width: 0;font-size: 12px;line-height: 16px;color: var(--ui-aocc-muted)}.ui-aocc__sub-text{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aocc__logo{display: grid;flex: none;place-items: center;width: 12px;height: 12px;color: var(--ui-aocc-strong)}.ui-aocc__logo svg, .ui-aocc__logo img{display: block;width: 100%;height: 100%}.ui-aocc__foot{--ui-aocc-ring: var(--ui-aocc-tray);display: flex;align-items: center;gap: 6px;min-width: 0;padding: 0 10px;border-radius: 0 0 10px 10px;font-size: 11.5px;line-height: 16px;color: var(--ui-aocc-muted)}.ui-aocc__none{color: var(--ui-aocc-faint)}.ui-aocc__card[data-kind="person"] .ui-aocc__foot{gap: 6px}.ui-aocc__owns{min-width: 0;font-weight: 500;color: var(--ui-aocc-text);overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aocc__status{flex: none;margin-left: auto;font-size: 11.5px;font-weight: 500;line-height: 16px;color: var(--ui-aocc-text);white-space: nowrap}.ui-aocc__status[data-status="idle"]{color: var(--ui-aocc-faint)}.ui-aocc__status[data-status="working"]{background: linear-gradient(100deg, var(--ui-aocc-text) 40%, var(--ui-aocc-sheen) 50%, var(--ui-aocc-text) 60%) 0 0 / 260% 100%;-webkit-background-clip: text;background-clip: text;color: transparent;animation: ui-aocc-sheen 2.4s linear infinite}.ui-aocc__status[data-status="waiting"]{height: 18px;margin-right: -4px;padding: 0 5px;border-radius: 5px;background: color-mix(in srgb, var(--ui-aocc-amber) 14%, transparent);line-height: 18px;color: var(--ui-aocc-amber-text)}.ui-aocc__status[data-badge]{height: 20px;margin: 0;padding: 0 6px;border-radius: 6px;background: rgba(127, 127, 127, 0.1);font-size: 12px;line-height: 20px}.ui-aocc__status[data-badge][data-status="working"]{-webkit-background-clip: border-box;background-clip: border-box;color: var(--ui-aocc-text);animation: none}.ui-aocc__status[data-badge][data-status="waiting"]{background: color-mix(in srgb, var(--ui-aocc-amber) 14%, transparent)}.ui-aocc__tiles{display: inline-flex;flex: none;align-items: center}.ui-aocc__tile{position: relative;display: grid;flex: none;place-items: center;width: 18px;height: 18px;margin-left: -5px;border-radius: 5px;background: #ffffff;box-shadow: 0 0 0 1.5px var(--ui-aocc-ring, var(--ui-aocc-node)), inset 0 0 0 0.5px var(--ui-aocc-tile-edge);color: #000000}.ui-aocc__tile:first-child{margin-left: 0}.ui-aocc__tile svg, .ui-aocc__tile img{display: block;width: 11px;height: 11px}.ui-aocc__tile b{font-size: 9.5px;font-weight: 600;line-height: 1;color: rgba(0, 0, 0, 0.6)}.ui-aocc__more{margin-left: 4px;font-size: 11.5px;font-weight: 500;color: var(--ui-aocc-muted);font-variant-numeric: tabular-nums}.ui-aocc__stack{display: inline-flex;flex: none;align-items: center;gap: 2px}.ui-aocc__stack > span{display: grid}.ui-aocc__card[data-ask] .ui-aocc__top{background: radial-gradient(90% 130% at 0% 0%, color-mix(in srgb, var(--ui-aocc-amber) 12%, transparent), transparent 70%), var(--ui-aocc-node);box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ui-aocc-amber) 35%, transparent), 0 1px 2px 0 rgba(0, 0, 0, 0.05)}.ui-aocc__card[data-ask] .ui-aocc__foot{position: relative;overflow: hidden}.ui-aocc__card[data-ask] .ui-aocc__foot::after{content: "";position: absolute;inset: 0;background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--ui-aocc-amber) 11%, transparent) 50%, transparent 70%) -150% 0 / 60% 100% no-repeat;animation: ui-aocc-sweep 1600ms ease-out 1 both;pointer-events: none}.ui-aocc__asking{display: flex;flex: 1 1 auto;align-items: center;gap: 6px;min-width: 0;animation: ui-aocc-fade 360ms ease both}.ui-aocc__asking-go{flex: none;margin-left: auto;font-weight: 500;color: var(--ui-aocc-amber-text)}.ui-aocc__asking-text{min-width: 0;overflow: hidden;font-weight: 500;color: var(--ui-aocc-amber-text);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__lead{position: relative;display: grid;flex: none;place-items: center;width: 30px;height: 30px;border-radius: 50%;background: rgba(127, 127, 127, 0.1)}.ui-aocc__lead[data-kind="person"]{--ui-aocc-c: var(--ui-aocc-ink)}.ui-aocc__lead[data-kind="agent"]{border-radius: 8px;background: color-mix(in srgb, var(--ui-aocc-c) 11%, var(--ui-aocc-node));box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--ui-aocc-c) 32%, transparent)}.ui-aocc__lead img{display: block;width: 100%;height: 100%;border-radius: inherit;object-fit: cover;box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.08)}.ui-aocc__lead[data-idle] .ui-aocc__mark{opacity: 0.4}.ui-aocc__lead[data-size="small"]{width: 28px;height: 28px}.ui-aocc__lead[data-size="tiny"]{width: 18px;height: 18px}.ui-aocc__lead[data-size="stack"]{width: 14px;height: 14px;border-radius: 3.5px}.ui-aocc__lead[data-size="stack"][data-kind="person"]{border-radius: 50%}.ui-aocc__lead[data-size="stack"] .ui-aocc__mark{margin: -1px;transform: scale(0.58)}.ui-aocc__lead[data-size="tiny"][data-kind="agent"]{border-radius: 5px}.ui-aocc__lead[data-size="tiny"] .ui-aocc__mark{transform: scale(0.68)}.ui-aocc__dot{position: absolute;top: -2px;right: -2px;width: 9px;height: 9px;border-radius: 50%;background: var(--ui-aocc-amber);box-shadow: 0 0 0 2px var(--ui-aocc-node);animation: ui-aocc-pop 320ms var(--ui-aocc-ease) both}.ui-aocc__lead[data-kind="person"] .ui-aocc__dot{top: 0;right: 0;width: 7px;height: 7px;box-shadow: 0 0 0 1.5px var(--ui-aocc-node)}.ui-aocc__pop{position: absolute;top: 0;left: 0;z-index: 6;display: grid;width: min(284px, calc(100% - 16px));padding: 12px;border-radius: 12px;background: var(--aui-overlay, var(--ui-aocc-node));box-shadow: var(--ui-aocc-pop);animation: ui-aocc-card 180ms var(--ui-aocc-ease) both}.ui-aocc__pop[data-side="above"]{animation-name: ui-aocc-card-up}.ui-aocc__pop-head{display: flex;align-items: center;gap: 9px;min-width: 0}.ui-aocc__pop-text{display: grid;flex: 1 1 auto;min-width: 0}.ui-aocc__pop-name{overflow: hidden;font-size: 13px;font-weight: 500;line-height: 18px;color: var(--ui-aocc-strong);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__pop-sub{display: flex;align-items: center;gap: 4px;min-width: 0;overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-aocc-muted);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__ask{display: grid;gap: 4px;margin-top: 10px;padding: 10px;border-radius: 9px;background: color-mix(in srgb, var(--ui-aocc-amber) 8%, var(--ui-aocc-node));box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--ui-aocc-amber) 35%, transparent)}.ui-aocc__ask-head{display: flex;align-items: center;gap: 6px;min-width: 0}.ui-aocc__ask-from{min-width: 0;overflow: hidden;font-size: 12px;line-height: 16px;color: var(--ui-aocc-amber-text);white-space: nowrap;text-overflow: ellipsis}.ui-aocc__ask-text{overflow: hidden;font-size: 13px;font-weight: 500;line-height: 18px;color: var(--ui-aocc-ink);overflow-wrap: anywhere;display: -webkit-box;-webkit-line-clamp: 3;-webkit-box-orient: vertical}.ui-aocc__actions{display: flex;justify-content: flex-end;gap: 6px;margin-top: 8px}.ui-aocc__btn{display: inline-flex;align-items: center;height: 24px;padding: 0 7px;border: 0;border-radius: 5px;background: var(--ui-aocc-node);box-shadow: var(--ui-aocc-shadow);font: inherit;font-size: 12px;font-weight: 500;color: var(--ui-aocc-strong);cursor: pointer;transition: box-shadow 160ms ease, opacity 160ms ease}.ui-aocc__btn:hover{box-shadow: var(--ui-aocc-node-hover)}.ui-aocc__btn--primary{background: var(--ui-aocc-strong);box-shadow: none;color: var(--ui-aocc-node)}.ui-aocc__btn--primary:hover{box-shadow: none;opacity: 0.86}.ui-aocc__btn:focus-visible{outline: 2px solid var(--ui-aocc-focus);outline-offset: 2px}.ui-aocc__facts{display: grid;gap: 6px;margin-top: 10px !important;padding-top: 10px !important;border-top: 0.5px solid var(--ui-aocc-line)}.ui-aocc__facts div{display: grid;grid-template-columns: 76px minmax(0, 1fr);gap: 8px;align-items: start;font-size: 12px;line-height: 18px}.ui-aocc__facts dt{color: var(--ui-aocc-muted)}.ui-aocc__facts dd{min-width: 0;overflow: hidden;color: var(--ui-aocc-ink);overflow-wrap: anywhere;display: -webkit-box;-webkit-line-clamp: 2;-webkit-box-orient: vertical}.ui-aocc__who{display: inline-flex;align-items: center;gap: 6px;max-width: 100%;vertical-align: top}.ui-aocc__who > span:last-child{min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aocc__pop-label{margin-top: 10px;padding-top: 10px;border-top: 0.5px solid var(--ui-aocc-line);font-size: 12px;line-height: 16px;color: var(--ui-aocc-muted)}.ui-aocc__pop-tools{display: grid;grid-template-columns: repeat(2, minmax(0, 1fr));gap: 6px 10px;margin-top: 8px !important}.ui-aocc__pop-tools li{display: flex;align-items: center;gap: 7px;min-width: 0;height: 20px;font-size: 12px;line-height: 16px;color: var(--ui-aocc-ink)}.ui-aocc__pop-list{display: grid;gap: 2px;margin-top: 6px !important}.ui-aocc__pop-list li{display: flex;align-items: center;gap: 7px;min-width: 0;height: 26px;font-size: 12px;line-height: 16px;color: var(--ui-aocc-ink)}.ui-aocc__pop-list .ui-aocc__logo{margin-left: auto}.ui-aocc__pop-list .ui-aocc__logo + .ui-aocc__status{margin-left: 4px}.ui-aocc__pop-item{flex: 0 1 auto;min-width: 0;overflow: hidden;white-space: nowrap;text-overflow: ellipsis}.ui-aocc__pop-more{margin-top: 4px;font-size: 12px;line-height: 16px;color: var(--ui-aocc-muted)}.ui-aocc__sr{position: absolute;width: 1px;height: 1px;overflow: hidden;clip-path: inset(50%);white-space: nowrap}@keyframes ui-aocc-pixel{0%, 100%{opacity: 1}50%{opacity: 0.2}}@keyframes ui-aocc-fade{from{opacity: 0}}@keyframes ui-aocc-in{from{opacity: 0;transform: translateY(4px) scale(0.97)}}@keyframes ui-aocc-draw{from{stroke-dashoffset: 1}to{stroke-dashoffset: 0}}@keyframes ui-aocc-pop{from{opacity: 0;transform: scale(0.4)}}@keyframes ui-aocc-roll{from{opacity: 0.35;transform: translateY(45%)}}@keyframes ui-aocc-tick{from{opacity: 0;transform: translateY(5px)}}@keyframes ui-aocc-sheen{from{background-position: 130% 0}to{background-position: -30% 0}}@keyframes ui-aocc-sweep{from{background-position: -150% 0}to{background-position: 250% 0}}@keyframes ui-aocc-ring{from{box-shadow: 0 0 0 0 color-mix(in srgb, var(--ui-aocc-amber) 28%, transparent)}to{box-shadow: 0 0 0 5px color-mix(in srgb, var(--ui-aocc-amber) 0%, transparent)}}@keyframes ui-aocc-card{from{opacity: 0;transform: translateY(-4px) scale(0.98)}}@keyframes ui-aocc-card-up{from{opacity: 0;transform: translateY(4px) scale(0.98)}}@media (prefers-reduced-motion: reduce){.ui-aocc *, .ui-aocc *::before, .ui-aocc *::after{animation: none !important;transition: none !important}.ui-aocc__light{display: none}}:where(.dark, [data-theme="dark"]) .ui-aocc{--ui-aocc-card: var(--aui-surface, #1c1c1e);--ui-aocc-strong: var(--aui-ink, #ffffff);--ui-aocc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9));--ui-aocc-text: var(--aui-muted, rgba(255, 255, 255, 0.62));--ui-aocc-muted: var(--aui-muted, rgba(255, 255, 255, 0.46));--ui-aocc-faint: rgba(255, 255, 255, 0.3);--ui-aocc-edge: color-mix(in srgb, #ffffff 22%, var(--ui-aocc-card));--ui-aocc-edge-strong: color-mix(in srgb, #ffffff 60%, var(--ui-aocc-card));--ui-aocc-edge-dim: color-mix(in srgb, #ffffff 10%, var(--ui-aocc-card));--ui-aocc-esc: color-mix(in srgb, var(--ui-aocc-amber) 60%, var(--ui-aocc-card));--ui-aocc-line: rgba(255, 255, 255, 0.08);--ui-aocc-node: #2c2c30;--ui-aocc-tray: #232326;--ui-aocc-subtle: rgba(255, 255, 255, 0.03);--ui-aocc-blue: rgba(77, 141, 255, 0.85);--ui-aocc-amber: #ffb35c;--ui-aocc-amber-text: #ffb35c;--ui-aocc-sheen: rgba(255, 255, 255, 0.95);--ui-aocc-focus: rgba(77, 141, 255, 0.8);--ui-aocc-p1: var(--aui-blue, #4fb0fe);--ui-aocc-p2: var(--aui-purple, #b98af0);--ui-aocc-p3: var(--aui-teal, #4fc3b4);--ui-aocc-p4: var(--aui-pink, #f06db5);--ui-aocc-p5: var(--aui-green, #7dcf9f);--ui-aocc-p6: var(--aui-cyan, #5cc6ee);--ui-aocc-tile-edge: rgba(0, 0, 0, 0.2);--ui-aocc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-aocc-node-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.09), 0 1px 2px rgba(0, 0, 0, 0.4);--ui-aocc-node-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 8px 18px -6px rgba(0, 0, 0, 0.6);--ui-aocc-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 16px 36px -12px rgba(0, 0, 0, 0.7), 0 4px 10px -4px rgba(0, 0, 0, 0.4)}:where(.dark, [data-theme="dark"]) .ui-aocc__lead[data-kind="agent"]{background: color-mix(in srgb, var(--ui-aocc-c) 16%, var(--ui-aocc-node))}`;
