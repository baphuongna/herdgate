/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import "./index.css";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  AppShell,
  Icon,
  Loading,
  Skeleton,
  Table01Icon,
  sampleArtifacts,
  sampleSources,
  type AppShellProps,
  type HugeIcon,
} from "../app-shell";
import { File01Icon, Image01Icon } from "../app-shell/icons";
import { ChatComposer } from "../../components/chat-composer";
import { ChartColumnIcon, Database01Icon, DeepResearchIcon, PresentationBarChart01Icon } from "./icons";
import { ChatMessages, sampleChats, useChat, type ChatReply } from "../agent-chat/chat";
import { ComposerTray } from "./tray";

/*
 * Assistant Home (AI Chat / Start) – the assistant's start page in the App Shell: a greeting by time of day, the
 * chat composer with a folder and apps tray, and suggestion chips. Sending a message (or picking a chip) fades the
 * greeting and chips out, glides the composer down to the bottom and turns the page into a chat that plays a
 * scripted reply. The work area starts folded; sidebar chats open the Chat screen.
 */

/** Suggestion chips, in two rows (they reflow to a 3- then 2-column grid on narrow pages) */
/* (Table01Icon comes untyped from the shell chunk, hence the cast) */
const SUGGESTIONS: { label: string; icon: HugeIcon }[][] = [
  [
    { label: "Company knowledge", icon: Database01Icon },
    { label: "Create document", icon: File01Icon },
    { label: "Create presentation", icon: PresentationBarChart01Icon },
    { label: "Create table", icon: Table01Icon },
  ],
  [
    { label: "Generate image", icon: Image01Icon },
    { label: "Deep research", icon: DeepResearchIcon },
    { label: "Visualize data", icon: ChartColumnIcon },
  ],
];

/** Widths of the label bars in the chips' loading skeleton */
const SKELETON_ROWS = [
  [104, 92, 114, 70],
  [88, 80, 82],
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 11 ? "Good morning!" : hour < 18 ? "Good afternoon!" : "Good evening!";
}

/** The scripted reply to a message, by what it asks for */
export function replyFor(text: string): ChatReply {
  const t = text.toLowerCase();
  if (/document|doc|write/.test(t))
    return {
      steps: [
        { kind: "step", label: "Reading your request" },
        { kind: "step", label: "Checking Brand assets for tone of voice" },
        { kind: "step", label: "Outlining the document" },
      ],
      paragraphs: [
        "Here's an outline to start from – it follows your Tone-of-Voice guide:",
        "1. Summary – what this is about and why it matters now, in three sentences.",
        "2. Context – the numbers behind it, taken from Q3 Campaign.",
        "3. Proposal – what we do next, who owns it and by when.",
        "Shall I write the full draft into a new document in Q3 Campaign?",
      ],
    };
  if (/research|study|market/.test(t))
    return {
      steps: [
        { kind: "step", label: "Planning the research" },
        { kind: "step", label: "Reading Market-Study and Survey-Results" },
        { kind: "step", label: "Comparing the findings" },
      ],
      paragraphs: [
        "Two things stand out in your Research folder:",
        "Customers who buy twice do so within 30 days – after that, repeat orders drop by more than half.",
        "Price is rarely the reason to leave; slow delivery is named three times as often.",
        "Want a short report with sources, ready to share with the team?",
      ],
    };
  if (/table|data|visual|chart/.test(t))
    return {
      steps: [
        { kind: "step", label: "Reading Media-Budget and Results-Q2" },
        { kind: "step", label: "Matching spend to results" },
        { kind: "step", label: "Building the table" },
      ],
      paragraphs: [
        "I matched your Q2 spend against results per channel:",
        "Organic brought the most revenue at no media cost, paid ads the most new customers, and email the best return per dollar.",
        "Shall I add this as a table to Q3 Campaign, with a chart for the weekly trend?",
      ],
    };
  return {
    steps: [
      { kind: "step", label: "Reading your message" },
      { kind: "step", label: "Looking through Q3 Campaign and Brand assets" },
      { kind: "step", label: "Sorting ideas by effort and impact" },
    ],
    paragraphs: [
      `Here are a few directions for “${text}”:`,
      "1. Start with the problem customers name most often in reviews and support chats – it gives every idea a real reason to exist.",
      "2. Turn your strongest proof into the story: 412 orders of the Linen Overshirt last month make a good headline.",
      "3. Test two angles side by side for a week before you commit budget – desire-driven and problem–solution usually split clearly.",
      "Want me to turn one of these into a brief or a first draft?",
    ],
  };
}

