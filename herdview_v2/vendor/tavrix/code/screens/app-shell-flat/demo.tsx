"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState, sampleArtifacts, sampleSources } from "../app-shell";
import { useScreenNavigate } from "../app-shell/demo";
import { AppShellFlat } from "./index";

const CANVAS_W = 1440;
const CANVAS_H = 900;

/**
 * A fixed 1440 × 900 canvas scaled to the stage's width, like the upstream site's `.screen-stage__canvas`
 * (transform: scale, origin top left; the stage keeps the 1440:900 ratio, so its height is 900 × scale).
 * The stage also carries the text metrics of the upstream site's page (13px / 18.571px): the shell doesn't set a
 * line-height and inherits it, as a pixel value, into every part. `data-screen-canvas` lets measuring scripts
 * switch the scale off.
 */
function ScreenStage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / CANVAS_W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className="screen-stage"
      style={{
        position: "relative",
        width: "100%",
        overflow: "hidden",
        borderRadius: "inherit",
        aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
        fontSize: 13,
        lineHeight: "18.571px",
      }}
    >
      {scale > 0 && (
        <div
          className="screen-stage__canvas"
          data-screen-canvas=""
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: CANVAS_W,
            height: CANVAS_H,
            transformOrigin: "0 0",
            transform: `scale(${scale})`,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/* Upstream's preview: the flat shell on the 1440 × 900 screen canvas with the sample artifacts and New-tab sources,
   an empty page in the middle. Sidebar items open the catalog page of the screen they stand for. Nothing plays by
   itself. */
export default function AppShellFlatDemo() {
  const navigate = useScreenNavigate();
  return (
    <ScreenStage>
      <AppShellFlat
        active="New chat"
        onNavigate={navigate}
        workArea={{ artifacts: sampleArtifacts, newTab: { sources: sampleSources } }}
      >
        <div className="ui-as-center">
          <EmptyState
            bare
            title="Your page goes here"
            text="The flat shell brings both sidebars and the scroll container – put any screen inside."
          />
        </div>
      </AppShellFlat>
    </ScreenStage>
  );
}
