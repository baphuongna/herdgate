/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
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
