"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import "./index.css";
import {
  BrowserIcon,
  ClaudeMark,
  GeminiMark,
  GithubIcon,
  LinearIcon,
  NotionIcon,
  OpenAIMark,
  ShellIcon,
  SlackIcon,
} from "./icons";

export type FinderStatus = "running" | "waiting" | "failed" | "done" | "idle";

export type FinderFile = {
  id: string;
  name: string;
  type?: string;
  logo?: ReactNode;
  tool?: string;
  detail?: string;
  size?: string;
  duration?: string;
  updated?: string;
  failed?: boolean;
  request?: string;
  response?: string;
};

export type FinderAgent = {
  id: string;
  name: string;
  status?: FinderStatus;
  model?: string;
  logo?: ReactNode;
  task?: string;
  tokens?: number;
  cost?: number;
  updated?: string;
  progress?: number;
  children?: FinderAgent[];
  files?: FinderFile[];
};

export type FinderAction =
  | "open"
  | "info"
  | "quick-look"
  | "pause"
  | "start"
  | "restart"
  | "duplicate"
  | "copy-id"
  | "retry"
  | "copy-request"
  | "copy-response"
  | "remove";

export type FinderArrangement = Record<string, { x: number; y: number }>;

export type AgentFinderProps = {
  agents: FinderAgent[];
  title?: string;
  subtitle?: string;
  defaultView?: "icons" | "list";
  onOpen?: (agent: FinderAgent) => void;
  onOpenFile?: (file: FinderFile, agent: FinderAgent) => void;
  onSelect?: (agent: FinderAgent | null, file?: FinderFile) => void;
  onAction?: (action: FinderAction, agent: FinderAgent, file?: FinderFile) => void;
  onArrange?: (positions: FinderArrangement, folder: FinderAgent | null) => void;
  className?: string;
};

const nf = new Intl.NumberFormat("en-US");

const statusLabel: Record<FinderStatus, string> = {
  running: "Running",
  waiting: "Waiting",
  failed: "Failed",
  done: "Done",
  idle: "Idle",
};

const shortNumber = (value: number) => {
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  return nf.format(value);
};

const cost = (value?: number, digits = 2) => (value == null ? "—" : `$${value.toFixed(digits)}`);

const plural = (count: number, word: string) => `${nf.format(count)} ${word}${count === 1 ? "" : "s"}`;

const extension = (name: string) => (name.includes(".") ? name.split(".").pop()!.toUpperCase() : "FILE");

const fileType = (file: FinderFile) => {
  if (file.type) return file.type;
  const ext = extension(file.name).toLowerCase();
  if (ext === "pdf") return "PDF document";
  if (ext === "json") return "JSON file";
  if (ext === "md") return "Markdown document";
  if (ext === "log") return "Log file";
  if (ext === "diff") return "Diff file";
  return "Document";
};

const summary = (folder: Pick<Folder, "children" | "files">) => {
  const parts: string[] = [];
  const subs = folder.children?.length ?? 0;
  const docs = folder.files?.length ?? 0;
  const failed = (folder.files ?? []).filter((file) => file.failed).length;
  if (subs) parts.push(plural(subs, "subagent"));
  if (docs) parts.push(plural(docs, "document"));
  if (failed) parts.push(plural(failed, "failed tool call"));
  return parts.join(", ");
};

const flatten = (agent: FinderAgent): FinderAgent[] => [agent, ...(agent.children ?? []).flatMap(flatten)];
const allAgents = (agents: FinderAgent[]) => agents.flatMap(flatten);
const allFiles = (agents: FinderAgent[]) => allAgents(agents).flatMap((agent) => agent.files ?? []);
const sumTokens = (agents: FinderAgent[]) => allAgents(agents).reduce((sum, agent) => sum + (agent.tokens ?? 0), 0);
const sumCost = (agents: FinderAgent[]) => allAgents(agents).reduce((sum, agent) => sum + (agent.cost ?? 0), 0);
const runningCount = (agents: FinderAgent[]) => allAgents(agents).filter((agent) => agent.status === "running").length;

const modelLogo = (model?: string) => {
  if (!model) return null;
  if (/claude|opus|sonnet|anthropic/i.test(model)) return <ClaudeMark />;
  if (/gpt|codex|openai/i.test(model)) return <OpenAIMark />;
  if (/gemini/i.test(model)) return <GeminiMark />;
  return null;
};

const toolLogo = (tool?: string) => {
  if (!tool) return null;
  if (tool.startsWith("notion")) return <NotionIcon />;
  if (tool.startsWith("linear")) return <LinearIcon />;
  if (tool.startsWith("github")) return <GithubIcon />;
  if (tool.startsWith("slack")) return <SlackIcon />;
  if (tool.startsWith("shell")) return <ShellIcon />;
  if (tool.startsWith("browser")) return <BrowserIcon />;
  return null;
};

type Folder = {
  id: string;
  name: string;
  subtitle?: string;
  task?: string;
  status?: FinderStatus;
  model?: string;
  tokens?: number;
  cost?: number;
  updated?: string;
  progress?: number;
  logo?: ReactNode;
  agent?: FinderAgent;
  children?: FinderAgent[];
  files?: FinderFile[];
};

type Item = { key: string; kind: "agent" | "file"; agent: FinderAgent; file?: FinderFile };

type MenuEntry =
  | { separator: true }
  | { action: FinderAction; label: string; shortcut?: string; icon: string; danger?: boolean };

const itemName = (item: Item) => (item.kind === "agent" ? item.agent.name : item.file!.name);

