/**
 * `herdgate usage` — the provider quota behind each agent on this machine, read here,
 * printed as one JSON document. Exit 0 always: an account that could not be read is a
 * status in the document, not a failure of the command.
 */
import { redactQuota, readHostQuota } from "../plugin/server/quota.mjs";

const HELP = `usage: herdgate usage [--json] [--pretty] [--account <source>] [--help]
  Read the provider quota behind each agent on THIS machine — Claude, Codex, Pi → z.ai
  where their credentials live here — and print one JSON document: an account per
  credential, its windows as percentages and reset times, or the status that says why
  nothing was read. Nothing but labels leaves the machine; the wait after a 429 lives in
  ~/.local/state/herdgate/quota/backoff.json (HERDGATE_STATE_DIR moves it).
    --json              print JSON (the default — the spec names the flag)
    --pretty            indent the document
    --account <source>  only that account (claude, codex, pi:zai, pi:chiase, …)`;

const KNOWN = ["--json", "--pretty", "--account", "--help", "-h"];

/** `herdgate usage`: the document on stdout, exit 0 always. `version` is this herdgate's, from the caller. */
export async function run(args, env = process.env, io = console, { version = "" } = {}) {
  const flags = args.filter(arg => arg.startsWith("-"));
  const unknown = flags.filter(flag => !KNOWN.includes(flag));
  const at = args.indexOf("--account");
  const only = at === -1 ? null : args[at + 1];
  if (unknown.length || (at !== -1 && (!only || only.startsWith("-")))) throw new Error("usage: herdgate usage [--json] [--pretty] [--account <source>]");
  if (flags.includes("--help") || flags.includes("-h")) { io.log(HELP); return 0; }
  const pretty = flags.includes("--pretty");
  const quota = await readHostQuota({ herdgate: version });
  const document = { ...quota, accounts: only === null ? quota.accounts : quota.accounts.filter(account => account.source === only) };
  io.log(redactQuota(JSON.stringify(document, null, pretty ? 2 : 0), quota));
  return 0;
}
