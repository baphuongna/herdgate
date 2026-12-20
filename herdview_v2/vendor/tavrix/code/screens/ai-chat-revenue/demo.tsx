"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ScreenStage, useScreenNavigate } from "../app-shell/demo";
import { AiChatRevenueScreen } from "./index";

/*
 * Upstream's preview: the revenue chat on the 1440 × 900 screen canvas. It plays once by itself: 2.2 s after mounting
 * it asks "Split it by region" (clicks that follow-up), unless you pressed a pointer or a key in it first.
 * the upstream site's stage toolbar switches Data (Sample · Loading · Empty); the local catalog has no such toolbar, so
 * the same states open from the URL: ?state=loading or ?state=empty (read with useSearchParams inside Suspense).
 */
export default function AiChatRevenueScreenDemo() {
  return (
    <Suspense fallback={null}>
      <AiChatRevenuePreview />
    </Suspense>
  );
}

function AiChatRevenuePreview() {
  const navigate = useScreenNavigate();
  const state = useSearchParams().get("state");
  const ref = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (touched.current) return;
      [
        ...(ref.current?.querySelectorAll<HTMLButtonElement>(
          ".ui-rva-next button",
        ) ?? []),
      ]
        .find((button) => button.textContent?.startsWith("Split it by region"))
        ?.click();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);
  const touch = () => {
    touched.current = true;
  };
  return (
    <div
      ref={ref}
      style={{ display: "contents" }}
      onPointerDownCapture={touch}
      onKeyDownCapture={touch}
    >
      <ScreenStage>
        <AiChatRevenueScreen
          loading={state === "loading"}
          empty={state === "empty"}
          onNavigate={navigate}
        />
      </ScreenStage>
    </div>
  );
}
