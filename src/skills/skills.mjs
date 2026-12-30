// Install third-party agent skills through the skills.sh library for the agents found on this
// machine, and the official Claude Code plugin. Never overwrite a skill Herdgate did not install.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Read on first use, so importing this module never fails (a scratch install may lack the file).
const manifestPath = fileURLToPath(new URL('../../skills.manifest.json', import.meta.url));
let manifestCache = null;
export function manifest() {
  return manifestCache ??= JSON.parse(readFileSync(manifestPath, 'utf8'));
}
// Pi and OpenCode both read ~/.agents/skills globally, so one copy serves both; Claude Code gets its plugin.
const LIBRARY_AGENTS = ['pi', 'opencode'];
const SKILL_NAME = /^[a-z0-9][a-z0-9._-]*$/;

const stat = path => {
  try { return lstatSync(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};
const isDirectory = path => {
  try { return statSync(path).isDirectory(); } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
};
const readJson = (path, fallback) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw new Error(`${path}: ${error.message}`); }
};

// Mirrors the detection of skills.sh 1.10: a configured agent directory, not a binary on PATH.
export function detectAgents(env = process.env, home = homedir()) {
  const configHome = env.XDG_CONFIG_HOME || join(home, '.config');
  return {
    pi: isDirectory(join(home, '.pi', 'agent')) || Boolean(env.PI_CODING_AGENT_DIR),
    opencode: isDirectory(join(configHome, 'opencode')),
    claudeCode: isDirectory(env.CLAUDE_CONFIG_DIR || join(home, '.claude')),
  };
}

const skillsRoot = home => join(home, '.agents', 'skills');
// skills.sh keeps its global lock here; Herdgate's own record sits beside it.
const stateDir = (env, home) => env.XDG_STATE_HOME ? join(env.XDG_STATE_HOME, 'skills') : join(home, '.agents');
const lockFile = (env, home) => join(stateDir(env, home), '.skill-lock.json');
const stateFile = (env, home) => join(stateDir(env, home), '.herdgate-skills.json');
const readLock = (env, home) => readJson(lockFile(env, home), {})?.skills ?? {};
const readState = (env, home) => readJson(stateFile(env, home), null);
function writeState(env, home, state) {
  const path = stateFile(env, home);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}

// Content fingerprint of an installed skill folder, to recognise local edits on a later sync.
export function folderDigest(dir) {
  const hash = createHash('sha256');
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  const walk = (at, rel) => {
    for (const entry of readdirSync(at, { withFileTypes: true }).sort(byName)) {
      const path = join(at, entry.name);
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path, name);
      else hash.update(`${name}\0`).update(entry.isFile() ? readFileSync(path) : 'symlink\n');
    }
  };
  walk(dir, '');
  return hash.digest('hex');
}

// `name: tdd` in the leading frontmatter block becomes `name: tdd-basic`; nothing else changes.
export function renameFrontmatter(text, from, to) {
  return text.replace(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/, (block, body) => block.replace(
    new RegExp(`^name:[ \\t]*["']?${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']?[ \\t]*$`, 'm'),
    `name: ${to}`,
  ));
}

// A name collides when something already sits at its target path and skills.sh did not track that
// copy for our source. Herdgate moves such a skill aside (decision: keep it usable) instead of
// letting skills.sh overwrite it silently.
export function planCollisions({ root, names, lock, source = manifest().source, renames = manifest().collisionRenames }) {
  const plan = [];
  for (const name of names) {
    const entry = lock[name];
    const from = join(root, name);
    const existing = stat(from);
    if (!existing || entry?.source === source) continue;
    const toName = renames[name] ?? `${name}-local`;
    if (!SKILL_NAME.test(toName)) throw new Error(`"${toName}" is not a valid skill name for the renamed "${name}"`);
    plan.push({ name, from, to: join(root, toName), toName, symlink: existing.isSymbolicLink() });
  }
  return plan;
}

export function applyCollisions(plan, { rename = renameSync, write = writeFileSync, log = console.error } = {}) {
  const applied = [];
  for (const { name, from, to, toName, symlink } of plan) {
    if (stat(to)) throw new Error(`a skill named "${toName}" already exists; move it away before installing "${name}"`);
  }
  for (const { name, from, to, toName, symlink } of plan) {
    rename(from, to);
    applied.push({ name, toName });
    // A symlinked skill lives elsewhere: moving the link is enough, never edit what it points to.
    const file = join(to, 'SKILL.md');
    if (symlink || !stat(file)?.isFile()) {
      log(`Herdgate: moved "${name}" to "${toName}" without rewriting its frontmatter`);
      continue;
    }
    const text = readFileSync(file, 'utf8');
    const renamed = renameFrontmatter(text, name, toName);
    if (renamed !== text) write(file, renamed);
  }
  return applied;
}

