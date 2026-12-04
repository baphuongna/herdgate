/* Adapted from Affect UI, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";
import { ToolActivity, type ActivityDay, type ActivityTool } from "./index";

const tools: ActivityTool[] = [
  { id: "search", name: "Web search" }, { id: "code", name: "Code runner" },
  { id: "browser", name: "Browser" }, { id: "email", name: "Email" }, { id: "database", name: "Database" },
];
const days: ActivityDay[] = Array.from({ length: 14 }, (_, day) => ({
  label: String(day + 13),
  counts: Object.fromEntries(tools.map((tool, row) => [tool.id, row === 3 || (day + row * 2) % 11 === 0 ? 0 : 12 + ((day * 13 + row * 17) % 46)])),
}));

export function ToolActivityDemo() {
  const [activity, setActivity] = useState(days);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setActivity((previous) => previous.map((day, index) => index === previous.length - 1 ? { ...day, counts: { ...day.counts, search: day.counts.search + 1 } } : day));
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);
  return <div style={{ width: "100%", maxWidth: 500 }}><ToolActivity title="Research agent activity" tools={tools} days={activity} onAction={() => {}} /></div>;
}
