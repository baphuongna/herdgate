// MCP configs on this machine: where the other tools keep a Jira MCP server (Pi, Claude Code,
// Claude Desktop, Cursor, VS Code, Windsurf, Codex). The setup form's Scan reads them to fill
// what it can — the site (JIRA_URL), the account (JIRA_USERNAME) and the variable the token is in
// (JIRA_PERSONAL_TOKEN, JIRA_API_TOKEN) — and names the server in the settings so token.js can
// read a token written in its env. Pure: no herdr, no fs; panel.js and token.js read the files.
//
// The formats met: Pi and Claude Code's `{"mcpServers": {name: {command, args, env}}}`, Claude
// Code's `projects[dir].mcpServers`, Claude Desktop / Cursor / VS Code's `mcpServers`, opencode's
// `mcp[name]` with `command` an array and `environment`, a bare map of servers, and Codex's
// `[mcp_servers.<name>]` TOML. An `env` given as a list of names (Pi) has no values: only names.

const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;

// The config files to try, in order. Paths under the user's home with forward slashes: Herdr's
// readTextFile takes them on every platform. `platform`: window()?.platform.
export function configFiles(home, platform = "") {
  const h = String(home ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  if (!h) return [];
  const out = [`${h}/.pi/agent/mcp.json`, `${h}/.pi/agent/mcp-adapter.json`, `${h}/.claude.json`, `${h}/.cursor/mcp.json`];
  if (platform === "windows") {
    out.push(`${h}/AppData/Roaming/Claude/claude_desktop_config.json`, `${h}/AppData/Roaming/Code/User/mcp.json`);
  } else if (platform === "darwin") {
    out.push(`${h}/Library/Application Support/Claude/claude_desktop_config.json`, `${h}/Library/Application Support/Code/User/mcp.json`);
  } else {
    out.push(`${h}/.config/Claude/claude_desktop_config.json`, `${h}/.config/Code/User/mcp.json`);
  }
  out.push(`${h}/.config/opencode/opencode.jsonc`, `${h}/.config/opencode/opencode.json`, `${h}/.mya/agent/mcp.json`, `${h}/.codeium/windsurf/mcp_config.json`, `${h}/.codex/config.toml`);
  return out;
}

// A home path made short for a note: `~/.pi/agent/mcp.json`.
export function shortPath(path, home) {
  const h = String(home ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  const p = String(path ?? "").replace(/\\/g, "/");
  return h && p.startsWith(`${h}/`) ? `~/${p.slice(h.length + 1)}` : p;
}

// An env as the configs write it: an object of values, or a list of names (no values).
function cleanEnv(env) {
  const out = {};
  if (Array.isArray(env)) {
    for (const n of env) if (typeof n === "string" && n.trim()) out[n.trim()] = "";
  } else if (env && typeof env === "object") {
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === "string") out[k] = v;
      else if (typeof v === "number" || typeof v === "boolean") out[k] = String(v);
    }
  }
  return out;
}

function serverOf(name, v, where) {
  if (!name || !v || typeof v !== "object" || Array.isArray(v)) return null;
  const words = Array.isArray(v.command) ? v.command.map(String) : null;
  const command = words ? (words[0] ?? "") : typeof v.command === "string" ? v.command : "";
  const args = Array.isArray(v.args) ? v.args.map(String) : words ? words.slice(1) : [];
  const env = cleanEnv(v.env ?? v.environment);
  const url = typeof v.url === "string" ? v.url : "";
  if (!command && !url && !Object.keys(env).length) return null;
  return { name, where: where ?? null, command, args, env, url };
}

// A JSONC text with its comments and trailing commas taken out, so JSON.parse reads opencode's
// config. Strings are left as they are: a `//` inside one is not a comment.
function plainJson(text) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === "\\") j += 2;
        else if (text[j] === '"') break;
        else j++;
      }
      out += text.slice(i, j + 1);
      i = j;
    } else if (c === "/" && n === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && n === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
    } else {
      out += c;
    }
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

