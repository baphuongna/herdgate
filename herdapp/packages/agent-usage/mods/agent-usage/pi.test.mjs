// node --test pi.test.mjs
//
// Pi's sessions, as collect.mjs reads them (POSIX & Windows-safe): the entries that carry usage,
// the header, compaction, the copies beside a live file that are not read, a session run again
// under its name, a torn line, and --no-pi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./collect.mjs', import.meta.url));
const NOW = Date.parse('2026-11-24T10:30:00Z');
const TZ = 'Europe/Rome';
const HAS_RG = spawnSync('rg', ['--version'], { stdio: 'ignore' }).status === 0;
const OTHERS_OFF = ['--no-devcontainers', '--no-claude', '--no-codex', '--no-copilot', '--no-opencode', '--no-agy', '--no-quotas'];

function homeOf(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-pi-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  return home;
}
const put = (file, lines) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, lines.map((x) => JSON.stringify(x)).join('\n') + '\n'); };
const ms = (iso) => Date.parse(iso);

// Pi's own shapes: a usage object with its cost, a header, a model change, a message, a compaction.
const usage = ({ input = 0, output = 0, cacheRead = 0, cacheWrite = 0, reasoning = 0, total = 0, paid = total > 0 } = {}) => ({
  input, output, cacheRead, cacheWrite, ...(reasoning ? { reasoning } : {}), totalTokens: input + output + cacheRead + cacheWrite,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total, totalFromProvider: paid },
});
const head = (id, cwd, ts = '2026-11-24T09:00:00.000Z') => ({ type: 'session', version: 3, id, timestamp: ts, cwd });
const change = (id, parentId, ts, modelId) => ({ type: 'model_change', id, parentId, timestamp: ts, provider: 'zai', modelId });
const message = (id, parentId, ts, m) => ({ type: 'message', id, parentId, timestamp: ts, message: { ...m, timestamp: ms(ts) } });
const reply = (id, parentId, ts, model, u, extra = {}) => message(id, parentId, ts, { role: 'assistant', content: [], api: 'openai-completions', provider: 'zai', model, usage: u, stopReason: 'stop', ...extra });
const compaction = (id, parentId, ts, u) => ({ type: 'compaction', id, parentId, timestamp: ts, summary: 's', firstKeptEntryId: null, tokensBefore: 0, details: {}, usage: u, fromHook: false });
const info = (id, parentId, ts, name) => ({ type: 'session_info', id, parentId, timestamp: ts, name });

const T = {
  m1: '2026-11-24T09:00:01.000Z', u1: '2026-11-24T09:00:02.000Z', a1: '2026-11-24T09:00:05.000Z', e1: '2026-11-24T09:05:00.000Z',
  a2: '2026-11-24T09:10:00.000Z', c1: '2026-11-24T09:20:00.000Z', s1: '2026-11-24T09:21:00.000Z',
  x1: '2026-11-24T09:31:00.000Z', x2: '2026-11-24T10:00:00.000Z', y1: '2026-11-24T09:45:00.000Z',
};
const A1 = usage({ input: 100, output: 20, cacheRead: 1000, cacheWrite: 200, reasoning: 8, total: 0.36 });

