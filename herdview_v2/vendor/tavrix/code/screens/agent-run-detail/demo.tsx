"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AgentRunDetailScreen, sampleRun, type Run } from "./index";

/*
 * Upstream's preview: the sample run playing live on the 1440 × 900 canvas. It opens 41 s in (started 41 s ago) and
 * moves 0.5 s every 500 ms; at 59.6 s it is done, and 6 s later it starts over from 0 with a new start time. Rerun
 * starts it over, Stop jumps to the end. the upstream site's stage toolbar has a "Data" menu (Sample · Loading · Empty);
 * the catalog opens those with ?state=loading / ?state=empty, read with useSearchParams inside Suspense. Upstream's
 * navigation sends "Inbox" as "Agent Inbox".
 */
export default function AgentRunDetailScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AgentRunDetailPreview />
    </Suspense>
  );
}

type Playback = { run: Run; elapsed: number };

function AgentRunDetailPreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const [play, setPlay] = useState<Playback>(() => ({ run: sampleRun(Date.now() - 41_000), elapsed: 41 }));

  useEffect(() => {
    const timer = window.setInterval(() => {
      const restartAt = Date.now();
      setPlay((p) =>
        p.elapsed >= (p.run.total ?? 0) + 6 ? { run: sampleRun(restartAt), elapsed: 0 } : { ...p, elapsed: +(p.elapsed + 0.5).toFixed(1) },
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [play.run]);

  return (
    <ScreenStage>
      <AgentRunDetailScreen
        key={state ?? "sample"}
        loading={state === "loading"}
        empty={state === "empty"}
        run={play.run}
        elapsed={play.elapsed}
        onNavigate={(label) => navigate(label === "Inbox" ? "Agent Inbox" : label)}
        onRerun={() => setPlay({ run: sampleRun(Date.now()), elapsed: 0 })}
        onStop={() => setPlay((p) => ({ ...p, elapsed: p.run.total ?? 0 }))}
      />
    </ScreenStage>
  );
}
