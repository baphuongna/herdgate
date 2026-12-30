import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

const repo = dirname(import.meta.dirname);

test('standalone skills work offline outside the npm tree, including after self-install', t => {
  const home = mkdtempSync(join(tmpdir(), 'herdgate standalone '));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const root = join(home, 'cli');
  const command = join(root, 'command');
  const env = {
    ...process.env, HOME: home, USERPROFILE: home, NODE_PATH: '',
    XDG_STATE_HOME: '', XDG_CONFIG_HOME: join(home, 'config'), CLAUDE_CONFIG_DIR: join(home, 'claude'),
    PI_CODING_AGENT_DIR: join(home, 'pi'), HERDGATE_NO_PI_SKILLS: '1', HERDGATE_NO_SKILLS: '1',
  };
  const run = (from: string, args: string[], expected = 0) => {
    const result = spawnSync(process.execPath, [join(from, 'bin/herdgate.mjs'), ...args], {
      cwd: home, encoding: 'utf8', timeout: 30000,
      env: args[0] === 'skills' ? { ...env, HERDGATE_NO_PI_SKILLS: '', HERDGATE_NO_SKILLS: '' } : env,
    });
    assert.equal(result.status, expected, result.stderr || result.stdout);
    return result;
  };
  const install = ['install', '--root', root];
  run(repo, install);
  const first = realpathSync(command);
  assert.ok(existsSync(join(command, 'node_modules/skills/package.json')));
  assert.match(run(command, ['skills', 'remove']).stderr, /removed 0 skill/);
  assert.equal(existsSync(join(command, 'node_modules/typescript')), false);

  // An up-to-date lock exercises the real library import without resolving a remote source.
  const { source, ref, skills } = JSON.parse(readFileSync(join(command, 'skills.manifest.json'), 'utf8'));
  for (const name of skills) mkdirSync(join(home, '.agents/skills', name), { recursive: true });
  const entries = skills.map((name: string) => [name, { source, commit: ref }]);
  writeFileSync(join(home, '.agents/.skill-lock.json'), JSON.stringify({ skills: Object.fromEntries(entries) }));
  assert.match(run(command, ['skills']).stdout, /0 to install/);
  run(command, install);
  assert.equal(realpathSync(command), first);

  // Dependency-only changes are release inputs, and a broken source must not replace the command.
  const installOther = ['install', '--root', join(home, 'other')];
  run(command, installOther);
  const other = join(home, 'other/command');
  const previous = realpathSync(other);
  const metadata = join(first, 'node_modules/skills/package.json');
  const pkg = JSON.parse(readFileSync(metadata, 'utf8'));
  pkg.dependencies['herdgate-nonexistent-fixture'] = '1';
  writeFileSync(metadata, JSON.stringify(pkg));
  assert.match(run(command, installOther, 1).stderr, /herdgate-nonexistent-fixture/);
  assert.equal(realpathSync(other), previous);
  delete pkg.dependencies['herdgate-nonexistent-fixture'];
  writeFileSync(metadata, JSON.stringify({ ...pkg, description: 'changed fixture' }));
  run(command, installOther);
  assert.notEqual(realpathSync(other), previous);
});