function fixture(home) {
  const dir = (slug) => path.join(home, '.pi', 'agent', 'sessions', slug);
  const app = dir('--work-app--');
  put(path.join(app, '2026-11-24T09-00-00-000Z_sess-a.jsonl'), [
    head('sess-a', '/work/app'),
    change('m1', null, T.m1, 'glm-5.3'),
    message('u1', 'm1', T.u1, { role: 'user', content: [{ type: 'text', text: 'a "usage":{ decoy' }] }), // no usage: not a line the needles find
    reply('a1', 'u1', T.a1, 'glm-5.3', A1),
    reply('e1', 'a1', T.e1, 'glm-5.3', usage(), { stopReason: 'error', errorMessage: '429' }), // a retry: no reply
    reply('a2', 'e1', T.a2, 'deepseek-v4.1-flash', usage({ input: 50, output: 10, reasoning: 4 })), // its plan's price: 0
    compaction('c1', 'a2', T.c1, usage({ input: 30, output: 5, reasoning: 1 })), // the session's model then: glm-5.3
    info('s1', 'c1', T.s1, '  pi-crew: probe '),
  ]);
  // Copies beside the live file: the same header id, entries of their own. Not Pi's, not read.
  put(path.join(app, '2026-11-24T09-00-00-000Z_sess-a.bak-2026-07-17.jsonl'), [head('sess-a', '/work/app'), reply('old1', 'm1', T.a1, 'glm-5.3', usage({ input: 999 }))]);
  put(path.join(app, '2026-11-24T09-00-00-000Z_sess-a.jsonl.tmp'), [head('sess-a', '/work/app'), reply('t1', null, T.a1, 'glm-5.3', usage({ input: 777 }))]);
  // A session named by a person, run again: two files, one id in their headers.
  const app2 = dir('--work-app2--');
  put(path.join(app2, '2026-11-24T09-30-00-000Z_crew-team1.jsonl'), [head('crew-team1', '/work/app2', '2026-11-24T09:30:00.000Z'), reply('x1', null, T.x1, 'plain', usage({ input: 5, output: 5 }))]);
  put(path.join(app2, '2026-11-24T10-00-00-000Z_crew-team1.jsonl'), [
    head('crew-team1', '/work/app2', '2026-11-24T10:00:00.000Z'), reply('x2', null, T.x2, 'plain', usage({ input: 20, output: 20, total: 0.5 })), info('i2', 'x2', '2026-11-24T10:01:00.000Z', 'crew run 2'),
  ]);
  // A torn first line (no header): the folder's name says the project. A torn usage line: lost.
  const torn = path.join(dir('--work-app3--'), '2026-11-24T09-45-00-000Z_torn.jsonl');
  fs.mkdirSync(path.dirname(torn), { recursive: true });
  const cut = JSON.stringify(reply('z1', null, T.y1, 'm', usage({ input: 373, output: 72, cacheRead: 9 })));
  fs.writeFileSync(torn, [
    JSON.stringify(reply('y1', null, T.y1, 'm', usage({ input: 1, output: 2 }))),
    cut.slice(0, cut.length - 60) + JSON.stringify(reply('z2', 'y1', T.y1, 'm', usage({ input: 5, output: 5 }))),
  ].join('\n') + '\n');
}

function run(home, extra = [], mode = 'rg') {
  const r = spawnSync(process.execPath, [SCRIPT, '--home', home, '--now', String(NOW), '--no-state', ...OTHERS_OFF, ...extra, ...(mode === 'norg' ? ['--no-rg'] : [])], {
    encoding: 'utf8', timeout: 60_000, maxBuffer: 1 << 26,
    env: { ...process.env, TZ, HERDR_USAGE_SQLITE: 'none', HERDR_USAGE_AGY: '[]' },
  });
  assert.equal(r.status, 0, r.error?.message || r.stderr);
  assert.equal(r.stderr, '');
  return JSON.parse(r.stdout);
}
const stable = (doc) => { const d = structuredClone(doc); delete d.took.ms; delete d.took.via; return d; };
const piRows = (doc, project) => doc.rows.filter((r) => r.agent === 'pi' && r.project === project);
const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);

