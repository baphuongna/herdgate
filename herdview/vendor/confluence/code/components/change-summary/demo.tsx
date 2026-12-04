/* Adapted from Affect UI (components/change-summary-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { ChangeSummary } from "./index";
import "./demo.css";

/** The preview card from the upstream page – one metric per row with its trend mark. */
export default function ChangeSummaryDemo() {
  return (
    <div className="change-demo">
      <ChangeSummary
        title="What's changed"
        period="This week"
        changes={[
          { label: "Active users", change: "Up 6.1% to 18.2K", tone: "good" },
          { label: "Activation", change: "Climbed to 41%, up 3 pts", tone: "good" },
          { label: "Churn", change: "Down to 2.1% from 2.6%", tone: "good", direction: "down" },
          { label: "Support tickets", change: "Up 14% to 312", tone: "bad", direction: "up" },
        ]}
      />
    </div>
  );
}
