/*
 * Agent CLIs on the machine page (learn-orca-paseo-4 ticket 06): which of claude, codex and pi is installed on
 * THIS machine, its version, and the latest version the npm registry publishes. Two RPCs the tui adapter answers
 * itself — never a Herdr call, never a remote machine:
 *
 *   `agent.cli`        — runs `<bin> --version` on this machine (three in parallel, 2 s each) and reads the first
 *                        dotted version out of each answer. A missing binary or an unreadable answer is
 *                        `{ installed: null, missing: true }` — the row says "Not installed", never a guess.
 *   `agent.cliLatest`  — runs `npm view <pkg> version` (15 s each, at most once per agent per 24 h, failures
 *                        included) and answers the measured latest version with the time it was measured. A
 *                        failed read keeps the previous good version and its success time, and records its own
 *                        `lastAttemptAt` so a dead registry is tried again tomorrow, not on every page load.
 *
 * The updater lines are a FIXED table, written here, measured on this machine first (2026-12-17): `claude update`
 * (`claude --help` lists `update|upgrade`), `npm i -g @openai/codex@latest` (npm 10.9.9 present), `pi update self`
 * (`pi update --help`: `self` is the alias for pi, CLI only). Nothing here runs an updater — the page types the
 * line into a pane the person opened, and only after they tap. No version or package name ever comes from the
 * registry into a command line: the table is static, and only `[0-9]+.[0-9]+.[0-9]+` is kept from any answer.
 */
export const AGENT_CLI_METHOD = "agent.cli";
export const AGENT_CLI_LATEST_METHOD = "agent.cliLatest";
export const AGENT_CLI_METHODS = [AGENT_CLI_METHOD, AGENT_CLI_LATEST_METHOD] as const;
export type AgentCliMethod = (typeof AGENT_CLI_METHODS)[number];
export const isAgentCliMethod = (method: string): method is AgentCliMethod => (AGENT_CLI_METHODS as readonly string[]).includes(method);

export const AGENT_NAMES = ["claude", "codex", "pi"] as const;
export type AgentName = (typeof AGENT_NAMES)[number];
const AGENT_SET: ReadonlySet<string> = new Set(AGENT_NAMES);
export const isAgentName = (value: unknown): value is AgentName => typeof value === "string" && AGENT_SET.has(value);

export interface AgentCliRow {
  readonly agent: AgentName;
  /** The measured version, or null when the binary is not installed (or said no version). */
  readonly installed: string | null;
  readonly missing: boolean;
}
export interface AgentCliReply {
  readonly versions: readonly AgentCliRow[];
  /** The time the versions were read (server clock). */
  readonly readAt: number;
}
export interface AgentCliLatestRow {
  readonly agent: AgentName;
  /** The last version the registry answered, or null when it has never answered. */
  readonly latest: string | null;
  /** When `latest` was measured (0 when never). */
  readonly at: number;
  /** When the registry was last asked, success or failure (0 when never). */
  readonly lastAttemptAt: number;
}
export interface AgentCliLatestReply {
  readonly latest: readonly AgentCliLatestRow[];
  /** Whether a registry read ran during this call (the page shows "Checking…" while it waits). */
  readonly checked: boolean;
}

export interface AgentCliSpec {
  /** The binary run for `--version`. */
  readonly bin: string;
  /** The npm package whose `version` is the latest published. */
  readonly pkg: string;
  /** The fixed line the page types when the person taps Update. Never built from a remote value. */
  readonly update: string;
}

/** The fixed table: measured on this machine 2026-12-17. Changing a line is a code change, not a setting. */
export const AGENT_TABLE: Readonly<Record<AgentName, AgentCliSpec>> = {
  claude: { bin: "claude", pkg: "@anthropic-ai/claude-code", update: "claude update" },
  codex: { bin: "codex", pkg: "@openai/codex", update: "npm i -g @openai/codex@latest" },
  pi: { bin: "pi", pkg: "@earendil-works/pi-coding-agent", update: "pi update self" },
};

/** One agent's upgrade? The table's line, or null for a name the table does not know. */
export function updaterLine(agent: string): string | null {
  return isAgentName(agent) ? AGENT_TABLE[agent].update : null;
}

const VERSION_MAX = 64;
// Semver 2.0.0's parts, built without the canonical regex so the parser reads as its own words.
const DIGITS_ONLY = /^\d+$/;
const IDENT_CHARS = /^[0-9A-Za-z-]+$/;
const NUMERIC = (part: string): boolean => DIGITS_ONLY.test(part) && (part === "0" || !part.startsWith("0"));
const buildParts = (part: string): boolean => part.split(".").every((bit) => IDENT_CHARS.test(bit));
const preParts = (part: string): boolean => part
  .split(".")
  .every((bit) => IDENT_CHARS.test(bit) && (NUMERIC(bit) || !DIGITS_ONLY.test(bit)));

interface ParsedVersion {
  readonly nums: readonly [number, number, number];
  /** The pre-release identifiers, or null for a stable version. */
  readonly pre: readonly string[] | null;
}