const itemLabel = (item: Item) => {
  if (item.kind === "file") {
    const file = item.file!;
    return [file.name, fileType(file), file.tool, file.failed ? "failed" : null].filter(Boolean).join(", ");
  }
  const agent = item.agent;
  return [agent.name, agent.status ? statusLabel[agent.status] : null, summary(agent)].filter(Boolean).join(", ");
};

const stampDots = (seed: string, busy: boolean) => {
  const points: Array<[number, number]> = [
    [24.5, 33], [30, 33], [35.5, 33],
    [24.5, 38.5], [30, 38.5], [35.5, 38.5],
    [24.5, 27.5], [30, 27.5], [35.5, 27.5],
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const count = 5 + (hash % 4);
  return (
    <g className="ui-afdc__stamp" data-busy={busy ? "" : undefined}>
      {Array.from({ length: count }, (_, index) => {
        const point = points[(hash + index * 3) % points.length];
        return (
          <g key={index} style={{ animationDelay: `${(((hash + index) % 4) + 1) * 120}ms` }}>
            <rect x={point[0]} y={point[1] + 0.6} width="4" height="4" rx="1" fill="var(--ui-afdc-stamp-light)" />
            <rect x={point[0]} y={point[1]} width="4" height="4" rx="1" fill="var(--ui-afdc-stamp)" />
          </g>
        );
      })}
    </g>
  );
};

function FolderArt({ uid, size, seed, busy, small }: { uid: string; size: number; seed: string; busy?: boolean; small?: boolean }) {
  const gradient = `${uid}-f`;
  return (
    <span className="ui-afdc__folder" data-small={small ? "" : undefined} aria-hidden="true" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="18" x2="0" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--ui-afdc-folder-top)" />
            <stop offset="1" stopColor="var(--ui-afdc-folder-bottom)" />
          </linearGradient>
        </defs>
        <path d="M6 13.5C6 11.6 7.6 10 9.5 10h14.2c1 0 1.9.4 2.6 1.1l2.6 2.7c.7.7 1.6 1.1 2.6 1.1H54.5c1.9 0 3.5 1.6 3.5 3.5V50c0 1.9-1.6 3.5-3.5 3.5h-45C7.6 53.5 6 51.9 6 50V13.5Z" fill="var(--ui-afdc-folder-back)" />
        <path d="M5 21.8c0-1.9 1.6-3.5 3.5-3.5h47c1.9 0 3.5 1.6 3.5 3.5v28.7c0 1.9-1.6 3.5-3.5 3.5h-47C6.6 54 5 52.4 5 50.5V21.8Z" fill={`url(#${gradient})`} />
        <path d="M8.5 18.8h47" stroke="var(--ui-afdc-folder-edge)" strokeWidth="1" opacity="0.7" />
        {stampDots(seed, Boolean(busy))}
      </svg>
    </span>
  );
}

function DocArt({ uid, size, file, logo, small }: { uid: string; size: number; file: FinderFile; logo?: ReactNode; small?: boolean }) {
  const page = `${uid}-p`;
  const corner = `${uid}-c`;
  const shadow = `${uid}-s`;
  const fold = `${uid}-f`;
  return (
    <span
      className="ui-afdc__doc"
      data-small={small ? "" : undefined}
      aria-hidden="true"
      style={{ width: size, height: size, "--ui-afdc-s": size } as CSSProperties}
    >
      <svg viewBox="0 0 64 64" width={size} height={size}>
        <defs>
          <linearGradient id={page} x1="0" y1="4.6" x2="0" y2="59.4" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="var(--ui-afdc-page-top)" />
            <stop offset="0.35" stopColor="var(--ui-afdc-page)" />
          </linearGradient>
          <linearGradient id={corner} x1="40" y1="9" x2="47" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.6" stopColor="#f6f6f6" />
            <stop offset="1" stopColor="#e4e4e4" />
          </linearGradient>
          <filter id={shadow} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0.5" stdDeviation="0.55" floodColor="#000000" floodOpacity="0.28" />
          </filter>
          <filter id={fold} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="-0.5" dy="0.7" stdDeviation="0.9" floodColor="#000000" floodOpacity="0.2" />
          </filter>
        </defs>
        <path d="M13.4 4.6H37.1c.5 0 1 .2 1.3.5L51.9 18.6c.4.4.6.9.6 1.4V57.5a1.9 1.9 0 0 1-1.9 1.9H13.4a1.9 1.9 0 0 1-1.9-1.9V6.5a1.9 1.9 0 0 1 1.9-1.9Z" fill={`url(#${page})`} filter={`url(#${shadow})`} />
        <path d="M37.9 4.9 52.2 19.2H43.3c-2.7 0-4.8-2.1-4.8-4.8Z" fill={`url(#${corner})`} filter={`url(#${fold})`} />
      </svg>
      <span className="ui-afdc__doc-logo">{logo ?? toolLogo(file.tool)}</span>
      {!small && <b className="ui-afdc__doc-type">{file.type ?? extension(file.name)}</b>}
    </span>
  );
}

const Tag = ({ status }: { status?: FinderStatus }) => <i className="ui-afdc__tag" data-status={status} aria-hidden="true" />;

const Progress = ({ value, label = "Progress" }: { value: number; label?: string }) => (
  <span
    className="ui-afdc__progress"
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(value * 100)}
  >
    <i style={{ width: `${value * 100}%` }} />
  </span>
);

