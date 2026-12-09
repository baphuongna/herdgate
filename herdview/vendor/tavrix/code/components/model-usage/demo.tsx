/* Local preview rebuilt from the upstream Model Usage demo. */
"use client";

import { useEffect, useRef, useState } from "react";
import { ModelUsage } from "./index";
import { sampleCompanies, samplePrevious } from "./sample";
import "./demo.css";

/** The preview replays itself: every 14 s it fades out and remounts (bars rise again), unless pointed at or focused. */
const REPLAY = 14000;

export default function ModelUsageDemo() {
  const [round, setRound] = useState(0);
  const [fading, setFading] = useState(false);
  const hovered = useRef(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timers: number[] = [];
    const tick = () => {
      if (hovered.current || ref.current?.contains(document.activeElement)) {
        timers.push(window.setTimeout(tick, 500));
        return;
      }
      setFading(true);
      timers.push(
        window.setTimeout(() => {
          setFading(false);
          setRound((r) => r + 1);
        }, 400),
      );
    };
    timers.push(window.setTimeout(tick, REPLAY));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [round]);

  return (
    <div
      ref={ref}
      className="mu-demo"
      data-fading={fading ? "" : undefined}
      onPointerEnter={() => (hovered.current = true)}
      onPointerLeave={() => (hovered.current = false)}
    >
      <ModelUsage key={round} companies={sampleCompanies} previous={samplePrevious} />
    </div>
  );
}
