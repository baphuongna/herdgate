// The script of the Teams E2E's offline model (agents-teams-provider.mjs): pure, and apart from the provider
// so it is read without Pi (test/agents-teams-fixture.test.ts). Scripted by the text of the turn's prompt and
// by how far the turn has got (the assistant messages since that prompt): a Lead hands one task to a Peer and
// yields; on the gate's message it accepts the task, integrates, and answers CANDIDATE; a Peer edits one file
// in its scope, commits it, and answers CANDIDATE. Every command is a bash tool call Pi runs from inside the
// member's own pane: the model never calls Herdr itself.
import { join } from "node:path";

const LEAD_HANDOFF = "HG_TEAMS_LEAD_HANDOFF";
const PEER_EDIT = "HG_TEAMS_PEER_EDIT";
const quote = (text) => `'${String(text).replaceAll("'", "'\\''")}'`;

/** The command or text of one model call. Pure: nothing is read, so the script is read by reading it. */
export function script(text, step, { root, cli }) {
  const call = (name, args) => `node ${quote(cli)} agents ${args.map(quote).join(" ")} --json >${quote(join(root, name))} 2>&1`;
  const gate = /Task \S+ \([^)]*\) passed the gate/.test(text) ? /\bverdict (\S+) accept/.exec(text) : null;
  if (gate) {
    if (step === 0) return { command: call("lead-verdict.json", ["verdict", gate[1], "accept"]) };
    if (step === 1) return { command: call("lead-integrate.json", ["integrate"]) };
    return { text: "CANDIDATE src/auth/ok.txt says ok on team/t1/int: task fix passed the gate and was accepted." };
  }
  if (text.includes(LEAD_HANDOFF)) {
    if (step === 0) return { command: call("lead-handoff.json", ["handoff", "--task", "fix", "--scope", "src/auth/**", "--model", "hg-agents-fixture/test", `${PEER_EDIT}: create src/auth/ok.txt containing ok`]) };
    return { text: "HG_LEAD_YIELDED" };
  }
  if (text.includes(PEER_EDIT)) {
    if (step === 0) return { command: "printf 'ok\\n' > src/auth/ok.txt && git add src/auth/ok.txt && git -c user.name=peer -c user.email=peer@example.invalid -c commit.gpgsign=false commit -qm 'auth: ok.txt says ok'" };
    return { text: "CANDIDATE src/auth/ok.txt says ok, committed on team/t1/t/fix." };
  }
  return { text: "HG_NATIVE_REPLY" };
}
