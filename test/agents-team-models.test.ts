// Ticket 08 A: who picks a team member's model and thinking, and within what — decided by code.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULTS, OWNER, modelFitsKind, pickModel, setKey, validate } from "../plugin/agents/server/teams-config.mjs";
import { memberProfile } from "../plugin/agents/server/control.mjs";

const config = validate({ enabled: true, models: {
  allowed: ["zai/glm-5.4", "chiase/deepseek-4.1-flash", "anthropic/claude-haiku-5-5", "anthropic/claude-sonnet-5-5"],
  max_thinking: "high",
  lead: { pi: { model: "zai/glm-5.4", thinking: "high" }, claude: { model: "anthropic/claude-sonnet-5-5", thinking: "medium" } },
  peer: { pi: { model: "chiase/deepseek-4.1-flash", thinking: "high" }, claude: { model: "anthropic/claude-haiku-5-5", thinking: "low" } },
} });

test("the defaults: no models key keeps today's behaviour (any model, max thinking, no role default)", () => {
  assert.deepEqual(validate({}).models, DEFAULTS.models);
  assert.deepEqual(pickModel(validate({}), { role: "peer", kind: "pi", chooser: "lead" }), { model: null, thinking: null, source: null });
});

test("a role's default per kind, when nobody types one", () => {
  assert.deepEqual(pickModel(config, { role: "peer", kind: "claude", chooser: "lead" }), { model: "anthropic/claude-haiku-5-5", thinking: "low", source: "teams.json" });
  assert.deepEqual(pickModel(config, { role: "lead", kind: "pi", chooser: "supervisor" }), { model: "zai/glm-5.4", thinking: "high", source: "teams.json" });
});

test("a Lead or a Supervisor chooses within models.allowed and models.max_thinking; the owner is bound only by kind", () => {
  assert.deepEqual(pickModel(config, { role: "peer", kind: "pi", model: "zai/glm-5.4", thinking: "low", chooser: "lead" }), { model: "zai/glm-5.4", thinking: "low", source: "lead" });
  assert.throws(() => pickModel(config, { role: "peer", kind: "pi", model: "openai-codex/gpt-6.1-terra", chooser: "lead" }), /not in the owner's models.allowed/);
  assert.throws(() => pickModel(config, { role: "lead", kind: "pi", thinking: "max", chooser: "supervisor" }), /above the owner's models.max_thinking \(high\)/);
  assert.equal(pickModel(config, { role: "lead", kind: "pi", model: "openai-codex/gpt-6.1-terra", thinking: "max", chooser: OWNER }).model, "openai-codex/gpt-6.1-terra");
  assert.throws(() => pickModel(config, { role: "lead", kind: "claude", model: "zai/glm-5.4", chooser: OWNER }), /does not run on claude/);
});

test("kind fit: Claude runs Claude models, Pi runs provider/model", () => {
  assert.equal(modelFitsKind("anthropic/claude-haiku-5-5", "claude"), true);
  assert.equal(modelFitsKind("claude-haiku-5-5", "claude"), true);
  assert.equal(modelFitsKind("zai/glm-5.4", "claude"), false);
  assert.equal(modelFitsKind("zai/glm-5.4", "pi"), true);
  assert.equal(modelFitsKind("glm", "pi"), false);
});

test("teams.json refuses a role default that cannot run on its kind, an unknown level, an unknown key", () => {
  assert.throws(() => validate({ models: { peer: { claude: { model: "zai/glm-5.4" } } } }), /does not run on claude/);
  assert.throws(() => validate({ models: { max_thinking: "huge" } }), /max_thinking is one of/);
  assert.throws(() => validate({ models: { lead: { gemini: {} } } }), /models is/);
  assert.equal(setKey(validate({}), "models.max_thinking", "medium").models.max_thinking, "medium", "config set reaches it");
});

test("memberProfile: a team member's profile comes from pickModel; a Claude member never inherits a Pi profile's model", () => {
  const piProfile = { model: "openai-codex/gpt-6.1-terra", thinking: "high" };
  const peer = { lead: { id: "l" }, config };
  assert.deepEqual(memberProfile(piProfile, peer, { kind: "claude" }), { thinking: "low", model: "anthropic/claude-haiku-5-5", chosenBy: "teams.json" });
  assert.deepEqual(memberProfile(piProfile, peer, {}), { model: "chiase/deepseek-4.1-flash", thinking: "high", chosenBy: "teams.json" });
  assert.throws(() => memberProfile(piProfile, peer, { model: "openai-codex/gpt-6.1-terra" }), /not in the owner's models.allowed/);
  const bare = { lead: { id: "l" }, config: validate({ enabled: true }) };
  assert.deepEqual(memberProfile(piProfile, bare, {}), piProfile, "no teams.json default: a Pi keeps the agents.json profile");
  assert.deepEqual(memberProfile(piProfile, bare, { kind: "claude" }), { thinking: "high" });
  assert.deepEqual(memberProfile(piProfile, { create: { name: "x" }, config }, { model: "zai/glm-5.4", chooser: "supervisor" }).chosenBy, "supervisor");
  assert.deepEqual(memberProfile(piProfile, null, { model: "zai/glm-5.3" }), { model: "zai/glm-5.3", thinking: "high" }, "outside a team, as before");
});

test("kinds: the owner's switch is checked by code before any pane; a kind without a driver cannot be switched on", () => {
  assert.deepEqual(validate({}).kinds, ["pi", "claude", "codex", "agy"]);
  const piOnly = validate({ enabled: true, kinds: ["pi"] });
  assert.throws(() => memberProfile({}, { lead: { id: "l" }, config: piOnly }, { kind: "claude" }), /switched claude off.*no pane was opened/);
  assert.throws(() => memberProfile({}, { lead: { id: "l" }, config: piOnly }, { kind: "agy" }), /switched agy off.*no pane was opened/);
  assert.doesNotThrow(() => memberProfile({}, { lead: { id: "l" }, config: piOnly }, {}));
  assert.deepEqual(validate({ enabled: true, kinds: ["pi", "codex", "agy"] }).kinds, ["pi", "codex", "agy"], "Codex and agy are driven");
  assert.throws(() => validate({ kinds: ["pi", "opencode"] }), /opencode has no herdgate driver yet/);
  assert.throws(() => validate({ kinds: ["gemini"] }), /kinds is a list of/);
  assert.deepEqual(setKey(validate({}), "kinds", '["claude"]').kinds, ["claude"]);
});

test("the Lead's and the Supervisor's cards say what they may pick, from teams.json", async () => {
  const { modelsCard } = await import("../plugin/agents/server/control.mjs");
  const lead = modelsCard(config, "lead");
  assert.match(lead, /kinds you may start: pi, claude, codex, agy/);
  assert.match(lead, /Models you may name: zai\/glm-5.4, chiase\/deepseek-4.1-flash/);
  assert.match(lead, /Thinking at most high/);
  assert.match(lead, /Default for a Peer when you name none — pi: chiase\/deepseek-4.1-flash · high; claude: anthropic\/claude-haiku-5-5 · low/);
  assert.match(modelsCard(config, "supervisor"), /Default for a Lead .* pi: zai\/glm-5.4 · high; claude: anthropic\/claude-sonnet-5-5 · medium/);
  assert.equal(modelsCard(config, "peer"), "");
});
