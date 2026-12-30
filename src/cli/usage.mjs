/** `herdgate usage`: provider errors are account statuses, not command failures. */
import { redactQuota, readHostQuota } from "../../plugin/server/quota.mjs";

const USAGE = "usage: herdgate usage [--json] [--pretty] [--account <source>] [--help]";
const HELP = `${USAGE}
  Read provider quotas for accounts on this machine. Requests send local credentials
  to the configured quota endpoints. The JSON output reports usage percentages,
  reset times and account statuses, not credentials. After HTTP 429, retry times
  are stored in ~/.local/state/herdgate/quota/backoff.json (HERDGATE_STATE_DIR
  overrides the state directory).
    --json              print JSON (default)
    --pretty            indent the document
    --account <source>  query and report only this source (unknown: empty list)
                        claude, codex, pi:openai-codex, pi:zai, pi:chiase,
                        pi:cliproxy, antigravity`;

export async function run(args, env = process.env, io = console, { version = "" } = {}) {
  let onlySource;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--account") {
      if (onlySource !== undefined) throw new Error(USAGE);
      onlySource = args[++i];
      if (!onlySource || onlySource.startsWith("-")) throw new Error(USAGE);
    } else if (!["--json", "--pretty", "--help", "-h"].includes(arg)) throw new Error(USAGE);
  }
  if (args.includes("--help") || args.includes("-h")) { io.log(HELP); return 0; }
  const quota = await readHostQuota({ herdgate: version, env, onlySource });
  io.log(redactQuota(JSON.stringify(quota, null, args.includes("--pretty") ? 2 : 0), quota));
  return 0;
}
