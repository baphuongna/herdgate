import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const repo = join(import.meta.dirname, '..');
const sourceSkills = join('.agents', 'skills');

test('Herdgate installs and refreshes its Pi skills without npm cache, settings edits, or overwriting a local change', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hg pi install '));
  const src = join(scratch, 'npm-extract');
  const settingsDir = join(scratch, 'Pi profile');
  const env = { ...process.env, HOME: scratch, USERPROFILE: scratch, PI_CODING_AGENT_DIR: settingsDir, HERDGATE_NO_PI_SKILLS: undefined };
  const installed = join(settingsDir, 'skills', 'herdgate');
  const invoke = (command: string[], extraEnv = {}, expectedExit = 0) => {
    const result = spawnSync(process.execPath, [join(src, 'bin', 'herdgate.mjs'), ...command], { env: { ...env, ...extraEnv }, encoding: 'utf8', timeout: 8000 });
    assert.equal(result.status, expectedExit, result.stderr || result.stdout);
    return result;
  };
  try {
    for (const dir of ['bin', 'plugin', 'src/cli', 'src/skills', 'src/install', 'src/mods', 'package.json', sourceSkills]) cpSync(join(repo, dir), join(src, dir), { recursive: true });
    mkdirSync(settingsDir);
    const settings = join(settingsDir, 'settings.json');
    writeFileSync(settings, '{"quietStartup":true}\n');
    mkdirSync(join(settingsDir, 'skills', 'custom'), { recursive: true });
    writeFileSync(join(settingsDir, 'skills', 'custom', 'SKILL.md'), 'unrelated user skill\n');
    const root = join(scratch, 'herdgate-cli');
    invoke(['install', '--root', root], { HERDGATE_NO_PI_SKILLS: '1' });
    assert.equal(existsSync(installed), false);
    invoke(['install', '--root', root]);
    for (const skill of ['herdr', 'herdr-advisor', 'herdr-committee', 'herdr-handoff', 'herdr-help', 'herdr-plugin']) {
      assert.deepEqual(readFileSync(join(installed, skill, 'SKILL.md')), readFileSync(join(src, sourceSkills, skill, 'SKILL.md')));
    }
    assert.ok(existsSync(join(installed, 'herdr', 'herdr_pi.py')));
    assert.ok(existsSync(join(installed, 'herdr', 'profiles.example.toml')));
    const next = join(src, sourceSkills, 'herdr', 'SKILL.md');
    const change = readFileSync(next, 'utf8') + '\nFixture update.\n';
    writeFileSync(next, change);
    invoke(['pi-skills']);
    const dest = join(installed, 'herdr', 'SKILL.md');
    assert.equal(readFileSync(dest, 'utf8'), change);
    writeFileSync(dest, 'user edited this skill');
    assert.match(invoke(['pi-skills'], {}, 1).stderr, /locally modified/);
    assert.match(invoke(['install', '--root', root]).stderr, /locally modified/, 'automatic sync stays best-effort');
    assert.equal(readFileSync(dest, 'utf8'), 'user edited this skill');

    // An OLDER release's pack, untouched, is not a local edit. Installed packs are judged against their own marker, so a
    // pack with fewer skill folders (or a file this release no longer ships) updates instead of being refused as modified.
    // 0.16.x installed six folders; this was reported as "locally modified" on 0.17.0 by a machine nobody had edited.
    rmSync(installed, { recursive: true });
    invoke(['pi-skills']);
    const markerFile = join(installed, '.herdgate-skills-v1');
    const folderOf = (name: string) => join(installed, name);
    rmSync(folderOf('herdr-workflow'), { recursive: true });
    writeFileSync(join(folderOf('herdr'), 'notes-from-the-old-release.txt'), 'a file this release no longer ships\n');
    const { createHash } = await import('node:crypto');
    const { readdirSync } = await import('node:fs');
    const files = [];
    for (const dir of readdirSync(installed)) {
      if (dir === '.herdgate-skills-v1') continue;
      for (const entry of readdirSync(folderOf(dir))) files.push(`${dir}/${entry}`);
    }
    // The same order the sync hashes in: the default sort, by code unit.
    const hash = createHash('sha256');
    for (const name of files.sort()) {
      const bytes = readFileSync(join(installed, name));
      hash.update(`${name}\0${bytes.length}\0`).update(bytes);
    }
    writeFileSync(markerFile, `${hash.digest('hex')}\n`);
    assert.ok(existsSync(join(installed, 'herdr', 'notes-from-the-old-release.txt')), 'the old pack is in place');
    invoke(['pi-skills']);
    assert.equal(existsSync(join(installed, 'herdr', 'notes-from-the-old-release.txt')), false, 'a file the release no longer ships is replaced');
    assert.ok(existsSync(folderOf('herdr-workflow')), 'the folder the release added arrives');
    for (const skill of ['herdr', 'herdr-advisor', 'herdr-committee', 'herdr-handoff', 'herdr-help', 'herdr-plugin', 'herdr-workflow']) {
      assert.deepEqual(readFileSync(join(installed, skill, 'SKILL.md')), readFileSync(join(src, sourceSkills, skill, 'SKILL.md')), skill);
    }

    // And an extra file in a pack that was never re-marked IS a local edit: the digest covers every file on disk.
    writeFileSync(join(folderOf('herdr'), 'scratch.txt'), 'added by hand\n');
    assert.match(invoke(['pi-skills'], {}, 1).stderr, /locally modified/, 'a stray file is a local edit');
    rmSync(join(folderOf('herdr'), 'scratch.txt'));
    invoke(['pi-skills']);
    assert.equal(readFileSync(settings, 'utf8'), '{"quietStartup":true}\n');
    assert.equal(readFileSync(join(settingsDir, 'skills', 'custom', 'SKILL.md'), 'utf8'), 'unrelated user skill\n');
    rmSync(src, { recursive: true, force: true });
    rmSync(installed, { recursive: true });
    const persistent = spawnSync(process.execPath, [join(root, 'command', 'bin', 'herdgate.mjs'), 'pi-skills'], { env, encoding: 'utf8', timeout: 8000 });
    assert.equal(persistent.status, 0, persistent.stderr);
    assert.ok(existsSync(dest), 'standalone CLI still contains the bundled skills');
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});
