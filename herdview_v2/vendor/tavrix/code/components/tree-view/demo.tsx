"use client";

import { useId, useState } from "react";
import { TreeView, type TreeNode } from "./index";
import { TreeIcon } from "./icons";

const icon = (name: string) => <TreeIcon name={name} />;
const folder = (id: string, label: string, children: TreeNode[], meta?: string): TreeNode => ({ id, label, icon: icon("folder"), openIcon: icon("openFolder"), children, meta });
const file = (id: string, label: string, name = "file", meta?: string): TreeNode => ({ id, label, icon: icon(name), meta });

const items: TreeNode[] = [
  folder("prompts", "prompts", [file("prompts/system", "system.md"), file("prompts/tools", "tools.md"), file("prompts/style", "style-guide.md")], "3"),
  folder("runs", "runs", [
    folder("runs/418", "run-418", [file("runs/418/report", "report.md", "file", "12 KB"), file("runs/418/sources", "sources.csv", "table", "48 rows"), folder("runs/418/charts", "charts", [file("runs/418/charts/revenue", "revenue-by-region.png")])], "Today"),
    folder("runs/417", "run-417", [file("runs/417/report", "report.md", "file", "9 KB")], "Yesterday"),
    { ...folder("runs/409", "run-409 · archived", []), disabled: true },
  ]),
  folder("memory", "memory", []),
  folder("knowledge", "knowledge", [file("knowledge/pricing", "pricing-2026-competitor-analysis-final-v3-reviewed.pdf", "file", "2.4 MB")]),
  file("agent", "agent.yaml", "code"),
  file("readme", "README.md", "readme"),
];

export function TreeViewDemo() {
  const title = useId();
  const [path, setPath] = useState("Pick a file");
  return (
    <div className="tv-demo tv-demo--clean">
      <div className="tv-demo__card">
        <div className="tv-demo__head"><span className="tv-demo__title" id={title}>Workspace</span><span className="tv-demo__sub">research-agent</span></div>
        <div className="tv-demo__scroll">
          <TreeView items={items} aria-labelledby={title} onSelect={(id, node) => {
            const labels: Record<string, string> = { runs: "runs", "runs/418": "run-418", "runs/417": "run-417", "runs/418/charts": "charts" };
            const parents = id.split("/");
            setPath(parents.map((_, i) => i === parents.length - 1 ? node.label : labels[parents.slice(0, i + 1).join("/")] ?? parents[i]).join(" / "));
          }} />
        </div>
        <div className="tv-demo__foot">{path}</div>
      </div>
    </div>
  );
}
