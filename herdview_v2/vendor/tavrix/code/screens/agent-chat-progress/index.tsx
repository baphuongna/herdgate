/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/button";
import { ChatComposer } from "../../components/chat-composer";
import { ToolCallCard, type ToolCallCardProps } from "../../components/tool-call-card";
import {
  AppShell,
  CheckListIcon,
  EmptyState,
  Icon,
  Loading,
  Plug01Icon,
  Skeleton,
  UserMultiple02Icon,
  type AppShellProps,
  type HugeIcon,
  type ShellChat,
} from "../app-shell";
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Globe02Icon,
  LeftToRightListBulletIcon,
  PencilEdit02Icon,
  Search01Icon,
  SidebarLeftIcon_r as Cancel01Icon,
  Tick02Icon,
} from "../app-shell/icons";

/*
 * Agent Chat Progress – a chat with the assistant's work beside it: the thread (your messages, tool calls and
 * answers) with a composer under it, and a Progress panel on the right with three folding sections – the steps it
 * took (the last two, "N earlier steps" opens the rest), the outputs it made (a page preview, then the other
 * files) and what it used in this session (uploads, connectors, web search, skills). The panel hides into the bar
 * (a toggle with the output count) and, below 720px of page width, slides over the chat instead of sitting beside
 * it. Sending a reply adds a running search step that finishes after 1.8s.
 */

/* ---------- Icons upstream loads from Hugeicons that the shell doesn't share ---------- */

const Attachment01Icon: HugeIcon = [
  [
    "path",
    {
      d: "M5.82338 12L4.27922 10.4558C2.57359 8.75022 2.57359 5.98485 4.27922 4.27922C5.98485 2.57359 8.75022 2.57359 10.4558 4.27922L19.7208 13.5442C21.4264 15.2498 21.4264 18.0152 19.7208 19.7208C18.0152 21.4264 15.2498 21.4264 13.5442 19.7208L10.0698 16.2464C9.00379 15.1804 9.00379 13.4521 10.0698 12.386C11.1358 11.32 12.8642 11.32 13.9302 12.386L15.8604 14.3162",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
];
const BubbleChatAddIcon: HugeIcon = [
  [
    "path",
    {
      d: "M21.5 12C21.5 17.2467 17.2467 21.5 12 21.5C10.3719 21.5 8.8394 21.0904 7.5 20.3687C5.63177 19.362 4.37462 20.2979 3.26592 20.4658C3.09774 20.4913 2.93024 20.4302 2.80997 20.31C2.62741 20.1274 2.59266 19.8451 2.6935 19.6074C3.12865 18.5818 3.5282 16.6382 2.98341 15C2.6698 14.057 2.5 13.0483 2.5 12C2.5 6.75329 6.75329 2.5 12 2.5C17.2467 2.5 21.5 6.75329 21.5 12Z",
      stroke: "currentColor",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  ["path", { d: "M15.5 12H8.5M12 8.5V15.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
];
const SparklesIcon: HugeIcon = [
  [
    "path",
    {
      d: "M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "0",
    },
  ],
  [
    "path",
    {
      d: "M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z",
      stroke: "currentColor",
      strokeLinejoin: "round",
      strokeWidth: "1.5",
      key: "1",
    },
  ],
];

/* ---------- App logos ---------- */

function NotionLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ink)" }}>
      <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
    </svg>
  );
}

function SlackLogo() {
  return (
    <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
      <g transform="translate(0 0)">
        <path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" />
        <path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" />
      </g>
      <g transform="translate(26.28 0)">
        <path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" />
        <path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" />
      </g>
      <g transform="translate(0 26.28)">
        <path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" />
        <path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" />
      </g>
      <g transform="translate(26.28 26.28)">
        <path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" />
        <path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" />
      </g>
    </svg>
  );
}

function DriveLogo() {
  return (
    <svg viewBox="0 0 24 24" fill="#1FA463" aria-hidden="true">
      <path d="M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z" />
    </svg>
  );
}

function DocsLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.5 2H6.2A2.2 2.2 0 0 0 4 4.2v15.6A2.2 2.2 0 0 0 6.2 22h11.6a2.2 2.2 0 0 0 2.2-2.2V7.5z" fill="#4285F4" />
      <path d="M14.5 2v3.8a1.7 1.7 0 0 0 1.7 1.7H20z" fill="#A1C2FA" />
      <path d="M7.5 11h9v1.3h-9zM7.5 13.8h9v1.3h-9zM7.5 16.6h6v1.3h-6z" fill="#fff" />
    </svg>
  );
}

function SheetsLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.5 2H6.2A2.2 2.2 0 0 0 4 4.2v15.6A2.2 2.2 0 0 0 6.2 22h11.6a2.2 2.2 0 0 0 2.2-2.2V7.5z" fill="#0F9D58" />
      <path d="M14.5 2v3.8a1.7 1.7 0 0 0 1.7 1.7H20z" fill="#87CEAC" />
      <path d="M7.5 10.5h9v8h-9z" fill="#fff" />
      <path d="M11.4 10.5h1.2v8h-1.2zM7.5 13.1h9v1.1h-9zM7.5 15.8h9v1.1h-9z" fill="#0F9D58" />
    </svg>
  );
}

function WordLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3.5" fill="#2B579A" />
      <path d="M6.6 8h1.7l1.2 5.5L10.9 8h1.6l1.4 5.5L15.1 8h1.7l-2.1 8.2h-1.6L11.7 11l-1.4 5.2H8.7z" fill="#fff" />
    </svg>
  );
}

function MarkdownLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" style={{ color: "var(--ink)" }}>
      <rect x="2.6" y="6.1" width="18.8" height="11.8" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.6 15V9h1.7l1.6 2.1L10.5 9h1.7v6h-1.7v-3.5l-1.6 2.1-1.6-2.1V15zm10.6 0-2.7-3.1h1.7V9h2v2.9h1.7z" fill="currentColor" />
    </svg>
  );
}

/** A brand logo in the 16px tile of a tool call */
const toolLogo = (logo: ReactNode) => <span className="ui-prg-logo">{logo}</span>;

/* ---------- Sample data ---------- */

type Tool = Omit<ToolCallCardProps, "className"> & { id: string };
type Part = { kind: "text"; text: ReactNode } | { kind: "tool"; tool: Tool };
export type ProgressMessage = { id: string; role: "user"; text: string } | { id: string; role: "assistant"; parts: Part[] };
export type ProgressStep = { id: string; label: string; state: "done" | "running" | "todo" };
export type ProgressOutput = { name: string; source: string; logo: ReactNode };

const TITLE = "Follow-up after sales calls";

