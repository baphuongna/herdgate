/* Adapted from Affect UI (components/memory-graph-clean), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import "./index.css";

export type MemoryArtifact = { name: string; kind?: string; logo?: ReactNode; href?: string };
export type Memory = {
  id: string;
  text: string;
  source?: string;
  tag?: string;
  artifact?: MemoryArtifact;
  via?: string;
  replaces?: string;
  outdated?: boolean;
  related?: string[];
  learned?: number;
  uses?: number;
  disabled?: boolean;
  /** Upstream gradient id used by the reveal floor. */
  gfId?: string;
};
export type MemoryTool = {
  id: string;
  name: string;
  logo?: ReactNode;
  access?: string;
  scope?: string;
  note?: string;
  used?: number;
  calls?: number;
  disabled?: boolean;
  gfId?: string;
};

export type MemoryGraphProps = {
  agent?: { id: string; name: string; subtitle?: string; logo?: ReactNode };
  memories?: Memory[];
  tools?: MemoryTool[];
  using?: string[];
  recalling?: string[];
  onToggle?: (kind: "memory" | "tool", id: string, enabled: boolean) => void;
  onForget?: (memory: Memory) => void;
  catalog?: MemoryTool[];
  onAddTool?: (tool: MemoryTool) => void;
  onAddFiles?: (files: FileList | null) => void;
  onSelect?: (memory: Memory | null) => void;
  /** Optionally mark ids as freshly learned for the gradient-floor reveal. */
  highlight?: string[];
  title?: string;
  now?: number;
  formatDate?: (ms: number) => string;
  className?: string;
};

const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const SLOTS = [
  { y: 208, x: 6, toolsX: 546, kind: "middle" },
  { y: 310, x: 6, toolsX: 546, kind: "middle" },
  { y: 112, x: 39, toolsX: 513, kind: "outer" },
  { y: 406, x: 39, toolsX: 513, kind: "outer" },
  { y: 4, x: 139, toolsX: 413, kind: "top" },
  { y: 514, x: 139, toolsX: 413, kind: "bottom" },
] as const;

const CARD_W = 208;
const CARD_H = 74;

/** The light streaks that travel along the wires in the narrow layout. */
const LIGHT_PATHS = [
  { d: "M18 100V610Q18 615 23 615H28", gap: 611.116 },
  { d: "M18 100V774Q18 779 23 779H28", gap: 775.116 },
  { d: "M28 861L23 861Q18 861 18 856L18 100L18 100V496Q18 501 23 501H28", gap: 1266.23 },
  { d: "M18 100V774Q18 779 23 779H28", gap: 775.116 },
] as const;
const LIGHT_DASHES = [44, 38.5, 33, 27.5, 22, 16.5, 11, 5.5] as const;

