/* Adapted from Affect UI (illustrations/frost-cloud demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { FrostCloud } from "./index";
import "./demo.css";

/** Local preview: the cloud cropped to the upstream stage. */
export function FrostCloudDemo() {
  return (
    <div className="frost-cloud-demo">
      <FrostCloud followPointer={false} />
    </div>
  );
}

export default FrostCloudDemo;
