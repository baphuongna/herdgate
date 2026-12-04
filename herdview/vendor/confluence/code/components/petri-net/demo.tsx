/* Local preview rebuilt from the upstream Clean preview's .pn-demo stage. */
"use client";

import { PetriNet, type PetriPlace, type PetriTransition } from "./index";
import "./demo.css";

const places: PetriPlace[] = [
  { id: "api-todo", label: "API to build", col: 0, row: 0, tokens: 1 },
  { id: "ui-todo", label: "UI to build", col: 0, row: 1, tokens: 1 },
  { id: "docs-todo", label: "Docs to write", col: 0, row: 2, tokens: 1 },
  { id: "api-ready", label: "API ready", col: 2, row: 0 },
  { id: "ui-ready", label: "UI ready", col: 2, row: 1 },
  { id: "docs-ready", label: "Docs drafted", col: 2, row: 2 },
  { id: "tested", label: "Tests pass", col: 4, row: 0.5 },
  { id: "approved", label: "Docs approved", col: 4, row: 2 },
  { id: "shipped", label: "Shipped", col: 6, row: 1.25, kind: "end" },
];

const transitions: PetriTransition[] = [
  { id: "build-api", label: "Build API", col: 1, row: 0, inputs: ["api-todo"], outputs: ["api-ready"], agent: { id: "backend-agent", name: "Backend agent", color: "var(--aui-teal, #13b3a0)" } },
  { id: "build-ui", label: "Build UI", col: 1, row: 1, inputs: ["ui-todo"], outputs: ["ui-ready"], agent: { id: "frontend-agent", name: "Frontend agent", color: "var(--aui-pink, #ee3e9e)" } },
  { id: "write-docs", label: "Write docs", col: 1, row: 2, inputs: ["docs-todo"], outputs: ["docs-ready"], agent: { id: "docs-agent", name: "Docs agent", color: "var(--aui-purple, #a651f0)" } },
  { id: "integrate", label: "Integrate", col: 3, row: 0.5, inputs: ["api-ready", "ui-ready"], outputs: ["tested"], agent: { id: "qa-agent", name: "QA agent" } },
  { id: "review", label: "Review docs", col: 3, row: 2, inputs: ["docs-ready"], outputs: ["approved"], agent: { id: "reviewer", name: "Review agent", color: "var(--aui-amber, #e8b000)" } },
  { id: "release", label: "Release", col: 5, row: 1.25, inputs: ["tested", "approved"], outputs: ["shipped"], agent: { id: "release", name: "Release agent", color: "var(--aui-green, #5fc88a)" } },
];

const run: (string | string[])[] = [["build-ui", "write-docs"], "build-api", "integrate", "review", "release"];

export function PetriNetDemo() {
  return (
    <div className="pn-demo">
      <PetriNet name="Ship v2.4" places={places} transitions={transitions} run={run} />
    </div>
  );
}

export default PetriNetDemo;