// The servers a config file holds, as [name, command, args, env, url]. JSON (or JSONC): `mcpServers`
// (Pi's mcp.json and its older mcp-adapter.json, Claude, Cursor, Claude Desktop, VS Code, Windsurf),
// Claude Code's `projects[*].mcpServers`, opencode's `mcp`, mya's `servers` array, or a bare map of
// servers. A file that is neither (a `.toml`, a broken JSON) is read as Codex's TOML when its name
// says so.
export function serversOf(text, file = "") {
  const s = String(text ?? "");
  if (/\.toml\s*$/i.test(file)) return tomlServers(s);
  let doc;
  try {
    doc = JSON.parse(s);
  } catch {
    try {
      doc = JSON.parse(plainJson(s));
    } catch {
      return /^\s*\[mcp_servers\./m.test(s) ? tomlServers(s) : [];
    }
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return [];
  const out = [];
  const add = (map, where) => {
    if (!map || typeof map !== "object" || Array.isArray(map)) return;
    for (const [name, v] of Object.entries(map)) {
      const server = serverOf(name, v, where);
      if (server) out.push(server);
    }
  };
  add(doc.mcpServers);
  if (Array.isArray(doc.servers)) {
    const map = {};
    for (const v of doc.servers) {
      if (v && typeof v === "object" && typeof v.id === "string") map[v.id] = v;
    }
    add(map);
  }
  if (doc.projects && typeof doc.projects === "object" && !Array.isArray(doc.projects)) {
    for (const [dir, proj] of Object.entries(doc.projects)) {
      if (proj && typeof proj === "object") add(proj.mcpServers, dir);
    }
  }
  if (doc.mcp && typeof doc.mcp === "object" && !Array.isArray(doc.mcp)) {
    // opencode: `{ mcp: { name: { type: "local", command: ["uvx", "..."] } } }`
    const map = {};
    for (const [name, v] of Object.entries(doc.mcp)) {
      if (v && typeof v === "object" && v.enabled !== false) map[name] = v.type === "local" || v.command ? v : {};
    }
    add(map);
  }
  if (!out.length) add(doc);
  return out;
}

// Codex's `~/.codex/config.toml`: `[mcp_servers.<name>]` with command, args, and env as an
// inline table, a `[mcp_servers.<name>.env]` table, or a list of names. A small reader of the
// shapes MCP servers use, not a full TOML parser.
export function tomlServers(text) {
  const byName = new Map();
  let current = null, inEnv = false;
  const lines = String(text ?? "").split(/\r?\n/);
  const unquote = (s) => s.trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
  const parseValue = (v) => {
    const s = v.trim();
    if (s.startsWith("[")) {
      try { return JSON.parse(s.replace(/'/g, '"')); } catch {
        return s.slice(1, -1).split(",").map(unquote).filter(Boolean);
      }
    }
    if (s.startsWith("{")) {
      const env = {};
      for (const part of s.slice(1, -1).split(",")) {
        const eq = part.indexOf("=");
        if (eq < 0) continue;
        env[unquote(part.slice(0, eq))] = unquote(part.slice(eq + 1));
      }
      return env;
    }
    return unquote(s);
  };
  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+#.*$/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const head = /^\[([^\]]+)\]$/.exec(line);
    if (head) {
      const parts = head[1].split(".").map(unquote);
      if (parts[0] !== "mcp_servers" || !parts[1]) { current = null; inEnv = false; continue; }
      current = byName.get(parts[1]);
      if (!current) {
        current = { name: parts[1], where: null, command: "", args: [], env: {}, url: "" };
        byName.set(parts[1], current);
      }
      inEnv = parts[2] === "env";
      continue;
    }
    if (!current) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = unquote(line.slice(0, eq));
    const value = parseValue(line.slice(eq + 1));
    if (inEnv) { if (typeof value === "string") current.env[key] = value; continue; }
    if (key === "command" && typeof value === "string") current.command = value;
    else if (key === "args" && Array.isArray(value)) current.args = value.map(String);
    else if (key === "env") current.env = { ...current.env, ...cleanEnv(value) };
    else if (key === "url" && typeof value === "string") current.url = value;
  }
  return [...byName.values()].filter((s) => s.command || s.url || Object.keys(s.env).length);
}

// Whether a server is one about Jira: a JIRA_ variable in its env, or jira / atlassian in its
// name, command or arguments.
export function isJira(server) {
  if (Object.keys(server.env ?? {}).some((k) => /^JIRA_/i.test(k))) return true;
  return /jira|atlassian/i.test([server.name, server.command, ...(server.args ?? [])].join(" "));
}

// A value that is really a value: a placeholder another tool expands (`${JIRA_TOKEN}`,
// `{env:JIRA_TOKEN}`, `%JIRA_TOKEN%`, `$JIRA_TOKEN`) is not a token.
export function literal(value) {
  const s = String(value ?? "").trim();
  if (!s) return null;
  if (/^\$\{[^}]+\}$/.test(s) || /^\{env:[^}]+\}$/i.test(s) || /^%[A-Z_][A-Z0-9_]*%$/.test(s) || /^\$[A-Z_][A-Z0-9_]*$/.test(s)) return null;
  return s;
}

// The variable a Jira server keeps its token in: the first of these that its env names, a
// non-empty one first.
export const TOKEN_VARS = ["JIRA_PERSONAL_TOKEN", "JIRA_API_TOKEN", "JIRA_TOKEN"];
export function tokenVar(env = {}) {
  const has = (k) => Object.prototype.hasOwnProperty.call(env, k);
  const full = TOKEN_VARS.find((k) => has(k) && literal(env[k]));
  if (full) return full;
  const named = TOKEN_VARS.find(has);
  return named ?? "JIRA_API_TOKEN";
}

// What a Jira MCP server says about the panel's settings: the site (JIRA_URL), the account
// (JIRA_USERNAME), the token's variable, and whether its address wants allowInsecure. The type
// is not taken from the variables: config.js reads it from the address, which is always right.
export function derive(server) {
  const env = server.env ?? {};
  const site = String(env.JIRA_URL ?? "").trim();
  const email = String(env.JIRA_USERNAME ?? "").trim();
  const tokenEnv = tokenVar(env);
  return { site, email, tokenEnv, allowInsecure: /^http:\/\//i.test(site) };
}

// Every Jira server in the config files, with what to fill from each: `[{ path, name, site,
// email, type, tokenEnv, allowInsecure }]`, one per server and site (the first file wins).
export function scan(files) {
  const out = [];
  const seen = new Set();
  for (const f of files ?? []) {
    if (!f || typeof f.text !== "string") continue;
    for (const server of serversOf(f.text, f.path)) {
      if (!isJira(server)) continue;
      const patch = derive(server);
      if (!patch.site) continue;
      const key = `${server.name}\u0000${patch.site}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path: f.path, name: server.name, ...patch });
    }
  }
  return out;
}

// The token written in a server's env in a config file, if one is; a placeholder and an empty
// value are not one. Looks the server up by name, else the first server there with the variable
// (a server renamed by hand still gives its token).
export function tokenValue(text, server, tokenEnv, file = "") {
  if (!ENV_NAME.test(String(tokenEnv ?? ""))) return null;
  const list = serversOf(text, file);
  const hit = list.find((s) => s.name === server && s.env[tokenEnv] !== undefined)
    ?? list.find((s) => s.env[tokenEnv] !== undefined);
  return hit ? literal(hit.env[tokenEnv]) : null;
}
