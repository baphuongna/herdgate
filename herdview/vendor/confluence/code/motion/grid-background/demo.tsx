/* Adapted from Affect UI (motion/grid-background demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { GridBackground } from "./index";
import "./demo.css";

/** Local preview: the hero panel from the upstream page. */
export function GridBackgroundDemo() {
  return (
    <div className="grid-background-demo">
      <GridBackground className="grid-background-demo__panel" size={48} speed={3} direction="diagonal" fade={70} reveal>
        <div className="grid-background-demo__inner">
          <span className="grid-background-demo__pill">New</span>
          <h3 className="grid-background-demo__title">Build on a steady grid</h3>
          <p className="grid-background-demo__sub">A quiet backdrop that keeps moving, so your hero never feels static.</p>
        </div>
      </GridBackground>
    </div>
  );
}

export default GridBackgroundDemo;
