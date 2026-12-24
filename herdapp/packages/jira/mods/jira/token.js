// Where the token comes from, in order: the variable `tokenEnv` in Herdr's own environment; the
// same variable in a login shell (a Herdr started from the desktop has none of the shell's); then
// the program `tokenCommand` names, which prints it — a keyring's own CLI. The token is only ever
// read from a program's output, is kept in memory, and is never logged, shown or written.
//
// Pure of herdr: `read()` takes Herdr's `exec` and sh.js's `sh`, so node can test it with fakes.

const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;
export const TOKEN_TIMEOUT = 8000;

export const validEnvName = (name) => typeof name === "string" && ENV_NAME.test(name);

// A login shell's command printing $NAME between two RS (0x1e) marks, so whatever the profile
// prints (a banner, an instant prompt) can be told apart from the value. Only for a validated
// name: nothing else may go into the script.
export function printVarScript(name) {
  if (!validEnvName(name)) throw new Error("bad variable name");
  return `printf '\\036%s\\036' "\${${name}}"`;
}

// The value between the marks (or, unmarked, the whole output trimmed).
export function extractValue(stdout, marked) {
  const s = String(stdout ?? "");
  if (!marked) return s.trim() || null;
  const a = s.indexOf("\x1e"), b = s.lastIndexOf("\x1e");
  if (a < 0 || b <= a) return null;
  return s.slice(a + 1, b).trim() || null;
}

// The lookups in order. `shell`: run through sh() (a login shell, `sh -lc`). Everything else is
// a program and its arguments, with no shell between. `source` is what the panel says about where
// a token came from — never the token.
export function plan(config) {
  const out = [];
  if (validEnvName(config.tokenEnv)) {
    out.push({ cmd: "printenv", args: [config.tokenEnv], marked: false, source: `$${config.tokenEnv}` });
    out.push({ shell: true, args: ["-lc", printVarScript(config.tokenEnv)], marked: true, source: `$${config.tokenEnv} (login shell)` });
  }
  if (Array.isArray(config.tokenCommand) && config.tokenCommand.length) {
    const [cmd, ...args] = config.tokenCommand;
    out.push({ cmd, args, marked: false, source: config.tokenCommand.join(" ") });
  }
  return out;
}

// Runs the lookups until one prints something: { value, source }, or null. A program that cannot
// start (not installed, not on this platform) is skipped, not failed: the next place is asked.
// `skip`: token values Jira refused before. They are kept as a fallback — a newer one from
// another source wins, but a token that is the only one is tried again.
export async function read(config, { exec, sh, timeout = TOKEN_TIMEOUT, skip = new Set() }) {
  let fallback = null;
  for (const step of plan(config)) {
    let r;
    try {
      r = step.shell ? await sh(step.args, { timeout }) : await exec(step.cmd, step.args, { timeout });
    } catch {
      continue;
    }
    // Only stdout is read: a failing token command may print the secret to stderr.
    const value = r.code === 0 ? extractValue(r.stdout, step.marked) : null;
    if (!value) continue;
    if (!skip.has(value)) return { value, source: step.source };
    fallback ??= { value, source: step.source };
  }
  return fallback;
}
