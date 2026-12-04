/* Adapted from Affect UI (components/comment-thread-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useId } from "react";
import { CommentThread, type ThreadAuthor, type ThreadMessage } from "./index";
import "./demo.css";

/** Atlas's blue-to-violet mark – the assistant avatar, drawn inline like upstream. */
function AssistantMark() {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-fill`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5b9dff" />
          <stop offset="0.5" stopColor="#2f6bff" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="12" fill={`url(#${id}-fill)`} />
    </svg>
  );
}

const atlas: ThreadAuthor = { name: "Atlas", avatar: <AssistantMark />, assistant: true };

const ago = (minutes: number) => Date.now() - minutes * 6e4;

const messages: ThreadMessage[] = [
  {
    id: "1",
    author: { name: "Lena Lindqvist", avatar: "/avatars/lena.jpg" },
    createdAt: ago(3),
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "2",
    author: atlas,
    createdAt: ago(1),
    text: "",
    status: "Edit completed",
    details: ["Renamed 12 mentions in 3 sections", "Kept “customer support” as it is", "Left the legal pages untouched"],
  },
];

const answers = [
  "Done – I also updated the meta description.",
  "Good catch. I'll leave a note for the copy review.",
  "On it. You'll see the change in a minute.",
];
let answerIndex = 0;

/** Local preview: the exact thread from the upstream page – an /edit request, Atlas's folded report, and @Atlas replies. */
export function CommentThreadDemo() {
  return (
    <div className="thread-demo">
      <CommentThread
        messages={messages}
        currentUser={{ name: "Sofia Marin", avatar: "/avatars/sofia.jpg" }}
        assistant={atlas}
        onClose={() => {}}
        onReply={(text) => {
          if (!/@atlas/i.test(text)) return;
          const answer = answers[answerIndex++ % answers.length];
          return new Promise((resolve) =>
            setTimeout(
              () => resolve({ id: `a-${Date.now()}`, author: atlas, createdAt: Date.now(), text: answer }),
              1400,
            ),
          );
        }}
      />
    </div>
  );
}

export default CommentThreadDemo;
