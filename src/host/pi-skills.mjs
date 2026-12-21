// Install only shipped resources into Pi's user skill directory; never edit Pi settings.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const piSkillFiles = [
  ...['herdr', 'herdr-advisor', 'herdr-committee', 'herdr-handoff', 'herdr-help', 'herdr-plugin', 'herdr-workflow'].map(name => `${name}/SKILL.md`),
  'herdr/herdr_pi.py', 'herdr/profiles.example.toml',
].sort();
const source = fileURLToPath(new URL('../../.agents/skills/', import.meta.url));
const marker = '.herdgate-skills-v1';
const stat = path => {
  try { return lstatSync(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};

// The installed pack is judged against ITS OWN marker, never against the pack being shipped now: an older release
// (other folders, other files, other bytes) is an untouched pack, not a locally modified one, and has to update — which is
// the whole point of a sync. "Modified" means exactly one thing: what is on disk no longer hashes to what Herdgate wrote there.
// The shape check only rules out what a digest cannot speak for: a folder Herdgate would then write into, a symlink or a
// nested entry that a later rmSync would follow.
function hasExactLayout(root) {
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (dir.name === marker) {
      if (!dir.isFile()) return false;
      continue;
    }
    if (!dir.isDirectory() || isSymlink(dir)) return false;
    for (const entry of readdirSync(join(root, dir.name), { withFileTypes: true })) {
      if (!entry.isFile() || isSymlink(entry)) return false;
    }
  }
  return true;
}
const isSymlink = entry => lstatSync(join(entry.parentPath, entry.name)).isSymbolicLink();
const digest = files => {
  const hash = createHash('sha256');
  for (const [path, bytes] of files) hash.update(`${path}\0${bytes.length}\0`).update(bytes);
  return hash.digest('hex');
};
const readPack = root => piSkillFiles.map(name => [name, readFileSync(join(root, name))]);
// Every file of an installed pack, in the order the digest is taken over — the sorted relative path. It does not look at
// piSkillFiles, so a pack installed by an older release (with files this one no longer lists, or without ones it now does)
// is read as what it is.
const listPackFiles = root => {
  const out = [];
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (dir.name === marker) continue;
    for (const entry of readdirSync(join(root, dir.name))) out.push(`${dir.name}/${entry}`);
  }
  return out.sort().map(name => [name, readFileSync(join(root, name))]);
};

export function syncPiSkills() {
  if (process.env.HERDGATE_NO_PI_SKILLS === '1' || !stat(source)) return;
  const home = homedir();
  const override = process.env.PI_CODING_AGENT_DIR;
  const agent = override ? resolve(override === '~' ? home : /^~[\\/]/.test(override) ? join(home, override.slice(2)) : override) : join(home, '.pi', 'agent');
  const skills = join(agent, 'skills');
  const dest = join(skills, 'herdgate');
  const lock = join(skills, '.herdgate-skills.lock');
  const files = readPack(source);
  const next = digest(files);
  mkdirSync(skills, { recursive: true, mode: 0o700 });
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error('another skill sync is in progress (or left a stale .herdgate-skills.lock)');
  }
  try {
    const existing = stat(dest);
    if (existing) {
      if (!existing.isDirectory() || !stat(join(dest, marker))?.isFile()) {
        throw new Error('the destination is not managed by Herdgate; left untouched');
      }
      const prior = readFileSync(join(dest, marker), 'utf8');
      // The marker holds the digest of the pack as it was installed. If the files still hash to it, nobody touched them —
      // whatever this release now ships — and the sync may go on to the version comparison below.
      if (!hasExactLayout(dest) || prior !== `${digest(listPackFiles(dest))}\n`) {
        throw new Error('the installed skill pack is locally modified; left untouched');
      }
      if (prior === `${next}\n`) return;
    }
    // Hidden staging/backup directories are not auto-discovered by Pi.
    const stage = mkdtempSync(join(skills, '.herdgate-stage-'));
    const backup = join(stage, 'previous');
    const pending = join(stage, 'next');
    try {
      for (const [name, bytes] of files) {
        const path = join(pending, name);
        mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
        writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
      }
      writeFileSync(join(pending, marker), `${next}\n`, { flag: 'wx', mode: 0o600 });
      if (existing) renameSync(dest, backup);
      try { renameSync(pending, dest); }
      catch (error) {
        if (existing) renameSync(backup, dest);
        throw error;
      }
      rmSync(backup, { recursive: true, force: true });
    } finally {
      // If rollback also failed, preserve the backup rather than deleting the user's old pack.
      if (stat(backup)) console.error(`Herdgate: previous skill pack kept at ${backup}`);
      else rmSync(stage, { recursive: true, force: true });
    }
    console.error(`Herdgate: ${existing ? 'updated' : 'installed'} Pi skills at ${dest} (use /reload in Pi).`);
  } finally { rmdirSync(lock); }
}

export function trySyncPiSkills() {
  try { syncPiSkills(); }
  catch (error) { console.error(`Herdgate: could not sync Pi skills: ${error.message}`); }
}