/** A version string through the door, or null when it is not semver (leading zeros, missing parts, junk). */
export function parseSemver(value: unknown): ParsedVersion | null {
  const claim = typeof value === "string" ? value : "";
  if (claim === "" || claim.length > VERSION_MAX) return null;
  const plus = claim.indexOf("+");
  const head = plus < 0 ? claim : claim.slice(0, plus);
  if (plus >= 0 && !buildParts(claim.slice(plus + 1))) return null;
  const dash = head.indexOf("-");
  const core = dash < 0 ? head : head.slice(0, dash);
  const coreParts = core.split(".");
  if (coreParts.length !== 3 || !coreParts.every(NUMERIC)) return null;
  let pre: readonly string[] | null = null;
  if (dash >= 0) {
    const tail = head.slice(dash + 1);
    if (!preParts(tail)) return null;
    pre = tail.split(".");
  }
  const [one, two, three] = coreParts.map(Number) as [number, number, number];
  return { nums: [one, two, three], pre };
}

/** The first dotted version in an output (`2.1.348 (Claude Code)`, `codex-cli 0.178.0`, `1.10.0`), or null. */
export function versionOf(output: unknown): string | null {
  if (typeof output !== "string") return null;
  const found = /[0-9]+\.[0-9]+\.[0-9]+[^\s)]*/.exec(output)?.[0] ?? null;
  return found !== null && parseSemver(found) !== null ? found : null;
}

/** Semver precedence: numeric identifiers numerically, numeric below alphanumeric, stable above pre-release, build ignored. */
export function compareVersions(a: string, b: string): number | null {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (left === null || right === null) return null;
  for (const slot of [0, 1, 2] as const) {
    if (left.nums[slot] !== right.nums[slot]) return left.nums[slot] < right.nums[slot] ? -1 : 1;
  }
  if (left.pre === null || right.pre === null) {
    if (left.pre === right.pre) return 0;
    return left.pre === null ? 1 : -1;
  }
  for (let position = 0; position < Math.min(left.pre.length, right.pre.length); position += 1) {
    const x = left.pre[position]!;
    const y = right.pre[position]!;
    if (x === y) continue;
    const xNumeric = DIGITS_ONLY.test(x);
    const yNumeric = DIGITS_ONLY.test(y);
    if (xNumeric && yNumeric) return Number(x) < Number(y) ? -1 : 1;
    if (xNumeric || yNumeric) return xNumeric ? -1 : 1;
    return x < y ? -1 : 1;
  }
  if (left.pre.length === right.pre.length) return 0;
  return left.pre.length < right.pre.length ? -1 : 1;
}

/** True only when `latest` is strictly newer than `installed`; a downgrade or the same version is never an offer. */
export function isNewer(latest: string | null, installed: string | null): boolean {
  if (latest === null || installed === null) return false;
  return (compareVersions(latest, installed) ?? 0) > 0;
}

type Row = { readonly [key: string]: unknown };
const isRow = (v: unknown): v is Row => !Array.isArray(v) && v !== null && typeof v === "object";
/** A version string through the door: one `parseSemver` accepts, else null. */
const versionText = (raw: unknown): string | null => (parseSemver(raw) !== null ? (raw as string) : null);
const timeNumber = (raw: unknown): number => (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? raw : 0);

/** One `agent.cli` row through the door; a wrong shape is dropped (never invented). */
export function toAgentCliRow(raw: unknown): AgentCliRow | null {
  if (!isRow(raw) || !isAgentName(raw["agent"])) return null;
  const installed = versionText(raw["installed"]);
  if (installed === null) return raw["installed"] === null && raw["missing"] === true ? { agent: raw["agent"], installed: null, missing: true } : null;
  return { agent: raw["agent"], installed, missing: false };
}

export function toAgentCliReply(raw: unknown): AgentCliReply | null {
  if (!isRow(raw) || !Array.isArray(raw["versions"])) return null;
  const versions: AgentCliRow[] = [];
  const seen = new Set<AgentName>();
  for (const entry of raw["versions"]) {
    const row = toAgentCliRow(entry);
    if (row !== null && !seen.has(row.agent)) {
      seen.add(row.agent);
      versions.push(row);
    }
  }
  if (versions.length !== AGENT_NAMES.length) return null;
  return { versions, readAt: timeNumber(raw["readAt"]) };
}

export function toAgentCliLatestRow(raw: unknown): AgentCliLatestRow | null {
  if (!isRow(raw) || !isAgentName(raw["agent"])) return null;
  const latest = raw["latest"] === null || raw["latest"] === undefined ? null : versionText(raw["latest"]);
  if (raw["latest"] !== null && raw["latest"] !== undefined && latest === null) return null;
  return { agent: raw["agent"], latest, at: timeNumber(raw["at"]), lastAttemptAt: timeNumber(raw["lastAttemptAt"]) };
}

export function toAgentCliLatestReply(raw: unknown): AgentCliLatestReply | null {
  if (!isRow(raw) || !Array.isArray(raw["latest"])) return null;
  const latest: AgentCliLatestRow[] = [];
  const seen = new Set<AgentName>();
  for (const entry of raw["latest"]) {
    const row = toAgentCliLatestRow(entry);
    if (row !== null && !seen.has(row.agent)) {
      seen.add(row.agent);
      latest.push(row);
    }
  }
  if (latest.length !== AGENT_NAMES.length) return null;
  return { latest, checked: raw["checked"] === true };
}
