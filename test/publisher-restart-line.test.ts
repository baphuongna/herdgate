/**
 * What the publisher writes down when the gate goes away (G12, 2026-12-22).
 *
 * The gate's half is in gateway-shutdown.test.ts: every socket hears 1001 "going away". This is the
 * other half — the real publisher child, against a real cloud in this process — because the journal
 * is where an operator had to guess: `disconnected; retrying in 2000ms` was the same line for a
 * deploy and for a drowned WiFi, and it doubled the backoff for both (89 × 1006 over ten days,
 * 3 × 1000 for the deploys).
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { startCloud } from '../src/cloud/gateway.ts';
import { State } from '../src/cloud/stores.ts';

const root = process.cwd();

const waitFor = async (what: string, done: () => boolean, ms = 20_000): Promise<void> => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (done()) return;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error(`timed out waiting for ${what}`);
};

test('a restart is written down as a restart, and the backoff is left alone', { timeout: 60_000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-restart-line-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = join(dir, 'publisher');
  mkdirSync(config);
  const accounts = [{ id: 'a1', name: 'test', token: 'restart-line-owner' }];
  const statePath = join(dir, 'state.json');
  const state = new State(accounts, statePath);
  const { room, token } = state.addRoom('a1', 'restart-host');
  state.addDevice(room, 'restart-device', 'read');

  const cloud = await startCloud({ accounts, statePath, log: () => {} });
  writeFileSync(join(config, 'herdgate.env'), `HERDGATE_URL=http://127.0.0.1:${cloud.port}\nHERDGATE_ROOM_TOKEN=${token}\n`, { mode: 0o600 });

  const log: string[] = [];
  const publisher: ChildProcess = spawn(process.execPath, [join(root, 'plugin/server/index.mjs'), 'serve'], {
    cwd: dir,
    env: {
      PATH: process.env.PATH, HOME: dir,
      HERDR_PLUGIN_ID: 'dev.herdgate.host',
      HERDR_PLUGIN_CONFIG_DIR: config, HERDR_PLUGIN_STATE_DIR: config,
      HERDGATE_PUBLISHER_CHILD: '1', HERDGATE_TUI_ONLY: '1',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  publisher.stderr!.setEncoding('utf8').on('data', (chunk: string) => log.push(chunk));

  try {
    await waitFor('publisher connected', () => log.some((l) => l.includes('connected to')));
    await cloud.close();
    await waitFor('the close line', () => log.some((l) => l.includes('code=1001')));

    const line = log.find((l) => l.includes('code=1001')) ?? '';
    assert.match(line, /code=1001/, `the code is in the line: ${line.trim()}`);
    assert.match(line, /reason=going away/, `the gate's reason is in the line: ${line.trim()}`);
    const restart = log.find((l) => l.includes('gate is restarting')) ?? '';
    assert.match(restart, /retrying now/, `a restart does not wait out a backoff: ${restart.trim() || '(no line)'}`);
    assert.doesNotMatch(restart, /retrying in \d+ms/, 'and it does not print a doubled wait');
  } finally {
    publisher.kill('SIGTERM');
    await cloud.close().catch(() => {});
  }
});