// What a sync has to do, decided before any network access.
export function planInstall({ lock, state, root, names = manifest().skills, source = manifest().source, ref = manifest().ref }) {
  const plan = { done: [], stale: [], modified: [], collisions: [] };
  for (const name of names) {
    const dir = join(root, name);
    if (!stat(dir)) { plan.stale.push(name); continue; }
    const entry = lock[name];
    if (entry?.source !== source) { plan.stale.push(name); continue; }
    if (entry.commit === ref) { plan.done.push(name); continue; }
    // A copy Herdgate installed and the user later edited is left alone, like a locally edited pack.
    const recorded = state?.fingerprints?.[name];
    if (recorded && recorded !== folderDigest(dir)) { plan.modified.push(name); continue; }
    plan.stale.push(name);
  }
  plan.collisions = planCollisions({ root, names: plan.stale, lock, source });
  return plan;
}

export async function installAgentSkills({ agents, env = process.env, home = homedir(), lib, log = console.error } = {}) {
  if (!agents.length) return { agents, installed: [], collisions: [], modified: [] };
  const root = skillsRoot(home);
  const lock = readLock(env, home);
  const m = manifest();
  const state = readState(env, home);
  const plan = planInstall({ lock, state, root });
  if (!plan.stale.length) return { agents, installed: [], collisions: [], modified: plan.modified, upToDate: true };
  const source = await lib.resolveSource(m.source, { cwd: home, ref: m.ref });
  try {
    const published = new Set(source.skills.map(skill => skill.name));
    const unknown = plan.stale.filter(name => !published.has(name));
    if (unknown.length) throw new Error(`${m.source}@${m.ref} does not publish ${unknown.join(', ')}; update skills.manifest.json`);
    // The user's own skills move only once the source is known to be installable.
    const collisions = applyCollisions(plan.collisions, { log });
    const result = await lib.installSkills(source, {
      cwd: home, scope: 'global', skills: plan.stale, agents, mode: 'copy',
      lockfile: true, telemetry: false, duplicates: 'error', symlinks: 'reject',
      onWarning: warning => log(`Herdgate: ${warning?.message ?? warning}`),
    });
    if (result.failed.length) throw new Error(result.failed.map(failure => failure.message).join('; '));
    if (result.source.commit && result.source.commit !== m.ref) {
      throw new Error(`expected ${m.source}@${m.ref} but the source resolved to commit ${result.source.commit}`);
    }
    writeState(env, home, {
      source: m.source, ref: m.ref, agents, installedAt: new Date().toISOString(),
      renames: { ...state?.renames, ...Object.fromEntries(collisions.map(({ name, toName }) => [name, toName])) },
      fingerprints: { ...state?.fingerprints, ...Object.fromEntries(plan.stale.map(name => [name, folderDigest(join(root, name))])) },
    });
    // Pi and OpenCode share one folder, so skills.sh reports every skill once per agent.
    return { agents, installed: [...new Set(result.installed.map(item => item.skill))], collisions, modified: plan.modified, first: !state };
  } finally { await source.dispose(); }
}

