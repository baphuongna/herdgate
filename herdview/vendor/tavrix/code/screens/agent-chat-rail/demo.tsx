"use client";

import { useRef, useState } from "react";
import * as shell from "../app-shell";
import type { HugeIcon, ShellArtifact, ShellChat, ShellNavItem } from "../app-shell";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { Folder01Icon, Globe02Icon, PencilEdit02Icon, Search01Icon } from "../app-shell/icons";
import { AgentChatRailScreen, type ThreadMessage } from "./index";
import { Notification03Icon, PlayCircleIcon } from "./icons";
import { chatModels } from "./logos";

/* Upstream's preview: a chat about summer fabrics in the thread, with an app rail (Chats, Tasks, Runs, Folders,
   Integrations · Notifications, Settings), the chats in project folders, two artifacts open in the work area.
   Sending a message adds it, then a streamed answer 0.7 s later that settles 2.5 s after that. Nothing plays by
   itself. The site's Data / Loading / Empty switch is page chrome; the screen takes `loading` and `empty`. */

/* Hugeicons Table02 – the step "Compared weights, creasing and price" */
const TableIcon: HugeIcon = [
  [
    "path",
    {
      d: "M3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  ["path", { d: "M2.5 9L21.5 9", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M2.5 13L21.5 13", stroke: "currentColor", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M2.5 17L21.5 17", stroke: "currentColor", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M12 21.5L12 9", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "4" }],
];

/* The shell's own icons */
const { ChatsIcon, CheckListIcon, Plug01Icon, SettingsIcon } = shell;

const RAIL: { items: ShellNavItem[]; bottom: ShellNavItem[]; active: string } = {
  items: [
    { label: "Chats", icon: ChatsIcon },
    { label: "Tasks", icon: CheckListIcon },
    { label: "Runs", icon: PlayCircleIcon },
    { label: "Folders", icon: Folder01Icon },
    { label: "Integrations", icon: Plug01Icon },
  ],
  bottom: [
    { label: "Notifications", icon: Notification03Icon, count: 2 },
    { label: "Settings", icon: SettingsIcon },
  ],
  active: "Chats",
};

const TITLE = "Best fabric for a summer overshirt";
const PROJECTS = ["Summer collection", "Brand", "Hiring", "Research"];
const NAV = [{ label: "New chat", icon: PencilEdit02Icon }];

const CHATS: ShellChat[] = [
  { id: "c-fabric", title: TITLE, folder: "Summer collection" },
  { id: "c-colors", title: "Colour names for the linen line", folder: "Summer collection" },
  { id: "c-sizing", title: "Size chart for relaxed fits", folder: "Summer collection" },
  { id: "c-tone", title: "Tone of voice, in five rules", pinned: true, folder: "Brand" },
  { id: "c-designer", title: "Interview questions for a designer", folder: "Hiring" },
  { id: "c-suppliers", title: "Linen suppliers in Portugal", unread: true, folder: "Research" },
  { id: "c-returns", title: "Why people return shirts", folder: "Research" },
  { id: "c-trip", title: "Packing list for Lisbon" },
  { id: "c-email", title: "Reply to the agency" },
];

const ARTIFACTS: Record<string, ShellArtifact> = {
  "fabric-comparison.csv": {
    updated: "Just now",
    table: [
      ["Fabric", "Weight (gsm)", "Breathes", "Creases", "Price / m"],
      ["Linen", "150–190", "Best", "A lot", "€14"],
      ["Linen-cotton 55/45", "160–180", "Very well", "Some", "€11"],
      ["Cotton poplin", "110–130", "Well", "Little", "€8"],
      ["Cotton seersucker", "140–160", "Very well", "Hardly", "€10"],
    ],
  },
  "sources.md": {
    updated: "Just now",
    doc: {
      title: "Sources",
      paragraphs: ["Six pages the assistant read for this answer, with what it took from each."],
      bullets: [
        "Textile Exchange – Preferred Fiber Report: linen's water and pesticide use",
        "The Fabric Store – Linen weights explained: 150–190 gsm for shirts",
        "Merchant & Mills – Linen-cotton blends: fewer creases, softer from the start",
        "Hemp & Linen Institute – Moisture regain of flax vs. cotton",
        "Permanent Style – Seersucker in summer tailoring",
        "Reddit r/malefashionadvice – How linen shirts age after a summer",
      ],
    },
  },
};

const MINUTE = 60_000;
const NOW = Date.now();

