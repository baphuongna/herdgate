// Pi's online quota checks run against a local HTTP server. No real account or endpoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const collector = fileURLToPath(new URL('./collect.mjs', import.meta.url));
const now = Date.parse('2026-12-24T06:00:00Z');
const hour = 3_600_000, day = 86_400_000;
const zaiKey = 'zai-secret-key-value';
const codexToken = 'codex-access-token-'.repeat(8); // longer than the 64-character display limit
const accountId = 'account-uuid-1234';
const monthReset = now + 15 * day + 2 * hour;

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pi-quota-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const authFile = path.join(home, '.pi', 'agent', 'auth.json');
  fs.mkdirSync(path.dirname(authFile), { recursive: true });
  fs.writeFileSync(authFile, JSON.stringify({
    zai: { type: 'api_key', key: zaiKey },
    'openai-codex': { type: 'oauth', access: codexToken, refresh: 'refresh-secret', expires: now + day, accountId },
  }), { mode: 0o600 });
  const seen = [];
  let replies = {
    '/zai': { status: 200, body: { data: { level: 'pro', limits: [
      { type: 'TOKENS_LIMIT', unit: 3, number: 5, percentage: 19, nextResetTime: now + 2 * hour },
      { type: 'TIME_LIMIT', unit: 5, number: 1, percentage: 17, nextResetTime: monthReset },
    ] } } },
    '/codex': { status: 200, body: { plan_type: 'plus', rate_limit: {
      primary_window: { used_percent: 12, limit_window_seconds: 18000, reset_at: now / 1000 + 3 * 3600 },
      secondary_window: { used_percent: 34, limit_window_seconds: 604800, reset_at: now / 1000 + 3 * 86400 },
    } } },
  };
  const server = http.createServer((req, res) => {
    seen.push({ url: req.url, headers: req.headers });
    const reply = replies[req.url];
    if (!reply) { res.statusCode = 404; res.end('{}'); return; }
    res.statusCode = reply.status;
    res.setHeader('Content-Type', 'application/json');
    res.end(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body));
  });
  t.after(() => server.close());
  const listen = () => new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const run = async (args = [], env = {}) => {
    const port = server.address()?.port ?? (await listen(), server.address().port);
    const child = spawn(process.execPath, [collector, '--home', home, '--no-devcontainers', '--no-rg', '--no-state',
      '--now', String(now), ...args], {
      env: { ...process.env, PI_CODING_AGENT_DIR: '', HERDR_USAGE_QUOTA_URL_ZAI: `http://127.0.0.1:${port}/zai`,
        HERDR_USAGE_QUOTA_URL_CODEX: `http://127.0.0.1:${port}/codex`, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; });
    child.stderr.on('data', b => { stderr += b; });
    const code = await new Promise(resolve => child.on('close', resolve));
    return { code, stdout, stderr, doc: code === 0 ? JSON.parse(stdout) : null };
  };
  return { home, authFile, seen, run, setReplies: next => { replies = next; } };
}

test('Pi online quotas are opt-in and require an enabled agent', async t => {
  const f = fixture(t);
  for (const args of [[], ['--limits'], ['--pi-quota-network', '--no-pi'], ['--pi-quota-network', '--agy-limits']]) {
    const r = await f.run(args);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.doc.limits.piOnline, undefined);
  }
  assert.equal(f.seen.length, 0);
});

