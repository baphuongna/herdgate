/* Adapted from Affect UI (illustrations/inspect-agent-card demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { InspectAgentCard } from "./index";
import "./demo.css";

/** Local preview: the default agent card from the upstream page. */
export function InspectAgentCardDemo() {
  return (
    <div className="inspect-agent-card-demo">
      <InspectAgentCard />
    </div>
  );
}

export default InspectAgentCardDemo;
