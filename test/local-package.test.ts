import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import test from 'node:test';
import { inputs } from '../src/install/manifest.mjs';

const root = dirname(import.meta.dirname);
const frozen = /^(?:app-mod|templates|test-frozen|herdview_v2|windows|src\/(?:host|cloud|protocol|agent|web|dev)|plugin\/mirror)\//;

test('npm and per-user installers ship local tools only, even beside stale builds', async () => {
  const npm = process.env.npm_execpath;
  const args = ['pack', '--dry-run', '--ignore-scripts', '--json', '--offline'];
  const json = execFileSync(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, { cwd: root, encoding: 'utf8', maxBuffer: 4_000_000 });
  const packed = JSON.parse(json)[0].files.map((f: {path: string}) => f.path) as string[];
  const installed = (await inputs(root)).map(([path]) => path);
  const localFiles = packed.filter(name => !name.startsWith('dist/database-explorer/') ||
    name.startsWith(`dist/database-explorer/${process.platform}-${process.arch}/`));
  assert.deepEqual(installed, localFiles.sort(), 'the installer differs from npm only by native target');
  for (const paths of [packed, installed]) {
    assert.deepEqual(paths.filter(p => frozen.test(p)), []);
    assert.deepEqual(paths.filter(p => p.startsWith('bin/')), ['bin/herdgate.mjs']);
    assert.deepEqual(paths.filter(p => p.startsWith('scripts/')), ['scripts/install-pi-skills.mjs']);
    assert.deepEqual(paths.filter(p => /^dist\/(?!database-explorer\/)|^plugin\/server\/(?:index|herdr-ssh|ssh|mobile-|publish|e2e|agent-binary)/.test(p)), []);
    for (const path of ['bin/herdgate.mjs', 'plugin/server/wake-event.mjs', 'plugin/agents/server/index.mjs', 'plugin/server/quota.mjs', 'mods.manifest.json', 'src/install/windows.mjs']) assert.ok(paths.includes(path), path);
    assert.equal(new Set(paths.filter(p => p.startsWith('herdapp/packages/')).map(p => p.split('/')[2])).size, 18);
    for (const path of paths.filter(p => p.endsWith('.mjs') && !p.startsWith('herdapp/'))) {
      const code = readFileSync(join(root, path), 'utf8');
      for (const [, spec] of code.matchAll(/(?:\bfrom\s+|\bimport\(\s*)["'](\.\.?\/[^"']+\.mjs)["']/g)) {
        assert.ok(paths.includes(posix.join(posix.dirname(path), spec)), `${path} needs ${spec}`);
      }
    }
  }
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const dep of ['ws', 'ssh2', 'qrcode-terminal']) assert.ok(!(dep in pkg.dependencies) && !(dep in pkg.devDependencies));
  assert.doesNotMatch(Object.values(pkg.scripts).join(' '), /build:(cloud|view|host)|patch-ssh2|herdview_v2/);
  assert.doesNotMatch(readFileSync(join(root, 'plugin/herdr-plugin.toml'), 'utf8'), /\[\[startup\]\]|server\/index\.mjs/);
});

test('retired commands fail without loading a remote runtime', () => {
  for (const command of ['view', 'cloud', 'pair', 'connect', 'setup-host', 'setup', 'tui', 'install-tui', 'home-tui', 'start', 'update']) {
    const r = spawnSync(process.execPath, ['bin/herdgate.mjs', command, '--help'], { cwd: root, encoding: 'utf8' });
    assert.equal(r.status, 1, command);
    assert.match(r.stdout, /herdgate agents/);
    assert.doesNotMatch(r.stdout, /herdgate (?:cloud|view|connect|setup|tui)\b/);
    assert.equal(r.stderr, '');
  }
});
