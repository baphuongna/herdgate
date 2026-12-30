// What the CLI's answer means, as pure functions: the JSON it printed, or the one sentence the
// panel shows instead. Kept apart from gate-cli.js, which imports `herdr` and so cannot be called
// from node's test runner; `wire.test.mjs` covers both by calling them.

// A `herdr` process's answer: its stdout is the JSON the CLI prints, and an empty stdout is a
// refusal or a crash, said by the first line of its stderr.
export function read(result) {
  const text = (result?.stdout ?? "").trim();
  if (!text) {
    // The CLI's own wrapper names itself first ("herdgate: …", "herdgate agents: …"); the panel
    // already says whose answer it is, and the card has one short line for the reason.
    const said = (result?.stderr ?? "").trim().split("\n").filter(Boolean)[0]?.replace(/^herdgate( agents)?: /, "") ?? "";
    // A herdgate older than `--owner` has two refusals, both measured on 0.23.2: outside a Herdr
    // pane it refuses every `agents` command ("Run this from inside the calling agent's Herdr
    // pane"), and inside one parseArgs rejects the flag ("Unknown option '--owner'"). Say what to
    // do about it instead of showing either refusal as the end.
    if (/inside the calling agent's Herdr pane|Unknown option '--owner'/i.test(said))
      return { ok: false, why: "this herdgate is older than the mod: update herdgate" };
    return { ok: false, why: said || (result?.code ? `herdgate exited ${result.code}` : "herdgate said nothing") };
  }
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, why: "herdgate did not answer with JSON" };
  }
}

// The shell script a report or a trace runs inside: `herdr-app` closes a terminal's pane the moment
// its program exits, so the CLI's own text would be gone before a person could read it. The script
// runs the program (`"$@"`, with `sh -c script name program…` naming the program after `$0`) and
// waits for Enter before the pane closes.
export const STAY = '"$@"; printf "\\n(press Enter to close)\\n"; read -r _';
export const stay = (shell, program) => [shell, "-c", STAY, "herdgate", ...program];

// Whether a record is one `ls` names without `-a`: the CLI's own rule (owner.mjs `open`,
// render.mjs), repeated here because the status bar may take the open workers out of the panel's
// `-a` answer instead of running the CLI a second time for them. Pure, so `wire.test.mjs` calls it.
export const isOpen = (worker) => !["closed", "gone"].includes(worker?.status) || worker?.worktree?.state === "kept";

// A `ls -a` answer narrowed to what `ls` prints without `-a`: every record is in it, the open ones
// as above. Anything that is not a `{ workers }` answer is handed back as it came.
export function openOnly(value) {
  if (!value || !Array.isArray(value.workers)) return value;
  return { ...value, workers: value.workers.filter(isOpen) };
}

// The line the panel shows when the program could not be started: short, and it says what to do.
// Narrow an answer for a caller that asked for open workers only. The answer keeps its `all`
// flag so other copies know it still carries the full history. Failures pass through unchanged.
export function scope(answer, all) {
  if (answer?.ok !== true) return answer;
  return { ...answer, value: all ? answer.value : openOnly(answer.value) };
}

export function explain(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/not found|ENOENT|no such file/i.test(message)) return "herdgate is not installed on this machine";
  return message.split("\n")[0];
}