function Caret({ open }: { open?: boolean }) {
  return (
    <svg className="ui-afdc__tri" data-open={open ? "" : undefined} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M3.5 2l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const menuIcon = (name: string) => {
  const common = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const paths: Record<string, ReactNode> = {
    open: <><path d="M3.5 18V6.5a2 2 0 0 1 2-2h3.4l2 2h6.6a2 2 0 0 1 2 2V10" /><path d="M3.5 18l2.4-6.2a2 2 0 0 1 1.9-1.3h12.4a1.2 1.2 0 0 1 1.1 1.6l-2.1 5.6a2 2 0 0 1-1.9 1.3H5.4A1.9 1.9 0 0 1 3.5 18Z" /></>,
    info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></>,
    look: <><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M3 9h18" /></>,
    restart: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>,
    duplicate: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></>,
    copy: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
    trash: <><path d="M4.5 6.5h15M9.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v1.5" /><path d="M6.5 6.5l.8 12.1a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9l.8-12.1" /></>,
    pause: <><path d="M9 5v14M15 5v14" /></>,
  };
  return <svg {...common}>{paths[name] ?? paths.open}</svg>;
};

export default function AgentFinder({
  agents,
  title = "Finder",
  subtitle,
  defaultView = "icons",
  onOpen,
  onOpenFile,
  onSelect,
  onAction,
  onArrange,
  className,
}: AgentFinderProps) {
  const rawId = useId();
  const uid = useMemo(() => rawId.replace(/[^a-zA-Z0-9]/g, ""), [rawId]);
  const contentRef = useRef<HTMLDivElement>(null);
  const lookBodyRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  const root: Folder = useMemo(
    () => ({ id: "", name: title, subtitle, children: agents }),
    [agents, subtitle, title],
  );

  const [path, setPath] = useState<string[]>([]);
  const [past, setPast] = useState<string[][]>([]);
  const [future, setFuture] = useState<string[][]>([]);
  const [view, setView] = useState<"icons" | "list">(defaultView);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [positions, setPositions] = useState<Record<string, FinderArrangement>>({});
  const [columns, setColumns] = useState(5);
  const [look, setLook] = useState<Item | null>(null);
  const [info, setInfo] = useState<Item | null>(null);
  const [menu, setMenu] = useState<{ item: Item; x: number; y: number } | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ key: string; id: number; x: number; y: number; px: number; py: number; moved: boolean } | null>(null);

  const folder = useMemo(() => {
    let current: Folder = root;
    for (const id of path) {
      const next = current.children?.find((agent) => agent.id === id);
      if (!next) break;
      current = { ...next, agent: next };
    }
    return current;
  }, [path, root]);

  const folderKey = path.join("/") || "@root";

  const items = useMemo<Item[]>(() => [
    ...(folder.children ?? []).map((agent) => ({ key: `a:${agent.id}`, kind: "agent" as const, agent })),
    ...(folder.files ?? []).map((file) => ({ key: `f:${file.id}`, kind: "file" as const, agent: folder.agent as FinderAgent, file })),
  ], [folder]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => itemLabel(item).toLowerCase().includes(needle));
  }, [items, query]);

  const selectedItem = items.find((item) => item.key === selected) ?? null;

  useLayoutEffect(() => {
    const element = contentRef.current;
    if (!element) return;
    const measure = () => setColumns(Math.max(1, Math.floor(element.clientWidth / 111)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, path]);

  useEffect(() => {
    if (dragKey || menu || look || info) return;
    const onDown = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest(".ui-afdc")) setSelected(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [dragKey, menu, look, info]);

  useEffect(() => {
    if (!menu) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  useEffect(() => {
    if (look || info) {
      const node = lookBodyRef.current;
      const frame = requestAnimationFrame(() => node?.focus());
      return () => cancelAnimationFrame(frame);
    }
    restoreFocus.current?.focus();
  }, [look, info]);

  const announce = useCallback((item: Item | null) => {
    setSelected(item?.key ?? null);
    onSelect?.(item?.kind === "agent" ? item.agent : null, item?.file);
  }, [onSelect]);

  const navigate = useCallback((next: string[], remember = true) => {
    if (remember) {
      setPast((stack) => [...stack, path]);
      setFuture([]);
    }
    setPath(next);
    setQuery("");
    setExpanded([]);
    const target = next.reduce<Folder>((current, id) => {
      const found = current.children?.find((agent) => agent.id === id);
      return found ? { ...found, agent: found } : current;
    }, root);
    const first = foundFirst(target);
    setSelected(first ? `a:${first.id}` : null);
  }, [path, root]);

  const foundFirst = (current: Folder) => current.children?.[0];

  const goBack = () => {
    if (!past.length) return;
    const previous = past[past.length - 1];
    setPast((stack) => stack.slice(0, -1));
    setFuture((stack) => [path, ...stack]);
    setPath(previous);
    setQuery("");
    setSelected((findFolder(previous)?.children?.[0] ? `a:${findFolder(previous)!.children![0].id}` : null));
  };

  const goForward = () => {
    if (!future.length) return;
    const next = future[0];
    setFuture((stack) => stack.slice(1));
    setPast((stack) => [...stack, path]);
    setPath(next);
    setQuery("");
    setSelected((findFolder(next)?.children?.[0] ? `a:${findFolder(next)!.children![0].id}` : null));
  };

  const findFolder = useCallback((ids: string[]) => {
    let current: Folder = root;
    for (const id of ids) {
      const found = current.children?.find((agent) => agent.id === id);
      if (!found) break;
      current = { ...found, agent: found };
    }
    return current;
  }, [root]);

  const openItem = useCallback((item: Item) => {
    if (item.kind === "agent") {
      navigate([...path, item.agent.id]);
      onOpen?.(item.agent);
    } else {
      setLook(item);
      onOpenFile?.(item.file!, item.agent);
    }
  }, [navigate, onOpen, onOpenFile, path]);

  const runAction = useCallback((action: FinderAction, item: Item) => {
    setMenu(null);
    onAction?.(action, item.agent, item.file);
    if (action === "open") openItem(item);
    if (action === "quick-look") setLook(item);
    if (action === "info") setInfo(item);
    if (action === "copy-id") void navigator.clipboard?.writeText(item.agent.id);
    if (action === "copy-request") void navigator.clipboard?.writeText(item.file?.request ?? "");
    if (action === "copy-response") void navigator.clipboard?.writeText(item.file?.response ?? "");
    if (action === "remove") announce(null);
  }, [announce, onAction, openItem]);

  const positionFor = (item: Item, index: number) => {
    const saved = positions[folderKey]?.[item.key];
    if (saved) return saved;
    return { x: 19 + (index % columns) * 111, y: 18 + Math.floor(index / columns) * 124 };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>, item: Item) => {
    if (event.button !== 0 || view !== "icons") return;
    const current = positionFor(item, visible.indexOf(item));
    drag.current = { key: item.key, id: event.pointerId, x: event.clientX, y: event.clientY, px: current.x, py: current.y, moved: false };
    const element = event.currentTarget;
    try { element.setPointerCapture(event.pointerId); } catch { /* synthetic pointers */ }
    const move = (moveEvent: PointerEvent) => {
      const state = drag.current;
      if (!state || state.key !== item.key) return;
      const dx = moveEvent.clientX - state.x;
      const dy = moveEvent.clientY - state.y;
      if (!state.moved && Math.hypot(dx, dy) < 4) return;
      state.moved = true;
      state.px = current.x + dx;
      state.py = current.y + dy;
      setDragKey(item.key);
      setDragPoint({ x: state.px, y: state.py });
      const displaced = visible.find((other) => {
        if (other.key === item.key) return false;
        const at = positionFor(other, visible.indexOf(other));
        return Math.abs(at.x - state.px) < 70 && Math.abs(at.y - state.py) < 70;
      });
      if (displaced) {
        setPositions((all) => ({
          ...all,
          [folderKey]: { ...(all[folderKey] ?? {}), [displaced.key]: current },
        }));
      }
    };
    const up = (upEvent: PointerEvent) => {
      const state = drag.current;
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      if (!state || state.key !== item.key) return;
      if (state.moved) {
        const box = contentRef.current;
        const x = Math.max(0, Math.min(state.px, (box?.clientWidth ?? 600) - 104));
        const y = Math.max(0, Math.min(state.py, (box?.scrollHeight ?? 300) - 110));
        setPositions((all) => {
          const next = { ...(all[folderKey] ?? {}), [item.key]: { x, y } };
          onArrange?.(next, folder.agent ?? null);
          return { ...all, [folderKey]: next };
        });
      }
      drag.current = null;
      setDragKey(null);
      setDragPoint(null);
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (look || info || menu) return;
    const index = visible.findIndex((item) => item.key === selected);
    const item = visible[index];
    const meta = event.metaKey || event.ctrlKey;

    if (event.key === "Escape") {
      setQuery("");
      return;
    }
    if (meta && event.key === "[") { event.preventDefault(); goBack(); return; }
    if (meta && event.key === "]") { event.preventDefault(); goForward(); return; }
    if (meta && event.key === "ArrowUp") { event.preventDefault(); navigate(path.slice(0, -1), false); return; }
    if (event.key === "Backspace" && !query) { event.preventDefault(); navigate(path.slice(0, -1), false); return; }
    if ((event.shiftKey && event.key === "F10") || event.key === "ContextMenu") {
      if (item) {
        event.preventDefault();
        const box = item.key ? contentRef.current?.querySelector(`[data-item="${CSS.escape(item.key)}"]`)?.getBoundingClientRect() : undefined;
        setMenu({ item, x: box?.left ?? 400, y: (box?.bottom ?? 300) - 2 });
      }
      return;
    }
    if (!item) return;

    if (event.key === "Enter") { event.preventDefault(); openItem(item); return; }
    if (event.key === " ") { event.preventDefault(); setLook(item); return; }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const next = event.key === "Home" ? visible[0] : visible[visible.length - 1];
      announce(next);
      return;
    }
    if (event.altKey && event.key.startsWith("Arrow") && view === "icons") {
      event.preventDefault();
      const at = positionFor(item, index);
      const step = event.key === "ArrowLeft" ? [-111, 0] : event.key === "ArrowRight" ? [111, 0] : event.key === "ArrowUp" ? [0, -124] : [0, 124];
      const next = { x: Math.max(0, at.x + step[0]), y: Math.max(0, at.y + step[1]) };
      setPositions((all) => {
        const folderPositions = { ...(all[folderKey] ?? {}), [item.key]: next };
        onArrange?.(folderPositions, folder.agent ?? null);
        return { ...all, [folderKey]: folderPositions };
      });
      return;
    }
    if (view === "list") {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        announce(visible[Math.min(visible.length - 1, Math.max(0, index + (event.key === "ArrowDown" ? 1 : -1)))]);
      }
      if (event.key === "ArrowRight" && item.kind === "agent") {
        event.preventDefault();
        setExpanded((all) => all.includes(item.key) ? all : [...all, item.key]);
      }
      if (event.key === "ArrowLeft" && item.kind === "agent") {
        event.preventDefault();
        setExpanded((all) => all.filter((key) => key !== item.key));
      }
      return;
    }
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const at = positionFor(item, index);
      const candidates = visible
        .map((other, otherIndex) => ({ other, at: positionFor(other, otherIndex) }))
        .filter(({ other }) => other.key !== item.key);
      const desired: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      };
      const [dx, dy] = desired[event.key];
      const matches = candidates.filter(({ at: point }) => {
        const x = point.x - at.x;
        const y = point.y - at.y;
        if (dx && x * dx <= 0) return false;
        if (dy && y * dy <= 0) return false;
        return dx ? Math.abs(y) < 70 : Math.abs(x) < 70;
      });
      matches.sort((a, b) => Math.hypot(a.at.x - at.x, a.at.y - at.y) - Math.hypot(b.at.x - at.x, b.at.y - at.y));
      if (matches[0]) announce(matches[0].other);
    }
  };

  const menuItems = useMemo<MenuEntry[]>(() => {
    if (!menu) return [];
    if (menu.item.kind === "file") {
      return [
        { action: "quick-look" as FinderAction, label: "Quick Look", shortcut: "Space", icon: "look" },
        { action: "info" as FinderAction, label: "Get Info", shortcut: "⌘I", icon: "info" },
        { separator: true },
        { action: "copy-request" as FinderAction, label: "Copy request", icon: "copy" },
        { action: "copy-response" as FinderAction, label: "Copy response", icon: "copy" },
        { separator: true },
        { action: "remove" as FinderAction, label: "Delete", icon: "trash", danger: true },
      ];
    }
    return [
      { action: "open" as FinderAction, label: "Open", shortcut: "⌘O", icon: "open" },
      { action: "info" as FinderAction, label: "Get Info", shortcut: "⌘I", icon: "info" },
      { separator: true },
      { action: "restart" as FinderAction, label: "Run again", icon: "restart" },
      { action: "duplicate" as FinderAction, label: "Duplicate", shortcut: "⌘D", icon: "duplicate" },
      { action: "copy-id" as FinderAction, label: "Copy agent ID", icon: "copy" },
      { separator: true },
      { action: "remove" as FinderAction, label: "Stop and remove", icon: "trash", danger: true },
    ];
  }, [menu]);

  const rows = Math.max(1, Math.ceil(visible.length / columns));

  const infoRows = (item: Item | null) => {
    if (!item) return [];
    if (item.kind === "file") {
      const file = item.file!;
      return [
        { label: "Tool", value: <span className="ui-afdc__cell"><span className="ui-afdc__logo">{toolLogo(file.tool)}</span><span className="ui-afdc__ellipsis">{file.tool}</span></span> },
        { label: "Result", value: <>{file.failed ? <Tag status="failed" /> : <Tag status="done" />}{file.failed ? "Failed" : "Succeeded"}</> },
        ...(file.duration ? [{ label: "Duration", value: file.duration }] : []),
        ...(file.size ? [{ label: "Size", value: file.size }] : []),
        { label: "Called by", value: item.agent.name },
        ...(file.updated ? [{ label: "Called", value: file.updated }] : []),
      ];
    }
    const agent = item.agent;
    return [
      { label: "Status", value: <><Tag status={agent.status} />{agent.status ? statusLabel[agent.status] : "Idle"}</> },
      ...(agent.model ? [{ label: "Model", value: <span className="ui-afdc__cell"><span className="ui-afdc__logo">{agent.logo ?? modelLogo(agent.model)}</span><span className="ui-afdc__ellipsis">{agent.model}</span></span> }] : []),
      ...(agent.tokens != null ? [{ label: "Tokens", value: shortNumber(agent.tokens) }] : []),
      ...(agent.cost != null ? [{ label: "Cost", value: cost(agent.cost, 3) }] : []),
      ...(agent.updated ? [{ label: "Last active", value: agent.updated }] : []),
    ];
  };

  return (
    <div className={["ui-afdc", className].filter(Boolean).join(" ")} role="region" aria-label={`${title} – Finder`}>
      <div className="ui-afdc__window">
        <div className="ui-afdc__main">
          <div className="ui-afdc__bar">
            <span className="ui-afdc__nav">
              <button type="button" className="ui-afdc__tool" aria-label="Back" disabled={!past.length} onClick={goBack}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <button type="button" className="ui-afdc__tool" aria-label="Forward" disabled={!future.length} onClick={goForward}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </span>
            <span className="ui-afdc__heading">
              <b className="ui-afdc__title" dir="auto">{folder.name}</b>
              <span className="ui-afdc__sub" dir="auto">{path.length ? summary(folder) : subtitle}</span>
            </span>
            <span className="ui-afdc__views" role="radiogroup" aria-label="View">
              {(["icons", "list"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={view === mode}
                  aria-label={mode === "icons" ? "Icons" : "List"}
                  className="ui-afdc__view"
                  tabIndex={view === mode ? 0 : -1}
                  onClick={() => setView(mode)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                      event.preventDefault();
                      setView(mode === "icons" ? "list" : "icons");
                    }
                  }}
                >
                  {mode === "icons" ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M9 6h11M9 12h11M9 18h11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      <circle cx="4.5" cy="6" r="1.2" fill="currentColor" />
                      <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
                      <circle cx="4.5" cy="18" r="1.2" fill="currentColor" />
                    </svg>
                  )}
                </button>
              ))}
            </span>
            <label className="ui-afdc__search">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" /><path d="M16 16l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <input placeholder="Search" aria-label={`Search in ${folder.name}`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          </div>

          <div className="ui-afdc__body">
            <div
              ref={contentRef}
              className="ui-afdc__content"
              data-view={view}
              data-dragging={dragKey ? "" : undefined}
              role={view === "icons" ? "listbox" : "treegrid"}
              aria-label={folder.name}
              tabIndex={0}
              onKeyDown={onKeyDown}
            >
              {view === "icons" ? (
                <>
                  <div className="ui-afdc__sizer" aria-hidden="true" style={{ height: rows * 124 + 30 }} />
                  {!visible.length && <p className="ui-afdc__empty">No matching items</p>}
                  {visible.map((item, index) => {
                    const at = dragKey === item.key && dragPoint ? dragPoint : positionFor(item, index);
                    const isAgent = item.kind === "agent";
                    return (
                      <div
                        key={item.key}
                        role="option"
                        aria-selected={selected === item.key}
                        aria-posinset={index + 1}
                        aria-setsize={visible.length}
                        aria-label={itemLabel(item)}
                        tabIndex={selected === item.key ? 0 : -1}
                        data-item={item.key}
                        data-on={selected === item.key ? "" : undefined}
                        data-drag={dragKey === item.key ? "" : undefined}
                        data-glide={dragKey ? "" : undefined}
                        className="ui-afdc__icon"
                        style={{ "--ui-afdc-i": index, width: 104, transform: `translate(${at.x}px, ${at.y}px)` } as CSSProperties}
                        onPointerDown={(event) => onPointerDown(event, item)}
                        onClick={() => announce(item)}
                        onDoubleClick={() => openItem(item)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          announce(item);
                          setMenu({ item, x: event.clientX, y: event.clientY });
                        }}
                      >
                        <span className="ui-afdc__icon-art">
                          {isAgent ? (
                            <>
                              <FolderArt uid={`${uid}-${index}`} size={64} seed={item.agent.id} busy={item.agent.status === "running"} />
                              {item.agent.status === "running" && (
                                <Progress value={item.agent.progress ?? 0.5} />
                              )}
                            </>
                          ) : (
                            <DocArt uid={`${uid}-d-${index}`} size={64} file={item.file!} logo={item.file?.logo} />
                          )}
                        </span>
                        <span className="ui-afdc__icon-name">
                          <span dir="auto">
                            {(isAgent ? item.agent.status !== "idle" && item.agent.status : item.file?.failed ? "failed" : undefined) && <Tag status={isAgent ? item.agent.status : "failed"} />}
                            {(isAgent ? item.agent.name : item.file!.name)}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </>
              ) : (
                <>
                  <div className="ui-afdc__head" role="row">
                    <span role="columnheader">Name</span>
                    <span role="columnheader">Status</span>
                    <span role="columnheader" data-col="model">Model</span>
                    <span role="columnheader" data-col="num">Tokens</span>
                  </div>
                  {!visible.length && <p className="ui-afdc__empty">No matching items</p>}
                  {visible.map((item, index) => {
                    const isAgent = item.kind === "agent";
                    const isOpen = expanded.includes(item.key);
                    const children: Item[] = isOpen && isAgent && item.agent.children?.length
                      ? item.agent.children.map((child) => ({ key: `a:${child.id}`, kind: "agent" as const, agent: child }))
                      : [];
                    return (
                      <Fragment key={item.key}>
                        <div
                          role="row"
                          aria-selected={selected === item.key}
                          aria-level={1}
                          aria-expanded={isAgent ? isOpen : undefined}
                          aria-label={itemLabel(item)}
                          tabIndex={selected === item.key ? 0 : -1}
                          data-item={item.key}
                          data-odd={index % 2 === 1 ? "" : undefined}
                          data-on={selected === item.key ? "" : undefined}
                          className="ui-afdc__row"
                          onClick={() => announce(item)}
                          onDoubleClick={() => openItem(item)}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            announce(item);
                            setMenu({ item, x: event.clientX, y: event.clientY });
                          }}
                        >
                          <span className="ui-afdc__cell ui-afdc__cell--name" role="gridcell" style={{ paddingLeft: 6 }}>
                            {isAgent ? (
                              <>
                                <span className="ui-afdc__disclose"><Caret open={isOpen} /></span>
                                <FolderArt uid={`${uid}-r-${index}`} size={16} seed={item.agent.id} small />
                              </>
                            ) : (
                              <span className="ui-afdc__logo">{item.file?.logo ?? toolLogo(item.file?.tool)}</span>
                            )}
                            <span className="ui-afdc__row-name" dir="auto">{isAgent ? item.agent.name : item.file!.name}</span>
                            {isAgent && item.agent.status && item.agent.status !== "idle" && <Tag status={item.agent.status} />}
                            {!isAgent && item.file?.failed && <Tag status="failed" />}
                          </span>
                          <span className="ui-afdc__cell" role="gridcell">
                            {isAgent ? (item.agent.status ? statusLabel[item.agent.status] : "") : fileType(item.file!)}
                          </span>
                          <span className="ui-afdc__cell" role="gridcell" data-col="model">
                            {isAgent ? (
                              item.agent.model ? (
                                <span className="ui-afdc__cell">
                                  <span className="ui-afdc__logo">{item.agent.logo ?? modelLogo(item.agent.model)}</span>
                                  <span className="ui-afdc__ellipsis" dir="auto">{item.agent.model}</span>
                                </span>
                              ) : null
                            ) : (
                              <span className="ui-afdc__ellipsis" dir="auto">{item.file!.tool}</span>
                            )}
                          </span>
                          <span className="ui-afdc__cell" role="gridcell" data-col="num" title={isAgent ? `${nf.format(item.agent.tokens ?? 0)} tokens` : undefined}>
                            <span className="ui-afdc__ellipsis">
                              {isAgent ? (item.agent.tokens ? shortNumber(item.agent.tokens) : "0") : (item.file!.size ?? "")}
                            </span>
                          </span>
                        </div>
                        {children.map((child, childIndex) => (
                          <div
                            key={child.key}
                            role="row"
                            aria-level={2}
                            aria-label={itemLabel(child)}
                            tabIndex={-1}
                            data-item={child.key}
                            data-odd={(index + childIndex) % 2 === 1 ? "" : undefined}
                            className="ui-afdc__row"
                            onClick={() => announce(child)}
                            onDoubleClick={() => navigate([...path, item.agent.id, child.agent.id])}
                            onContextMenu={(event) => {
                              event.preventDefault();
                              announce(child);
                              setMenu({ item: child, x: event.clientX, y: event.clientY });
                            }}
                          >
                            <span className="ui-afdc__cell ui-afdc__cell--name" role="gridcell" style={{ paddingLeft: 24 }}>
                              <FolderArt uid={`${uid}-c-${index}-${childIndex}`} size={16} seed={child.agent.id} small />
                              <span className="ui-afdc__row-name" dir="auto">{child.agent.name}</span>
                              {child.agent.status && child.agent.status !== "idle" && <Tag status={child.agent.status} />}
                            </span>
                            <span className="ui-afdc__cell" role="gridcell">{child.agent.status ? statusLabel[child.agent.status] : ""}</span>
                            <span className="ui-afdc__cell" role="gridcell" data-col="model">
                              {child.agent.model && <span className="ui-afdc__ellipsis" dir="auto">{child.agent.model}</span>}
                            </span>
                            <span className="ui-afdc__cell" role="gridcell" data-col="num"><span className="ui-afdc__ellipsis">{shortNumber(child.agent.tokens ?? 0)}</span></span>
                          </div>
                        ))}
                      </Fragment>
                    );
                  })}
                </>
              )}
            </div>

            <aside className="ui-afdc__preview" aria-label="Preview">
              {selectedItem ? (
                selectedItem.kind === "agent" ? (
                  <>
                    <span className="ui-afdc__preview-art">
                      <FolderArt uid={`${uid}-pv`} size={88} seed={selectedItem.agent.id} busy={selectedItem.agent.status === "running"} />
                      {selectedItem.agent.status === "running" && <Progress value={selectedItem.agent.progress ?? 0.5} />}
                    </span>
                    <p className="ui-afdc__preview-name" dir="auto">{selectedItem.agent.name}</p>
                    <p className="ui-afdc__preview-kind">Agent{summary(selectedItem.agent) ? ` · ${summary(selectedItem.agent)}` : ""}</p>
                    {selectedItem.agent.task && <p className="ui-afdc__preview-task" dir="auto">{selectedItem.agent.task}</p>}
                    <p className="ui-afdc__preview-head">Information</p>
                    <dl className="ui-afdc__info">
                      {infoRows(selectedItem).map((row) => (
                        <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                      ))}
                    </dl>
                  </>
                ) : (
                  <>
                    <span className="ui-afdc__preview-art">
                      <DocArt uid={`${uid}-pf`} size={88} file={selectedItem.file!} logo={selectedItem.file?.logo} />
                    </span>
                    <p className="ui-afdc__preview-name" dir="auto">{selectedItem.file!.name}</p>
                    <p className="ui-afdc__preview-kind">{fileType(selectedItem.file!)}{selectedItem.file!.size ? ` · ${selectedItem.file!.size}` : ""}</p>
                    {selectedItem.file!.detail && <p className="ui-afdc__preview-task" dir="auto">{selectedItem.file!.detail}</p>}
                    <p className="ui-afdc__preview-head">Tool call</p>
                    <dl className="ui-afdc__info">
                      {infoRows(selectedItem).map((row) => (
                        <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
                      ))}
                    </dl>
                  </>
                )
              ) : (
                <>
                  <span className="ui-afdc__preview-art"><FolderArt uid={`${uid}-root`} size={88} seed={title} busy={Boolean(path.length === 0 && runningCount(agents))} /></span>
                  <p className="ui-afdc__preview-name" dir="auto">{folder.name}</p>
                  <p className="ui-afdc__preview-kind">{nf.format(agents.length)} agents, {nf.format(agents.filter((agent) => agent.status === "running").length)} running</p>
                  <p className="ui-afdc__preview-task" dir="auto">{subtitle}</p>
                  <p className="ui-afdc__preview-head">This run</p>
                  <dl className="ui-afdc__info">
                    <div><dt>Agents</dt><dd>{nf.format(allAgents(agents).length)}</dd></div>
                    <div><dt>Tool calls</dt><dd>{nf.format(allFiles(agents).length)}</dd></div>
                    <div><dt>Failed calls</dt><dd data-bad=""><Tag status="failed" />{nf.format(allFiles(agents).filter((file) => file.failed).length)}</dd></div>
                    <div><dt>Tokens</dt><dd>{nf.format(sumTokens(agents))}</dd></div>
                    <div><dt>Cost</dt><dd>{cost(sumCost(agents))}</dd></div>
                  </dl>
                </>
              )}
            </aside>
          </div>

          <div className="ui-afdc__pathbar">
            <span className="ui-afdc__crumbs">
              {[root, ...path.map((id) => findFolder([...path.slice(0, path.indexOf(id) + 1)]))].map((crumb, index) => (
                <span className="ui-afdc__crumb-wrap" key={index}>
                  {index > 0 && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  )}
                  <button
                    type="button"
                    className="ui-afdc__crumb"
                    aria-current={index === path.length ? "location" : undefined}
                    onClick={() => {
                      const next = path.slice(0, index);
                      setPast((stack) => [...stack, path]);
                      setFuture([]);
                      setPath(next);
                      setQuery("");
                      setSelected(null);
                    }}
                  >
                    <FolderArt uid={`${uid}-crumb-${index}`} size={14} seed={crumb.id || title} small />
                    <span dir="auto">{crumb.name}</span>
                  </button>
                </span>
              ))}
            </span>
            <span className="ui-afdc__count" aria-live="polite">
              {plural(visible.length, "item")}{visible.some((item) => item.kind === "agent" && item.agent.status === "running") ? `, ${nf.format(visible.filter((item) => item.kind === "agent" && item.agent.status === "running").length)} running` : ""}
            </span>
          </div>
        </div>
      </div>

      {menu && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={menu.item.kind === "agent" ? menu.item.agent.name : menu.item.file!.name}
          className="ui-afdc__menu"
          data-up={menu.y > (contentRef.current?.getBoundingClientRect().bottom ?? 400) - 200 ? "true" : "false"}
          style={{
            left: Math.min(menu.x, (typeof window !== "undefined" ? window.innerWidth : 1280) - 210),
            top: Math.min(menu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 240),
          }}
          onKeyDown={(event) => {
            const buttons = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>(".ui-afdc__menu-item") ?? [])];
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
            }
            if (event.key === "Home" || event.key === "End") {
              event.preventDefault();
              buttons[event.key === "Home" ? 0 : buttons.length - 1]?.focus();
            }
            if (event.key === "Escape") { event.preventDefault(); setMenu(null); }
          }}
        >
          {menuItems.map((entry, index) => "separator" in entry ? (
            <hr className="ui-afdc__menu-sep" key={`sep-${index}`} />
          ) : (
            <button
              key={entry.action}
              type="button"
              role="menuitem"
              tabIndex={index === 0 ? 0 : -1}
              className="ui-afdc__menu-item"
              data-danger={entry.danger ? "" : undefined}
              autoFocus={index === 0}
              onClick={() => runAction(entry.action, menu.item)}
            >
              <span className="ui-afdc__menu-icon">{menuIcon(entry.icon)}</span>
              <span className="ui-afdc__menu-label">{entry.label}</span>
              {entry.shortcut && <kbd>{entry.shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}

      {(look || info) && (
        <div className="ui-afdc__look-wrap" data-sheet={info ? "" : undefined} onPointerDown={(event) => { if (event.target === event.currentTarget) { setLook(null); setInfo(null); } }}>
          <div
            className={["ui-afdc__look", info ? "ui-afdc__sheet" : null].filter(Boolean).join(" ")}
            role="dialog"
            aria-modal="true"
            aria-label={info ? `Information: ${itemName(info)}` : `Quick Look: ${look ? itemName(look) : ""}`}
          >
            <div className="ui-afdc__look-bar">
              {look?.kind === "file" && <DocArt uid={`${uid}-lb`} size={18} file={look.file!} logo={look.file?.logo} small />}
              {look?.kind === "agent" && <FolderArt uid={`${uid}-lba`} size={18} seed={look.agent.id} small />}
              {info?.kind === "file" && <DocArt uid={`${uid}-ib`} size={18} file={info.file!} logo={info.file?.logo} small />}
              {info?.kind === "agent" && <FolderArt uid={`${uid}-iba`} size={18} seed={info.agent.id} small />}
              <span className="ui-afdc__look-title">
                <b dir="auto">{look ? itemName(look) : info ? itemName(info) : ""}</b>
                <span>
                  {look?.kind === "file" ? `${fileType(look.file!)}${look.file!.size ? ` · ${look.file!.size}` : ""}` : null}
                  {look?.kind === "agent" ? summary(look.agent) || "Agent" : null}
                  {info ? "Information" : null}
                </span>
              </span>
              <button type="button" className="ui-afdc__look-close ui-afdc__tool" aria-label={info ? "Close information" : "Close Quick Look"} onClick={() => { setLook(null); setInfo(null); }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </div>
            {look ? (
              <>
                <div ref={lookBodyRef} className="ui-afdc__look-body" tabIndex={0} aria-label="Tool call">
                  {look.kind === "file" ? (
                    <>
                      <section><p className="ui-afdc__look-head">Request</p><pre dir="auto">{look.file!.request ?? ""}</pre></section>
                      <section data-bad={look.file!.failed ? "" : undefined}><p className="ui-afdc__look-head">Response</p><pre dir="auto">{look.file!.response ?? ""}</pre></section>
                    </>
                  ) : (
                    <section>
                      <p className="ui-afdc__look-head">Task</p>
                      <pre dir="auto">{look.agent.task ?? ""}</pre>
                    </section>
                  )}
                </div>
                <div className="ui-afdc__look-foot">
                  {look.kind === "file" ? (
                    <>
                      <span className="ui-afdc__logo">{toolLogo(look.file!.tool)}</span>
                      <span className="ui-afdc__ellipsis" dir="auto">{look.file!.tool}</span>
                      {look.file!.duration && <span className="ui-afdc__look-dim">{look.file!.duration}</span>}
                      <span className="ui-afdc__look-result" data-bad={look.file!.failed ? "" : undefined}>
                        <Tag status={look.file!.failed ? "failed" : "done"} />{look.file!.failed ? "Failed" : "Succeeded"}
                      </span>
                    </>
                  ) : (
                    <><Tag status={look.agent.status} />{look.agent.status ? statusLabel[look.agent.status] : "Idle"}</>
                  )}
                </div>
              </>
            ) : info ? (
              <div ref={lookBodyRef} className="ui-afdc__look-body ui-afdc__sheet-body" tabIndex={0} aria-label="Information">
                <dl className="ui-afdc__info">
                  {infoRows(info).map((row) => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
                </dl>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