// Claude Code gets the official plugin from the official marketplace, so it keeps updating itself.
const tryJson = text => {
  try { return JSON.parse(text); } catch { return undefined; }
};
// `claude ... --json` prints either one result line (install, update) or a pretty JSON document (list).
export function parseJsonLine(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return null;
  const whole = tryJson(trimmed);
  if (whole !== undefined) return whole;
  const offset = trimmed.search(/^[ \t]*[{[]/m);
  if (offset < 0) return null;
  const rest = trimmed.slice(offset);
  const tail = tryJson(rest);
  if (tail !== undefined) return tail;
  const end = rest.indexOf('\n');
  return tryJson(end < 0 ? rest : rest.slice(0, end)) ?? null;
}

export function runClaude(args) {
  // Windows ships claude as a .cmd shim, which Node only starts through a shell; every argument is a plain token.
  const result = spawnSync('claude', args, { encoding: 'utf8', timeout: 180_000, windowsHide: true, shell: process.platform === 'win32' });
  if (result.error?.code === 'ENOENT') return null;
  if (result.error) throw new Error(`claude ${args[0]} ${args[1]}: ${result.error.message}`);
  return result;
}

/** commander's own refusal of an option it does not know — the command never ran. */
export function rejectsJson(result) {
  return Boolean(result) && result.status !== 0 && !String(result.stdout ?? '').trim() && /unknown option\s+['"`]?--json['"`]?/i.test(String(result.stderr ?? ''));
}

// `--json` on `plugin update|install|uninstall` arrived around 2.1.27x, and the shim on a machine can be older or be a
// different `claude` earlier on PATH. commander then exits on the option itself before the command runs. The same command
// without the flag still does the work and keeps its exit code, so the answer is to run it once more without the flag — the
// caller only loses the result line, which every reader below treats as optional. `plugin list --json` has existed since the
// subcommand did and is not retried: without its JSON nothing can tell installed from missing, and that is reported, not guessed.
const withoutJson = args => args.filter(arg => arg !== '--json');
function runOrWithoutJson(run, args) {
  const result = run(args);
  return result && args.includes('--json') && rejectsJson(result) ? run(withoutJson(args)) : result;
}

export function syncClaudePlugin({ run = runClaude } = {}) {
  const { plugin, marketplace, marketplaceSource } = manifest().claudePlugin;
  const id = `${plugin}@${marketplace}`;
  const listed = run(['plugin', 'list', '--json']);
  if (!listed) return { skipped: 'claude CLI not found' };
  const json = result => ({ result, out: parseJsonLine(result.stdout) });
  if (listed.status !== 0) return { error: listed.stderr.trim() || `claude plugin list exited ${listed.status}` };
  const installedList = parseJsonLine(listed.stdout);
  // Without the list in JSON there is no way to tell installed from missing, and guessing "missing" would record an
  // install Herdgate did not make — and later remove a plugin that was the user's own. So this part waits.
  if (!Array.isArray(installedList)) return { error: 'this claude CLI prints no JSON for `plugin list`; run `claude plugin install mattpocock-skills@claude-plugins-official` once by hand' };
  if (installedList.some(item => item.id === id)) {
    // Exit 0 is the proof; the result line (when the CLI prints one) only says what changed.
    const { result, out } = json(runOrWithoutJson(run, ['plugin', 'update', id, '--json']));
    if (result.status !== 0 || out?.outcome === 'failed') return { error: out?.message || result.stderr.trim() };
    if (out?.outcome !== 'ok') return { action: 'update', outcome: 'unknown' };
    return { action: 'update', outcome: out.updateOutcome, version: out.newVersion, previous: out.oldVersion };
  }
  let attempt = json(runOrWithoutJson(run, ['plugin', 'install', id, '-y', '--json']));
  if (attempt.out?.failureCode === 'not_found') {
    // A stale or missing copy of the marketplace: refresh it, adding the official source once, then retry.
    if (run(['plugin', 'marketplace', 'update', marketplace]).status !== 0) {
      const added = run(['plugin', 'marketplace', 'add', marketplaceSource]);
      if (added.status !== 0) return { error: added.stderr.trim() || `claude plugin marketplace add exited ${added.status}` };
    }
    attempt = json(runOrWithoutJson(run, ['plugin', 'install', id, '-y', '--json']));
  }
  if (attempt.result.status !== 0 || attempt.out?.outcome === 'failed') {
    return { error: attempt.out?.message || attempt.result.stderr.trim() };
  }
  return { action: 'install' };
}

export function describeClaudePlugin(result) {
  if (!result) return '';
  if (result.skipped) return `Claude Code plugin skipped (${result.skipped}).`;
  if (result.error) return `Claude Code plugin ${manifest().claudePlugin.plugin}: ${result.error}`;
  const id = `${manifest().claudePlugin.plugin}@${manifest().claudePlugin.marketplace}`;
  if (result.action === 'update') {
    if (result.outcome === 'unknown') return '';
    return result.outcome === 'up_to_date' ? '' : `Claude Code plugin ${id} updated ${result.previous} → ${result.version}.`;
  }
  return `Claude Code plugin ${id} installed.`;
}

// One sync for every agent found: Pi and OpenCode through skills.sh, Claude Code through its plugin.
// Errors from one part never stop the other; all of them surface together.
export async function syncAgentSkills({ env = process.env, home = homedir(), lib, run, log = console.error } = {}) {
  // HERDGATE_NO_PI_SKILLS opts out of everything Pi reads, these skills included.
  if (env.HERDGATE_NO_SKILLS === '1') return { skipped: 'HERDGATE_NO_SKILLS=1' };
  if (env.HERDGATE_NO_PI_SKILLS === '1') return { skipped: 'HERDGATE_NO_PI_SKILLS=1' };
  if (!stat(manifestPath)) return { skipped: 'skills.manifest.json is missing' };
  const found = detectAgents(env, home);
  const agents = LIBRARY_AGENTS.filter(id => found[id]);
  if (!agents.length && !found.claudeCode) return { skipped: 'no supported agent found' };
  const errors = [];
  let installed = null;
  let claude = null;
  if (agents.length) {
    // Renaming a local skill aside and the skills.sh write must not interleave with another sync.
    const lock = join(stateDir(env, home), '.herdgate-skills.lock');
    mkdirSync(dirname(lock), { recursive: true, mode: 0o700 });
    try { mkdirSync(lock, { mode: 0o700 }); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      throw new Error('another skill sync is in progress (or left a stale .herdgate-skills.lock)');
    }
    try {
      installed = await installAgentSkills({ agents, env, home, lib: lib ?? await import('skills'), log });
      if (installed.installed.length) {
        const moved = installed.collisions.length ? ` (${installed.collisions.map(({ name, toName }) => `${name} moved to ${toName}`).join(', ')})` : '';
        const m = manifest();
        log(`Herdgate: ${installed.first ? 'installed' : 'updated'} ${installed.installed.length} skill(s) from ${m.source}@v${m.version} in ${skillsRoot(home)} for ${agents.join(', ')}${moved}.`);
      }
      if (installed.modified.length) log(`Herdgate: left locally modified skills untouched: ${installed.modified.join(', ')} (move a folder away to let Herdgate replace it).`);
    } catch (error) { errors.push(`skills: ${error.message}`); }
    finally { rmSync(lock, { recursive: true, force: true }); }
  }
  if (found.claudeCode) {
    try {
      claude = syncClaudePlugin(run ? { run } : {});
      const message = describeClaudePlugin(claude);
      if (claude.error) errors.push(message);
      else if (message) log(`Herdgate: ${message}`);
    } catch (error) { errors.push(`Claude Code plugin: ${error.message}`); }
    // Remember only what Herdgate itself installed, so "remove" never uninstalls a user's plugin.
    if (claude?.action === 'install') {
      const { plugin, marketplace } = manifest().claudePlugin;
      writeState(env, home, { ...readState(env, home), claudePlugin: { id: `${plugin}@${marketplace}`, installedAt: new Date().toISOString() } });
    }
  }
  if (errors.length) throw new Error(errors.join('; '));
  return { agents, installed, claude };
}

export async function agentSkillsStatus({ env = process.env, home = homedir(), run = runClaude } = {}) {
  const found = detectAgents(env, home);
  const agents = LIBRARY_AGENTS.filter(id => found[id]);
  const lock = readLock(env, home);
  const state = readState(env, home);
  const plan = planInstall({ lock, state, root: skillsRoot(home) });
  const claude = found.claudeCode ? (() => {
    const listed = run(['plugin', 'list', '--json']);
    if (!listed) return { skipped: 'claude CLI not found' };
    if (listed.status !== 0) return { error: listed.stderr.trim() };
    const { plugin, marketplace } = manifest().claudePlugin;
    const entries = parseJsonLine(listed.stdout);
    // A CLI that would not take `--json` printed a table: the answer is "not readable", never "missing".
    if (!Array.isArray(entries)) return { unreadable: true };
    const item = entries.find(entry => entry.id === `${plugin}@${marketplace}`);
    return item ? { version: item.version, enabled: item.enabled, installedByHerdgate: Boolean(state?.claudePlugin) } : { missing: true };
  })() : null;
  return { found, agents, plan, state, claude, root: skillsRoot(home), manifest: manifest() };
}

export async function printAgentSkillsStatus(options = {}) {
  const status = await agentSkillsStatus(options);
  const out = line => console.log(line);
  const mark = yes => (yes ? 'found' : 'not found');
  const m = manifest();
  out(`${m.source} v${m.version} (${m.ref.slice(0, 7)}), manifest skills.manifest.json`);
  out(`Pi: ${mark(status.found.pi)}  OpenCode: ${mark(status.found.opencode)}  Claude Code: ${mark(status.found.claudeCode)}`);
  if (status.agents.length) {
    const { done, stale, modified, collisions } = status.plan;
    out(`${status.root} for ${status.agents.join(', ')}: ${done.length} up to date, ${stale.length} to install, ${modified.length} locally modified`);
    for (const { name, toName } of collisions) out(`  ${name}: a skill Herdgate did not install is there; it moves to ${toName} on install`);
    for (const name of modified) out(`  ${name}: locally modified, left untouched`);
  } else out('No Pi or OpenCode configuration found; nothing installed for them.');
  const renamed = Object.entries(status.state?.renames ?? {});
  if (renamed.length) out(`Renamed by Herdgate: ${renamed.map(([name, toName]) => `${name} → ${toName}`).join(', ')} (restored by "herdgate skills remove")`);
  const claude = status.claude;
  if (!claude) out('Claude Code: not found');
  else if (claude.unreadable) out(`Claude Code: plugin ${manifest().claudePlugin.plugin}@${manifest().claudePlugin.marketplace} — this claude CLI prints no JSON for \`plugin list\`; run \`claude plugin list\` to see it`);
  else if (claude.missing) out(`Claude Code: plugin ${manifest().claudePlugin.plugin}@${manifest().claudePlugin.marketplace} not installed`);
  else if (claude.error || claude.skipped) out(`Claude Code: ${claude.error || claude.skipped}`);
  else out(`Claude Code: plugin ${manifest().claudePlugin.plugin}@${manifest().claudePlugin.marketplace} ${claude.version}${claude.enabled ? '' : ' (disabled)'}${claude.installedByHerdgate ? ', installed by Herdgate' : ''}; "claude plugin update" refreshes it`);
  return status;
}

// Removes only what skills.sh tracks for our source, puts a renamed local skill back, and
// uninstalls the Claude Code plugin when Herdgate was the one that installed it.
export async function removeAgentSkills({ env = process.env, home = homedir(), lib, run = runClaude, log = console.error } = {}) {
  lib ??= await import('skills');
  const root = skillsRoot(home);
  const lock = readLock(env, home);
  const state = readState(env, home);
  const m = manifest();
  const ours = m.skills.filter(name => lock[name]?.source === m.source);
  const result = ours.length ? await lib.removeSkills(ours, { cwd: home, scope: 'global' }) : { removed: [], notFound: [], failed: [] };
  const restored = [];
  for (const [name, toName] of Object.entries(state?.renames ?? {})) {
    const from = join(root, toName);
    const to = join(root, name);
    if (!stat(from) || stat(to)) continue;
    renameSync(from, to);
    const file = join(to, 'SKILL.md');
    if (stat(file)?.isFile()) {
      const text = readFileSync(file, 'utf8');
      const renamed = renameFrontmatter(text, toName, name);
      if (renamed !== text) writeFileSync(file, renamed);
    }
    restored.push(`${toName} → ${name}`);
  }
  let uninstalled = false;
  const errors = result.failed.map(failure => failure.message);
  if (state?.claudePlugin) {
    const attempt = runOrWithoutJson(run, ['plugin', 'uninstall', state.claudePlugin.id, '--json']);
    // Exit 0 is the proof; `outcome` is only read when the CLI printed a result line.
    const uninstalledLine = parseJsonLine(attempt?.stdout)?.outcome;
    uninstalled = Boolean(attempt) && attempt.status === 0 && uninstalledLine !== 'failed';
    if (uninstalled) log(`Herdgate: uninstalled Claude Code plugin ${state.claudePlugin.id} (installed by Herdgate).`);
    else errors.push(`Claude Code plugin ${state.claudePlugin.id}: ${attempt?.stderr.trim() || 'not uninstalled'}`);
  }
  if (state) rmSync(stateFile(env, home), { force: true });
  log(`Herdgate: removed ${result.removed.length} skill(s) from ${root}${restored.length ? `; restored ${restored.join(', ')}` : ''}.`);
  if (errors.length) throw new Error(errors.join('; '));
  return { ...result, restored, uninstalled };
}

// Automatic setup is best-effort: a missing network or CLI must never break an install or update,
// and it never reaches the user's machine from inside a `node --test` child (NODE_TEST_CONTEXT).
export async function trySyncAgentSkills(options = {}) {
  if ((options.env ?? process.env).NODE_TEST_CONTEXT) return { skipped: 'inside a test' };
  try { return await syncAgentSkills(options); }
  catch (error) { console.error(`Herdgate: could not sync agent skills: ${error.message}`); return { error: error.message }; }
}
