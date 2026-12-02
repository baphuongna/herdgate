// Offline model for the Agents panel E2E. It never calls Herdr, writes a
// receipt, or reports lifecycle state. Hold/release is external test stimulus.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createAssistantMessageEventStream } from "@earendil-works/pi-ai";

export default function activate(pi) {
  const root = process.env.HG_TEST_AGENTS_PROVIDER;
  const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
  const note = (event, fields) => appendFileSync(join(root, "events.jsonl"), JSON.stringify({ event, ...fields }) + "\n");
  pi.registerProvider("hg-agents-fixture", {
    api: "openai-completions", apiKey: "dummy", baseUrl: "https://no-network.invalid",
    models: [{ id: "test", name: "test", input: ["text"], reasoning: false, cost, contextWindow: 128000, maxTokens: 4096 },
      { id: "test2", name: "test2", input: ["text"], reasoning: false, cost, contextWindow: 128000, maxTokens: 4096 }],
    streamSimple(model, context, options) {
      const latest = context.messages.findLast(row => row.role === "user" || row.role === "custom");
      const content = latest?.content;
      const text = typeof content === "string" ? content : content?.filter(x => x.type === "text").map(x => x.text).join("\n");
      const hold = text?.includes("FIXTURE_HOLD");
      const newInput = latest === context.messages.at(-1);
      const delegate = text === "HG_PARENT_DELEGATE" && newInput;
      const returned = text?.startsWith("[herdgate-agents-result]") && text.includes('"reply":"HG_NATIVE_REPLY"');
      const checkpoint = text?.includes("FIXTURE_CRASH_CHECKPOINT");
      // A new request whose brief says so ends the turn the way a provider rate limit does.
      const capped = text?.includes("FIXTURE_PROVIDER_ERROR") && newInput;
      const checkpointStored = checkpoint && context.messages.at(-1)?.role === "toolResult";
      let command = delegate ? readFileSync(join(root, "parent-command"), "utf8") : null;
      const retirePath = join(root, "retire-command");
      if (returned && newInput && existsSync(retirePath)) {
        const payload = JSON.parse(text.slice(text.indexOf("{")));
        const id = /^[0-9a-f-]{36}$/;
        if (payload.role === "handoff" && id.test(payload.workerId) && id.test(payload.requestId)) {
          command = readFileSync(retirePath, "utf8").replace("WORKER_ID", payload.workerId).replace("REQUEST_ID", payload.requestId);
        }
      }
      note("call", { hold, newInput, checkpointStored, capped, model: model.id, text, cwd: process.cwd(), pane: process.env.HERDR_PANE_ID });
      const stream = createAssistantMessageEventStream();
      const data = { role: "assistant", api: model.api, provider: model.provider, model: model.id, stopReason: "stop", timestamp: Date.now(),
        usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost }, content: [] };
      stream.push({ type: "start", partial: data });
      const started = Date.now();
      const timer = setInterval(() => {
        const aborted = options?.signal?.aborted === true;
        if (hold && !aborted && !existsSync(join(root, "release")) && Date.now() - started < 20_000) return;
        if (checkpointStored && !aborted) {
          // Only this private fixture process can die; the test never signals
          // another pane/process by a PID supplied from terminal output.
          if (!existsSync(join(root, "crash-worker")) && Date.now() - started < 20_000) return;
          process.kill(process.pid, "SIGKILL");
          return;
        }
        clearInterval(timer);
        const reason = aborted ? "aborted" : command || checkpoint ? "toolUse" : "stop";
        const reply = { ...data, stopReason: reason, content: aborted ? [] : command
          ? [{ type: "toolCall", id: delegate ? "delegate-fixture" : "retire-fixture", name: "bash", arguments: { command } }]
          : checkpoint ? [{ type: "text", text: "CHECKPOINT_FINDING" }, { type: "toolCall", id: "read-fixture", name: "read", arguments: { path: "README.md" } }]
          : [{ type: "text", text: returned ? "HG_PARENT_RECEIVED" : text === "HG_PARENT_DELEGATE" ? "HG_PARENT_YIELDED" : "HG_NATIVE_REPLY" }] };
        if (capped && !aborted) {
          const failure = { ...data, stopReason: "error", errorMessage: "FIXTURE_RATE_LIMIT", content: [] };
          stream.push({ type: "error", reason: "error", error: failure });
          stream.end(failure);
          note("result", { aborted, capped: true });
          return;
        }
        stream.push(aborted ? { type: "error", reason: "aborted", error: reply } : { type: "done", reason, message: reply });
        stream.end(reply);
        note("result", { aborted });
      }, 100);
      return stream;
    },
  });
}
