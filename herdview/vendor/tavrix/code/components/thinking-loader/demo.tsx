/* Demo for the upstream Thinking Loader (clean style), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";

import { ThinkingLoader } from "./index";

const PHASES = ["Thinking", "Searching the web", "Reading 12 sources", "Comparing pricing", "Writing response"];
const INTERVAL = 2000;
const HOLD = 2600;

export function ThinkingLoaderDemo() {
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const doneAt = window.setTimeout(() => setDone(true), PHASES.length * INTERVAL);
    const restartAt = window.setTimeout(() => {
      setDone(false);
      setRun((r) => r + 1);
    }, PHASES.length * INTERVAL + HOLD);
    return () => {
      window.clearTimeout(doneAt);
      window.clearTimeout(restartAt);
    };
  }, [run]);
  return (
    <div className="tl-demo tl-demo--clean">
      <div className="tl-demo__chat">
        <p className="tl-demo__you">Which CRM fits a 10-person sales team best?</p>
        <ThinkingLoader key={run} phases={PHASES} interval={INTERVAL} done={done} />
      </div>
    </div>
  );
}
