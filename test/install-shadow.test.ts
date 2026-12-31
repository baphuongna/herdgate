import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { shadowedBy } from '../src/install/windows.mjs';

/** The per-user shim is named herdgate.cmd on Windows and has no extension elsewhere. */
const shimName = process.platform === 'win32' ? 'herdgate.cmd' : 'herdgate';

test('install names the herdgate a PATH lookup finds first, instead of leaving a silent old copy', t => {
  const root = mkdtempSync(join(tmpdir(), 'hg shadow '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const install = join(root, 'Herdgate', 'cli');
  const old = join(root, 'older npm global');
  mkdirSync(join(install, 'bin'), { recursive: true });
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, shimName), 'old\n');
  const env = (path: string) => ({ PATH: path, Path: undefined });

  assert.equal(shadowedBy(install, env([old, join(install, 'bin')].join(delimiter))),
    join(old, shimName), 'an older copy before this install is reported by its full path');
  assert.equal(shadowedBy(install, env([join(install, 'bin'), old].join(delimiter))), null,
    'this install first on PATH shadows nothing');
  assert.equal(shadowedBy(install, env(join(old, 'missing'))), null, 'a directory without a herdgate is not a shadow');
  assert.equal(shadowedBy(install, env('')), null, 'an empty PATH says nothing, it does not fail');
  assert.equal(shadowedBy(install, { PATH: undefined, Path: [old, join(install, 'bin')].join(delimiter) }),
    join(old, shimName), 'Windows spells the variable Path');
});
