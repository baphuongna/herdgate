/* Adapted from Affect UI (blocks/revenue-chat demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import "./demo.css";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RevenueChat } from "./index";

/* The chat fills an 880 × 760 box and scales down to the catalog stage; on phones it keeps its width. */

const FRAME = 880;
const HEIGHT = 760;
const MOBILE = 560;

export default function RevenueChatDemo() {
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const engaged = useRef(false);
  const [fit, setFit] = useState({ scale: 0, width: 0, card: false });

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const card = !!element.closest(".card__preview");
    const measure = () => {
      const width = element.clientWidth;
      setFit({ scale: !card && width < MOBILE ? 1 : width / FRAME, width, card });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /* The preview walks to the regional split on its own, unless somebody has already used it */
  useEffect(() => {
    if (!fit.scale || fit.card) return;
    const timer = window.setTimeout(() => {
      if (!engaged.current) {
        [...(root.current?.querySelectorAll<HTMLButtonElement>(".ui-rcb-next button") ?? [])]
          .find((button) => button.textContent?.startsWith("Split it by region"))
          ?.click();
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [fit.scale, fit.card]);

  const phone = !fit.card && fit.width > 0 && fit.width < MOBILE;
  return (
    <div
      ref={root}
      className="rcb-demo"
      onPointerDownCapture={() => {
        engaged.current = true;
      }}
      onKeyDownCapture={() => {
        engaged.current = true;
      }}
    >
      <div ref={frame} className="rcb-demo__frame" style={{ height: phone ? 680 : HEIGHT * fit.scale || HEIGHT }}>
        <div
          className="rcb-demo__canvas"
          style={{
            width: phone ? fit.width : FRAME,
            height: phone ? 680 : HEIGHT,
            transform: phone ? undefined : `scale(${fit.scale || 1})`,
            visibility: fit.scale ? undefined : "hidden",
          }}
        >
          <RevenueChat />
        </div>
      </div>
    </div>
  );
}
