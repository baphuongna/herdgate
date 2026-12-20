"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import AgentInbox, { type AgentTask } from "./index";

/* The live demo from upstream: five background tasks sit on the board. After 0.7s the
 * waiting card opens, at 3.3s it is approved, at 4.7s it closes, and the approved task
 * finishes at 7.5s. The whole run restarts after 11.7s. Moving the pointer or focusing
 * anything stops the script so a person can play with the board themselves. */

const MINUTE = 60_000;
const LOOP = 11.7;

function makeTasks(base: number): AgentTask[] {
  return [
    {
      id: "migrate",
      title: "Migrate users table",
      description: "Split users into accounts and profiles on Postgres 17. The dry run on staging passed.",
      agent: "Opus 5.5",
      status: "waiting",
      startedAt: base - 6 * MINUTE - 12_000,
      tools: 14,
      sources: 9,
      steps: [
        { label: "Read schema and 14 migrations", time: "6m ago" },
        { label: "Wrote migration 0042_split_users", time: "4m ago" },
        { label: "Dry run on staging – no errors", time: "2m ago" },
        { label: "Wants to run it on production", time: "1m ago" },
      ],
    },
    {
      id: "crm",
      title: "Clean up CRM contacts",
      description: "Matched 1,312 likely duplicates, then the merge hit the API rate limit.",
      agent: "Haiku 5.5",
      status: "failed",
      elapsed: 161_000,
      tools: 6,
      sources: 2,
      steps: [
        { label: "Loaded 18,240 contacts", time: "9m ago" },
        { label: "Matched 1,312 likely duplicates", time: "8m ago" },
        { label: "Merge stopped – API rate limit (429)", time: "7m ago" },
      ],
    },
    {
      id: "review",
      title: "Review PR #482",
      description: "Billing webhooks: reading the diff and the test run, writing comments.",
      agent: "Sonnet 5.5",
      status: "running",
      startedAt: base - 3 * MINUTE - 40_000,
      tools: 21,
      sources: 12,
      steps: [
        { label: "Read 12 changed files", time: "2m ago" },
        { label: "Ran the test suite – 214 passed", time: "1m ago" },
        { label: "Writing review comments", time: "now" },
      ],
    },
    {
      id: "notes",
      title: "Release notes v2.4",
      description: "Grouping 23 merged pull requests into features and fixes.",
      agent: "Sonnet 5.5",
      status: "running",
      startedAt: base - 1 * MINUTE - 18_000,
      tools: 5,
      sources: 23,
      steps: [
        { label: "Collected 23 merged pull requests", time: "1m ago" },
        { label: "Drafting the highlights", time: "now" },
      ],
    },
    {
      id: "digest",
      title: "Weekly metrics digest",
      description: "Pulled numbers from three dashboards and posted the summary to #metrics.",
      agent: "Haiku 5.5",
      status: "done",
      elapsed: 252_000,
      tools: 8,
      sources: 3,
      steps: [
        { label: "Pulled numbers from 3 dashboards", time: "22m ago" },
        { label: "Posted to #metrics", time: "18m ago" },
      ],
    },
  ];
}

type DemoState = { now: number; start: number; tasks: AgentTask[]; run: number };

/* One module-level clock/store. Server and the first client render share `initial`,
 * then subscribe starts the run; nothing in render mutates it. */
const initial: DemoState = { now: 0, start: 0, tasks: makeTasks(0), run: 0 };
const store = {
  snapshot: initial,
  subs: new Set<() => void>(),
  timers: [] as number[],
  stopped: false,
};

function notify() {
  for (const listener of store.subs) listener();
}

function subscribe(onChange: () => void) {
  const first = Date.now();
  store.timers.forEach((id) => window.clearTimeout(id));
  store.timers = [];
  store.stopped = false;
  store.snapshot = { now: first, start: first, tasks: makeTasks(first), run: store.snapshot.run + 1 };
  store.subs.add(onChange);
  const id = window.setInterval(() => {
    const time = Date.now();
    if (!store.stopped && (time - store.snapshot.start) / 1000 > LOOP) {
      store.timers.forEach((timer) => window.clearTimeout(timer));
      store.timers = [];
      store.snapshot = {
        now: time,
        start: time,
        tasks: makeTasks(time),
        run: store.snapshot.run + 1,
      };
    } else {
      store.snapshot = { ...store.snapshot, now: time };
    }
    onChange();
  }, 250);
  onChange();
  return () => {
    store.subs.delete(onChange);
    window.clearInterval(id);
  };
}

const readClock = () => store.snapshot;
const serverClock = () => initial;

function patch(id: string, changes: Partial<AgentTask>, step?: string) {
  const state = store.snapshot;
  store.snapshot = {
    ...state,
    tasks: state.tasks.map((task) =>
      task.id === id
        ? { ...task, ...changes, steps: step ? [...(task.steps ?? []), { label: step, time: "now" }] : task.steps }
        : task,
    ),
  };
  notify();
}

function later(fn: () => void, delay: number) {
  store.timers.push(window.setTimeout(fn, delay));
}

function approve(task: AgentTask) {
  const id = String(task.id ?? "");
  patch(id, { status: "running", startedAt: Date.now() - 6 * MINUTE }, "Approved by you – running on production");
  later(() => patch(id, { status: "done", elapsed: 408_000, tools: 17 }, "Migrated 48,210 rows"), 4200);
}

function retry(task: AgentTask) {
  const id = String(task.id ?? "");
  patch(id, { status: "running", startedAt: Date.now(), elapsed: undefined }, "Retrying with a slower pace");
  later(() => patch(id, { status: "done", elapsed: 4200 }, "Merged 1,312 duplicates"), 4200);
}

function reject(task: AgentTask) {
  patch(String(task.id ?? ""), { status: "failed", elapsed: 6 * MINUTE }, "Rejected by you");
}

const demoCss = `.aic-demo{grid-template-columns:min(860px,100%);place-content:start center;width:100%;height:560px;display:grid}@media (width<=760px){.aic-demo{height:auto}}`;

export default function AgentInboxDemo() {
  const state = useSyncExternalStore(subscribe, readClock, serverClock);
  const root = useRef<HTMLDivElement>(null);

  const elapsed = state.start ? Math.max(0, (state.now - state.start) / 1000) : 0;
  const phase = elapsed >= 4.7 ? 3 : elapsed >= 3.3 ? 2 : elapsed >= 0.7 ? 1 : 0;

  useEffect(() => {
    const click = (selector: string) => root.current?.querySelector<HTMLElement>(selector)?.click();
    if (store.stopped) return;
    if (phase === 1) click(".ui-aic__card[data-status='waiting'] .ui-aic__card-main");
    else if (phase === 2) click(".ui-aic__card[data-open] .ui-aic__btn--primary");
    else if (phase === 3) click(".ui-aic__card[data-open] .ui-aic__card-main");
  }, [phase]);

  useEffect(
    () => () => {
      store.timers.forEach((id) => window.clearTimeout(id));
      store.timers = [];
    },
    [],
  );

  const stop = () => {
    store.stopped = true;
  };

  return (
    <div
      ref={root}
      className="aic-demo"
      onPointerEnter={stop}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
      onFocusCapture={stop}
    >
      <style href="agent-inbox-demo" precedence="default">{demoCss}</style>
      <AgentInbox
        key={state.run}
        tasks={state.tasks}
        onApprove={approve}
        onReject={reject}
        onRetry={retry}
        onOpen={() => {}}
      />
    </div>
  );
}
