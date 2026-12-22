// The script of the Teams E2E's offline model (test/fixtures/agents-teams-script.mjs), read without a Pi:
// chosen by the prompt's text and by how far the turn has got.
import assert from "node:assert/strict";
import test from "node:test";
import { script } from "./fixtures/agents-teams-script.mjs";

const ctx = { root: "/tmp/hg-fixture", cli: "/repo/bin/herdgate.mjs" };
const gate = "Task fix (hg-handoff-1234) passed the gate: 1 commit(s), 1 file(s) in scope, unit green on a trial merge into team/t1/int. Accept it with: herdgate agents verdict hg-handoff-1234 accept";

test("a Lead hands one task to a Peer on its brief, then yields; on the gate's message it accepts, integrates, and answers CANDIDATE", () => {
  const brief = "You are a herdgate team Lead: … HG_TEAMS_LEAD_HANDOFF hand the task to one Peer, then yield";
  assert.match(script(brief, 0, ctx).command ?? "", /^node '\/repo\/bin\/herdgate\.mjs' agents 'handoff' '--task' 'fix' '--scope' 'src\/auth\/\*\*' '--model' 'hg-agents-fixture\/test' 'HG_TEAMS_PEER_EDIT: [^']*' --json >'\/tmp\/hg-fixture\/lead-handoff\.json' 2>&1$/);
  assert.deepEqual(script(brief, 1, ctx), { text: "HG_LEAD_YIELDED" });
  assert.match(script(gate, 0, ctx).command ?? "", / agents 'verdict' 'hg-handoff-1234' 'accept' --json >'\/tmp\/hg-fixture\/lead-verdict\.json' 2>&1$/);
  assert.match(script(gate, 1, ctx).command ?? "", / agents 'integrate' --json >'\/tmp\/hg-fixture\/lead-integrate\.json' 2>&1$/);
  assert.match(script(gate, 2, ctx).text ?? "", /^CANDIDATE /);
});

test("a Peer commits one file inside its scope, then answers CANDIDATE; any other turn is a plain reply", () => {
  const peerBrief = "Continue the handoff within the scope … HG_TEAMS_PEER_EDIT: create src/auth/ok.txt containing ok";
  assert.match(script(peerBrief, 0, ctx).command ?? "", /^printf 'ok\\n' > src\/auth\/ok\.txt && git add src\/auth\/ok\.txt && git -c user\.name=peer -c user\.email=peer@example\.invalid -c commit\.gpgsign=false commit -qm 'auth: ok\.txt says ok'$/);
  assert.match(script(peerBrief, 1, ctx).text ?? "", /^CANDIDATE /);
  assert.deepEqual(script("[herdgate msg 8267d4ddff92 · from hg-handoff-532ee2fe (peer, team t1) · kind result · label CANDIDATE]", 0, ctx), { text: "HG_NATIVE_REPLY" });
  // The gate's refusal is not the gate's pass: nothing to accept.
  assert.deepEqual(script("The gate refused your CANDIDATE for task fix (1/3 in a row): … verdict accept", 0, ctx), { text: "HG_NATIVE_REPLY" });
});
