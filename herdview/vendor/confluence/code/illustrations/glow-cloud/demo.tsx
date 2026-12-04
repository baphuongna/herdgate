/* Adapted from Affect UI (illustrations/glow-cloud demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { GlowCloud } from "./index";
import "./demo.css";

/** Local preview: the cloud cropped to the upstream stage. */
export function GlowCloudDemo() {
  return (
    <div className="glow-cloud-demo">
      <GlowCloud followPointer={false} />
    </div>
  );
}

export default GlowCloudDemo;
