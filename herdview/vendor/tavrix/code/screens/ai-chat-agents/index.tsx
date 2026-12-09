/* upstream styling, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./index.css";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  AppShell,
  Icon,
  Loading,
  Plug01Icon,
  Skeleton,
  Spinner,
  type AppShellProps,
  type HugeIcon,
  type ShellChat,
} from "../app-shell";
import {
  ArrowRight01Icon,
  Clock01Icon,
  File01Icon,
  PencilEdit02Icon,
  PlusSignIcon,
  SidebarLeftIcon_r as CancelIcon,
  Tick02Icon,
  ViewIcon,
} from "../app-shell/icons";
import { sampleChats } from "../agent-chat/chat";
import { ChatComposer } from "../../components/chat-composer";
import {
  Alert02Icon,
  FitToScreenIcon,
  MinusSignIcon,
  PresentationBarChart01Icon,
  RepeatIcon,
  SentIcon,
} from "./icons";

/*
 * AI Chat / Agent Run – a chat on the left hands a request to a team of agents drawn on a canvas on the right: the
 * orchestrator on top, one card per sub-agent below, a light running down each line to an agent that works. When an
 * agent needs you (a missing connection, a failed call, an approval) a block drops in under its card and the same
 * buttons show in the chat; either one moves the run on. Click a card (or Enter on it) to lay its steps over the canvas.
 * The canvas pans by dragging and zooms with ctrl/⌘ + wheel or the toolbar. The sample run plays on mount.
 */

/* ── Data ─────────────────────────────────────────────────────────────────────────────────────────── */

export type AgentStatus =
  | "idle"
  | "queued"
  | "running"
  | "blocked"
  | "failed"
  | "done"
  | "stopped";

export type AgentRunAction = {
  id: string;
  /** In the chat and the steps panel */
  label: string;
  /** On the card */
  short?: string;
  icon?: HugeIcon;
  primary?: boolean;
};

/** What an agent waits for: tone "error" is a failure (red), otherwise it waits for you (amber) */
export type AgentRunBlock = {
  id: string;
  tone?: "error";
  title: string;
  text: string;
  actions: AgentRunAction[];
};

export type AgentRunStep = {
  id: string;
  text: string;
  state: "running" | "done" | "skipped";
};

export type AgentRunAgent = {
  id: string;
  name: string;
  role: string;
  model: string;
  /** The orchestrator has none */
  parent?: string;
  color?: string;
  status: AgentStatus;
  steps: AgentRunStep[];
  block?: AgentRunBlock;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  file?: string;
  suggestions?: string[];
  /** "<agent>:<block>" – the block this message asks about */
  block?: string;
  /** The label of the answer once the block is resolved */
  resolved?: string;
};

/** One beat of the scripted run, `at` ms after the beat before it was scheduled */
type RunEvent =
  | { at: number; say: string; file?: string; suggestions?: string[] }
  | { at: number; agent: string; status: AgentStatus }
  | { at: number; agent: string; step: string; text: string }
  | { at: number; agent: string; done: string }
  | { at: number; agent: string; block: AgentRunBlock; say: string };

const TEAM: Omit<AgentRunAgent, "status" | "steps">[] = [
  {
    id: "orch",
    name: "Orchestrator",
    role: "Plans and hands out",
    model: "Opus 5.5",
  },
  {
    id: "research",
    name: "Research",
    role: "Pulls the numbers",
    model: "Sonnet 5.5",
    parent: "orch",
    color: "#0190fe",
  },
  {
    id: "analyst",
    name: "Analyst",
    role: "Builds the charts",
    model: "Sonnet 5.5",
    parent: "orch",
    color: "#8b5cf6",
  },
  {
    id: "writer",
    name: "Writer",
    role: "Drafts the slides",
    model: "Sonnet 5.5",
    parent: "orch",
    color: "#10a37f",
  },
  {
    id: "publisher",
    name: "Publisher",
    role: "Checks and sends",
    model: "Haiku 5.5",
    parent: "orch",
    color: "#e8458b",
  },
];

export const SAMPLE_PROMPT =
  "Prepare the Q4 board report and send it to the board";

const HUBSPOT: AgentRunBlock = {
  id: "b-hubspot",
  title: "HubSpot isn't connected",
  text: "Needed for the forecast slide",
  actions: [
    {
      id: "connect",
      label: "Connect HubSpot",
      short: "Connect",
      icon: Plug01Icon,
      primary: true,
    },
    { id: "skip", label: "Skip the pipeline", short: "Skip" },
  ],
};

const RATE_LIMIT: AgentRunBlock = {
  id: "b-rate",
  tone: "error",
  title: "Stripe rate-limited the export",
  text: "429 – too many requests, try in 20s",
  actions: [
    {
      id: "retry",
      label: "Retry now",
      short: "Retry",
      icon: RepeatIcon,
      primary: true,
    },
    { id: "skip", label: "Skip the monthly chart", short: "Skip" },
  ],
};

const SEND: AgentRunBlock = {
  id: "b-send",
  title: "Send to 6 board members?",
  text: "Board deck Q4.pdf · 12 slides",
  actions: [
    {
      id: "send",
      label: "Approve & send",
      short: "Send",
      icon: SentIcon,
      primary: true,
    },
    { id: "review", label: "Review first", short: "Review", icon: ViewIcon },
  ],
};

