import test from 'node:test';
import assert from 'node:assert/strict';
import { locate } from './locate.js';

test('Workers uses an absolute PATH install, preserving spaces as one argument', async () => {
  const exe = '/opt/My Node/bin/herdgate';
  const seen = [];
  const answer = await locate('/home/test', async () => ({ code: 0, stdout: exe + '\n' }), async (bin, args) => {
    seen.push([bin, args]);
    return { code: 0 };
  });
  assert.deepEqual(seen, [[exe, ['--version']]]);
  assert.deepEqual(answer, { via: 'path', exe });
});

test('Workers ignores relative or ambiguous lookups, and falls back without a shell', async () => {
  for (const stdout of ['./herdgate', '/bin/a\n/bin/b', null]) {
    const answer = await locate('/home/test', async () => {
      if (stdout === null) throw new Error('no shell');
      return { code: 0, stdout };
    }, async () => ({ code: 0 }));
    assert.deepEqual(answer, { via: 'path', exe: '/home/test/.local/bin/herdgate' });
  }
});
