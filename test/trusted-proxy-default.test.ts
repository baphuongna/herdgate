/**
 * Which mode the gate's abuse limits run in (G8/B4, 2026-12-22).
 *
 * `trustedProxy` was off unless somebody set `HERDGATE_TRUSTED_PROXY=1`. A gate correctly deployed behind
 * cloudflared that forgot the drop-in had every strike, every tunnel cap and every mint budget switched
 * off — silently, because behind a same-host proxy each connection gets its own key (limits.ts). Measured
 * on a throwaway gate: thirty bad hellos, no block (evidence/gate-experiments-output.txt E3).
 *
 * The default is now derived from what the process can see: a loopback bind plus a public URL or host
 * means something is terminating TLS in front of it, and `CF-Connecting-IP` is the nearest thing to a
 * client address there is. A public bind keeps the old default — there, a client sets its own header.
 * The environment wins both ways.
 *
 * These drive the real entry point, because the decision lives in `main.ts` and nowhere else: reading the
 * environment is what `startCloud` is not allowed to do.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();

/** Boot `src/cloud/main.ts` with these environment variables and return its startup lines. */
const boot = (env: Record<string, string>): Promise<string> =>
  new Promise((resolve) => {
    const dir = mkdtempSync(join(tmpdir(), 'hg-main-'));
    writeFileSync(join(dir, 'token'), 'tradefoff-owner-token');
    const child = spawn(process.execPath, [join(root, 'src/cloud/main.ts')], {
      cwd: root,
      env: {
        PATH: process.env.PATH, HOME: dir,
        HERDGATE_PORT: '0', HERDGATE_STATE: join(dir, 'state.json'),
        HERDGATE_ACCOUNT_TOKEN_FILE: join(dir, 'token'),
        HERDGATE_NO_WEB: '1', HERDGATE_NO_SSH: '1',
        ...env,
      },
    });
    let out = '';
    let finished = false;
    const finish = (): void => {
      if (finished) return;
      finished = true;
      child.kill('SIGTERM');
      setTimeout(() => resolve(out), 50);
    };
    child.stderr.on('data', (chunk: Buffer) => {
      out += String(chunk);
      if (out.includes('trusted proxy header')) setTimeout(finish, 150);
    });
    child.on('exit', () => { rmSync(dir, { recursive: true, force: true }); resolve(out); });
    setTimeout(finish, 8_000);
  });

const proxyLine = (out: string): string => out.split('\n').find((l) => l.includes('trusted proxy header')) ?? '(no line)';

test('a loopback gate with a public URL trusts the tunnel header by default', { timeout: 30_000 }, async () => {
  const url = await boot({ HERDGATE_PUBLIC_URL: 'https://gate.example.com' });
  assert.match(proxyLine(url), /CF-Connecting-IP \(default\)/, proxyLine(url));
  const host = await boot({ HERDGATE_PUBLIC_HOST: 'gate.example.com' });
  assert.match(proxyLine(host), /CF-Connecting-IP \(default\)/, 'HERDGATE_PUBLIC_HOST alone is enough');
});

test('a public bind keeps the old default, because a client can set its own header there', { timeout: 30_000 }, async () => {
  const out = await boot({ HERDGATE_BIND: '0.0.0.0', HERDGATE_PUBLIC_URL: 'https://gate.example.com' });
  assert.match(proxyLine(out), /trusted proxy header: off/, proxyLine(out));
});

test('nothing in front of it: off', { timeout: 30_000 }, async () => {
  const out = await boot({});
  assert.match(proxyLine(out), /trusted proxy header: off/, proxyLine(out));
});

test('the environment still wins, both ways', { timeout: 40_000 }, async () => {
  const forced = await boot({ HERDGATE_BIND: '0.0.0.0', HERDGATE_PUBLIC_URL: 'https://gate.example.com', HERDGATE_TRUSTED_PROXY: '1' });
  assert.match(proxyLine(forced), /CF-Connecting-IP \(env\)/, `the owner may insist on a public bind (${proxyLine(forced)})`);
  const refused = await boot({ HERDGATE_PUBLIC_URL: 'https://gate.example.com', HERDGATE_TRUSTED_PROXY: '0' });
  assert.match(proxyLine(refused), /trusted proxy header: off/, `and may refuse behind a tunnel (${proxyLine(refused)})`);
  const named = await boot({ HERDGATE_PUBLIC_URL: 'https://gate.example.com', HERDGATE_REAL_IP_HEADER: 'X-Forwarded-For' });
  assert.match(proxyLine(named), /X-Forwarded-For \(default\)/, 'the header name is still the owner’s to choose');
});
