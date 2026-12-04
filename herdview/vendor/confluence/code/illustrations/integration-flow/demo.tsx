/* Adapted from Affect UI (illustrations/integration-flow demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { IntegrationFlow } from "./index";
import "./demo.css";

/** Local preview: the illustration cropped to the upstream stage. */
export function IntegrationFlowDemo() {
  return (
    <div className="integration-flow-demo">
      <IntegrationFlow />
    </div>
  );
}

export default IntegrationFlowDemo;
