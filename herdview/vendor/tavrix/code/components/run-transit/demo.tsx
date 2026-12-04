/* Demo of Affect UI's Run Transit preview: a migration flying from Postgres to Supabase. */
"use client";

import { useEffect, useState } from "react";
import { RunTransit } from "./index";

const FLIGHT_MS = 14000;
const TOTAL_MS = 846000;
const LOOP_MS = 17500;

export function RunTransitDemo() {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => setElapsed((performance.now() - start) % LOOP_MS), 200);
    return () => window.clearInterval(id);
  }, []);

  const done = elapsed >= FLIGHT_MS;
  const fraction = Math.min(1, elapsed / FLIGHT_MS);
  const progress = done ? 1 : fraction - Math.sin(fraction * Math.PI) * 0.06;

  return (
    <RunTransit
      title="Customer migration"
      from={{ code: "Postgres", label: "prod-eu-1" }}
      to={{ code: "Supabase", label: "eu-central-1" }}
      progress={progress}
      eta={TOTAL_MS * (1 - progress)}
      took={TOTAL_MS}
      status={done ? "done" : "running"}
      agent={{ id: "migrator", name: "Migrator" }}
      onAction={() => {}}
    />
  );
}

export default RunTransitDemo;