function pattern(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63;
    const cells = [0, 1, 2].flatMap((r) => [(bits >> (r * 2)) & 1, (bits >> (r * 2 + 1)) & 1, (bits >> (r * 2)) & 1]);
    if (cells.filter(Boolean).length >= 5) return cells;
    h = (h * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** "42m ago", "3h ago", "2d ago" */
function ago(ms: number | undefined, now: number) {
  if (!Number.isFinite(ms)) return "";
  const d = Math.max(0, (ms as number) < 1e12 ? (ms as number) : now - (ms as number));
  const m = Math.floor(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function kindLabel(name: string, kind?: string) {
  if (kind) return kind[0].toUpperCase() + kind.slice(1);
  const ext = name.split(".").pop()?.toLowerCase();
  return ({ pdf: "PDF", docx: "Word", xlsx: "Excel", fig: "Figma", md: "Markdown" } as Record<string, string>)[ext ?? ""] ?? ext?.toUpperCase() ?? "";
}

/** Rounded connector from the agent edge to a card, plus the dot at its start. */
function line(side: "memory" | "tool", slot: number, wide: boolean, width: number, height: number, memoryCount = 5) {
  const s = SLOTS[slot % SLOTS.length];
  if (!wide) {
    // Narrow layout: one stem from the agent, a rounded elbow into each card.
    const x = 18;
    const y = 100;
    const endY = 168 + (side === "memory" ? slot : memoryCount + slot) * 82 + (side === "tool" ? 32 : 0);
    return { d: `M${x} ${y}V${endY}Q${x} ${endY + 5} ${x + 5} ${endY + 5}H28`, dot: { x, y } };
  }
  const mid = width / 2;
  const centerY = height / 2;
  if (s.kind === "middle") {
    const startY = slot === 0 ? centerY - 11 : centerY + 11;
    const endY = s.y + 37;
    if (side === "memory") {
      const ax = mid - 112;
      return { d: `M${ax} ${startY}H${ax - 19}Q${ax - 27} ${startY} ${ax - 27} ${startY + (slot === 0 ? -8 : 8)}V${endY + (slot === 0 ? 8 : -8)}Q${ax - 27} ${endY} ${ax - 35} ${endY}H${s.x + CARD_W}`, dot: { x: ax, y: startY } };
    }
    const ax = mid + 112;
    return { d: `M${ax} ${startY}H${ax + 19}Q${ax + 27} ${startY} ${ax + 27} ${startY + (slot === 0 ? -8 : 8)}V${endY + (slot === 0 ? 8 : -8)}Q${ax + 27} ${endY} ${ax + 35} ${endY}H${s.toolsX}`, dot: { x: ax, y: startY } };
  }
  if (s.kind === "outer") {
    const startY = slot === 2 ? centerY - 32 : centerY + 32;
    const endY = s.y + 37;
    const dir = slot === 2 ? -1 : 1;
    if (side === "memory") {
      const ax = mid - 112;
      return { d: `M${ax} ${startY}H${ax - 2}Q${ax - 10} ${startY} ${ax - 10} ${startY + dir * 8}V${endY - dir * 8}Q${ax - 10} ${endY} ${ax - 18} ${endY}H${s.x + CARD_W}`, dot: { x: ax, y: startY } };
    }
    const ax = mid + 112;
    return { d: `M${ax} ${startY}H${ax + 3}Q${ax + 11} ${startY} ${ax + 11} ${startY + dir * 8}V${endY - dir * 8}Q${ax + 11} ${endY} ${ax + 19} ${endY}H${s.toolsX}`, dot: { x: ax, y: startY } };
  }
  const top = s.kind === "top";
  const startY = top ? centerY - 50 : centerY + 50;
  const endY = top ? s.y + CARD_H : s.y;
  const bendY = top ? 92 : 500;
  const edgeY = top ? 84 : 508;
  if (side === "memory") {
    const ax = mid - 92;
    return { d: `M${ax} ${startY}V${top ? 100 : 492}Q${ax} ${bendY} ${ax - 8} ${bendY}H${s.x + 112}Q${s.x + 104} ${bendY} ${s.x + 104} ${edgeY}V${endY}`, dot: { x: ax, y: startY } };
  }
  const ax = mid + 92;
  return { d: `M${ax} ${startY}V${top ? 100 : 492}Q${ax} ${bendY} ${ax + 8} ${bendY}H${s.toolsX + 96}Q${s.toolsX + 104} ${bendY} ${s.toolsX + 104} ${edgeY}V${endY}`, dot: { x: ax, y: startY } };
}

const CloseIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
const PlusIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
const TrashIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M9 7V5h6v2M6.5 7l.8 12a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12M10 11v6M14 11v6" />
  </svg>
);

/** Gradient-floor silhouettes used by the upstream reveal. */
const FLOOR_PATHS = {
  a: {
    color: "M926.8 600.2C926.8 600.2 302.1 381.8 291.3 375.8V1222.8H3155.8V466.2L2493.8 570.2H2189.3V570.2L1898.8 320.9H1510.8V320.9L1230.8 600.2H926.8V600.2Z",
    light: "M781.039 505.8C781.039 505.8 254.588 321.7 245.486 316.7V1030.49H2659.48V392.9L2101.59 480.5H1844.98V480.5L1600.17 270.4H1273.19V270.4L1037.23 505.8H781.039V505.8Z",
  },
  b: {
    color: "M926.8 541.6C926.8 541.6 302.1 204.0 291.3 198.0V1222.8H3155.8V261.9L2493.8 550.5H2189.3V550.5L1898.8 538.6H1510.8V538.6L1230.8 541.6H926.8V541.6Z",
    light: "M781.039 456.4C781.039 456.4 254.588 171.9 245.486 166.8V1030.49H2659.48V220.7L2101.59 463.9H1844.98V463.9L1600.17 453.9H1273.19V453.9L1037.23 456.4H781.039V456.4Z",
  },
} as const;

/** Gradient Floor – the light that rises from the side the news came in by. */
function GradientFloor({ side, uid, gfId, variant = "a" }: { side: "top" | "bottom" | "left" | "right"; uid: string; gfId?: string; variant?: keyof typeof FLOOR_PATHS }) {
  const gradientId = gfId ?? `${uid}-floor`;
  const paths = FLOOR_PATHS[variant];
  return (
    <span className="ui-mgc__got" data-side={side} aria-hidden="true">
      <span className="ui-mgc__floor">
        <span className="ui-mgc__floor-turn">
          <span className="ui-mgc__floor-rise">
            <span className="ui-mgc__gf ui-mgc__gf--color">
              <span className="ui-mgc__gf-bleed">
                <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id={gradientId} x1="1723.8" y1="423.3" x2="1723.8" y2="894.3" gradientUnits="userSpaceOnUse">
                      <stop style={{ stopColor: "var(--ui-mgc-floor-1)" }} />
                      <stop offset="0.302885" style={{ stopColor: "var(--ui-mgc-floor-2)" }} />
                      <stop offset="0.673077" style={{ stopColor: "var(--ui-mgc-floor-3)" }} />
                    </linearGradient>
                  </defs>
                  <path d={paths.color} fill={`url(#${gradientId})`} />
                </svg>
              </span>
            </span>
            <span className="ui-mgc__gf ui-mgc__gf--light">
              <span className="ui-mgc__gf-bleed">
                <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
                  <path d={paths.light} fill="#fff" fillOpacity="0.8" />
                </svg>
              </span>
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

type Detail =
  | { kind: "memory" | "tool"; id: string; x: number; y: number; estimate: number }
  | { kind: "add"; x: number; y: number; estimate: number; wide: boolean }
  | null;

export function MemoryGraph({
  agent = { id: "assistant", name: "Assistant", subtitle: "Personal assistant" },
  memories = [
    { id: "m1", text: "Prefers short answers", source: "You asked for it twice", tag: "Preference", artifact: { name: "Chat · Feedback", kind: "chat" } },
    { id: "m2", text: "Product designer at Lumen", source: "From your profile", tag: "About you", artifact: { name: "maya-cv.pdf" } },
    { id: "m3", text: "Redesign ships Dec 4", source: "From the kickoff notes", tag: "Project", artifact: { name: "kickoff-notes.docx" }, via: "notion", related: ["m4"] },
    { id: "m4", text: "Q4 design budget €48k", source: "From the budget sheet", tag: "Project", artifact: { name: "budget-q4.xlsx" }, related: ["m3"] },
  ],
  tools = [
    { id: "github", name: "GitHub", access: "Read & write", scope: "lumen/web", note: "Opened PR #482", used: 42 * 60000, calls: 318 },
    { id: "linear", name: "Linear", access: "Read", scope: "Redesign", note: "Listed the redesign issues", used: 3 * 3600000, calls: 96 },
    { id: "notion", name: "Notion", access: "Read", scope: "Design wiki", note: "Read the standup notes", used: 86400000, calls: 71 },
    { id: "figma", name: "Figma", access: "Read", scope: "Lumen files", note: "Looked at the latest drafts", used: 5 * 3600000, calls: 44 },
    { id: "vercel", name: "Vercel", access: "Deploy", scope: "Previews", note: "Deployed a preview", used: 2 * 86400000, calls: 23 },
  ],
  using = [],
  recalling = [],
  onToggle,
  onForget,
  catalog,
  onAddTool,
  onAddFiles,
  onSelect,
  highlight,
  title = "What Assistant knows and can reach",
  now = Date.UTC(2026, 10, 14, 12),
  formatDate = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  className,
}: MemoryGraphProps) {
  const uid = useId().replace(/:/g, "");
  const stage = useRef<HTMLDivElement>(null);
  const lists = useRef<Array<HTMLButtonElement | null>>([]);
  const returnFocus = useRef<HTMLElement | null>(null);
  const known = useRef<Set<string> | null>(null);
  const [width, setWidth] = useState(760);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<Detail>(null);
  const [over, setOver] = useState(false);
  const isFresh = (id: string) => fresh.has(id) || (highlight?.includes(id) ?? false);

  const wide = width >= 640;
  const shownMemories = memories.slice(0, 6);
  const shownTools = tools.slice(0, 6);
  const extraMemories = Math.max(0, memories.length - shownMemories.length);
  const extraTools = Math.max(0, tools.length - shownTools.length);
  const stageH = wide ? 592 : 136 + Math.max(shownMemories.length, 4) * 82 + 32 + Math.max(shownTools.length, 5) * 82;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 760);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A new stable id gets one light, one Gradient Floor and a short rise-in.
  useEffect(() => {
    const ids = new Set([...memories, ...tools].map((item) => item.id));
    if (known.current === null) {
      known.current = ids;
      return;
    }
    const added = [...ids].filter((id) => !known.current!.has(id));
    known.current = ids;
    if (!added.length) return;
    setFresh((all) => new Set([...all, ...added]));
    const timer = window.setTimeout(() => setFresh((all) => {
      const next = new Set(all);
      added.forEach((id) => next.delete(id));
      return next;
    }), 950);
    return () => window.clearTimeout(timer);
  }, [memories, tools]);

  const close = useCallback(() => {
    setDetail(null);
    onSelect?.(null);
    returnFocus.current?.focus();
    returnFocus.current = null;
  }, [onSelect]);

  useEffect(() => {
    if (!detail) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [detail, close]);

  const open = (kind: "memory" | "tool" | "add", id: string | undefined, trigger: HTMLElement, estimate: number) => {
    const box = stage.current!.getBoundingClientRect();
    const rect = trigger.getBoundingClientRect();
    returnFocus.current = trigger;
    const x = wide
      ? kind === "memory" ? Math.max(0, rect.left - box.left - 6) : kind === "tool" ? Math.max(0, rect.left - box.left - 58) : Math.max(0, rect.left - box.left + 82)
      : Math.max(8, Math.min(rect.left - box.left, width - 280));
    const y = wide
      ? kind === "memory" ? Math.min(stageH - estimate - 8, Math.max(8, rect.top - box.top - estimate - 8)) : kind === "tool" ? Math.min(stageH - estimate - 8, Math.max(8, rect.top - box.top - estimate - 8)) : rect.bottom - box.top + 8
      : Math.min(stageH - estimate - 8, rect.bottom - box.top + 8);
    setDetail(kind === "add" ? { kind: "add", x, y, estimate, wide: false } : { kind, id: id!, x, y, estimate });
    if (kind === "memory") onSelect?.(memories.find((m) => m.id === id) ?? null);
  };

  const move = (event: KeyboardEvent<HTMLButtonElement>, side: "memory" | "tool", index: number) => {
    const items = side === "memory" ? shownMemories : shownTools;
    const next = (i: number) => lists.current[(side === "memory" ? 0 : items.length) + i]?.focus();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      next((index + step + items.length) % items.length);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      next(event.key === "Home" ? 0 : items.length - 1);
    } else if (event.key === "ArrowRight" && side === "memory") {
      event.preventDefault();
      stage.current?.querySelector<HTMLButtonElement>(".ui-mgc__agent")?.focus();
    } else if (event.key === "ArrowLeft" && side === "tool") {
      event.preventDefault();
      stage.current?.querySelector<HTMLButtonElement>(".ui-mgc__agent")?.focus();
    }
  };

  const activeTool = using.map((id) => tools.find((t) => t.id === id)?.name ?? id);
  const learning = fresh.size > 0;
  const statusText = using.length
    ? `Using ${activeTool[0]}`
    : recalling.length
      ? `Recalling ${recalling.length} ${recalling.length === 1 ? "memory" : "memories"}`
      : learning ? "Learning…" : agent.subtitle ?? "Personal assistant";
  const statusLive = using.length > 0 || recalling.length > 0 || learning;
  const liveText = using.length
    ? `Assistant is using ${activeTool.join(", ")}`
    : learning
      ? `Assistant learned: ${memories.find((m) => fresh.has(m.id))?.text ?? tools.find((t) => fresh.has(t.id))?.name ?? ""}`
      : recalling.length ? `Assistant is recalling ${recalling.length} memories` : "";

  const addTool = (tool: MemoryTool) => {
    onAddTool?.(tool);
    close();
  };

  const detailMemory = detail?.kind === "memory" ? memories.find((m) => m.id === detail.id) : undefined;
  const detailTool = detail?.kind === "tool" ? tools.find((t) => t.id === detail.id) : undefined;
  // Links belong to the open memory only – upstream draws none until a card is selected.
  const linkedIds = detailMemory && shownMemories.some((m) => m.id === detailMemory.id)
    ? [...new Set([
        ...(detailMemory.related ?? []),
        ...(detailMemory.replaces ? [detailMemory.replaces] : []),
        ...memories.filter((m) => m.related?.includes(detailMemory.id) || m.replaces === detailMemory.id).map((m) => m.id),
      ])].filter((id) => id !== detailMemory.id && shownMemories.some((m) => m.id === id))
    : [];

  return (
    <section className={["ui-mgc", className].filter(Boolean).join(" ")} aria-label={title}>
      <div className="ui-mgc__bar">
        <p className="ui-mgc__title" dir="auto" title={title}>{title}</p>
        <p className="ui-mgc__sum"><span>{memories.length} memories</span><span>{tools.length} tools</span></p>
      </div>
      <div className="ui-mgc__stage" style={{ height: stageH }} ref={stage}>
        <svg className="ui-mgc__lines" width={width} height={stageH} aria-hidden="true">
          {shownMemories.map((m, i) => <path key={`m-${m.id}`} className="ui-mgc__line" d={line("memory", i, wide, width, stageH, shownMemories.length).d} data-old={m.outdated ? "" : undefined} data-off={m.disabled ? "" : undefined} data-hot={recalling.includes(m.id) ? "" : undefined} />)}
          {shownTools.map((t, i) => <path key={`t-${t.id}`} className="ui-mgc__line" d={line("tool", i, wide, width, stageH, shownMemories.length).d} data-off={t.disabled ? "" : undefined} data-hot={using.includes(t.id) ? "" : undefined} />)}
          {!wide && LIGHT_PATHS.map((g, gi) => (
            <g className="ui-mgc__light" key={gi}>
              {LIGHT_DASHES.map((dash, di) => <path key={di} d={g.d} style={{ strokeDasharray: `${dash}, ${g.gap}` }} />)}
            </g>
          ))}
          {detailMemory && linkedIds.map((id) => {
            const a = line("memory", shownMemories.findIndex((m) => m.id === detailMemory.id), wide, width, stageH, shownMemories.length).dot;
            const b = line("memory", shownMemories.findIndex((m) => m.id === id), wide, width, stageH, shownMemories.length).dot;
            const replace = detailMemory.replaces === id || memories.find((m) => m.id === id)?.replaces === detailMemory.id;
            return <path key={`l-${detailMemory.id}-${id}`} className="ui-mgc__link" data-replace={replace ? "" : undefined} d={`M${a.x} ${a.y}Q${Math.min(a.x, b.x) - 26} ${(a.y + b.y) / 2} ${b.x} ${b.y}`} />;
          })}
        </svg>
        <svg className="ui-mgc__lines ui-mgc__dots" width={width} height={stageH} aria-hidden="true">
          {wide ? (
            <>
              {shownMemories.map((m, i) => { const d = line("memory", i, wide, width, stageH, shownMemories.length).dot; return <circle key={`m-${m.id}`} className="ui-mgc__ring" cx={d.x} cy={d.y} r="3" />; })}
              {shownTools.map((t, i) => { const d = line("tool", i, wide, width, stageH, shownMemories.length).dot; return <circle key={`t-${t.id}`} className="ui-mgc__ring" cx={d.x} cy={d.y} r="3" />; })}
            </>
          ) : (
            <circle className="ui-mgc__ring" cx={18} cy={100} r="3" />
          )}
        </svg>
        {!wide && (
          <>
            <p className="ui-mgc__head" style={{ top: 112, left: 30 }}>Memory <span>{shownMemories.length}</span></p>
            <p className="ui-mgc__head" style={{ top: 554, left: 30 }}>Tools <span>{shownTools.length}</span></p>
          </>
        )}

        <button
          type="button"
          className="ui-mgc__node ui-mgc__agent"
          aria-haspopup="dialog"
          aria-expanded={detail?.kind === "add"}
          aria-label={`${agent.name}, ${agent.subtitle ?? "Personal assistant"} – ${statusText}. Add files or tools`}
          style={wide ? { left: width / 2 - 112, top: stageH / 2 - 50, width: 224, height: 100 } : { left: 0, top: 0, width: Math.min(264, width), height: 100 }}
          onClick={(e) => open("add", undefined, e.currentTarget, 28)}
        >
          <span className="ui-mgc__agent-top">
            <span className="ui-mgc__avatar">
              {agent.logo ?? <span className="ui-mgc__mark" data-busy={using.length > 0 || learning ? "" : undefined}>{pattern(agent.id).map((on, i) => <i key={i} data-on={on ? "" : undefined} style={{ animationDelay: `${WAVE[i]}ms` }} />)}</span>}
            </span>
            <span className="ui-mgc__who">
              <span className="ui-mgc__name" dir="auto" title={agent.name}>{agent.name}</span>
              <span className="ui-mgc__status" title={statusText} data-live={statusLive ? "" : undefined}>{statusText}</span>
            </span>
          </span>
          <span className="ui-mgc__agent-tools" aria-label={`Tools: ${tools.map((t) => `${t.name}${using.includes(t.id) ? " (in use)" : ""}`).join(", ")}`}>
            {shownTools.map((tool) => (
              <span key={tool.id} className="ui-mgc__agent-tool" title={tool.name} data-on={using.includes(tool.id) ? "" : undefined} data-off={tool.disabled ? "" : undefined}>
                {tool.logo ?? <span className="ui-mgc__letter">{tool.name.slice(0, 1)}</span>}
              </span>
            ))}
            {extraTools > 0 && <span className="ui-mgc__agent-more">+{extraTools}</span>}
          </span>
        </button>

        <ul className="ui-mgc__list" aria-label="Memory">
          {shownMemories.map((memory, i) => {
            const slot = SLOTS[i];
            const from = memory.via ? shownTools.findIndex((t) => t.id === memory.via) : -1;
            const side = from >= 0 && wide ? (from === 0 || from === 1 ? "right" : "left") : "left";
            return (
              <li
                key={memory.id}
                style={wide ? { left: slot.x, top: slot.y, width: CARD_W } : { left: 28, top: 136 + i * 82, width: width - 28 }}
              >
                <button
                  type="button"
                  className="ui-mgc__node ui-mgc__mem"
                  ref={(el) => { lists.current[i] = el; }}
                  tabIndex={i === 0 ? 0 : -1}
                  aria-haspopup="dialog"
                  aria-expanded={detail?.kind === "memory" && detail.id === memory.id}
                  aria-label={`${memory.text}, from ${memory.artifact?.name ?? memory.source ?? "unknown"}${memory.outdated ? ", outdated" : ""}${memory.disabled ? ", switched off" : ""}${recalling.includes(memory.id) ? ", recalled now" : ""}`}
                  data-old={memory.outdated ? "" : undefined}
                  data-off={memory.disabled ? "" : undefined}
                  data-hot={recalling.includes(memory.id) ? "" : undefined}
                  onClick={(e) => open("memory", memory.id, e.currentTarget, 250)}
                  onKeyDown={(e) => move(e, "memory", i)}
                >
                  {isFresh(memory.id) && <GradientFloor side={side} uid={`${uid}-m${i}`} gfId={memory.gfId} variant="a" />}
                  <span className="ui-mgc__text" dir="auto" title={memory.text}>{memory.text}</span>
                  <span className="ui-mgc__sub" dir="auto" title={memory.source}>{memory.source}</span>
                  <span className="ui-mgc__from">
                    <span className="ui-mgc__file" aria-hidden="true">{memory.artifact?.logo ?? <span className="ui-mgc__letter">{memory.artifact?.name.slice(0, 1) ?? "·"}</span>}</span>
                    <span className="ui-mgc__fname" dir="auto" title={memory.artifact?.name}>{memory.artifact?.name}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {extraMemories > 0 && <li style={wide ? { left: SLOTS[5].x, top: SLOTS[5].y, width: CARD_W } : { left: 28, top: 136 + shownMemories.length * 82, width: width - 28 }}><button type="button" className="ui-mgc__node ui-mgc__more">+{extraMemories} more</button></li>}
        </ul>

        <ul className="ui-mgc__list" aria-label="Tools">
          {shownTools.map((tool, i) => {
            const slot = SLOTS[i];
            return (
              <li
                key={tool.id}
                style={wide ? { left: slot.toolsX, top: slot.y, width: CARD_W } : { left: 28, top: 136 + (Math.max(shownMemories.length, 4) + i) * 82 + 32, width: width - 28 }}
              >
                <button
                  type="button"
                  className="ui-mgc__node ui-mgc__tool"
                  ref={(el) => { lists.current[shownMemories.length + i] = el; }}
                  tabIndex={i === 0 ? 0 : -1}
                  aria-haspopup="dialog"
                  aria-expanded={detail?.kind === "tool" && detail.id === tool.id}
                  aria-label={`${tool.name}, ${tool.access ?? ""}, ${tool.scope ?? ""}${tool.disabled ? ", switched off" : ""}${using.includes(tool.id) ? ", in use" : ""}`}
                  data-off={tool.disabled ? "" : undefined}
                  data-hot={using.includes(tool.id) ? "" : undefined}
                  onClick={(e) => open("tool", tool.id, e.currentTarget, 170)}
                  onKeyDown={(e) => move(e, "tool", i)}
                >
                  {isFresh(tool.id) && <GradientFloor side="left" uid={`${uid}-t${i}`} gfId={tool.gfId} variant={i === 1 ? "b" : "a"} />}
                  <span className="ui-mgc__tool-head">
                    <span className="ui-mgc__tool-logo" aria-hidden="true">{tool.logo ?? <span className="ui-mgc__letter">{tool.name.slice(0, 1)}</span>}</span>
                    <span className="ui-mgc__tool-name" dir="auto" title={tool.name}>{tool.name}</span>
                    <span className="ui-mgc__tool-when" data-live={using.includes(tool.id) ? "" : undefined}>{using.includes(tool.id) ? "In use" : ago(tool.used, now)}</span>
                  </span>
                  <span className="ui-mgc__tool-what" dir="auto" title={[tool.access, tool.scope].filter(Boolean).join(" · ")}>{[tool.access, tool.scope].filter(Boolean).join(" · ")}</span>
                  <span className="ui-mgc__sub" dir="auto" title={tool.note}>{tool.note}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {detail && (
          <div
            className="ui-mgc__card"
            role="dialog"
            tabIndex={-1}
            aria-label={detail.kind === "add" ? `Add to ${agent.name}` : detail.id ?? ""}
            data-kind={detail.kind === "add" ? "add" : undefined}
            data-up={detail.kind === "tool" || undefined}
            data-wide={detail.kind === "add" && (detail as { wide?: boolean }).wide || undefined}
            style={{ left: detail.x, top: detail.y }}
          >
            {detailMemory && (
              <div className="ui-mgc__card-in">
                <div className="ui-mgc__card-top">
                  <span className="ui-mgc__chip">{detailMemory.tag ?? "Memory"}</span>
                  <button type="button" className="ui-mgc__card-close" aria-label="Close" onClick={close}><CloseIcon /></button>
                </div>
                <p className="ui-mgc__card-text" dir="auto">{detailMemory.text}</p>
                {detailMemory.artifact && (
                  <div className="ui-mgc__card-file">
                    <span className="ui-mgc__file" aria-hidden="true">{detailMemory.artifact.logo ?? <span className="ui-mgc__letter">{detailMemory.artifact.name.slice(0, 1)}</span>}</span>
                    <span className="ui-mgc__card-fname">
                      <b dir="auto" title={detailMemory.artifact.name}>{detailMemory.artifact.name}</b>
                      <span>{[kindLabel(detailMemory.artifact.name, detailMemory.artifact.kind), detailMemory.via && `via ${tools.find((t) => t.id === detailMemory.via)?.name ?? detailMemory.via}`].filter(Boolean).join(" · ")}</span>
                    </span>
                    {detailMemory.artifact.href && <a className="ui-mgc__card-open" href={detailMemory.artifact.href} aria-label={`Open ${detailMemory.artifact.name}`}><PlusIcon /></a>}
                  </div>
                )}
                <p className="ui-mgc__card-src" dir="auto">{detailMemory.source}</p>
                {detailMemory.outdated && <p className="ui-mgc__card-note">Marked outdated – a newer memory replaced it.</p>}
                {detailMemory.related && detailMemory.related.length > 0 && (
                  <div className="ui-mgc__card-rel"><span>Linked to</span>{detailMemory.related.map((id) => <button key={id} type="button" className="ui-mgc__card-link" title={memories.find((m) => m.id === id)?.text ?? id}>{memories.find((m) => m.id === id)?.text ?? id}</button>)}</div>
                )}
                {onToggle && (
                  <button type="button" role="switch" aria-checked={!detailMemory.disabled} className="ui-mgc__switch-row" onClick={() => onToggle("memory", detailMemory.id, !!detailMemory.disabled)}>
                    <span>Use this memory</span><span className="ui-mgc__switch" data-on={!detailMemory.disabled || undefined} aria-hidden="true"><i /></span>
                  </button>
                )}
                <div className="ui-mgc__card-foot">
                  <span className="ui-mgc__card-meta">
                    {Number.isFinite(detailMemory.learned) && <span>Learned {formatDate(detailMemory.learned as number)}</span>}
                    {Number.isFinite(detailMemory.uses) && <span>Used {detailMemory.uses}×</span>}
                  </span>
                  {onForget && <button type="button" className="ui-mgc__btn" onClick={() => { onForget(detailMemory); close(); }}><TrashIcon />Forget</button>}
                </div>
              </div>
            )}
            {detailTool && (
              <div className="ui-mgc__card-in">
                <div className="ui-mgc__card-top">
                  <span className="ui-mgc__logo">{detailTool.logo ?? <span className="ui-mgc__letter">{detailTool.name.slice(0, 1)}</span>}</span>
                  <p className="ui-mgc__card-text ui-mgc__card-name" dir="auto" title={detailTool.name}>{detailTool.name}</p>
                  <button type="button" className="ui-mgc__card-close" aria-label="Close" onClick={close}><CloseIcon /></button>
                </div>
                <p className="ui-mgc__card-tags"><span className="ui-mgc__chip">{detailTool.access ?? "Access"}</span>{detailTool.scope && <span className="ui-mgc__chip" title={detailTool.scope}>{detailTool.scope}</span>}</p>
                {onToggle && (
                  <button type="button" role="switch" aria-checked={!detailTool.disabled} className="ui-mgc__switch-row" onClick={() => onToggle("tool", detailTool.id, !!detailTool.disabled)}>
                    <span>Allow access</span><span className="ui-mgc__switch" data-on={!detailTool.disabled || undefined} aria-hidden="true"><i /></span>
                  </button>
                )}
                {detailTool.note && <p className="ui-mgc__card-note">{detailTool.note}</p>}
                {memories.filter((m) => m.via === detailTool.id).length > 0 && (
                  <div className="ui-mgc__card-rel"><span>Taught</span>{memories.filter((m) => m.via === detailTool.id).map((m) => <button key={m.id} type="button" className="ui-mgc__card-link" title={m.text}>{m.text}</button>)}</div>
                )}
                <div className="ui-mgc__card-foot">
                  <span className="ui-mgc__card-meta"><span>Used {ago(detailTool.used, now)}</span>{Number.isFinite(detailTool.calls) && <span>{detailTool.calls} calls</span>}</span>
                </div>
              </div>
            )}
            {detail.kind === "add" && !(detail as { wide?: boolean }).wide && (
              <div className="ui-mgc__add"><button type="button" className="ui-mgc__add-btn" onClick={() => setDetail({ ...detail, wide: true })}><PlusIcon />Add</button></div>
            )}
            {detail.kind === "add" && (detail as { wide?: boolean }).wide && (
              <div className="ui-mgc__add" data-wide="">
                <div className="ui-mgc__card-top">
                  <p className="ui-mgc__card-text ui-mgc__card-name">Add to {agent.name}</p>
                  <button type="button" className="ui-mgc__card-close" aria-label="Close" onClick={close}><CloseIcon /></button>
                </div>
                <label className="ui-mgc__drop" data-over={over || undefined}>
                  <span className="ui-mgc__drop-icon" aria-hidden="true">
                    <svg viewBox="0 0 67 67" fill="none"><path d="M11.17 15.35v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98Z" fill="#00A1FF" /><path d="M33.5 16.75l-3.93-5.89a5.58 5.58 0 0 0-4.64-2.49h-6.78c-3.86 0-6.98 3.13-6.98 6.98v15.36h44.67v-6.98c0-3.86-3.13-6.98-6.98-6.98H33.5Zm0 0h-9.77" stroke="#00A1FF" strokeWidth="4.19" strokeLinecap="round" strokeLinejoin="round" /><path d="M6.59 42.38c-1.05-5.26-1.57-7.89-.08-9.67l.31-.34c1.66-1.66 4.59-1.66 10.45-1.66h32.46c5.86 0 8.79 0 10.45 1.66l.31.34c1.49 1.78.97 4.41-.08 9.67-1.51 7.56-2.26 11.34-5.1 13.66l-.6.46c-3.01 2.13-7.23 2.13-15.66 2.13h-11.1c-8.43 0-12.64 0-15.66-2.13l-.6-.46c-2.84-2.32-3.6-6.1-5.1-13.66Z" fill="#3CC7FF" stroke="#3CC7FF" strokeWidth="4.19" /></svg>
                  </span>
                  <span className="ui-mgc__drop-text"><span className="ui-mgc__drop-title">Drop a file</span><span className="ui-mgc__drop-hint">or <span className="ui-mgc__drop-browse">browse</span></span></span>
                  <input type="file" multiple hidden onChange={(e) => { onAddFiles?.(e.target.files); close(); }} />
                </label>
                <div className="ui-mgc__add-tools">
                  <p className="ui-mgc__add-head">Connect a tool</p>
                  <ul className="ui-mgc__add-list">
                    {(catalog ?? tools).map((tool) => (
                      <li key={tool.id}>
                        <button type="button" className="ui-mgc__add-tool" data-off={tool.disabled || undefined} onClick={() => addTool(tool)}>
                          <span className="ui-mgc__logo">{tool.logo ?? <span className="ui-mgc__letter">{tool.name.slice(0, 1)}</span>}</span>
                          <span className="ui-mgc__tool-who"><span className="ui-mgc__tool-name" dir="auto">{tool.name}</span><span className="ui-mgc__tool-what" dir="auto">{[tool.access, tool.scope].filter(Boolean).join(" · ")}</span></span>
                          <span className="ui-mgc__add-plus" aria-hidden="true"><PlusIcon /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <span className="ui-mgc__sr" aria-live="polite">{liveText}</span>
    </section>
  );
}

