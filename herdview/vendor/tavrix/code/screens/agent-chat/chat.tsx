/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import ThinkingState from "../../components/thinking-state";
import { Icon, type ShellChat } from "../app-shell";
import { AiBrain01Icon } from "./icons";

/*
 * The chat thread upstream shares between AI Chat / Start (assistant-home) and AI Chat / Agents (agent-chat):
 * a hook that queues a user message and a scripted reply, and the thread that plays the reply – a Thinking State
 * that collapses to "Ready", then the answer appearing two words every 45ms. Its styles (.ui-as-msg*) are in
 * index.css.
 */

export type ChatStep = { kind: "step"; label: string };
export type ChatReply = { steps: ChatStep[]; paragraphs: string[] };
export type ChatMessage = { id: number; role: "user"; text: string } | { id: number; role: "assistant"; reply: ChatReply };

/** Upstream's sample chats in the sidebar, by project folder */
export const sampleChats: ShellChat[] = [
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

/** Messages plus a busy flag: send() adds the user's text and the reply it gets; finish() when the reply has played */
export function useChat(replyTo: (text: string) => ChatReply) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  return {
    messages,
    busy,
    send: (text: string) => {
      if (busy || !text.trim()) return;
      const id = nextId.current;
      nextId.current += 2;
      setMessages((list) => [...list, { id, role: "user", text }, { id: id + 1, role: "assistant", reply: replyTo(text) }]);
      setBusy(true);
    },
    finish: () => setBusy(false),
  };
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ChatMessages({
  messages,
  name,
  scroller,
  onDone,
}: {
  messages: ChatMessage[];
  name?: string;
  scroller: RefObject<HTMLElement | null>;
  onDone: () => void;
}) {
  /* Follows the answer down while the reader is near the bottom */
  const follow = () => {
    const el = scroller.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) {
      el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion() ? "auto" : "smooth" });
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- upstream runs it only when a message is added
  useEffect(follow, [messages.length]);
  return (
    <>
      {messages.map((m) =>
        m.role === "user" ? (
          <p key={m.id} className="ui-as-msg-user">
            {m.text}
          </p>
        ) : (
          <AssistantMessage key={m.id} name={name} reply={m.reply} onGrow={follow} onDone={onDone} />
        ),
      )}
    </>
  );
}

function AssistantMessage({ name, reply, onGrow, onDone }: { name?: string; reply: ChatReply; onGrow: () => void; onDone: () => void }) {
  const [thought, setThought] = useState(false);
  const [shown, setShown] = useState(0);
  const words = reply.paragraphs.map((p) => p.split(" "));
  const total = words.reduce((n, w) => n + w.length, 0);

  useEffect(() => {
    if (!thought) return;
    const timer = window.setInterval(() => setShown((n) => Math.min(n + 2, total)), 45);
    return () => window.clearInterval(timer);
  }, [thought, total]);

  useEffect(() => {
    if (!thought) return;
    onGrow();
    if (shown >= total) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- upstream reacts to the words shown only
  }, [shown, thought]);

  let left = shown;
  return (
    <div className="ui-as-msg">
      {name && (
        <span className="ui-as-msg__who">
          <span className="ui-as-msg__avatar">
            <Icon icon={AiBrain01Icon} size={12} />
          </span>
          {name}
        </span>
      )}
      <ThinkingState
        className="ui-as-msg__thinking"
        steps={reply.steps}
        stepMs={700}
        doneLabel="Ready"
        collapseOnDone
        onDone={() => {
          setThought(true);
          onGrow();
        }}
      />
      {thought &&
        words.map((w, i) => {
          const count = Math.max(0, Math.min(w.length, left));
          left -= w.length;
          return count > 0 ? (
            <p key={i} className="ui-as-msg__p">
              {w.slice(0, count).join(" ")}
            </p>
          ) : null;
        })}
    </div>
  );
}
