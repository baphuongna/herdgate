/* Adapted from Affect UI (illustrations/progress-pill), Pro. DOM/CSS captured from the live preview. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useRef } from "react";
import { html } from "./content";

export type ProgressPillProps = {
  className?: string;
};

/** Timeline of the tiny agent story, replayed every ten seconds. */
const steps = [
  { at: 0, label: "Read 24 sources", percent: 6 },
  { at: 1000, label: "Read 24 sources", percent: 22 },
  { at: 2000, label: "Read 24 sources", percent: 33 },
  { at: 3000, label: "Pull the numbers", percent: 38 },
  { at: 4000, label: "Pull the numbers", percent: 49 },
  { at: 5000, label: "Draft the report", percent: 67 },
  { at: 6000, label: "Draft the report", percent: 79 },
  { at: 7000, label: "Draft the report", percent: 91 },
  { at: 8000, label: "Report ready", percent: 100 },
  { at: 10000, label: "Read 24 sources", percent: 6 },
] as const;

/** A progress pill with a shimmering label, busy pixels and a drifting glow. */
export function ProgressPill({ className }: ProgressPillProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const label = root.querySelector<HTMLElement>(".ui-ppl__label");
    const percent = root.querySelector<HTMLElement>(".ui-ppl__pct");
    const bar = root.querySelector<HTMLElement>(".ui-ppl__bar");
    const card = root.querySelector<HTMLElement>(".ui-ppl__card");
    const mark = root.querySelector<HTMLElement>(".ui-ppl__mark");
    if (!label || !percent || !bar || !card || !mark) return;

    const start = performance.now();
    let current = -1;
    const id = window.setInterval(() => {
      const time = (performance.now() - start) % 10000;
      let next = 0;
      for (let i = 0; i < steps.length; i++) if (steps[i].at <= time) next = i;
      if (next === current) return;
      current = next;
      const { label: text, percent: value } = steps[next];
      label.textContent = text;
      percent.textContent = `${value}%`;
      bar.style.setProperty("--ui-ppl-fill-to", String(value / 100));
      if (value === 100) {
        card.setAttribute("data-done", "");
        mark.removeAttribute("data-busy");
      } else {
        card.removeAttribute("data-done");
        mark.setAttribute("data-busy", "");
      }
      // Replay the label's entrance animation on each step change.
      label.style.animation = "none";
      void label.offsetWidth;
      label.style.animation = "";
    }, 100);

    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      ref={ref}
      className={["progress-pill-demo", className].filter(Boolean).join(" ")}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
