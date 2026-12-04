/* Preview based on Affect UI's Segmented Control Clean example. */
"use client";

import { useId } from "react";
import { SegmentedControl } from "./index";
import "./demo.css";

const icons = [
  "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  "M5 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM15 4h4a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z",
  "M8 3v3M16 3v3M4 9.5h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
];

export default function SegmentedControlDemo() {
  const id = useId();
  return (
    <div className="seg-demo seg-demo--clean">
      <div className="seg-demo__card">
        <div className="seg-demo__row">
          <span className="seg-demo__label" id={`${id}-dashboard`}>Dashboard</span>
          <SegmentedControl aria-labelledby={`${id}-dashboard`} defaultValue="overview" options={[
            { value: "overview", label: "Overview" },
            { value: "analytics", label: "Analytics" },
            { value: "reports", label: "Reports" },
            { value: "notifications", label: "Notifications", count: 3 },
          ]} />
        </div>
        <div className="seg-demo__row">
          <span className="seg-demo__label" id={`${id}-layout`}>Layout</span>
          <SegmentedControl aria-labelledby={`${id}-layout`} size="sm" variant="tray" defaultValue="board" options={
            ["List", "Board", "Calendar"].map((label, i) => ({
              value: label.toLowerCase(), label,
              icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[i]} /></svg>,
            }))
          } />
        </div>
        <div className="seg-demo__row">
          <span className="seg-demo__label" id={`${id}-billing`}>Billing</span>
          <SegmentedControl aria-labelledby={`${id}-billing`} variant="underline" defaultValue="yearly" options={[
            { value: "monthly", label: "Monthly" },
            { value: "yearly", label: "Yearly", badge: "Save 20%" },
          ]} />
        </div>
      </div>
    </div>
  );
}
