"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentInboxBoardScreen, now, sampleTasks, type AgentTask } from "./index";

/*
 * Upstream's preview: the board on the 1440 × 900 screen canvas, and it plays by itself – every 9s something
 * happens (the dependency audit finishes, "Pay October invoices" arrives in Needs you, the release notes finish,
 * "Launch post for LinkedIn" arrives, the PR review finishes), then it stays still. Approving, retrying or starting
 * a task finishes it 5s (8s for a new task) later.
 * the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog has no such toolbar, so
 * the same states open from the URL: ?state=loading or ?state=empty (read with useSearchParams inside Suspense).
 */
export default function AgentInboxBoardScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentInboxBoardPreview />
    </Suspense>
  );
}

/** Tasks that arrive while the preview plays */
const ARRIVALS: AgentTask[] = [
  {
    id: "invoice",
    title: "Pay October invoices",
    description: "Matched 14 invoices to purchase orders – wants to send € 18,420 to 9 vendors.",
    agent: "ops",
    status: "waiting",
    sources: 14,
    tools: 9,
    steps: [
      { label: "Matched 14 invoices to orders", time: "1m ago" },
      { label: "Wants to send the payments", time: "now" },
    ],
  },
  {
    id: "post",
    title: "Launch post for LinkedIn",
    description: "Drafted three versions in the brand voice – wants you to pick one before it posts.",
    agent: "writer",
    status: "waiting",
    sources: 4,
    tools: 3,
    steps: [{ label: "Drafted three versions", time: "now" }],
  },
];

function AgentInboxBoardPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [tasks, setTasks] = useState(() => sampleTasks());
  const timers = useRef<number[]>([]);
  const later = (run: () => void, ms: number) => timers.current.push(window.setTimeout(run, ms));
  const patch = (id: string, change: Partial<AgentTask>, step?: string) =>
    setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...change, steps: step ? [...(t.steps ?? []), { label: step, time: "now" }] : t.steps } : t)));
  /** A running task finishes: done, with the time it took and three more tool calls */
  const finish = (id: string, step: string) =>
    setTasks((list) =>
      list.map((t) =>
        t.id === id && t.status === "running"
          ? { ...t, status: "done", elapsed: now() - (t.startedAt ?? now()), tools: (t.tools ?? 0) + 3, steps: [...(t.steps ?? []), { label: step, time: "now" }] }
          : t,
      ),
    );
  const arrive = (task: AgentTask, ago: number) => setTasks((list) => (list.some((t) => t.id === task.id) ? list : [{ ...task, startedAt: now() - ago }, ...list]));

  useEffect(() => {
    let tick = 0;
    const pending = timers.current;
    const interval = window.setInterval(() => {
      tick++;
      if (tick === 1) finish("scan", "No critical issues – 3 majors to update");
      if (tick === 2) arrive(ARRIVALS[0], 70_000);
      if (tick === 3) finish("notes", "Posted the draft to #releases");
      if (tick === 4) arrive(ARRIVALS[1], 40_000);
      if (tick === 5) finish("review", "Left 6 comments – 2 blocking");
    }, 9000);
    return () => {
      window.clearInterval(interval);
      pending.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return (
    <ScreenStage>
      <AgentInboxBoardScreen
        loading={state === "loading"}
        empty={state === "empty"}
        tasks={tasks}
        onNavigate={(label) => label !== "Inbox" && navigate(label)}
        onApprove={(task) => {
          patch(task.id, { status: "running", startedAt: now() }, "You approved – continuing");
          later(() => finish(task.id, "Finished – all checks passed"), 5000);
        }}
        onReject={(task) => patch(task.id, { status: "stopped", elapsed: task.startedAt ? now() - task.startedAt : task.elapsed }, "You rejected it – stopped")}
        onRetry={(task) => {
          patch(task.id, { status: "running", startedAt: now(), elapsed: undefined }, "Retrying");
          later(() => finish(task.id, "Merged 1,312 duplicates at a slower pace"), 5000);
        }}
        onCreate={(task) => {
          setTasks((list) => [task, ...list]);
          later(() => finish(task.id, "Done – summary posted to the thread"), 8000);
        }}
        onOpen={() => navigate("Thread")}
      />
    </ScreenStage>
  );
}
