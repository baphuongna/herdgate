// `herdgate pi-skills` and `herdgate skills [status | remove]`.
import { syncPiSkills } from "./pi-skills.mjs";
import { printAgentSkillsStatus, removeAgentSkills, syncAgentSkills } from "./skills.mjs";

/** The Pi pack only, with no arguments; with an argument the name is not a command and the help says so. */
export function runPiSkills() {
  syncPiSkills();
}

export async function runSkills(args) {
  // An explicit command reports every failure; automatic setup stays best-effort.
  if (!args.length) {
    const result = await syncAgentSkills();
    if (result.skipped) console.log(`Herdgate: agent skills not synced (${result.skipped}).`);
    else await printAgentSkillsStatus();
  } else if (args.length === 1 && args[0] === "status") await printAgentSkillsStatus();
  else if (args.length === 1 && args[0] === "remove") await removeAgentSkills();
  else throw new Error("usage: herdgate skills [status | remove]");
}
