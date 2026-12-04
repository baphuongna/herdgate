/* Adapted from Affect UI (components/code-block-clean demo), MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { CodeBlock } from "./index";
import "./demo.css";

const reviewer = `import { defineAgent } from "@acme/agents";

export const reviewer = defineAgent({
  name: "Code reviewer",
  model: "claude-opus",
  tools: ["github", "linear"],
  // Ask before anything leaves the repo
  approval: { required: true, timeout: "2h" },
  maxSteps: 24,
});`;

const commands = `npm install @acme/agents
npx acme run reviewer --watch`;

/** The preview from the upstream page: an annotated source file and a short shell snippet. */
export function CodeBlockDemo() {
  return (
    <div className="codeb-demo">
      <CodeBlock
        code={reviewer}
        language="ts"
        filename="agents/reviewer.ts"
        showLineNumbers
        highlightLines={[8, 9]}
      />
      <CodeBlock code={commands} language="bash" />
    </div>
  );
}

export default CodeBlockDemo;
