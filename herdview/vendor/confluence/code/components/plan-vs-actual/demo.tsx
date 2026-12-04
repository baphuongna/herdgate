/* Local preview rebuilt from the upstream Plan vs Actual demo. */
"use client";

import { useEffect, useState } from "react";
import PlanVsActual, { type PlanStep } from "./index";
import "./demo.css";

type RunStep = Omit<PlanStep, "start" | "end" | "cost"> & {
  took: number;
  spent: number;
};

const STEPS: RunStep[] = [
  { id: "brief", title: "Read the brief", plan: 20000, planCost: 0.04, took: 16000, spent: 0.03 },
  { id: "copy", title: "Draft the copy", plan: 40000, planCost: 0.18, deps: ["brief"], took: 52000, spent: 0.23 },
  { id: "layout", title: "Build the layout", plan: 60000, planCost: 0.32, deps: ["brief"], took: 85000, spent: 0.47 },
  { id: "tests", title: "Write the tests", plan: 30000, planCost: 0.1, deps: ["copy"], took: 28000, spent: 0.09 },
  { id: "stripe", title: "Wire up Stripe", plan: 45000, planCost: 0.16, deps: ["layout"], took: 38000, spent: 0.14 },
  { id: "run", title: "Run tests and fix", plan: 35000, planCost: 0.2, deps: ["stripe", "tests"], took: 55000, spent: 0.31 },
  { id: "pr", title: "Open the pull request", plan: 15000, planCost: 0.03, deps: ["run"], took: 14000, spent: 0.03 },
];

const ends = new Map<string, number>();
const SCHEDULE = STEPS.map((step) => {
  const start = Math.max(0, ...(step.deps ?? []).map((id) => (ends.get(id) ?? 0) + 1000));
  ends.set(step.id, start + step.took);
  return { id: step.id, start, end: start + step.took };
});

const RUN_END = Math.max(...SCHEDULE.map((s) => s.end));
const SPEED = 10;
const EXTRA = 4000;

export default function PlanVsActualDemo() {
  const [now, setNow] = useState(0);

  useEffect(() => {
    let frame = 0;
    let start = performance.now();
    let last = 0;
    const tick = (time: number) => {
      frame = requestAnimationFrame(tick);
      if (time - last < 32) return;
      last = time;
      const elapsed = (time - start) * SPEED;
      if (elapsed > RUN_END + EXTRA * SPEED) start = time;
      setNow(Math.min(RUN_END, Math.max(0, elapsed)));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const steps: PlanStep[] = STEPS.map(({ took, spent, ...step }, i) => {
    const slot = SCHEDULE[i];
    const started = slot.start <= now;
    return {
      ...step,
      start: started ? slot.start : undefined,
      end: slot.end <= now ? slot.end : undefined,
      cost: started ? spent * Math.min(1, (now - slot.start) / took) : undefined,
    };
  });

  return (
    <div className="pva-demo">
      <PlanVsActual steps={steps} now={now} task="Ship the pricing page" />
    </div>
  );
}
