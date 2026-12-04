/* Adapted from Affect UI (components/decision-inbox-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { DecisionInbox } from "./index";
import "./demo.css";

const decisions = [
  {
    id: "onboarding",
    title: "Roll out the new onboarding to everyone?",
    detail: "Test won with +8% activation · 2 weeks of data",
    primary: "Roll out",
    secondary: "Keep testing",
  },
  {
    id: "figma",
    title: "Renew Figma for the design team?",
    detail: "12 seats · $1,800 per year · renews in 5 days",
    primary: "Renew",
    secondary: "Change seats",
  },
];

/** The preview card from the upstream page – answering confirms, then folds the row away. */
export default function DecisionInboxDemo() {
  return (
    <div className="decision-demo">
      <DecisionInbox decisions={decisions} />
    </div>
  );
}