test('Pi: usage entries, the header, compaction, copies not read, a session run again, a torn line', (t) => {
  const home = homeOf(t);
  fixture(home);
  const doc = run(home, [], 'norg');

  // Only Pi is on: its rows, and nothing of it among the limits or the other models.
  assert.deepEqual([...new Set(doc.rows.map((r) => r.agent))], ['pi']);
  assert.equal(doc.other.pi, undefined);
  assert.equal(Object.hasOwn(doc.limits, 'pi'), false);

  // Replies are as Pi wrote them: reasoning inside output, the cache apart from input; a
  // compaction adds its tokens to the model of the session then, without being a reply; a retry
  // with no tokens is no reply; a cost of 0 is no price.
  const rows = piRows(doc, '/work/app');
  assert.deepEqual(rows.map((r) => [r.model, r.n]), [['deepseek-v4.1-flash', 1], ['glm-5.3', 1]]);
  const glm = rows[1], ds = rows[0];
  assert.deepEqual([glm.d, glm.h, glm.n, glm.in, glm.out, glm.cr, glm.cw, glm.cost, glm.where, glm.box, glm.sub], ['2026-11-24', 10, 1, 130, 25, 1000, 200, 0.36, 'host', null, false]);
  assert.deepEqual([ds.n, ds.in, ds.out, ds.cr, ds.cw, ds.cost], [1, 50, 10, 0, 0, null]);

  // Every token once: not the 999 of the .bak copy nor the 777 of the .tmp one; the torn line lost.
  const all = doc.rows.filter((r) => r.agent === 'pi');
  assert.deepEqual(['in', 'out', 'cr', 'cw'].map((k) => sum(all, k)), [206, 62, 1000, 200]);
  assert.equal(doc.took.bad, 1);
  const source = doc.took.sources.find((s) => s.agent === 'pi');
  assert.deepEqual([source.where, source.files], ['host', 4]);
  assert.deepEqual(doc.took.sources.map((s) => s.agent), ['pi']);

  // Sessions: the day's count of a session per project; the biggest ones by their header id,
  // two files of one named session as one, a file without a header by its name and folder.
  assert.deepEqual(doc.sessions.map((s) => [s.agent, s.project, s.n]), [['pi', '/work/app', 1], ['pi', '/work/app2', 1], ['pi', '/work/app3', 1]]);
  const top = (id) => doc.top.find((s) => s.agent === 'pi' && s.sessionId === id);
  assert.deepEqual([top('sess-a').n, top('sess-a').tok, top('sess-a').cost, top('sess-a').model, top('sess-a').title, top('sess-a').project, top('sess-a').sub],
    [2, 1415, 0.36, 'glm-5.3', 'pi-crew: probe', '/work/app', 0]);
  assert.deepEqual(top('sess-a').models, { 'deepseek-v4.1-flash': [60, null, 50, 10, 0, 0], 'glm-5.3': [1355, 0.36, 130, 25, 200, 1000] });
  assert.deepEqual([top('crew-team1').n, top('crew-team1').tok, top('crew-team1').cost, top('crew-team1').model, top('crew-team1').title, top('crew-team1').first, top('crew-team1').last],
    [2, 50, 0.5, 'plain', 'crew run 2', ms(T.x1), ms(T.x2)]);
  const torn = top('2026-11-24T09-45-00-000Z_torn');
  assert.deepEqual([torn.project, torn.n, torn.tok, torn.cost, torn.title], ['/work/app3', 1, 3, null, null]);

  // The hour's activity and the hour's cost, as for every agent.
  assert.deepEqual(doc.punch.filter((p) => p.n > 0).map((p) => [p.dow, p.h, p.n, p.cost]), [[1, 10, 4, 0.36], [1, 11, 1, 0.5]]); // Tuesday 24 November 2026, Rome (UTC+1)
  assert.deepEqual(doc.recent.map((r) => [r.project, r.model, r.n60, r.tok60, r.cost60]), [['/work/app2', 'plain', 2, 50, 0.5], ['/work/app3', 'm', 1, 3, 0]]);
});

test('Pi: ripgrep and the plain reader give one document; --no-pi leaves Pi out', (t) => {
  const home = homeOf(t);
  fixture(home);
  const plain = run(home, [], 'norg');
  if (HAS_RG) assert.deepEqual(stable(run(home, [], 'rg')), stable(plain));
  const off = run(home, ['--no-pi'], HAS_RG ? 'rg' : 'norg');
  assert.deepEqual(off.rows, []);
  assert.deepEqual(off.sessions, []);
  assert.deepEqual(off.off, ['claude', 'codex', 'copilot', 'opencode', 'agy', 'pi']);
  assert.deepEqual(off.took.sources, []);
});
