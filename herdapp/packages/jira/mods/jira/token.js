// Where the token comes from, in order: the variable `tokenEnv` in Herdr's own environment; the
// same variable in the Windows user environment (PowerShell, on Windows); the same variable in a
// login shell (a Herdr started from the desktop has none of the shell's); then the program
// `tokenCommand` names, which prints it — a keyring's own CLI; then a token written in the env of
// the MCP server the settings name (`mcp: { file, server }`, read with `readFile`). The token is
// only ever read from a program's output or a config file, is kept in memory, and is never
// logged, shown or written.
//
// Pure of herdr: `read()` takes Herdr's `exec`, sh.js's `sh` and `readTextFile`, so node can test
// it with fakes.
import { tokenValue } from "./mcp.js";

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

// PowerShell's look at the variable, Herdr's process environment first, then the user's (set
// with setx after Herdr started is only there). Empty when neither has it.
export function winVarScript(name) {
  if (!validEnvName(name)) throw new Error("bad variable name");
  return `$v=[Environment]::GetEnvironmentVariable('${name}'); if ($null -eq $v) { $v=[Environment]::GetEnvironmentVariable('${name}','User') }; [Console]::Write($v)`;
}

// The value between the marks (or, unmarked, the whole output trimmed).
export function extractValue(stdout, marked) {
  const s = String(stdout ?? "");
  if (!marked) return s.trim() || null;
  const a = s.indexOf("\x1e"), b = s.lastIndexOf("\x1e");
  if (a < 0 || b <= a) return null;
  return s.slice(a + 1, b).trim() || null;
}

// The file's name, for the source the panel says a token came from.
const baseName = (path) => String(path ?? "").split(/[\\/]/).filter(Boolean).pop() ?? String(path ?? "");
export const mcpSource = (mcp) => `${mcp.server} (${baseName(mcp.file)})`;

// The lookups in order. `shell`: run through sh() (a login shell, `sh -lc`). `mcp`: the token
// written in the MCP server's env in the settings' config file (read() reads it). Everything else
// is a program and its arguments, with no shell between. `source` is what the panel says about
// where a token came from — never the token.
export function plan(config, platform = "") {
  const out = [];
  if (validEnvName(config.tokenEnv)) {
    out.push({ cmd: "printenv", args: [config.tokenEnv], marked: false, source: `$${config.tokenEnv}` });
    if (platform === "windows") {
      out.push({ cmd: "powershell.exe", args: ["-NoProfile", "-NonInteractive", "-Command", winVarScript(config.tokenEnv)], marked: false, source: `$${config.tokenEnv} (Windows environment)` });
    }
    out.push({ shell: true, args: ["-lc", printVarScript(config.tokenEnv)], marked: true, source: `$${config.tokenEnv} (login shell)` });
  }
  if (Array.isArray(config.tokenCommand) && config.tokenCommand.length) {
    const [cmd, ...args] = config.tokenCommand;
    out.push({ cmd, args, marked: false, source: config.tokenCommand.join(" ") });
  }
  if (config.mcp?.file && config.mcp?.server) {
    out.push({ mcp: true, marked: false, source: mcpSource(config.mcp) });
  }
  return out;
}

// Runs the lookups until one prints something: { value, source }, or null. A program that cannot
// start (not installed, not on this platform) is skipped, not failed: the next place is asked.
// `skip`: token values Jira refused before. They are kept as a fallback — a newer one from
// another source wins, but a token that is the only one is tried again.
export async function read(config, { exec, sh, readFile, platform = "", timeout = TOKEN_TIMEOUT, skip = new Set() }) {
  let fallback = null;
  for (const step of plan(config, platform)) {
    let value = null;
    if (step.mcp) {
      try {
        const text = readFile ? await readFile(config.mcp.file) : null;
        value = typeof text === "string" ? tokenValue(text, config.mcp.server, config.tokenEnv, config.mcp.file) : null;
      } catch {
        continue;
      }
    } else {
      let r;
      try {
        r = step.shell ? await sh(step.args, { timeout }) : await exec(step.cmd, step.args, { timeout });
      } catch {
        continue;
      }
      // Only stdout is read: a failing token command may print the secret to stderr.
      value = r.code === 0 ? extractValue(r.stdout, step.marked) : null;
    }
    if (!value) continue;
    if (!skip.has(value)) return { value, source: step.source };
    fallback ??= { value, source: step.source };
  }
  return fallback;
}