test('Pi reads z.ai and OpenAI Codex limits with only the credential sent to its own endpoint', async t => {
  const f = fixture(t);
  const r = await f.run(['--limits', '--pi-quota-network', '--no-claude', '--no-copilot']);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stderr, '');
  assert.doesNotMatch(r.stdout, /zai-secret-key-value|codex-access-token|refresh-secret|account-uuid/);
  const online = r.doc.limits.piOnline;
  assert.equal(online.at, now);
  assert.deepEqual(online.readings, [
    { provider: 'zai', source: 'pi', at: now, plan: 'pro',
      fiveHour: { pct: 19, resets: now + 2 * hour },
      month: { pct: 17, resets: monthReset, start: Date.parse('2026-12-08T08:00:00Z') } },
    { provider: 'codex', source: 'pi', at: now, plan: 'plus',
      fiveHour: { pct: 12, resets: now + 3 * hour },
      week: { pct: 34, resets: now + 3 * day } },
  ]);
  assert.equal(f.seen.length, 2);
  const zai = f.seen.find(x => x.url === '/zai'), codex = f.seen.find(x => x.url === '/codex');
  assert.equal(zai.headers.authorization, `Bearer ${zaiKey}`);
  assert.equal(zai.headers['chatgpt-account-id'], undefined);
  assert.equal(codex.headers.authorization, `Bearer ${codexToken}`);
  assert.equal(codex.headers['chatgpt-account-id'], accountId);
  assert.match(codex.headers['user-agent'], /^Mozilla\/5\.0/);
  assert.equal(zai.headers['accept'], 'application/json');
});

test('Pi remote full scans include its online check, and z.ai weekly token windows still map to a week', async t => {
  const f = fixture(t);
  f.setReplies({
    '/zai': { status: 200, body: { data: { level: 'max', limits: [
      { type: 'TOKENS_LIMIT', unit: 3, number: 5, percentage: 8, nextResetTime: now + 4 * hour },
      { type: 'TOKENS_LIMIT', unit: 6, number: 1, percentage: 44, nextResetTime: now + 5 * day },
    ] } } },
    '/codex': { status: 200, body: { rate_limit: { primary_window: { used_percent: 1, limit_window_seconds: 18000, reset_at: now / 1000 + 3600 } } } },
  });
  const off = await f.run(['--no-quotas', '--no-claude', '--no-codex', '--no-copilot', '--no-opencode', '--no-agy',
    '--pi-quota-network', '--limits']);
  assert.equal(off.code, 0, off.stderr);
  const zai = off.doc.limits.piOnline.readings.find(x => x.provider === 'zai');
  assert.deepEqual([zai.week.pct, zai.week.resets], [44, now + 5 * day]);
  assert.deepEqual([zai.fiveHour.pct, zai.fiveHour.resets], [8, now + 4 * hour]);
  assert.equal(zai.month, undefined);
  const piCodex = off.doc.limits.piOnline.readings.find(x => x.provider === 'codex');
  assert.deepEqual([piCodex.fiveHour.pct, piCodex.week], [1, undefined]);
  // The same flags in a full scan, as a connected machine runs it.
  const full = await f.run(['--no-quotas', '--no-claude', '--no-codex', '--no-copilot', '--no-opencode', '--no-agy',
    '--pi-quota-network']);
  assert.equal(full.code, 0, full.stderr);
  assert.deepEqual(full.doc.limits.piOnline, off.doc.limits.piOnline);
});

test('Pi online failures keep the answer empty, missing logins return an empty reading, and invalid windows are dropped', async t => {
  const f = fixture(t);
  f.setReplies({
    '/zai': { status: 500, body: '{}' },
    '/codex': { status: 200, body: { rate_limit: {
      primary_window: { used_percent: 150, limit_window_seconds: 18000, reset_at: now / 1000 + 3600 },
      secondary_window: { used_percent: 20, limit_window_seconds: 3600, reset_at: now / 1000 + 3600 },
    } } },
  });
  const failed = await f.run(['--limits', '--pi-quota-network']);
  assert.equal(failed.code, 0, failed.stderr);
  assert.equal(failed.doc.limits.piOnline, undefined);
  fs.rmSync(f.authFile);
  f.setReplies({});
  const none = await f.run(['--limits', '--pi-quota-network']);
  assert.equal(none.code, 0, none.stderr);
  assert.deepEqual(none.doc.limits.piOnline, { at: now, readings: [] });
});
