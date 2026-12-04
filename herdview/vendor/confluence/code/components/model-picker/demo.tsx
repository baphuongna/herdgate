/* Local preview rebuilt from the upstream Clean preview's .mdp-demo stage. */
"use client";

import { useEffect, useRef, useState } from "react";
import { ModelPicker, type PickerModel } from "./index";
import "./demo.css";

const models: PickerModel[] = [
  { id: "opus", name: "Opus 5.5", description: "Hardest problems", speed: 2, quality: 5, cost: 5, latencyMs: 2100, pricePerM: 25 },
  { id: "sonnet", name: "Sonnet 5.5", description: "Everyday work", speed: 4, quality: 4, cost: 3, latencyMs: 900, pricePerM: 15 },
  { id: "haiku", name: "Haiku 5.5", description: "Quick and light", speed: 5, quality: 3, cost: 1, latencyMs: 400, pricePerM: 4 },
  {
    id: "auto",
    name: "Auto",
    description: "Picks per message",
    icon: (
      <svg viewBox="0 0 12 12" fill="none" aria-hidden="true">
        <path d="M6 1.5 7.1 4.9 10.5 6 7.1 7.1 6 10.5 4.9 7.1 1.5 6 4.9 4.9Z" fill="currentColor" />
      </svg>
    ),
  },
];

export function ModelPickerDemo() {
  const root = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [open, setOpen] = useState(false);
  const stopped = useRef(false);
  const replaying = useRef(false);

  useEffect(() => {
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector) ?? null;
    const fake = (element: HTMLElement | null, type: string, options: PointerEventInit = {}) => {
      if (!element) return;
      replaying.current = true;
      element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", ...options }));
      replaying.current = false;
    };
    const option = (index: number) => find(`.ui-mdpc__option:nth-child(${index})`);
    const point = (index: number) => () => fake(option(index), "pointerover");
    const leave = () => fake(find(".ui-mdpc__option[data-active]"), "pointerout", { relatedTarget: find(".ui-mdpc__settings") });
    const steps: [number, () => void][] = [
      [700, () => setOpen(true)],
      [800, point(1)],
      [2800, point(3)],
      [1200, point(1)],
      [1300, () => { leave(); find(".ui-mdpc__toggle")?.click(); }],
      [1400, () => find('[data-effort="high"]')?.click()],
      [1400, point(1)],
      [1100, () => option(1)?.click()],
      [3200, () => setRun((value) => value + 1)],
    ];
    let index = 0;
    let timer = 0;
    const advance = () => {
      if (stopped.current || index >= steps.length) return;
      timer = window.setTimeout(() => {
        if (stopped.current) return;
        steps[index][1]();
        index += 1;
        advance();
      }, steps[index][0]);
    };
    advance();
    return () => window.clearTimeout(timer);
  }, [run]);

  const stop = () => { if (!replaying.current) stopped.current = true; };
  return (
    <div
      ref={root}
      className="mdp-demo mdp-demo--clean"
      onPointerEnter={stop}
      onPointerDownCapture={stop}
      onKeyDownCapture={stop}
      onFocusCapture={stop}
      onClick={(event) => { if ((event.target as HTMLElement).closest(".ui-mdpc__pop")) event.stopPropagation(); }}
    >
      <div className="mdp-demo__composer">
        <div className="mdp-demo__text">Ask anything…</div>
        <div className="mdp-demo__bar">
          <ModelPicker models={models} defaultValue="sonnet" open={open} onOpenChange={setOpen} />
          <span className="mdp-demo__send" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 14 14" fill="none">
              <path d="M7 11.5v-9M3.2 6.3 7 2.5l3.8 3.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}

export default ModelPickerDemo;