const sampleMessages: ProgressMessage[] = [
  {
    id: "u1",
    role: "user",
    text: "Can you automate the follow-up after our sales calls? The notes are in Notion, the team list is in Drive.",
  },
  {
    id: "a1",
    role: "assistant",
    parts: [
      {
        kind: "tool",
        tool: {
          id: "t1",
          icon: toolLogo(<NotionLogo />),
          name: "notion.search",
          summary: "Searched your call notes in Notion",
          status: "success",
          duration: 4200,
          args: { query: "Sales calls", workspace: "Sales", since: "30 days" },
          result: { pages: 12, newest: "Northwind – demo call", read: ["Northwind – demo call", "Globex – intro", "Initech – pricing"] },
        },
      },
      {
        kind: "text",
        text: "I read your last twelve call notes. Every follow-up has the same three parts: a thank-you, the next step you agreed on and the offer as a link.",
      },
      {
        kind: "tool",
        tool: {
          id: "t2",
          icon: toolLogo(<DriveLogo />),
          name: "drive.read_file",
          summary: "Read Team Directory (Meetings)",
          status: "success",
          duration: 1800,
          args: { file: "Team Directory (Meetings)", sheet: "People" },
          result: { rows: 14, columns: ["name", "email", "team"] },
        },
      },
      {
        kind: "text",
        text: (
          <>
            <b>What happens after each call now:</b>
            <ul>
              <li>The notes are read as soon as the call ends in Notion</li>
              <li>Everyone in the Team Directory counts as your side, the rest as the customer</li>
              <li>A follow-up email is drafted from the offer template and waits in Slack for your OK</li>
            </ul>
          </>
        ),
      },
    ],
  },
  { id: "u2", role: "user", text: "Why did the first draft treat Jo from our team as the customer?" },
  {
    id: "a2",
    role: "assistant",
    parts: [
      {
        kind: "tool",
        tool: {
          id: "t3",
          icon: <Icon icon={UserMultiple02Icon} size={16} />,
          name: "directory.match_people",
          summary: "Checked the call's people against the team list",
          status: "success",
          duration: 2600,
          args: { call: "Northwind – demo call", people: ["Dana Wright", "Jo Park", "Sam Lee"] },
          result: { team: ["Dana Wright", "Sam Lee"], customer: ["Jo Park"], note: "jo.park@gmail.com isn't in the Team Directory" },
        },
      },
      {
        kind: "text",
        text: "Jo joined the call with a personal Gmail address, and only work addresses were in the Team Directory. I added Jo's Gmail there – the next draft counts Jo as your side. If more of you join from personal addresses, add them to the list the same way.",
      },
    ],
  },
];

const sampleSteps: ProgressStep[] = [
  { id: "s1", label: "Read the call notes in Notion", state: "done" },
  { id: "s2", label: "Map the team from the directory", state: "done" },
  { id: "s3", label: "Build the follow-up workflow", state: "done" },
  { id: "s4", label: "Draft a test email for Northwind", state: "done" },
  { id: "s5", label: "Fix how team and customer are told apart", state: "done" },
];

const sampleOutputs: ProgressOutput[] = [
  { name: "Northwind – follow-up email", source: "Google Docs", logo: <DocsLogo /> },
  { name: "Team Directory", source: "Google Sheets", logo: <SheetsLogo /> },
  { name: "Offer template.docx", source: "Word", logo: <WordLogo /> },
  { name: "call-notes-summary.md", source: "Markdown", logo: <MarkdownLogo /> },
];
const noOutputs: ProgressOutput[] = [];

/** Upstream's sample chats in the sidebar (shared by the chat screens) */
const sampleChats: ShellChat[] = [
  { id: "c-q3-messaging", title: "Q3 launch messaging", pinned: true, folder: "Q3 Campaign" },
  { id: "c-ad-hooks", title: "Ad hooks for the linen overshirt", unread: true, folder: "Q3 Campaign" },
  { id: "c-budget", title: "Q3 budget split by channel", folder: "Q3 Campaign" },
  { id: "c-logo", title: "Logo usage on partner sites", folder: "Brand assets" },
  { id: "c-interview", title: "Interview questions for designers", folder: "Hiring" },
  { id: "c-pricing", title: "Competitor pricing comparison", folder: "Research" },
  { id: "c-reviews", title: "Summary of last week's reviews", folder: "Research" },
  { id: "c-onboarding", title: "Onboarding email draft" },
  { id: "c-calendar", title: "August content calendar" },
];

/* ---------- Parts ---------- */

/** A file name that keeps its end (extension) visible: long names ellipsize in the middle */
function FileName({ name, className }: { name: string; className: string }) {
  const cut = name.length > 22 ? name.length - 10 : name.length;
  return (
    <span className={`ui-prg-name ${className}`} title={name}>
      <span className="ui-prg-name__head" aria-hidden="true">
        {name.slice(0, cut)}
      </span>
      {cut < name.length && (
        <span className="ui-prg-name__tail" aria-hidden="true">
          {name.slice(cut)}
        </span>
      )}
      <span className="ui-prg-sr">{name}</span>
    </span>
  );
}

