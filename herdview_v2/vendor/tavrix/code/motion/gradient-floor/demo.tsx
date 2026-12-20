/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { GradientFloor } from "./index";
import "./demo.css";

/** Local preview: the panel from the upstream page. */
export function GradientFloorDemo() {
  return (
    <div className="gradient-floor-demo">
      <GradientFloor className="gradient-floor-demo__panel" />
    </div>
  );
}

export default GradientFloorDemo;
