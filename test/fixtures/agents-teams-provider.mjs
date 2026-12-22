// Offline model for the Teams E2E (test/agents-plugin-e2e.test.ts, "a Lead and one Peer take a
// task through the gate into main"). The script is agents-teams-script.mjs, apart, and pure.
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";

import { script } from "./agents-teams-script.mjs";

export default function activate(pi) {
  const root = process.env.HG_TEST_AGENTS_PROVIDER;
  const cli = process.env.HG_TEST_HERDGATE_CLI;
  const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  const note = (event, fields) => appendFileSync(join(root, "events.jsonl"), JSON.stringify({ event, ...fields }) + "\n");
  pi.registerProvider("hg-agents-fixture", {
    api: "openai-completions", apiKey: "dummy", baseUrl: "https://no-network.invalid",
    models: [{ id: "test", name: "test", input: ["text"], reasoning: false, cost, contextWindow: 128000, maxTokens: 4096 }],
    streamSimple(model, context, options) {
      const messages = context.messages;
      const at = messages.findLastIndex(row => row.role === "user" || row.role === "custom");
      const content = messages[at]?.content;
      const text = typeof content === "string" ? content : content?.filter(x => x.type === "text").map(x => x.text).join("\n") ?? "";
      // How far this turn has got: the assistant messages since its prompt (each tool call is one).
      const step = messages.slice(at + 1).filter(row => row.role === "assistant").length;
      const plan = script(text, step, { root, cli });
      const pane = process.env.HERDR_PANE_ID;
      note("call", { pane, step, script: plan.command ? "command" : plan.text, text: text.slice(0, 160), cwd: process.cwd() });
      const stream = createAssistantMessageEventStream();
      const data = { role: "assistant", api: model.api, provider: model.provider, model: model.id, stopReason: "stop", timestamp: Date.now(),
        usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost }, content: [] };
      stream.push({ type: "start", partial: data });
      const timer = setInterval(() => {
        const aborted = options?.signal?.aborted === true;
        clearInterval(timer);
        const reason = aborted ? "aborted" : plan.command ? "toolUse" : "stop";
        const reply = { ...data, stopReason: reason, content: aborted ? [] : plan.command
          ? [{ type: "toolCall", id: `teams-${step}`, name: "bash", arguments: { command: plan.command } }]
          : [{ type: "text", text: plan.text }] };
        stream.push(aborted ? { type: "error", reason: "aborted", error: reply } : { type: "done", reason, message: reply });
        stream.end(reply);
        note("result", { pane, aborted, reason });
      }, 100);
      return stream;
    },
  });
}