/* The run up to the first block */
const START: RunEvent[] = [
  { at: 300, agent: "orch", status: "running" },
  { at: 300, agent: "orch", step: "o1", text: "Reading the request" },
  { at: 1100, agent: "orch", done: "o1" },
  {
    at: 1100,
    agent: "orch",
    step: "o2",
    text: "Planning – 4 agents, 1 hand-off",
  },
  { at: 1900, agent: "orch", done: "o2" },
  {
    at: 1900,
    say: "On it. Research pulls the numbers, Analyst builds the charts, Writer drafts the slides and Publisher checks and sends – I'll tell you when something needs you.",
  },
  { at: 1900, agent: "orch", step: "o3", text: "Watching the agents" },
  { at: 2100, agent: "research", status: "running" },
  {
    at: 2100,
    agent: "research",
    step: "r1",
    text: "Pulling Q4 revenue from Stripe",
  },
  { at: 2100, agent: "analyst", status: "queued" },
  { at: 2100, agent: "writer", status: "queued" },
  { at: 2100, agent: "publisher", status: "queued" },
  { at: 3300, agent: "research", done: "r1" },
  {
    at: 3300,
    agent: "research",
    step: "r2",
    text: "Pulling the pipeline from HubSpot",
  },
  {
    at: 4100,
    agent: "research",
    block: HUBSPOT,
    say: "Research is stuck: HubSpot isn't connected, and the forecast slide needs the Q4 pipeline.",
  },
];

/* After HubSpot: with the pipeline (connected) or without (skipped) */
const afterHubspot = (pipeline: boolean): RunEvent[] => [
  ...(pipeline
    ? [
        { at: 900, agent: "research", done: "r2" },
        {
          at: 900,
          agent: "research",
          step: "r3",
          text: "Matching 41 deals to accounts",
        },
        { at: 1900, agent: "research", done: "r3" },
      ]
    : []),
  { at: pipeline ? 1900 : 300, agent: "research", status: "done" },
  { at: pipeline ? 2100 : 500, agent: "analyst", status: "running" },
  {
    at: pipeline ? 2100 : 500,
    agent: "analyst",
    step: "a1",
    text: "Revenue by month, against plan",
  },
  {
    at: pipeline ? 3300 : 1700,
    agent: "analyst",
    block: RATE_LIMIT,
    say: "Analyst hit a limit: Stripe rate-limited the revenue export. Retry, or build the deck without the monthly chart?",
  },
];

/* After the rate limit: retried or skipped */
const afterRateLimit = (pipeline: boolean, retried: boolean): RunEvent[] => {
  const start = retried ? 1100 : 200;
  const headline = pipeline ? start + 1000 : start;
  const writer = headline + 900;
  return [
    ...(retried ? [{ at: start, agent: "analyst", done: "a1" }] : []),
    ...(pipeline
      ? [
          {
            at: start,
            agent: "analyst",
            step: "a2",
            text: "Pipeline forecast for Q1",
          },
          { at: start + 1000, agent: "analyst", done: "a2" },
        ]
      : []),
    {
      at: headline,
      agent: "analyst",
      step: "a3",
      text: "The 3 headline numbers",
    },
    { at: headline + 800, agent: "analyst", done: "a3" },
    { at: headline + 800, agent: "analyst", status: "done" },
    { at: writer, agent: "writer", status: "running" },
    { at: writer, agent: "writer", step: "w1", text: "Drafting 12 slides" },
    { at: writer + 1500, agent: "writer", done: "w1" },
    {
      at: writer + 1500,
      agent: "writer",
      step: "w2",
      text: "Speaker notes for each slide",
    },
    { at: writer + 2400, agent: "writer", done: "w2" },
    { at: writer + 2400, agent: "writer", status: "done" },
    { at: writer + 2500, agent: "publisher", status: "running" },
    {
      at: writer + 2500,
      agent: "publisher",
      step: "p1",
      text: "Checking every number against Stripe",
    },
    { at: writer + 3700, agent: "publisher", done: "p1" },
    {
      at: writer + 3700,
      agent: "publisher",
      step: "p2",
      text: "Emailing the deck to the board",
    },
    {
      at: writer + 4300,
      agent: "publisher",
      block: SEND,
      say: "The deck is ready – 12 slides, every number checked against Stripe. Publisher wants to email it to the 6 board members.",
    },
  ];
};

/* After the approval: sent or kept as a draft */
const finish = (sent: boolean): RunEvent[] => [
  { at: 700, agent: "publisher", done: "p2" },
  { at: 700, agent: "publisher", status: "done" },
  { at: 900, agent: "orch", done: "o3" },
  { at: 900, agent: "orch", status: "done" },
  {
    at: 1000,
    say: sent
      ? "Done – the deck went to all 6 board members. It's also in your drive."
      : "Here's the draft – nothing was sent. Tell me what to change, or approve it when you're happy.",
    file: "Board deck Q4.pdf",
    suggestions: sent
      ? ["Summarize what the board will ask", "Schedule a follow-up"]
      : ["Shorten it to 8 slides", "Send it now"],
  },
];

const STATUS_LABEL: Record<AgentStatus, string> = {
  idle: "Idle",
  queued: "Queued",
  running: "Working",
  blocked: "Needs you",
  failed: "Failed",
  done: "Done",
  stopped: "Stopped",
};

const TITLE = "Board report";

/* ── Mark ─────────────────────────────────────────────────────────────────────────────────────────── */

const MARK_DELAYS = [0, 120, 240, 120, 240, 360, 240, 360, 480];