/** A skeleton bar centred in a line of text height */
function SkelLine({ h, w, small }: { h: number; w: number | string; small?: boolean }) {
  return (
    <span className="ui-prg-skel-line" style={{ height: h }}>
      <Skeleton width={w} height={small ? 8 : 10} />
    </span>
  );
}

/** A tool call card's skeleton */
function SkelCard({ name, summary }: { name: number; summary: number }) {
  return (
    <div className="ui-prg-skel-card">
      <Skeleton width={16} height={16} radius={4} />
      <Skeleton width={name} height={8} />
      <Skeleton width={summary} height={10} />
      <span className="ui-prg-skel-card__end">
        <Skeleton width={14} height={14} radius="50%" />
        <Skeleton width={28} height={8} />
      </span>
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <Loading label="Loading the chat" className="ui-prg-col">
      <Skeleton className="ui-prg-skel-user" width={440} height={60} radius={16} />
      <div className="ui-prg-answer" data-skel="">
        <SkelCard name={104} summary={212} />
        <div className="ui-prg-text">
          <SkelLine h={22} w="96%" />
          <SkelLine h={22} w="62%" />
        </div>
        <SkelCard name={112} summary={184} />
        <div className="ui-prg-text">
          <SkelLine h={22} w={232} />
          <SkelLine h={22} w="78%" />
          <SkelLine h={22} w="84%" />
          <SkelLine h={22} w="70%" />
        </div>
      </div>
      <Skeleton className="ui-prg-skel-user" width={360} height={39} radius={16} />
      <div className="ui-prg-answer" data-skel="">
        <SkelCard name={148} summary={236} />
        <div className="ui-prg-text">
          <SkelLine h={22} w="98%" />
          <SkelLine h={22} w="92%" />
          <SkelLine h={22} w="46%" />
        </div>
      </div>
    </Loading>
  );
}

/** A tool call from the thread (its id is only the list key) */
function ToolCard({ tool }: { tool: Tool }) {
  const { id: _id, ...props } = tool;
  void _id;
  return <ToolCallCard {...props} />;
}

const now = () => Date.now();
const searchIcon = () => <Icon icon={Search01Icon} size={16} />;

/* ---------- Screen ---------- */

export type AgentChatProgressScreenProps = Omit<AppShellProps, "children"> & {
  /** Skeletons in the thread and every panel section */
  loading?: boolean;
  /** No chat yet: an empty thread and panel, no chats in the sidebar */
  empty?: boolean;
};

