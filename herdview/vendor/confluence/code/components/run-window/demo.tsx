/* Demo of Affect UI's Run Window preview: a nightly reindex window with a moving "now". */
"use client";

import { useEffect, useState } from "react";
import { RunWindow } from "./index";
import "./demo.css";

const BASE_NOW = 520;
const CYCLE_MS = 20000;

export function RunWindowDemo() {
  const [now, setNow] = useState(BASE_NOW);
  const [windowRange, setWindowRange] = useState<[number, number]>([540, 600]);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => setNow(BASE_NOW + ((performance.now() - start) % CYCLE_MS) / CYCLE_MS * 100), 200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rwn-demo">
      <RunWindow
        title="Nightly reindex"
        range={[510, 690]}
        start={windowRange[0]}
        end={windowRange[1]}
        now={now}
        onChange={(start, end) => setWindowRange([start, end])}
        agent={{ id: "indexer", name: "Indexer" }}
        label="Reindex search"
        onAction={() => {}}
      />
    </div>
  );
}

export default RunWindowDemo;