/** A symmetric 3 × 3 pattern from the agent's id, at least 5 pixels on */
function markPattern(id: string): number[] {
  let hash = 0;
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < 64; i++) {
    const bits = (hash >> (i % 26)) & 63;
    const cells = [0, 1, 2].flatMap((row) => {
      const side = (bits >> (row * 2)) & 1;
      return [side, (bits >> (row * 2 + 1)) & 1, side];
    });
    if (cells.filter(Boolean).length >= 5) return cells;
    hash = (hash * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1];
}

/** An agent's pixel mark in its color; twinkles while it works */
function AgentMark({
  id,
  busy,
  full,
  color,
}: {
  id: string;
  busy?: boolean;
  full?: boolean;
  color?: string;
}) {
  return (
    <span
      className="ui-cag-agent-mark"
      data-busy={busy || undefined}
      data-full={full || undefined}
      style={color ? ({ "--cag-mark": color } as CSSProperties) : undefined}
      aria-hidden="true"
    >
      {(full ? [1, 1, 1, 1, 1, 1, 1, 1, 1] : markPattern(id)).map((on, i) => (
        <i
          key={i}
          data-on={on ? "" : undefined}
          style={{ animationDelay: `${MARK_DELAYS[i]}ms` }}
        />
      ))}
    </span>
  );
}

/* ── Canvas ───────────────────────────────────────────────────────────────────────────────────────── */

const LIGHT_LENGTH = 44;
const LIGHT_PARTS = 8;