/** Position of a chip across both rows (data-n: the narrow layouts hide some by it) */
const chipIndex = (rows: unknown[][], row: number, i: number) =>
  rows.slice(0, row).reduce((n, r) => n + r.length, 0) + i;

type Phase = "start" | "leaving" | "chat";

export type AssistantHomeScreenProps = Partial<AppShellProps> & {
  /** The heading above the composer (default: a greeting by time of day); false for none */
  title?: ReactNode | false;
  /** Content under the composer in place of the suggestion chips (widens the page to 880px) */
  below?: ReactNode;
  /** Skeleton chips and apps while the page loads; sending does nothing */
  loading?: boolean;
};

export function AssistantHomeScreen({ title, below, loading, ...shellProps }: AssistantHomeScreenProps) {
  const [phase, setPhase] = useState<Phase>("start");
  const chat = useChat(replyFor);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const startRect = useRef<DOMRect | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  /* Set on the first send from the start page: a second send (double-click on a chip, Enter twice) during the 180 ms
     "leaving" fade is dropped instead of queueing a second message */
  const leaving = useRef(false);
  const send = (text: string) => {
    if (loading || phase === "leaving" || leaving.current) return;
    if (phase !== "start") return chat.send(text);
    leaving.current = true;
    startRect.current = composerRef.current?.getBoundingClientRect() ?? null;
    setPhase("leaving");
    window.setTimeout(() => {
      leaving.current = false;
      setPhase("chat");
      chat.send(text);
    }, 180);
  };

  /* Entering the chat: the composer glides from where it sat to the bottom */
  useLayoutEffect(() => {
    const el = composerRef.current;
    if (phase !== "chat" || !el || !startRect.current) return;
    const now = el.getBoundingClientRect();
    const scale = now.width / el.offsetWidth || 1;
    const dy = (startRect.current.top - now.top) / scale;
    startRect.current = null;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], {
      duration: 720,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  }, [phase]);

  return (
    <AppShell
      active="New chat"
      workArea={{ artifacts: sampleArtifacts, newTab: { sources: sampleSources } }}
      defaultPanelOpen={false}
      chats={sampleChats}
      onOpenChat={() => shellProps.onNavigate?.("Chat")}
      {...shellProps}
    >
      <section className="ui-as-start" data-phase={phase} data-wide={below && phase !== "chat" ? "" : undefined}>
        {phase === "chat" && (
          <div ref={threadRef} className="ui-as-start__thread">
            <div className="ui-as-start__column">
              <ChatMessages messages={chat.messages} scroller={threadRef} onDone={chat.finish} />
            </div>
          </div>
        )}
        {phase !== "chat" && title !== false && (
          <h1 className="ui-as-start__title">{title ?? `${greeting()} What's next on your list?`}</h1>
        )}
        <div ref={composerRef} className="ui-as-start__composer">
          <ChatComposer
            onSend={(text) => !chat.busy && send(text)}
            placeholder={phase === "chat" ? "Reply…" : "Help me brainstorm ideas for…"}
            {...(phase === "chat" ? { tray: false } : { foot: <ComposerTray loading={loading} /> })}
          />
        </div>
        {phase !== "chat" && below && <div className="ui-as-start__below">{below}</div>}
        {phase !== "chat" && !below && loading && (
          <Loading label="Loading suggestions" className="ui-as-chips">
            {SKELETON_ROWS.map((row, r) => (
              <div key={r} className="ui-as-chips__row">
                {row.map((width, i) => (
                  <span key={i} className="ui-as-chip" data-skel="" data-n={chipIndex(SKELETON_ROWS, r, i)}>
                    <Skeleton width={15} height={15} radius={4} />
                    <Skeleton width={width} height={8} />
                  </span>
                ))}
              </div>
            ))}
          </Loading>
        )}
        {phase !== "chat" && !below && !loading && SUGGESTIONS.some((row) => row.length > 0) && (
          <div className="ui-as-chips">
            {SUGGESTIONS.map((row, r) => (
              <div key={r} className="ui-as-chips__row">
                {row.map((chip, i) => (
                  <button
                    key={chip.label}
                    type="button"
                    className="ui-as-chip"
                    data-n={chipIndex(SUGGESTIONS, r, i)}
                    title={chip.label}
                    onClick={() => send(chip.label)}
                  >
                    <Icon icon={chip.icon} size={15} />
                    <span>{chip.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