export function AgentChatProgressScreen({ loading = false, empty = false, ...shell }: AgentChatProgressScreenProps) {
  const isEmpty = empty && !loading;
  const [messages, setMessages] = useState(sampleMessages);
  const [stepList, setStepList] = useState(sampleSteps);
  const thread = isEmpty ? [] : messages;
  const steps = isEmpty ? [] : stepList;
  const outputs = isEmpty ? noOutputs : sampleOutputs;
  const [panelOpen, setPanelOpen] = useState(true);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [showEarlier, setShowEarlier] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const sent = useRef(0);
  const working = steps.some((step) => step.state === "running");

  /* A narrow page starts with the panel hidden – it would cover the chat */
  useLayoutEffect(() => {
    if ((rootRef.current?.offsetWidth ?? 1000) <= 720) setPanelOpen(false);
  }, []);
  const isNarrow = () => (rootRef.current?.offsetWidth ?? 1000) <= 720;

  /** Shows or hides the panel; focus follows to the close button, or back to the bar's toggle */
  const showPanel = (open: boolean, from: "bar" | "panel") => {
    setPanelOpen(open);
    if (!open && from === "panel") requestAnimationFrame(() => toggleRef.current?.focus());
    if (open) requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
  };

  /* Keep the newest message in view – instantly at first, smoothly after a reply */
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: sent.current ? "smooth" : "auto" });
  }, [messages, loading, isEmpty]);

  const send = (text: string) => {
    if (loading || isEmpty || working || !text.trim()) return;
    const id = `m${++sent.current}`;
    const short = text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text;
    setMessages((list) => [
      ...list,
      { id: `${id}-u`, role: "user", text },
      {
        id,
        role: "assistant",
        parts: [
          {
            kind: "tool",
            tool: {
              id: `${id}-t`,
              icon: searchIcon(),
              name: "search",
              summary: "Searching your notes and the web",
              status: "running",
              startedAt: now(),
              args: { query: text },
            },
          },
        ],
      },
    ]);
    setStepList((list) => [...list, { id, label: `Answer: ${short}`, state: "running" }]);
    window.setTimeout(() => {
      setMessages((list) =>
        list.map((message) =>
          message.id === id && message.role === "assistant"
            ? {
                ...message,
                parts: [
                  {
                    kind: "tool",
                    tool: {
                      id: `${id}-t`,
                      icon: searchIcon(),
                      name: "search",
                      summary: "Searched your notes and the web",
                      status: "success",
                      duration: 1800,
                      args: { query: text },
                      result: { call_notes: 3, web_pages: 2 },
                    },
                  },
                  {
                    kind: "text",
                    text: "Done – I checked your call notes and two pages on the web. The workflow stays as it is; tell me if you want the draft to change.",
                  },
                ],
              }
            : message,
        ),
      );
      setStepList((list) => list.map((step) => (step.id === id ? { ...step, state: "done" } : step)));
    }, 1800);
  };

  const toggleSection = (id: string) => setFolded((state) => ({ ...state, [id]: !state[id] }));
  const section = (id: string, title: string, body: ReactNode) => (
    <section className="ui-prg-section" data-open={!folded[id] || undefined} aria-labelledby={`ui-prg-${id}`}>
      <h2 className="ui-prg-section__head">
        <button type="button" id={`ui-prg-${id}`} aria-expanded={!folded[id]} onClick={() => toggleSection(id)}>
          {title}
          <span className="ui-prg-chev" data-open={!folded[id] || undefined}>
            <Icon icon={ArrowRight01Icon} size={13} />
          </span>
        </button>
      </h2>
      <div className="ui-prg-fold" data-open={!folded[id] || undefined} inert={folded[id] || undefined}>
        <div className="ui-prg-fold__in">{body}</div>
      </div>
    </section>
  );

  const earlier = Math.max(0, steps.length - 2);
  const shown = showEarlier ? steps : steps.slice(-2);

  const progress = loading ? (
    <Loading label="Loading progress" className="ui-prg-trail">
      <div className="ui-prg-trail__earlier" data-skel="">
        <span className="ui-prg-earlier ui-prg-skel-copy" aria-hidden="true">
          <i>3 earlier steps</i>
          <Skeleton width={92} height={8} />
        </span>
      </div>
      <ol className="ui-prg-steps" data-skel="">
        {[176, 212].map((width, i) => (
          <li key={i}>
            {i === 1 && <Skeleton className="ui-prg-skel-mark" width={16} height={16} radius="50%" />}
            <SkelLine h={18} w={width} small />
            {i === 1 && <SkelLine h={18} w={96} small />}
          </li>
        ))}
      </ol>
    </Loading>
  ) : (
    <>
      {steps.length === 0 && (
        <div className="ui-prg-blank">
          <EmptyState bare icon={CheckListIcon} title="No steps yet" text="The steps it takes show up here as it works." />
        </div>
      )}
      <div className="ui-prg-trail">
        {earlier > 0 && (
          <div className="ui-prg-trail__earlier" data-open={showEarlier || undefined}>
            <button type="button" className="ui-prg-earlier" aria-expanded={showEarlier} onClick={() => setShowEarlier((v) => !v)}>
              {showEarlier ? "Hide earlier steps" : `${earlier} earlier ${earlier === 1 ? "step" : "steps"}`}
              {showEarlier && <Icon icon={ArrowDown01Icon} size={12} />}
            </button>
          </div>
        )}
        <ol className="ui-prg-steps" aria-live="polite">
          {shown.map((step, i) => (
            <li key={step.id} data-state={step.state}>
              {i === shown.length - 1 && (
                <span className="ui-prg-step__mark" aria-hidden="true">
                  {step.state === "done" ? (
                    <Icon icon={Tick02Icon} size={10} stroke={2.4} />
                  ) : step.state === "running" ? (
                    <span className="ui-prg-spin" />
                  ) : null}
                </span>
              )}
              <span className="ui-prg-step__label" title={step.label}>
                {step.label}
                <span className="ui-prg-sr">
                  {step.state === "done" ? " – done" : step.state === "running" ? " – working on it" : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );

  const outputsBody = loading ? (
    <Loading label="Loading outputs">
      <div className="ui-prg-preview" data-skel="">
        <Skeleton className="ui-prg-skel-page" width="100%" height={132} radius={10} />
        <span className="ui-prg-preview__meta">
          <Skeleton width={18} height={18} radius={4} />
          <span className="ui-prg-preview__text">
            <SkelLine h={18} w={168} small />
            <SkelLine h={16} w={72} small />
          </span>
        </span>
      </div>
      <ul className="ui-prg-files" data-skel="">
        {[
          [104, 84],
          [124, 36],
          [140, 60],
        ].map(([name, meta], i) => (
          <li key={i}>
            <div className="ui-prg-row ui-prg-row--static">
              <Skeleton width={18} height={18} radius={4} />
              <span className="ui-prg-row__name ui-prg-skel-line">
                <Skeleton width={name} height={8} />
              </span>
              <Skeleton width={meta} height={8} />
            </div>
          </li>
        ))}
      </ul>
    </Loading>
  ) : outputs.length > 0 ? (
    <>
      <button type="button" className="ui-prg-preview" onClick={() => shell.onNavigate?.("Folders")}>
        <span className="ui-prg-page" aria-hidden="true">
          <b>Northwind: follow-up</b>
          <i>Thanks for the demo today – here is what we agreed on and the offer we promised.</i>
          <span className="ui-prg-page__lines">
            <span />
            <span />
            <span />
          </span>
        </span>
        <span className="ui-prg-preview__meta">
          <span className="ui-prg-row__mark" aria-hidden="true">
            {outputs[0].logo}
          </span>
          <span className="ui-prg-preview__text">
            <FileName name={outputs[0].name} className="ui-prg-preview__name" />
            <span className="ui-prg-preview__source">{outputs[0].source}</span>
          </span>
        </span>
      </button>
      <ul className="ui-prg-files">
        {outputs.slice(1).map((file) => (
          <li key={file.name}>
            <button type="button" className="ui-prg-row" onClick={() => shell.onNavigate?.("Folders")}>
              <span className="ui-prg-row__mark" aria-hidden="true">
                {file.logo}
              </span>
              <FileName name={file.name} className="ui-prg-row__name" />
              <span className="ui-prg-row__meta">{file.source}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  ) : null;

  const usedRow = (icon: HugeIcon, label: string, meta: ReactNode) => (
    <li key={label}>
      <div className="ui-prg-row ui-prg-row--static">
        <span className="ui-prg-row__mark ui-prg-row__mark--icon" aria-hidden="true">
          <Icon icon={icon} size={16} />
        </span>
        <span className="ui-prg-row__name">{label}</span>
        {meta}
      </div>
    </li>
  );

  const usedBody = loading ? (
    <Loading label="Loading what was used">
      <ul className="ui-prg-files" data-skel="">
        {(
          [
            [Attachment01Icon, "Uploads", 124],
            [Plug01Icon, "Connectors", 0],
            [Globe02Icon, "Web search", 44],
            [SparklesIcon, "Skills", 92],
          ] as const
        ).map(([icon, label, width]) =>
          usedRow(
            icon,
            label,
            width ? (
              <Skeleton width={width} height={8} />
            ) : (
              <span className="ui-prg-logos">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} width={15} height={15} radius={4} />
                ))}
              </span>
            ),
          ),
        )}
      </ul>
    </Loading>
  ) : (
    <ul className="ui-prg-files">
      {usedRow(Attachment01Icon, "Uploads", <span className="ui-prg-row__meta">call-screenshot.png +1</span>)}
      {usedRow(
        Plug01Icon,
        "Connectors",
        <span className="ui-prg-logos" aria-label="Notion, Google Drive and Slack">
          <NotionLogo />
          <DriveLogo />
          <SlackLogo />
        </span>,
      )}
      {usedRow(Globe02Icon, "Web search", <span className="ui-prg-row__meta">2 pages</span>)}
      {usedRow(SparklesIcon, "Skills", <span className="ui-prg-row__meta">sales-follow-up</span>)}
    </ul>
  );

  return (
    <AppShell
      active={isEmpty ? undefined : TITLE}
      chats={isEmpty ? [] : [{ id: "c-follow", title: TITLE, folder: "Q3 Campaign" }, ...sampleChats]}
      sideCards={false}
      {...shell}
    >
      <div
        ref={rootRef}
        className="ui-prg"
        data-panel={panelOpen ? "open" : "closed"}
        onKeyDown={(event) => {
          if (event.key === "Escape" && panelOpen && isNarrow()) showPanel(false, "panel");
        }}
      >
        <section className="ui-prg-chat" aria-label="Chat">
          <header className="ui-prg-bar">
            <h1 className="ui-prg-sr">{TITLE}</h1>
            {!panelOpen && (
              <button
                ref={toggleRef}
                type="button"
                className="ui-prg-toggle"
                aria-expanded={false}
                aria-controls="ui-prg-side"
                aria-label={
                  !loading && outputs.length
                    ? `Show progress – ${outputs.length} ${outputs.length === 1 ? "output" : "outputs"}`
                    : "Show progress"
                }
                onClick={() => showPanel(true, "bar")}
              >
                <Icon icon={LeftToRightListBulletIcon} size={16} />
                {!loading && outputs.length > 0 && <span>{outputs.length}</span>}
              </button>
            )}
          </header>
          <div ref={threadRef} className="ui-prg-thread">
            {loading ? (
              <ThreadSkeleton />
            ) : thread.length === 0 ? (
              <div className="ui-as-center">
                <EmptyState
                  bare
                  icon={BubbleChatAddIcon}
                  title="No chats yet"
                  text="Start a chat – the steps the assistant takes, what it makes and the apps it uses show up beside it."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Icon icon={PencilEdit02Icon} size={15} />}
                      onClick={() => shell.onNavigate?.("New chat")}
                    >
                      Start a chat
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="ui-prg-col">
                {thread.map((message) =>
                  message.role === "user" ? (
                    <p key={message.id} className="ui-prg-user" dir="auto">
                      {message.text}
                    </p>
                  ) : (
                    <div key={message.id} className="ui-prg-answer">
                      {message.parts.map((part, i) =>
                        part.kind === "text" ? (
                          <div key={i} className="ui-prg-text" dir="auto">
                            {part.text}
                          </div>
                        ) : (
                          <ToolCard key={part.tool.id} tool={part.tool} />
                        ),
                      )}
                    </div>
                  ),
                )}
              </div>
            )}
          </div>
          <div className="ui-prg-composer">
            <ChatComposer placeholder="Reply…" onSend={(text) => send(text)} tray={false} />
          </div>
        </section>
        <aside id="ui-prg-side" className="ui-prg-side" aria-label="Progress" inert={!panelOpen || undefined}>
          <div className="ui-prg-side__in">
            <button ref={closeRef} type="button" className="ui-prg-close" aria-label="Hide progress" onClick={() => showPanel(false, "panel")}>
              <Icon icon={Cancel01Icon} size={15} />
            </button>
            {section("progress", "Progress", progress)}
            {(loading || outputs.length > 0) && section("outputs", "Outputs", outputsBody)}
            {!isEmpty && section("used", "Used in this session", usedBody)}
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
