import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { supportsNode } from '../src/cli/runtime.mjs';

test('runtime gate is numeric and accepts the first Node whose node:sqlite needs no flag (22.13)', () => {
  assert.deepEqual(['18.19.1','22.0.0','22.12.9','22.13.0','22.14.0','22.20.0','24.0.0'].map(supportsNode),
    [false, false, false, true, true, true, true]);
});

test('doctor probes only selected clients and respects the Agents executable override', {
  skip: process.platform === 'win32',
}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'hg doctor '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = join(dir, 'my-herdr');
  const fake = (file: string, version: string) => writeFileSync(file,
    `#!/bin/sh\n[ "$*" = --version ] || exit 2\necho client ${version}\n`, { mode: 0o700 });
  fake(bin, '0.9.10');
  fake(join(dir, 'herdr-app'), '0.1.9');
  const doctor = (status: number, ...args: string[]) => {
    const r = spawnSync(process.execPath, ['bin/herdgate.mjs', 'doctor', '--json', ...args], {
      encoding: 'utf8', cwd: join(import.meta.dirname, '..'), env: { HOME: dir, HERDR_BIN_PATH: bin, PATH: dir },
    });
    assert.equal(r.status, status, r.stderr);
    const result = JSON.parse(r.stdout);
    assert.equal(result.ok, status === 0);
    return result.checks.map((c: {name:string;ok:boolean}) => [c.name,c.ok]);
  };
  assert.deepEqual(doctor(0), [['node', true], ['herdr', true], ['herdr-app', false]]);
  assert.deepEqual(doctor(1, '--app'), [['node', true], ['herdr-app', false]]);
  rmSync(bin);
  assert.deepEqual(doctor(1, '--tui'), [['node', true], ['herdr', false]]);
  fake(join(dir, 'herdr-app'), '0.1.21');
  assert.deepEqual(doctor(0, '--app'), [['node', true], ['herdr-app', true]]);
});
