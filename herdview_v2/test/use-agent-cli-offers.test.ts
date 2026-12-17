/*
 * The pure half of the agent-CLI update offer (learn-orca-paseo-4 ticket 06): `offersFor` decides which agents
 * offer on one read and which agents' day the read uses; `drawnCliRows` lists only agents the host answered for.
 * A cached offer (not due this pass) still stamps that agent's day when it is shown, dismissals stay per version,
 * and a due registry read that failed or was malformed offers nothing and stamps nothing.
 */
import { offersFor, drawnCliRows, type AgentCliOffer, type OfferInputs } from "../src/ui/machines/useAgentCli.ts";
import { EMPTY_MEMORY, UPDATE_OFFER_DAY_MS, remember, type UpdateMemory } from "../src/ui/machines/update-offer.ts";
import type { AgentCliLatestRow, AgentCliRow, AgentName } from "../src/lib/protocol/agent-cli.ts";
import { test } from "node:test";
import assert from "node:assert/strict";

const DAY = UPDATE_OFFER_DAY_MS;
const NOW = 12 * DAY;

const VERSIONS: readonly AgentCliRow[] = [
  { agent: "claude", installed: "2.1.348", missing: false },
  { agent: "codex", installed: "0.178.0", missing: false },
  { agent: "pi", installed: null, missing: true },
];
const latestRow = (agent: AgentName, latest: string | null, lastAttemptAt = NOW): AgentCliLatestRow => ({ agent, latest, at: latest === null ? 0 : NOW, lastAttemptAt });
const answeredWith = (claude: string | null): Record<AgentName, AgentCliLatestRow> => ({
  claude: latestRow("claude", claude),
  codex: latestRow("codex", "0.178.0"),
  pi: latestRow("pi", "1.10.0"),
});
const memory = (over: Partial<UpdateMemory> = {}): UpdateMemory => ({ ...EMPTY_MEMORY, ...over });
const inputs = (over: Partial<OfferInputs> = {}): OfferInputs => ({ versions: VERSIONS, memory: {}, answered: null, due: false, now: NOW, ...over });
const claudeOffer = (offers: readonly AgentCliOffer[]): AgentCliOffer | undefined => offers.find((offer) => offer.agent === "claude");
const rememberOf = (rows: ReadonlyArray<{ agent: AgentName; latest: string | null }>, agent: AgentName) => rows.find((row) => row.agent === agent);

test("a cached offer (not due) is still shown and stamps that agent's day, keeping dismissals", () => {
  const prior = memory({ at: 0, latest: "2.1.351" });
  const decided = offersFor(inputs({ due: false, memory: { claude: prior }, answered: null }));
  const offer = claudeOffer(decided.offers);
  assert.ok(offer !== undefined, "the cached newer latest still offers");
  assert.equal(offer.latest, "2.1.351");
  assert.deepEqual(rememberOf(decided.remember, "claude"), { agent: "claude", latest: "2.1.351" }, "the offered agent's day is stamped");
  const stamped = remember(prior, offer.latest, NOW);
  assert.equal(stamped.at, NOW, "applying the stamp sets at = now");
  assert.equal(stamped.latest, "2.1.351");
  assert.deepEqual(stamped.dismissed, [], "dismissals are kept");

  const kept = memory({ at: 0, latest: "2.1.360", dismissed: ["2.1.351"] });
  const decidedKept = offersFor(inputs({ due: false, memory: { claude: kept }, answered: null }));
  const keptOffer = claudeOffer(decidedKept.offers);
  assert.ok(keptOffer !== undefined, "a different version still offers");
  const keptStamped = remember(kept, keptOffer.latest, NOW);
  assert.equal(keptStamped.at, NOW);
  assert.deepEqual(keptStamped.dismissed, ["2.1.351"], "the old dismissal survives the stamp");
});

test("a dismissed version stays hidden, whether the offer is cached or answered", () => {
  const prior = memory({ at: 0, latest: "2.1.351", dismissed: ["2.1.351"] });
  const cached = offersFor(inputs({ due: false, memory: { claude: prior }, answered: null }));
  assert.equal(claudeOffer(cached.offers), undefined, "not due: the dismissed version does not offer");
  const due = offersFor(inputs({ due: true, memory: { claude: prior }, answered: answeredWith("2.1.351") }));
  assert.equal(claudeOffer(due.offers), undefined, "due: the dismissed version does not offer");
  assert.deepEqual(rememberOf(due.remember, "claude"), { agent: "claude", latest: "2.1.351" }, "the answered check still uses the day, preserving the dismissal via remember");
  assert.deepEqual(remember(prior, "2.1.351", NOW).dismissed, ["2.1.351"]);
});

test("a due registry read that failed or was malformed offers nothing and stamps nothing", () => {
  const prior = memory({ at: 0, latest: "2.1.351" });
  const failed = offersFor(inputs({ due: true, memory: { claude: prior }, answered: null }));
  assert.deepEqual(failed.offers, [], "no offer from a failed read");
  assert.deepEqual(failed.remember, [], "and no day stamped");
  const malformed = offersFor(inputs({ due: true, memory: { claude: prior }, answered: null, now: NOW + 1000 }));
  assert.deepEqual(malformed.offers, []);
  assert.deepEqual(malformed.remember, []);
});

test("a due answered read: a newer latest offers and stamps; an older or equal latest stamps with no offer", () => {
  const newer = offersFor(inputs({ due: true, memory: {}, answered: answeredWith("2.1.351") }));
  const offer = claudeOffer(newer.offers);
  assert.ok(offer !== undefined, "strictly newer offers");
  assert.equal(offer.latest, "2.1.351");
  assert.equal(offer.line, "claude update", "the fixed updater line");
  assert.deepEqual(rememberOf(newer.remember, "claude"), { agent: "claude", latest: "2.1.351" }, "the offered agent's day is stamped");

  const older = offersFor(inputs({ due: true, memory: {}, answered: answeredWith("2.1.300") }));
  assert.equal(claudeOffer(older.offers), undefined, "registry behind the machine is not an offer");
  assert.deepEqual(rememberOf(older.remember, "claude"), { agent: "claude", latest: "2.1.300" }, "the answered check still uses the day");

  const equal = offersFor(inputs({ due: true, memory: {}, answered: answeredWith("2.1.348") }));
  assert.equal(claudeOffer(equal.offers), undefined, "the same version is not an offer");
  assert.deepEqual(rememberOf(equal.remember, "claude"), { agent: "claude", latest: "2.1.348" });
});

test("drawnCliRows lists only the agents the host actually answered for", () => {
  assert.deepEqual(drawnCliRows([]), [], "before any answer (or after a failure) there are no rows");
  assert.deepEqual(drawnCliRows([{ agent: "pi", installed: null, missing: true }]), [{ agent: "pi", installed: null }], "a partial answer draws only what it named");
  assert.deepEqual(drawnCliRows(VERSIONS), [
    { agent: "claude", installed: "2.1.348" },
    { agent: "codex", installed: "0.178.0" },
    { agent: "pi", installed: null },
  ]);
});
