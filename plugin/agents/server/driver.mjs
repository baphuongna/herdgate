// `AgentDriver` (herdgate-teams 02 §4): everything that depends on which agent runs in a member's
// pane, behind one seam. The controller asks the driver of a record (`driverOf(worker)`) how to
// launch it, whether a Herdr agent is it, where its conversation is, what a turn's outcome was,
// and how to deliver a prompt or interrupt it. Only Pi exists today; the Claude driver (step 3)
// adds an object of the same shape and an entry in `DRIVERS`.
//
// Not yet part of the shape, because nothing calls them before step 2–3: `classifyError` (Pi's is
// inside `outcome`, transcript.mjs), `contextUse`, `safeWaitMs`, `installHooks`, `setModel`.
import { adoptPrompt, beforePrompt, matchingSession, outcome, savedSession } from "./transcript.mjs";

/** Pi's tools for a read-only role: `--tools` is an allowlist, and `--no-mcp` drops every MCP server too (05 R10). */
const READ_ONLY_TOOLS = "read,grep,find,ls";

export const piDriver = {
  kind: "pi",

  /** The agent arguments after `herdr agent start … --`, and the environment it should get (none: Herdr's `agent start` passes no env). */
  launch({ id, sessionDir, session, model, thinking, readOnly, appendSystemPrompt = null }) {
    return {
      args: ["--session-dir", sessionDir, ...(session ? ["--session", session] : ["--session-id", id]),
        ...(model ? ["--model", model] : []), ...(thinking ? ["--thinking", thinking] : []),
        // A read-only role gets no MCP server either: `--tools` limits Pi's own tools only, and an MCP tool
        // (a VPS, DNS or billing API) is not read-only (05 R10). A handoff launches as it always has (T11).
        ...(readOnly ? ["--no-mcp", "--tools", READ_ONLY_TOOLS] : []),
        // A team member's memory pack (herdgate-teams 04 §4): a file Pi appends to its system prompt.
        ...(appendSystemPrompt ? ["--append-system-prompt", appendSystemPrompt] : [])],
      env: {},
      sessionId: session ? undefined : id,
    };
  },

  /** Whether a Herdr agent entry is this member's own Pi: its name, its kind and its conversation. */
  identifies(agent, member, state) {
    return Boolean(agent) && agent.name === member.name && agent.agent === "pi" && matchingSession(agent, member, state);
  },

  /** The member's saved conversation file, or `null` while Pi has persisted none. */
  locateTranscript(state, member) {
    try { return savedSession(state, member.id); } catch { return null; }
  },

  /** The proof taken just before a prompt leaves, which the turn's outcome is later read against. */
  proofBefore(state, member, text) { return beforePrompt(state, member.id, text); },
  /** The proof of a turn typed by hand in the pane, built back from the conversation, or `null`. */
  adoptTurn(state, member) { return adoptPrompt(state, member.id); },
  /** The outcome of the turn `proof` started (reply, interruption, provider error…), or `null` while unreadable. */
  outcome(state, member, proof, progress) { return outcome(state, member.id, proof, progress); },

  /** Submit a prompt at a turn boundary and confirm Herdr delivered it to this member's own Pi; the live agent entry. */
  async deliver(herdr, member, text, state) {
    // The unique live name is resolved by Herdr again at send time. A pane ID alone would also
    // address a different process in a reused pane. Herdr 0.9.5 accepts no `--` for this command.
    const { agent } = await herdr.json(["agent", "prompt", member.name, text], 9_000);
    if (agent?.terminal_id !== member.terminalId || !piDriver.identifies(agent, member, state)) throw new Error("Herdr did not confirm the prompt target");
    return agent;
  },

  /** How long a blocking `ask` waits for its answer before it returns `pending` (herdgate-teams 03 §3.3). */
  safeWaitMs: 90_000,

  /** Pi's interrupt key. */
  interruptKeys: ["esc"],
  async interrupt(herdr, member) { await herdr.json(["agent", "send-keys", member.name, ...piDriver.interruptKeys]); },
};

const DRIVERS = { pi: piDriver };

/** The driver of a member record; a record without `kind` is a Pi, as every record before step 3. */
export function driverOf(member) {
  const driver = DRIVERS[member?.kind ?? "pi"];
  if (!driver) throw new Error(`No agent driver for ${member.kind}`);
  return driver;
}
