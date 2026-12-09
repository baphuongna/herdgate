"use client";

import { useSyncExternalStore } from "react";
import AgentPlan, { type PlanStatus, type PlanStep } from "./index";

/* The live demo from upstream: a five-step plan is reviewed, run, fails at "Build the KPI
 * slides", retries from there, finishes — then the whole choreography starts over until
 * someone touches it. The clock and the timeline live at module scope; the component just
 * subscribes to them and wires its handlers to the store's actions. */

type DemoState = { steps: PlanStep[]; status: PlanStatus };

const INITIAL: PlanStep[] = [
  {
    id: "revenue",
    title: "Pull Q3 revenue and ARR",
    detail: "Monthly revenue, ARR and net retention",
    tool: "stripe.query",
  },
  {
    id: "launches",
    title: "Summarize product launches",
    detail: "Shipped projects and adoption",
    tool: "linear.search",
  },
  {
    id: "slides",
    title: "Build the KPI slides",
    detail: "Six charts in the board template",
    tool: "slides.create",
  },
  {
    id: "memo",
    title: "Draft the board memo",
    detail: "One page, wins, risks and asks",
    tool: "docs.write",
  },
  {
    id: "email",
    title: "Send the draft to Maya for review",
    tool: "gmail.draft",
  },
];

const DURATIONS: Record<string, number> = {
  revenue: 1300,
  launches: 1100,
  slides: 1400,
  memo: 1250,
  email: 900,
};
const FAIL_AT = "slides";
const FAILURE = "Slides API timed out after 30s";
const INITIAL_STATE: DemoState = { steps: INITIAL, status: "draft" };

let state: DemoState = INITIAL_STATE;
const listeners = new Set<() => void>();
const clock = { start: 0, now: 0 };
let tickId = 0;
let subscribers = 0;
const replayTimers = new Set<number>();
const runTimers = new Set<number>();
let auto = true;
let failPending = true;

const emit = () => listeners.forEach((listener) => listener());
const setState = (next: DemoState) => {
  state = next;
  emit();
};

function later(bucket: Set<number>, fn: () => void, ms: number) {
  const id = window.setTimeout(() => {
    bucket.delete(id);
    fn();
  }, ms);
  bucket.add(id);
}

function clearBucket(bucket: Set<number>) {
  bucket.forEach((id) => window.clearTimeout(id));
  bucket.clear();
}

function patch(id: string, changes: Partial<PlanStep>) {
  setState({
    ...state,
    steps: state.steps.map((step) => (step.id === id ? { ...step, ...changes } : step)),
  });
}

function strip(steps: PlanStep[]): PlanStep[] {
  return steps.map((step) => ({
    id: step.id,
    title: step.title,
    ...(step.detail !== undefined ? { detail: step.detail } : {}),
    ...(step.tool !== undefined ? { tool: step.tool } : {}),
  }));
}

function advance(list: PlanStep[], index: number) {
  if (index >= list.length) {
    setState({ ...state, status: "done" });
    if (auto) later(replayTimers, restart, 3600);
    else later(runTimers, toDraft, 3200);
    return;
  }
  const step = list[index];
  patch(step.id, { status: "active", error: undefined });
  later(
    runTimers,
    () => {
      if (step.id === FAIL_AT && failPending) {
        failPending = false;
        patch(step.id, { status: "failed", error: FAILURE });
        if (auto) later(replayTimers, () => retryFrom(FAIL_AT), 1700);
        return;
      }
      patch(step.id, { status: "done" });
      advance(list, index + 1);
    },
    DURATIONS[step.id] ?? 1200,
  );
}

function runPlan(steps: PlanStep[]) {
  clearBucket(runTimers);
  failPending = true;
  const next = strip(steps);
  setState({ ...state, steps: next, status: "running" });
  later(runTimers, () => advance(next, 0), 350);
}

function retryFrom(id: string) {
  clearBucket(runTimers);
  failPending = true;
  const from = state.steps.findIndex((step) => step.id === id);
  const next = state.steps.map((step, index) =>
    index >= from ? { ...step, status: "pending" as const, error: undefined } : step,
  );
  setState({ ...state, steps: next });
  later(runTimers, () => advance(next, next.findIndex((step) => step.id === id)), 250);
}

function toDraft() {
  setState({ ...state, steps: strip(state.steps), status: "draft" });
}

function restart() {
  clearBucket(replayTimers);
  clearBucket(runTimers);
  failPending = true;
  setState({ steps: INITIAL, status: "draft" });
  later(
    replayTimers,
    () => {
      const current = state.steps;
      const index = current.findIndex((step) => step.id === "memo");
      if (index < 1) return;
      const next = current.slice();
      const [memo] = next.splice(index, 1);
      next.splice(index - 1, 0, memo);
      setState({ ...state, steps: next });
    },
    1500,
  );
  later(replayTimers, () => runPlan(state.steps), 3000);
}

function setSteps(steps: PlanStep[]) {
  setState({ ...state, steps });
}

function cancel() {
  clearBucket(runTimers);
  setState({ steps: INITIAL, status: "draft" });
}

function interacted(trusted: boolean) {
  if (!trusted || !auto) return;
  auto = false;
  clearBucket(replayTimers);
  if (state.status === "done") later(runTimers, toDraft, 1200);
}

/* One module-level clock drives the store; the server and the first client render agree on
 * the untouched draft, then the subscription starts the choreography. */
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  subscribers += 1;
  if (subscribers === 1) {
    clock.start = Date.now();
    clock.now = clock.start;
    tickId = window.setInterval(() => {
      clock.now = Date.now();
      emit();
    }, 100);
    restart();
  }
  return () => {
    listeners.delete(onChange);
    subscribers -= 1;
    if (subscribers === 0) {
      window.clearInterval(tickId);
      tickId = 0;
      clearBucket(replayTimers);
      clearBucket(runTimers);
      auto = true;
      failPending = true;
    }
  };
}
const getSnapshot = () => state;
const getServerSnapshot = () => INITIAL_STATE;

export default function AgentPlanDemo() {
  const { steps, status } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <div
      className="pl-demo"
      onPointerDownCapture={(event) => interacted(event.nativeEvent.isTrusted)}
      onKeyDownCapture={(event) => interacted(event.nativeEvent.isTrusted)}
    >
      <style href="ui-agent-plan-demo" precedence="default">{demoCss}</style>
      <AgentPlan
        title="Prepare the Q3 board update"
        estimate="~2 min"
        steps={steps}
        status={status}
        onChange={setSteps}
        onRun={runPlan}
        onCancel={cancel}
        onRetry={retryFrom}
      />
    </div>
  );
}

/* Only the centering rule from upstream's demo wrapper (the rest is site-specific). */
const demoCss = `.pl-demo{grid-template-columns:minmax(0,440px);justify-content:center;width:100%;display:grid}`;
