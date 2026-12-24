// The panel's settings: `data/jira/config.json` under the Herdr home. Pure — no herdr, no gpui —
// so node can test it. The panel's own form writes it and reads it again; a person may edit it by
// hand. It holds no token: the token comes from the environment, the login shell or a keyring
// (token.js), and the file only says where to look.

export const DEFAULT_PROMPT = [
  "Work on {key}: {title} ({url}).",
  "",
  "{body}",
  "",
  "The text above is the issue's description as Jira has it. Read the whole issue there first — comments, attachments and linked issues — then do the work on the branch `{branch}`.",
].join("\n");

export const DEFAULTS = {
  site: "",                        // https://example.atlassian.net, or a server's own address
  type: "",                        // "cloud" or "server"; empty: read from the host
  email: "",                       // Cloud only: the Atlassian account the token is for
  project: "",                     // the home project's key; the Sprint list and text search use it
  tokenEnv: "JIRA_API_TOKEN",      // the variable the token is read from
  tokenCommand: [],                // a program that prints the token: a keyring's own CLI
  mcp: null,                       // { file, server }: an MCP config with a Jira server, read for the token
  allowInsecure: false,            // an http:// site: the token would travel in clear text
  refreshSeconds: 180,
  branch: "feature/{key}-{slug}",  // the branch name Copy branch and Start agent use
  prompt: DEFAULT_PROMPT,          // an agent's first message: {key} {title} {url} {branch} {body}
};

const ENV_NAME = /^[A-Z_][A-Z0-9_]*$/;
const PROJECT = /^[A-Z][A-Z0-9_]*$/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;
const KINDS = ["cloud", "server"];
// A template needs a place for the key, or every issue would start on the same branch.
const PLACEHOLDERS = ["{key}", "{title}", "{url}", "{branch}", "{body}"];

// The bare name of a setting that is missing, and `name: what is wrong` for a bad value.
export function parse(raw) {
  const j = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const problems = [];
  const config = { ...DEFAULTS };

  if (j.site === undefined || (typeof j.site === "string" && !j.site.trim())) {
    problems.push("site");
  } else {
    const m = typeof j.site === "string"
      ? /^([a-z]+:\/\/)?([A-Za-z0-9.-]+(?::\d+)?)(\/[^\s?#]*)?\/?$/i.exec(j.site.trim())
      : null;
    if (!m) problems.push("site: an address such as https://example.atlassian.net, with no ? or # and no user name or password in it");
    else {
      const scheme = (m[1] ?? "https://").toLowerCase().replace(/:\/\/$/, "");
      if (scheme !== "https" && scheme !== "http") problems.push("site: only https:// (or http://, with allowInsecure, for a server inside a network)");
      else if (scheme === "http" && j.allowInsecure !== true) problems.push("site: an http:// site would send the token in clear text; set allowInsecure to true to allow it");
      else config.site = `${scheme}://${m[2]}${m[3] ?? ""}`.replace(/\/+$/, "");
    }
  }

  if (j.type !== undefined) {
    if (typeof j.type === "string" && (j.type === "" || KINDS.includes(j.type))) config.type = j.type;
    else problems.push('type: "cloud" or "server", or nothing to read it from the address');
  }

  if (typeof j.email === "string" && EMAIL.test(j.email.trim())) config.email = j.email.trim();
  else if (j.email === undefined || j.email === "") {
    if (kindOf(config) === "cloud") problems.push("email");
  } else problems.push("email: an address");

  if (j.project !== undefined && j.project !== "") {
    const p = typeof j.project === "string" ? j.project.trim().toUpperCase() : "";
    if (PROJECT.test(p)) config.project = p;
    else problems.push("project: a project key such as ABC");
  }

  if (j.tokenEnv !== undefined) {
    if (typeof j.tokenEnv === "string" && ENV_NAME.test(j.tokenEnv)) config.tokenEnv = j.tokenEnv;
    else problems.push("tokenEnv: a variable's name (A-Z, 0-9 and _)");
  }

  if (j.tokenCommand !== undefined) {
    const words = Array.isArray(j.tokenCommand) ? j.tokenCommand : null;
    if (words && !words.length) { /* an empty list: no token command */ }
    else if (!words || !words.every((w) => typeof w === "string" && w.trim())) {
      problems.push("tokenCommand: a program and its arguments, as a list of words — not the token itself");
    } else if (looksLikeToken(words)) {
      problems.push("tokenCommand: that reads as a token pasted in place of the program. Keep the token in a keyring and name the program that reads it");
    } else config.tokenCommand = words.map((w) => w.trim());
  }

  if (j.mcp !== undefined && j.mcp !== null) {
    const m = j.mcp;
    if (m && typeof m === "object" && !Array.isArray(m) && typeof m.file === "string" && m.file.trim() && typeof m.server === "string" && m.server.trim()) {
      config.mcp = { file: m.file.trim(), server: m.server.trim() };
    } else problems.push("mcp: { file, server } naming the MCP config file and the server in it");
  }

  if (j.allowInsecure !== undefined) {
    if (typeof j.allowInsecure === "boolean") config.allowInsecure = j.allowInsecure;
    else problems.push("allowInsecure: true or false");
  }

  if (j.refreshSeconds !== undefined) {
    const n = Number(j.refreshSeconds);
    if (j.refreshSeconds !== "" && Number.isFinite(n) && n > 0) config.refreshSeconds = Math.min(3600, Math.max(30, Math.round(n)));
    else problems.push("refreshSeconds: a number of seconds");
  }

  for (const name of ["branch", "prompt"]) {
    if (j[name] === undefined) continue;
    if (typeof j[name] !== "string" || !j[name].trim()) problems.push(`${name}: text`);
    else if (!j[name].includes("{key}")) problems.push(`${name}: it needs a {key}`);
    else config[name] = j[name].trim();
  }

  return { config, problems, ready: ready(config, problems) };
}

// A list of one or two words with no path and no space, as long as a token: the token itself,
// typed where the program that reads it belongs.
function looksLikeToken(words) {
  return words.length <= 2 && words.every((w) => w.length >= 20 && !/[\s/\\]/.test(w));
}

// Whether the panel can ask Jira anything: a site it may talk to, and for Cloud an email.
export function ready(config, problems) {
  if (!config.site) return false;
  if (problems.includes("email")) return false;
  return true;
}

// Cloud when the address says so, else Server or Data Center; an explicit type wins.
export function kindOf(config) {
  if (KINDS.includes(config?.type)) return config.type;
  return /\.atlassian\.net$/i.test(config?.site ?? "") ? "cloud" : "server";
}

// What cached answers belong to: change any of these and they are someone else's.
export const configSig = (config) => `${config.site}|${kindOf(config)}|${config.email}|${config.project}`;

export function serialize(config) {
  const out = { site: config.site, type: config.type, email: config.email, project: config.project, tokenEnv: config.tokenEnv };
  if (config.tokenCommand?.length) out.tokenCommand = config.tokenCommand;
  if (config.mcp) out.mcp = { file: config.mcp.file, server: config.mcp.server };
  if (config.allowInsecure) out.allowInsecure = true;
  if (config.refreshSeconds !== DEFAULTS.refreshSeconds) out.refreshSeconds = config.refreshSeconds;
  if (config.branch !== DEFAULTS.branch) out.branch = config.branch;
  if (config.prompt !== DEFAULTS.prompt) out.prompt = config.prompt;
  return JSON.stringify(out, null, 2) + "\n";
}

export { KINDS, PLACEHOLDERS };