const MESSAGES: ThreadMessage[] = [
  {
    id: "u1",
    role: "user",
    at: NOW - 6 * MINUTE,
    text: "What's the best fabric for a summer overshirt – linen, cotton or a blend?",
  },
  {
    id: "a1",
    role: "agent",
    at: NOW - 6 * MINUTE + 9000,
    parts: [
      {
        kind: "tools",
        id: "t1",
        tools: [
          { id: "s1", label: "Searched the web for “linen vs cotton breathability”", icon: Search01Icon, status: "done", ms: 1400 },
          { id: "s2", label: "Read 6 pages", icon: Globe02Icon, status: "done", ms: 3100 },
          { id: "s3", label: "Compared weights, creasing and price", icon: TableIcon, status: "done", ms: 900 },
        ],
      },
      {
        kind: "text",
        text: "Linen breathes best – it pulls moisture off the skin and dries fast, which is why it feels cool on a hot day. The trade-off is creasing: a pure linen overshirt looks lived-in after an hour.",
      },
      {
        kind: "text",
        text: "For an overshirt I'd take a linen-cotton blend around 55/45 at 160–180 gsm: it keeps most of the coolness, creases far less and is soft from the first wear. Pure linen if the relaxed look is the point; seersucker if it has to look sharp all day.",
      },
      { kind: "artifacts", names: ["fabric-comparison.csv", "sources.md"] },
    ],
  },
  {
    id: "u2",
    role: "user",
    at: NOW - 2 * MINUTE,
    text: "Which weight for a shirt you can wear open over a T-shirt?",
  },
  {
    id: "a2",
    role: "agent",
    at: NOW - 2 * MINUTE + 6000,
    parts: [
      {
        kind: "tools",
        id: "t2",
        tools: [{ id: "s4", label: "Searched the web for “overshirt fabric weight gsm”", icon: Search01Icon, status: "done", ms: 1200 }],
      },
      {
        kind: "text",
        text: "Go a little heavier than a shirt: 180–200 gsm. It hangs straight when it's open, doesn't cling to the T-shirt underneath and still breathes – under 160 gsm it starts to look like a shirt you forgot to button.",
      },
    ],
  },
];

/** The answer to a message you send: one search step, then a short reply that streams in */
const reply = (id: string, text: string): ThreadMessage => ({
  id,
  role: "agent",
  at: Date.now(),
  streaming: true,
  parts: [
    {
      kind: "tools",
      id: `${id}-t`,
      tools: [
        {
          id: `${id}-s`,
          label: `Searched the web for “${text.slice(0, 48)}${text.length > 48 ? "…" : ""}”`,
          icon: Search01Icon,
          status: "done",
          ms: 1300,
        },
      ],
    },
    {
      kind: "text",
      text: "Here's what I found: the sources agree on the main point, and the comparison sheet has the numbers side by side. Want me to turn it into a short brief for the supplier?",
    },
  ],
});

const OPEN_ARTIFACTS = ["fabric-comparison.csv", "sources.md"];
/* Stable empties, like upstream: the thread re-syncs whenever `messages` changes identity */
const NO_MESSAGES: ThreadMessage[] = [];
const NO_ARTIFACTS: Record<string, ShellArtifact> = {};
const NO_NAMES: string[] = [];
const NO_DECISIONS: [] = [];
const RUNNING = { running: 0, needs: 0 };

export function AgentChatRailThread({ loading = false, empty = false }: { loading?: boolean; empty?: boolean }) {
  const navigate = useScreenNavigate();
  const isEmpty = empty && !loading;
  const [messages, setMessages] = useState(MESSAGES);
  const count = useRef(0);

  const send = (text: string) => {
    if (isEmpty) return;
    const id = `m${++count.current}`;
    setMessages((list) => [...list, { id: `${id}-u`, role: "user", at: Date.now(), text }]);
    window.setTimeout(() => setMessages((list) => [...list, reply(id, text)]), 700);
    window.setTimeout(
      () =>
        setMessages((list) =>
          list.map((m) => (m.id === id && m.role === "agent" ? { ...m, streaming: false } : m)),
        ),
      3200,
    );
  };

  return (
    <AgentChatRailScreen
      key={isEmpty ? "empty" : "data"}
      loading={loading}
      onNavigate={navigate}
      rail={RAIL}
      nav={NAV}
      groups={undefined}
      chats={isEmpty ? [] : CHATS}
      projects={PROJECTS}
      active={isEmpty ? undefined : TITLE}
      defaultPanelOpen={!isEmpty}
      empty={isEmpty}
      messages={isEmpty ? NO_MESSAGES : messages}
      models={chatModels}
      running={RUNNING}
      decisions={NO_DECISIONS}
      artifacts={isEmpty ? NO_ARTIFACTS : ARTIFACTS}
      openArtifacts={isEmpty ? NO_NAMES : OPEN_ARTIFACTS}
      labels={{
        title: isEmpty ? "New chat" : TITLE,
        orchestrator: "Assistant",
        placeholder: "Ask anything – it searches the web",
      }}
      onSend={send}
    />
  );
}

export default function AgentChatRailScreenDemo() {
  return (
    <ScreenStage>
      <AgentChatRailThread />
    </ScreenStage>
  );
}