/** A light running down a line to an agent that works: 8 dashes, longest first, fading on the way */
function Light({ d, seed }: { d: string; seed: number }) {
  const paths = useRef<(SVGPathElement | null)[]>([]);
  useEffect(() => {
    const els = paths.current.filter((el): el is SVGPathElement => !!el);
    if (
      !els.length ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const length = els[0].getTotalLength();
    const duration = Math.max(900, Math.min(1800, length * 4));
    const animations = els.map((el, i) => {
      const dash = (LIGHT_LENGTH * (LIGHT_PARTS - i)) / LIGHT_PARTS;
      el.style.strokeDasharray = `${dash} ${length + 88}`;
      const offset = (at: number) => -(at - dash / 2);
      return el.animate(
        [
          { strokeDashoffset: offset(-22), opacity: 1 },
          {
            strokeDashoffset: offset(length + LIGHT_LENGTH / 2),
            opacity: 0,
            offset: 0.72,
          },
          { strokeDashoffset: offset(length + LIGHT_LENGTH / 2), opacity: 0 },
        ],
        {
          duration: duration / 0.72,
          delay: (seed * 173) % 600,
          iterations: Infinity,
          easing: "cubic-bezier(0.45, 0, 0.3, 1)",
          fill: "both",
        },
      );
    });
    return () => animations.forEach((a) => a.cancel());
  }, [d, seed]);
  return (
    <g className="ui-cag-light">
      {Array.from({ length: LIGHT_PARTS }, (_, i) => (
        <path
          key={i}
          ref={(el) => {
            paths.current[i] = el;
          }}
          d={d}
        />
      ))}
    </g>
  );
}

const CARD_W = 248;
const CARD_H = 152;
const CARD_GAP = 28;

type Layout = {
  pos: Map<string, { x: number; y: number }>;
  lines: {
    id: string;
    d: string;
    start: [number, number];
    end: [number, number];
  }[];
  w: number;
  h: number;
};

/** The orchestrator on top, sub-agents in a row below (or hanging one below the other when narrow) */
function layoutTeam(agents: AgentRunAgent[], narrow = false): Layout {
  const subs = agents.filter((a) => a.parent);
  if (narrow) {
    const pos = new Map<string, { x: number; y: number }>();
    const root = agents.find((a) => !a.parent);
    if (root) pos.set(root.id, { x: 0, y: 0 });
    let y = 192;
    return {
      pos,
      lines: subs.map((agent) => {
        pos.set(agent.id, { x: 28, y });
        const mid = y + 24;
        const d = `M18 ${CARD_H}V${mid - 10}Q18 ${mid} 28 ${mid}H28`;
        y += 176 + (agent.block ? 118 : 0);
        return {
          id: agent.id,
          d,
          start: [18, CARD_H] as [number, number],
          end: [28, mid] as [number, number],
        };
      }),
      w: 276,
      h: y - 24,
    };
  }
  const width = Math.max(
    CARD_W,
    subs.length * CARD_W + (subs.length - 1) * CARD_GAP,
  );
  const pos = new Map<string, { x: number; y: number }>();
  const root = agents.find((a) => !a.parent);
  if (root) pos.set(root.id, { x: (width - CARD_W) / 2, y: 0 });
  subs.forEach((agent, i) => pos.set(agent.id, { x: i * 276, y: 240 }));
  const cx = width / 2;
  const top = CARD_H;
  return {
    pos,
    lines: subs.map((agent) => {
      const p = pos.get(agent.id)!;
      const x = p.x + CARD_W / 2;
      const r = Math.min(10, Math.abs(x - cx) / 2);
      const dir = Math.sign(x - cx);
      const d =
        Math.abs(x - cx) < 1
          ? `M${cx} ${top}V${p.y}`
          : `M${cx} ${top}V${196 - r}Q${cx} 196 ${cx + dir * r} 196H${x - dir * r}Q${x} 196 ${x} ${196 + r}V${p.y}`;
      return {
        id: agent.id,
        d,
        start: [cx, top] as [number, number],
        end: [x, p.y] as [number, number],
      };
    }),
    w: width,
    h: 392,
  };
}

/** The dot grid's cell at a zoom: 20px scaled, doubled until it is at least 16px */
function gridSize(k: number) {
  let size = 20 * k;
  while (size < 16) size *= 2;
  return size;
}

type View = { x: number; y: number; k: number };

/* ── Screen ───────────────────────────────────────────────────────────────────────────────────────── */

export type AiChatAgentsScreenProps = Partial<AppShellProps> & {
  /** The prompt the screen opens with – the sample run plays it; empty starts with the team idle */
  prompt?: string;
  /** Called when a prompt is sent */
  onPrompt?: (prompt: string) => void;
  /** Called when a block is answered, in the chat or on the card */
  onResolve?: (agent: string, block: string, action: string) => void;
  chats?: ShellChat[];
  /** Gray lines in the chat and gray cards on the canvas */
  loading?: boolean;
  /** No run yet – the team waits, idle, and the assistant offers a first prompt */
  empty?: boolean;
};

const EMPTY_MESSAGE: Message = {
  id: "e0",
  role: "assistant",
  text: "Your agents are ready. Tell me what you need – I'll split it up, and you'll see each of them work on the right.",
  suggestions: [SAMPLE_PROMPT, "Summarize this week's churn"],
};

const idleTeam = (): AgentRunAgent[] =>
  TEAM.map((agent) => ({ ...agent, status: "idle", steps: [] }));

export function AiChatAgentsScreen({
  workspace = "Northwind",
  prompt = SAMPLE_PROMPT,
  onPrompt,
  onResolve,
  chats,
  loading = false,
  empty = false,
  ...shellProps
}: AiChatAgentsScreenProps) {
  const [agents, setAgents] = useState(idleTeam);
  const [messages, setMessages] = useState<Message[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [glide, setGlide] = useState(false);
  const [pane, setPane] = useState<"chat" | "run">("chat");
  const [typing, setTyping] = useState<{ id: string; shown: number } | null>(
    null,
  );
  const [flash, setFlash] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const pan = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(
    null,
  );
  const runId = useRef(0);
  const pipeline = useRef(true);
  const nextId = useRef(1);
  const { pos, lines, w, h } = useMemo(
    () => layoutTeam(agents, narrow),
    [agents, narrow],
  );
  /* Timers read the latest view and layout */
  const viewRef = useRef(view);
  const posRef = useRef(pos);
  useLayoutEffect(() => {
    viewRef.current = view;
    posRef.current = pos;
  });

  /** Flash an agent's card once and glide the canvas so it is in sight */
  const reveal = (id: string) => {
    setFlash(id);
    window.setTimeout(
      () => setFlash((current) => (current === id ? null : current)),
      1400,
    );
    const stage = stageRef.current;
    const p = posRef.current.get(id);
    if (!stage || !p) return;
    const v = viewRef.current;
    const right =
      stage.clientWidth - (stage.querySelector(".ui-cag-detail") ? 372 : 0);
    const left = p.x * v.k + v.x;
    const top = p.y * v.k + v.y;
    const cardRight = left + CARD_W * v.k;
    const cardBottom = top + 282 * v.k;
    let dx = 0;
    let dy = 0;
    if (left < 24) dx = 24 - left;
    else if (cardRight > right - 24) dx = right - 24 - cardRight;
    if (top < 52) dy = 52 - top;
    else if (cardBottom > stage.clientHeight - 64)
      dy = stage.clientHeight - 64 - cardBottom;
    if (dx || dy) {
      setGlide(true);
      setView({ ...v, x: v.x + dx, y: v.y + dy });
      window.setTimeout(() => setGlide(false), 620);
    }
  };

  const byId = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent])),
    [agents],
  );
  const working = agents.some((agent) => agent.status === "running");
  const waiting = agents.find((agent) => agent.block);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const say = (text: string, extra: Partial<Message> = {}) => {
    const id = `a${nextId.current++}`;
    setMessages((list) => [
      ...list,
      { id, role: "assistant", text, ...extra },
    ]);
    setTyping({ id, shown: 0 });
  };

  const play = (events: RunEvent[]) => {
    const run = runId.current;
    for (const event of events)
      timers.current.push(
        window.setTimeout(() => {
          if (run !== runId.current) return;
          if (!("agent" in event))
            return say(event.say, {
              file: event.file,
              suggestions: event.suggestions,
            });
          const id = event.agent;
          setAgents((list) =>
            list.map((agent) => {
              if (agent.id !== id) return agent;
              if ("step" in event)
                return {
                  ...agent,
                  status:
                    agent.status === "queued" || agent.status === "idle"
                      ? "running"
                      : agent.status,
                  steps: [
                    ...agent.steps,
                    { id: event.step, text: event.text, state: "running" },
                  ],
                };
              if ("done" in event)
                return {
                  ...agent,
                  steps: agent.steps.map((step) =>
                    step.id === event.done ? { ...step, state: "done" } : step,
                  ),
                };
              if ("block" in event)
                return {
                  ...agent,
                  status: event.block.tone === "error" ? "failed" : "blocked",
                  block: event.block,
                };
              return { ...agent, status: event.status };
            }),
          );
          if ("block" in event) {
            say(event.say, { block: `${id}:${event.block.id}` });
            reveal(id);
          }
        }, event.at),
      );
  };

  const start = (text: string) => {
    clearTimers();
    runId.current += 1;
    setAgents(idleTeam());
    setOpen(null);
    setMessages([{ id: `u${nextId.current++}`, role: "user", text }]);
    onPrompt?.(text);
    play(START);
  };

  /** No run: the team idle; on an empty screen the assistant offers a first prompt */
  const idle = () => {
    clearTimers();
    setAgents(idleTeam());
    setMessages(empty ? [EMPTY_MESSAGE] : []);
  };

  /*
   * Play the prompt on mount and whenever the screen switches back from loading or empty (upstream's Data menu
   * switches without remounting); loading and empty show the idle team. Started from a microtask, so a re-run of
   * the effect (Strict Mode, Fast Refresh) restarts the run cleanly instead of playing it twice.
   */
  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      if (!loading && !empty && prompt) start(prompt);
      else idle();
    });
    return () => {
      live = false;
      clearTimers();
    };
    // The run restarts only when the screen switches between loading, empty and the sample
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, empty]);


  const resolve = (agentId: string, actionId: string) => {
    const agent = byId.get(agentId);
    if (!agent?.block) return;
    const block = agent.block;
    const label =
      block.actions.find((action) => action.id === actionId)?.label ??
      actionId;
    onResolve?.(agentId, block.id, actionId);
    setAgents((list) =>
      list.map((a) =>
        a.id === agentId
          ? {
              ...a,
              status: "running",
              block: undefined,
              steps:
                actionId === "skip"
                  ? a.steps.map((step) =>
                      step.state === "running"
                        ? { ...step, state: "skipped" }
                        : step,
                    )
                  : actionId === "review"
                    ? a.steps.map((step) =>
                        step.state === "running"
                          ? {
                              ...step,
                              text: "Saved as a draft – not sent",
                              state: "skipped",
                            }
                          : step,
                      )
                    : a.steps,
            }
          : a,
      ),
    );
    setMessages((list) =>
      list.map((m) =>
        m.block === `${agentId}:${block.id}` ? { ...m, resolved: label } : m,
      ),
    );
    if (block.id === "b-hubspot") {
      pipeline.current = actionId === "connect";
      play(afterHubspot(pipeline.current));
    } else if (block.id === "b-rate")
      play(afterRateLimit(pipeline.current, actionId === "retry"));
    else play(finish(actionId === "send"));
  };

  /* Keep the thread at the bottom; type the newest message out three words at a time */
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);
  useEffect(() => {
    if (!typing) return;
    const message = messages.find((m) => m.id === typing.id);
    if (!message || typing.shown >= message.text.split(" ").length) return;
    const timer = window.setTimeout(
      () => setTyping((t) => t && { ...t, shown: t.shown + 3 }),
      55,
    );
    return () => window.clearTimeout(timer);
  }, [typing, messages]);

  /** Fit the team into the canvas (gliding unless `animate` is false) */
  const fit = (animate = true) => {
    const stage = stageRef.current;
    if (!stage || !stage.clientWidth) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight - 70;
    const tall = h > w;
    const k = tall
      ? Math.min(1, (width - 32) / w)
      : Math.max(
          0.4,
          Math.min(1, (width - 96) / w, (height - 96 - 90) / h),
        );
    setGlide(animate);
    setView({
      x: (width - w * k) / 2,
      y: tall ? 58 : 24 + (height - (h + 90) * k) / 2,
      k,
    });
    if (animate) window.setTimeout(() => setGlide(false), 620);
  };
  const fitted = useRef(false);
  useLayoutEffect(() => {
    if (fitted.current || loading || !stageRef.current?.clientWidth) return;
    fitted.current = true;
    fit(false);
  });
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => {
      setNarrow(stage.clientWidth < 640);
      fit(false);
    });
    observer.observe(stage);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const px = e.clientX - box.left;
        const py = e.clientY - box.top;
        setView((v) => {
          const k = Math.max(0.35, Math.min(2, v.k * Math.exp(-e.deltaY * 0.01)));
          return {
            k,
            x: px - (px - v.x) * (k / v.k),
            y: py - (py - v.y) * (k / v.k),
          };
        });
      } else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      stage.removeEventListener("wheel", wheel);
    };
    // Upstream re-subscribes when the layout's size changes, so `fit` sees the new size
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, w, h]);
  useEffect(() => {
    if (pane === "run") requestAnimationFrame(() => fit(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pane]);

  /** Zoom around the canvas centre */
  const zoom = (factor: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const cx = stage.clientWidth / 2;
    const cy = stage.clientHeight / 2;
    setGlide(true);
    setView((v) => {
      const k = Math.max(0.35, Math.min(2, v.k * factor));
      return { k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) };
    });
    window.setTimeout(() => setGlide(false), 320);
  };

  /* Drag the empty canvas to pan; a press without moving closes the steps */
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (
      (e.target as HTMLElement).closest(
        "button, .ui-cag-card, .ui-cag-detail, .ui-cag-tb",
      )
    )
      return;
    pan.current = { x: e.clientX, y: e.clientY, v: view, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = pan.current;
    if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return;
    p.moved = true;
    setView({ ...p.v, x: p.v.x + e.clientX - p.x, y: p.v.y + e.clientY - p.y });
  };
  const onPointerUp = () => {
    const p = pan.current;
    pan.current = null;
    if (p && !p.moved) setOpen(null);
  };

  /* One Tab stop for the agents: ← → along the row, ↑ to the orchestrator, ↓ back down, Enter opens the steps */
  const ids = agents.map((agent) => agent.id);
  const tabStop = focused && byId.has(focused) ? focused : ids[0];
  const onCardKey = (e: KeyboardEvent<HTMLDivElement>, id: string) => {
    if (e.target !== e.currentTarget) return;
    const subs = agents.filter((a) => a.parent).map((a) => a.id);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((current) => (current === id ? null : id));
      return;
    }
    if (e.key === "Escape") {
      setOpen(null);
      return;
    }
    let next: string | undefined;
    if (e.key === "ArrowDown" && id === ids[0]) next = subs[0];
    else if (e.key === "ArrowUp" && id !== ids[0]) next = ids[0];
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft")
      next = subs[subs.indexOf(id) + (e.key === "ArrowRight" ? 1 : -1)];
    if (next) {
      e.preventDefault();
      setFocused(next);
      stageRef.current
        ?.querySelector<HTMLElement>(`[data-agent="${next}"]`)
        ?.focus();
    }
  };

  const detail = open ? byId.get(open) : undefined;
  /* The message being typed; once all its words are out it counts as typed (upstream clears it in an effect) */
  const typingMessage = typing && messages.find((m) => m.id === typing.id);
  const typed =
    !typingMessage ||
    (typing?.shown ?? 0) >= typingMessage.text.split(" ").length;
  const busy = !typed || working;
  const last = messages[messages.length - 1];

  const actions = (
    agent: AgentRunAgent,
    block: AgentRunBlock,
    where: "chat" | "card",
  ) => (
    <span
      className="ui-cag-actions"
      role="group"
      aria-label={`${agent.name}: ${block.title}`}
    >
      {block.actions.map((action) => (
        <button
          key={action.id}
          type="button"
          className="ui-cag-btn"
          data-primary={action.primary || undefined}
          onClick={() => resolve(agent.id, action.id)}
          data-where={where}
        >
          {action.icon && (
            <Icon icon={action.icon} size={where === "card" ? 13 : 14} />
          )}
          {where === "card" && action.short ? action.short : action.label}
        </button>
      ))}
    </span>
  );

  const stepIcon = (step: AgentRunStep, status: AgentStatus) =>
    step.state === "running" ? (
      status === "blocked" || status === "failed" ? (
        <Icon icon={Alert02Icon} size={11} />
      ) : (
        <Spinner className="ui-cag-spin" />
      )
    ) : step.state === "done" ? (
      <Icon icon={Tick02Icon} size={10} stroke={2.6} />
    ) : (
      <Icon icon={MinusSignIcon} size={10} />
    );

  return (
    <AppShell
      active={TITLE}
      chats={chats ?? [{ id: "c-board", title: TITLE, folder: "Q3 Campaign" }, ...sampleChats]}
      sideCards={false}
      defaultCollapsed
      workspace={workspace}
      {...shellProps}
    >
      <div className="ui-cag" data-pane={pane}>
        <h1 className="ui-cag-sr">{TITLE}</h1>
        <div className="ui-cag-switch" role="tablist" aria-label="View">
          {(["chat", "run"] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={pane === p}
              onClick={() => setPane(p)}
            >
              {p === "chat" ? "Chat" : "Agents"}
              {p === "run" && waiting && (
                <i className="ui-cag-switch__dot" aria-label="Needs you" />
              )}
            </button>
          ))}
        </div>
        <section className="ui-cag-chat" aria-label="Chat">
          <header className="ui-cag-chat__head">
            <span className="ui-cag-mark">
              <AgentMark id="orch" busy={busy} />
            </span>
            <b>Assistant</b>
            <span className="ui-cag-chat__actions">
              <button
                type="button"
                className="ui-cag-icon"
                aria-label="History"
                data-tip="History"
              >
                <Icon icon={Clock01Icon} size={15} />
              </button>
              <button
                type="button"
                className="ui-cag-icon"
                aria-label="New chat"
                data-tip="New chat"
                onClick={() => start(prompt || SAMPLE_PROMPT)}
              >
                <Icon icon={PencilEdit02Icon} size={15} />
              </button>
            </span>
          </header>
          <div
            ref={threadRef}
            className="ui-cag-thread"
            aria-live="polite"
            aria-busy={busy || loading || undefined}
          >
            {loading ? (
              <Loading label="Loading the chat" className="ui-cag-skel">
                <Skeleton width={220} height={30} radius={12} />
                {[290, 250, 270, 160].map((width, i) => (
                  <Skeleton key={i} width={width} height={9} />
                ))}
              </Loading>
            ) : (
              messages.map((message) => {
                if (message.role === "user")
                  return (
                    <div
                      key={message.id}
                      className="ui-cag-msg ui-cag-msg--user"
                      dir="auto"
                    >
                      {message.text}
                    </div>
                  );
                const isTyping = !typed && typing?.id === message.id;
                const text = isTyping
                  ? message.text.split(" ").slice(0, typing.shown).join(" ")
                  : message.text;
                const [agentId] = (message.block ?? "").split(":");
                const agent = message.block ? byId.get(agentId) : undefined;
                const block =
                  agent?.block &&
                  `${agent.id}:${agent.block.id}` === message.block
                    ? agent.block
                    : undefined;
                return (
                  <div key={message.id} className="ui-cag-msg">
                    <p dir="auto">
                      {text}
                      {isTyping && (
                        <span className="ui-cag-caret" aria-hidden="true" />
                      )}
                    </p>
                    {message.block && !isTyping && (
                      <div
                        className="ui-cag-block"
                        data-done={message.resolved ? "" : undefined}
                        data-tone={block?.tone}
                      >
                        <button
                          type="button"
                          className="ui-cag-block__who"
                          onClick={() => {
                            setOpen(agentId);
                            setPane("run");
                          }}
                        >
                          <AgentMark
                            id={agentId}
                            color={byId.get(agentId)?.color}
                          />
                          {byId.get(agentId)?.name}
                          <Icon icon={ArrowRight01Icon} size={12} />
                        </button>
                        {block ? (
                          <>
                            <b>{block.title}</b>
                            {agent && actions(agent, block, "chat")}
                          </>
                        ) : (
                          <span className="ui-cag-block__done">
                            <Icon icon={Tick02Icon} size={13} />
                            {message.resolved ?? "Answered"}
                          </span>
                        )}
                      </div>
                    )}
                    {message.file && !isTyping && (
                      <button type="button" className="ui-cag-file">
                        <span>
                          <Icon icon={File01Icon} size={16} />
                        </span>
                        <b>{message.file}</b>
                        <small>12 slides</small>
                      </button>
                    )}
                    {message.suggestions && !isTyping && message === last && (
                      <ul className="ui-cag-next">
                        {message.suggestions.map((suggestion) => (
                          <li key={suggestion}>
                            <button
                              type="button"
                              onClick={() => start(suggestion)}
                            >
                              <Icon icon={ArrowRight01Icon} size={14} />
                              {suggestion}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <div className="ui-cag-composer">
            <ChatComposer
              placeholder="Ask anything or use / for commands…"
              tray={false}
              onSend={(text) => {
                if (text.trim()) start(text.trim());
              }}
            />
          </div>
        </section>
        <section
          className={detail ? "ui-cag-work ui-cag-detail-open" : "ui-cag-work"}
          aria-label="Agents"
        >
          <header
            className="ui-cag-work__head"
            aria-label="This run"
            hidden={loading}
          >
            <span className="ui-cag-run">
              <Icon icon={PresentationBarChart01Icon} size={15} />
              <b dir="auto">
                {messages.find((m) => m.role === "user")?.text ?? "No run yet"}
              </b>
            </span>
            <span className="ui-cag-work__gap" />
            <span className="ui-cag-progress ui-cag-num">
              {agents.filter((a) => a.parent && a.status === "done").length}
              {"/"}
              {agents.filter((a) => a.parent).length}
              {" done"}
            </span>
            {waiting && (
              <span className="ui-cag-chip" data-status={waiting.status}>
                <Icon icon={Alert02Icon} size={12} />
                {waiting.status === "failed" ? "Failed" : "Needs you"}
              </span>
            )}
          </header>
          <div
            ref={stageRef}
            className="ui-cag-stage"
            data-glide={glide || undefined}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{
              backgroundPosition: `${view.x}px ${view.y}px`,
              backgroundSize: `${gridSize(view.k)}px ${gridSize(view.k)}px`,
            }}
          >
            <div
              className="ui-cag-world"
              style={{
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              }}
            >
              <svg className="ui-cag-lines" aria-hidden="true">
                {lines.map((line) => {
                  const status = byId.get(line.id)?.status;
                  return (
                    <g
                      key={line.id}
                      data-status={loading ? "idle" : status}
                      style={
                        { "--cag-lc": byId.get(line.id)?.color } as CSSProperties
                      }
                    >
                      <path className="ui-cag-line" d={line.d} />
                      {status === "running" && !loading && (
                        <Light d={line.d} seed={line.id.length} />
                      )}
                    </g>
                  );
                })}
              </svg>
              <div role="list" aria-label="Agents in this run">
                {agents.map((agent) => {
                  const p = pos.get(agent.id)!;
                  if (loading)
                    return (
                      <div
                        key={agent.id}
                        className="ui-cag-card"
                        data-skel=""
                        style={{ left: p.x, top: p.y }}
                      >
                        <span className="ui-cag-card__head">
                          <Skeleton width={24} height={24} radius={7} />
                          <Skeleton width={90} height={10} />
                        </span>
                        <Skeleton width={120} height={8} />
                        <span className="ui-cag-steps">
                          {[150, 120, 170].map((width, i) => (
                            <Skeleton key={i} width={width} height={8} />
                          ))}
                        </span>
                      </div>
                    );
                  const recent = agent.steps.slice(-3);
                  const doneCount = agent.steps.filter(
                    (s) => s.state === "done",
                  ).length;
                  return (
                    <div
                      key={agent.id}
                      role="listitem"
                      tabIndex={tabStop === agent.id ? 0 : -1}
                      className="ui-cag-card"
                      data-agent={agent.id}
                      data-status={agent.status}
                      data-flash={flash === agent.id || undefined}
                      data-open={open === agent.id || undefined}
                      style={{ left: p.x, top: p.y }}
                      aria-label={`${agent.name}, ${agent.role}, ${STATUS_LABEL[agent.status]}${agent.block ? `: ${agent.block.title}` : ""}`}
                      aria-keyshortcuts="Enter ArrowLeft ArrowRight ArrowUp ArrowDown Escape"
                      onClick={(e) => {
                        if (!(e.target as HTMLElement).closest("button"))
                          setOpen((current) =>
                            current === agent.id ? null : agent.id,
                          );
                      }}
                      onFocus={() => setFocused(agent.id)}
                      onKeyDown={(e) => onCardKey(e, agent.id)}
                    >
                      <span className="ui-cag-card__head">
                        <span className="ui-cag-mark">
                          <AgentMark
                            id={agent.id}
                            busy={agent.status === "running"}
                            color={agent.color}
                          />
                        </span>
                        <b>{agent.name}</b>
                        <span
                          className="ui-cag-chip"
                          data-status={agent.status}
                        >
                          {agent.status === "running" ? (
                            <Spinner className="ui-cag-spin" />
                          ) : agent.status === "done" ? (
                            <Icon icon={Tick02Icon} size={11} stroke={2.4} />
                          ) : agent.status === "blocked" ||
                            agent.status === "failed" ? (
                            <Icon icon={Alert02Icon} size={11} />
                          ) : null}
                          {STATUS_LABEL[agent.status]}
                        </span>
                      </span>
                      <span className="ui-cag-card__role">
                        {agent.role}
                        {" · "}
                        {agent.model}
                        {agent.steps.length > 0 && (
                          <span className="ui-cag-num">
                            {" · "}
                            {doneCount}
                            {"/"}
                            {agent.steps.length}
                          </span>
                        )}
                      </span>
                      <ol className="ui-cag-steps">
                        {recent.length ? (
                          recent.map((step) => (
                            <li key={step.id} data-state={step.state}>
                              <i aria-hidden="true">
                                {stepIcon(step, agent.status)}
                              </i>
                              <span title={step.text}>{step.text}</span>
                            </li>
                          ))
                        ) : (
                          <li data-state="idle">
                            <span>
                              {agent.status === "queued"
                                ? "Waits for its turn"
                                : "Nothing yet"}
                            </span>
                          </li>
                        )}
                      </ol>
                      {agent.block && (
                        <div
                          className="ui-cag-card__block"
                          data-tone={agent.block.tone}
                          role="group"
                          aria-label={agent.block.title}
                        >
                          <b>
                            <Icon icon={Alert02Icon} size={13} />
                            {agent.block.title}
                          </b>
                          <span>{agent.block.text}</span>
                          {actions(agent, agent.block, "card")}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <svg className="ui-cag-lines ui-cag-dots" aria-hidden="true">
                {lines.length > 0 && (
                  <circle
                    className="ui-cag-dot"
                    cx={lines[0].start[0]}
                    cy={lines[0].start[1]}
                    r={3.5}
                    data-status={
                      loading ? "idle" : working || waiting ? "running" : "idle"
                    }
                  />
                )}
                {lines.map((line) => (
                  <circle
                    key={line.id}
                    className="ui-cag-dot"
                    cx={line.end[0]}
                    cy={line.end[1]}
                    r={3.5}
                    data-status={loading ? "idle" : byId.get(line.id)?.status}
                    style={
                      { "--cag-lc": byId.get(line.id)?.color } as CSSProperties
                    }
                  />
                ))}
              </svg>
            </div>
            {detail && (
              <aside className="ui-cag-detail" aria-label={`${detail.name} steps`}>
                <header className="ui-cag-detail__head">
                  <span className="ui-cag-detail__title">
                    <AgentMark
                      id={detail.id}
                      busy={detail.status === "running"}
                      color={detail.color}
                    />
                    {detail.name}
                  </span>
                  <button
                    type="button"
                    className="ui-cag-icon"
                    aria-label="Close"
                    onClick={() => setOpen(null)}
                  >
                    <Icon icon={CancelIcon} size={15} />
                  </button>
                </header>
                <div className="ui-cag-detail__body">
                  <p className="ui-cag-detail__sub">
                    {detail.role}
                    {" · "}
                    {detail.model}
                    {" · "}
                    <span className="ui-cag-chip" data-status={detail.status}>
                      {STATUS_LABEL[detail.status]}
                    </span>
                  </p>
                  <h3>
                    {"Steps "}
                    <span className="ui-cag-num">
                      {detail.steps.filter((s) => s.state === "done").length}
                      {"/"}
                      {detail.steps.length}
                    </span>
                  </h3>
                  {detail.steps.length ? (
                    <ol className="ui-cag-steps ui-cag-steps--all">
                      {detail.steps.map((step) => (
                        <li key={step.id} data-state={step.state}>
                          <i aria-hidden="true">
                            {stepIcon(step, detail.status)}
                          </i>
                          <span>{step.text}</span>
                          <small>
                            {step.state === "done"
                              ? "Done"
                              : step.state === "skipped"
                                ? "Skipped"
                                : detail.status === "failed"
                                  ? "Failed"
                                  : detail.status === "blocked"
                                    ? "Waiting"
                                    : "Now"}
                          </small>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="ui-cag-detail__none">
                      {detail.status === "queued"
                        ? "Starts when the agent before it is done."
                        : "No steps yet."}
                    </p>
                  )}
                  {detail.block && (
                    <div
                      className="ui-cag-card__block ui-cag-card__block--panel"
                      data-tone={detail.block.tone}
                    >
                      <b>
                        <Icon icon={Alert02Icon} size={13} />
                        {detail.block.title}
                      </b>
                      <span>{detail.block.text}</span>
                      {actions(detail, detail.block, "chat")}
                    </div>
                  )}
                </div>
              </aside>
            )}
            <div className="ui-cag-tb" role="toolbar" aria-label="Canvas">
              <button
                type="button"
                aria-label="Zoom out"
                data-tip="Zoom out"
                onClick={() => zoom(1 / 1.2)}
              >
                <Icon icon={MinusSignIcon} size={15} />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                data-tip="Zoom in"
                onClick={() => zoom(1.2)}
              >
                <Icon icon={PlusSignIcon} size={15} />
              </button>
              <span aria-hidden="true" />
              <button
                type="button"
                aria-label="Fit to view"
                data-tip="Fit to view"
                onClick={() => fit()}
              >
                <Icon icon={FitToScreenIcon} size={15} />
              </button>
              <button
                type="button"
                aria-label="Run again"
                data-tip="Run again"
                onClick={() =>
                  start(
                    messages.find((m) => m.role === "user")?.text ??
                      SAMPLE_PROMPT,
                  )
                }
              >
                <Icon icon={RepeatIcon} size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
