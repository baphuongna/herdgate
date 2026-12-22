// Talking to the herdgate CLI, in one place: which `herdgate` to run, how long to wait, and what
// an answer means. A mod cannot import from another, so this is this mod's own; `sh()` is
// gate.js, the `exec("sh", ...)` that also works on Windows.
//
// Where the CLI is: `herdgate` on the PATH (the desktop session's, which is not a shell's startup
// PATH), then the places a global install lands. A release ships `bin/herdgate.mjs`, which runs
// under node; that is the last resort, and the panel says which of the two it used.
import { exec, home } from "herdr";
import { sh } from "./gate.js";

// The CLI answers in a second or two; a machine whose publisher is asleep can hang. Long enough
// for a cold Node start, short enough that the panel never looks dead.
const TIMEOUT = 12_000;
const BINS = [`${home()}/.local/bin`, `${home()}/.npm-global/bin`, `${home()}/.bun/bin`, "/usr/local/bin", "/usr/bin"];
const EXES = ["herdgate", "herdgate.cmd"];
const TREES = [`${home()}/.local/share/herdgate`, `${home()}/.npm-global/lib/node_modules/@bom0792/herdgate`,
  "/usr/local/lib/node_modules/@bom0792/herdgate"];

// One program and its own arguments, so nothing a worker is called can change what runs. `--owner`
// is what makes this read the machine instead of a pane: without a Herdr pane of its own, the CLI
// would otherwise refuse with "run this from inside the calling agent's Herdr pane", and with one
// it would answer for that one pane (see owner.mjs in the plugin).
const BY_PATH = 'p=$1; c=$2; shift 2; exec "$p" agents "$c" --owner --json "$@"';
const BY_NODE = 'n=$1; e=$2; c=$3; shift 3; exec "$n" "$e" agents "$c" --owner --json "$@"';

// Answered once per run of the mod: a search for the CLI costs a dozen `exec`s, which must not
// happen on every read. A failure is remembered too, so a machine without herdgate asks once.
let found;
async function where() {
  if (found !== undefined) return found;
  for (const dir of BINS) {
    for (const name of EXES) {
      const exe = `${dir}/${name}`;
      const r = await exec(exe, ["--version"], { timeout: 6_000 }).catch(() => null);
      if (r?.code === 0) { found = { via: "path", exe }; return found; }
    }
  }
  for (const tree of TREES) {
    const entry = `${tree}/bin/herdgate.mjs`;
    const r = await exec("node", [entry, "--version"], { timeout: 6_000 }).catch(() => null);
    if (r?.code === 0) { found = { via: "node", entry }; return found; }
  }
  found = null;
  return found;
}

// The CLI in its own process: this panel never reads a terminal, and nothing it shows is guessed.
// `on` is a space's machine; null is this computer. A machine without herdgate installed is a fact
// to show, not an error to throw at the person.
export async function agents(command, on = null, flags = []) {
  const at = await where();
  if (!at) return { ok: false, why: "herdgate is not installed on this machine" };
  const args = at.via === "path"
    ? ["-c", BY_PATH, "sh", at.exe, command, ...flags]
    : ["-c", BY_NODE, "sh", "node", at.entry, command, ...flags];
  let result;
  try {
    result = await sh(args, { timeout: TIMEOUT, on });
  } catch (error) {
    return { ok: false, why: explain(error) };
  }
  return read(result);
}

// The same CLI, as a program to start in a terminal: the report and the trace are the CLI's own
// text, so a pane runs exactly what this machine has, by path — a terminal's PATH is not this
// process's, and a bare `herdgate` there is a program it cannot find (exit 127). `--owner` again:
// a terminal opened here has no Herdr pane either.
export async function command(verb, id) {
  const at = await where();
  if (!at) return null;
  const argv = at.via === "path" ? [at.exe] : ["node", at.entry];
  return [...argv, "agents", verb, String(id), "--owner"];
}

// What an answer means: the JSON the CLI prints, or the reason there is none.
function read(result) {
  const text = (result?.stdout ?? "").trim();
  if (!text) {
    const said = (result?.stderr ?? "").trim().split("\n").filter(Boolean)[0] ?? "";
    return { ok: false, why: said || (result?.code ? `herdgate exited ${result.code}` : "herdgate said nothing") };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, why: "herdgate did not answer with JSON" };
  }
}

// The line the panel shows when it cannot read: short, and it says what to do about it.
function explain(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/not found|ENOENT|no such file/i.test(message)) return "herdgate is not installed on this machine";
  return message.split("\n")[0];
}
