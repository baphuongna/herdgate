"use client";

import { useEffect, useState } from "react";
import { RunningNow, type RunningTask } from "./index";
import "./demo.css";

const initialTasks: RunningTask[] = [
  { id: "ingest", title: "Ingest pipeline", step: "Embedding chunks", done: 2, total: 4, state: "running" },
  { id: "refund", title: "Refund review", step: "Approve a $240 refund to Acme", done: 1, total: 3, state: "needs-you" },
  { id: "weekly", title: "Weekly report", step: "Drafting the summary", done: 1, total: 5, state: "running" },
  { id: "deps", title: "Dependency upgrade", step: "Running 212 tests", done: 1, total: 4, state: "paused" },
  { id: "leads", title: "Lead enrichment", step: "Loading 420 leads", done: 0, total: 6, state: "running" },
];

const steps: Record<string, string[]> = {
  ingest: ["", "", "Embedding chunks", "Writing the index", "Index ready"],
  weekly: ["", "Drafting the summary", "Building 4 charts", "Checking numbers", "Finalizing report", "Report ready"],
  deps: ["", "Running 212 tests", "Checking dependencies", "Preparing changes", "Upgrade ready"],
  leads: ["Loading 420 leads", "Finding companies", "Finding titles", "Checking profiles", "Enriching records", "Finishing up", "Leads ready"],
};

export default function RunningNowDemo() {
  const [tasks, setTasks] = useState(initialTasks);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTasks((current) => current.map((task) => {
        if (task.state !== "running") return task;
        const done = Math.min(task.done + 1, task.total);
        return { ...task, done, step: steps[task.id]?.[done] || task.step, state: done === task.total ? "done" : "running" };
      }));
    }, 6000);
    return () => window.clearInterval(timer);
  }, []);

  const setState = (id: string, state: RunningTask["state"]) => {
    setTasks((current) => current.map((task) => task.id === id ? { ...task, state } : task));
  };

  return (
    <div className="rn-demo">
      <header className="rn-demo__bar">
        <span className="rn-demo__brand">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="currentColor" /><path d="M4 6h3V3h5v5H9v4H4zM7 6v3h2V6z" fill="var(--rn-demo-bg)" fillRule="evenodd" /></svg>
          <span className="rn-demo__crumb">Acme <span className="rn-demo__slash">/</span> <span className="rn-demo__page">Agents</span></span>
        </span>
        <RunningNow tasks={tasks} onPause={(id) => setState(id, "paused")} onResume={(id) => setState(id, "running")} onOpen={() => {}} onOpenAll={() => {}} />
      </header>
    </div>
  );
}
