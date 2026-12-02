import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const skill = join(import.meta.dirname, '..', '.agents', 'skills', 'herdr');
const helper = join(skill, 'herdr_pi.py');
const probeArgs = ['-c', 'import sys; sys.exit(sys.version_info < (3, 11))'];
const python = (process.env.TEST_PYTHON_BIN ? [process.env.TEST_PYTHON_BIN] : [process.platform === 'win32' ? 'python' : 'python3'])
  .find(binary => spawnSync(binary, probeArgs, { timeout: 3000, windowsHide: true }).status === 0);
const skip = !python && 'Python 3.11+ is optional for the skill pack';
const skipHerdr = skip || process.platform === 'win32' && 'the fake Herdr binary is a node script';
const run = (...args: string[]) => {
  const child = spawnSync(python!, [helper, ...args], { encoding: 'utf8', timeout: 8000, windowsHide: true });
  assert.ifError(child.error);
  assert.ok(child.stdout, child.stderr);
  return { code: child.status, result: JSON.parse(child.stdout) };
};

const request = '00000000-0000-4000-8000-000000000001';
const user = { type: 'message', id: 'user', parentId: null,
  message: { role: 'user', content: `[herdr-request:${request}]\nfixture prompt` } };
const reply = { type: 'message', id: 'reply', parentId: user.id,
  message: { role: 'assistant', stopReason: 'stop', content: [{ type: 'text', text: 'fixture reply' }] } };

function snapshot(dir: string, session: string, entries: object[]) {
  const file = join(dir, `${session}.jsonl`);
  writeFileSync(file, [{ type: 'session', version: 3, id: session }, ...entries].map(row => JSON.stringify(row)).join('\n') + '\n');
  return file;
}

test('a reply copied into a different Pi session is not evidence for the expected session', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi observation '));
  try {
    const original = snapshot(dir, 'original', [user, reply]);
    const fork = snapshot(dir, 'fork', [user, reply]);
    const observe = (path: string, ...args: string[]) => run('observe', request, '--session-file', path, ...args);
    assert.equal(observe(fork).result.status, 'response_observed', 'an unpinned snapshot observes the copied reply');
    const pinned = observe(original, '--expect-session', 'original');
    assert.equal(pinned.code, 0);
    assert.equal(pinned.result.session_id, 'original');
    assert.equal(pinned.result.response_entry_id, 'reply');
    assert.equal(Object.hasOwn(pinned.result, 'answer'), false);
    const wrong = observe(fork, '--expect-session', 'original', '--include-answer');
    assert.deepEqual(wrong, { code: 2, result: { status: 'unverified', reason: 'unexpected_session_id', request_id: request } });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a pinned observation does not infer a reply from tool output or accept a fork inside the same session', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi branches '));
  try {
    const tool = { type: 'message', id: 'tool', parentId: user.id, message: { role: 'toolResult', content: 'not an answer' } };
    const observe = (entries: object[]) => run('observe', request, '--session-file', snapshot(dir, 'same', entries), '--expect-session', 'same');
    const pending = observe([user, tool]);
    assert.equal(pending.code, 1);
    assert.equal(pending.result.status, 'request_observed');
    const ambiguous = observe([user, tool, reply]);
    assert.equal(ambiguous.code, 2);
    assert.equal(ambiguous.result.reason, 'ambiguous_request_branch');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the bundled Pi profile catalog exposes only model/thinking arguments', { skip }, () => {
  const { code, result } = run('profile', 'show', 'advisor', '--file', join(skill, 'profiles.example.toml'));
  assert.equal(code, 0);
  assert.equal(result.profile.kind, 'pi');
  assert.deepEqual(result.profile.pi_args, ['--thinking', 'high']);
});

// A fake `herdr` binary: canned JSON per subcommand, driven by FAKE_* variables.
const fakeHerdr = (dir: string) => {
  const file = join(dir, 'herdr');
  writeFileSync(file, `#!/usr/bin/env node
const argv = process.argv.slice(2);
if (argv[0] === '--machine') argv.splice(0, 2);
const [group, verb] = argv;
const rest = argv.slice(2);
const target = rest[0] && !rest[0].startsWith('-') ? rest[0] : undefined;
const ok = result => { console.log(JSON.stringify({ id: 'fake', result })); };
const fail = code => { console.error(JSON.stringify({ id: 'fake', error: { code, message: code } })); process.exit(1); };
const flag = name => rest[rest.indexOf(name) + 1];
const session = id => '/home/u/.pi/agent/sessions/cwd/2026-11-30T04-02-22-116Z_' + id + '.jsonl';
if (group === 'pane' && verb === 'list') ok({ panes: ([
  { pane_id: 'wR:p1', workspace_id: 'wR', tab_id: 'wR:t1', agent: 'pi', agent_status: 'working', agent_session: { value: session('11111111-1111-4111-8111-111111111111') }, cwd: '/repo', terminal_title_stripped: 'pi - repo', focused: false },
  { pane_id: 'wR:p2V', workspace_id: 'wR', tab_id: 'wR:t2', agent: null, agent_status: 'unknown', cwd: '/tmp', terminal_title: 'sh', focused: true },
  { pane_id: 'w8:p3', workspace_id: 'w8', tab_id: 'w8:t1', agent: 'pi', agent_status: 'idle', agent_session: { value: session('22222222-2222-4222-8222-222222222222') }, cwd: '/other' }]).filter(pane => !rest.includes('--workspace') || pane.workspace_id === flag('--workspace')) });
else if (group === 'tab' && verb === 'list') ok({ tabs: [{ tab_id: 'wR:t1', label: 'agents' }, { tab_id: 'wR:t2', label: '7' }] });
else if (group === 'api' && verb === 'schema') console.log(JSON.stringify({ schemas: { request: { oneOf: [
  { properties: { method: { const: 'pane.run' }, params: { $ref: '#/schemas/request/$defs/PaneRunParams' } } },
  { properties: { method: { const: 'agent.wait' }, params: { $ref: '#/schemas/request/$defs/AgentWaitParams' } } } ],
  $defs: { PaneRunParams: { properties: { pane_id: { type: 'string' }, command: { type: 'string' } }, required: ['pane_id', 'command'] },
    AgentWaitParams: { properties: { target: { type: 'string' }, until: { type: 'array', items: { $ref: '#/schemas/request/$defs/AgentStatus' } }, timeout_ms: { type: ['integer', 'null'] } }, required: ['target'] },
    AgentStatus: { enum: ['idle', 'working'] } } } } }));
else if (group === 'pane' && verb === 'get') (target === 'wR:pZZ' ? fail('pane_not_found') : ok({ pane: { pane_id: target, agent: target === 'wR:p1' ? 'pi' : null } }));
else if (group === 'pane' && verb === 'run') ok({ type: 'queued' });
else if (group === 'pane' && verb === 'wait-output') {
  const marker = /__hg_run_[0-9a-f]+__/.exec(flag('--regex'))[0];
  if (process.env.FAKE_WAIT === 'timeout') fail('timeout');
  else if (process.env.FAKE_WAIT === 'closed') fail('pane_not_found');
  else ok({ matched_line: marker + (process.env.FAKE_EXIT || '0'), read: { text: ['u@h:/tmp$ ' + process.env.FAKE_ECHO + '; echo "' + marker + '$?"', ...process.env.FAKE_OUT.split('|'), marker + (process.env.FAKE_EXIT || '0'), 'u@h:/tmp$ '].join('\\n') } });
}
else if (group === 'agent' && verb === 'wait') (process.env.FAKE_STATE === 'working' ? fail('timeout') : ok({ agent_status: process.env.FAKE_STATE || 'idle' }));
else if (group === 'agent' && verb === 'get') (target === 'wR:p2V' ? fail('agent_not_found') : ok({ agent: { pane_id: target, agent_status: process.env.FAKE_STATE || 'idle' } }));
else if ((group === 'agent' || group === 'pane') && verb === 'read') console.log('\\u001b[31mlast line\\u001b[0m');
else fail('unknown_command');
`);
  chmodSync(file, 0o755);
  return file;
};

const withHerdr = (dir: string, env: NodeJS.ProcessEnv, ...args: string[]) => {
  const child = spawnSync(python!, [helper, ...args], { encoding: 'utf8', timeout: 8000, windowsHide: true,
    env: { ...process.env, HERDR_BIN_PATH: fakeHerdr(dir), ...env } });
  assert.ifError(child.error);
  return { code: child.status, out: child.stdout, err: child.stderr };
};

test('panes flattens pane, tab, agent, state and session in one call instead of parsing pane list by hand', { skip: skipHerdr }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi panes '));
  try {
    const all = withHerdr(dir, {}, 'panes', '--json');
    assert.equal(all.code, 0, all.err);
    const { panes } = JSON.parse(all.out);
    type Row = { pane: string; agent: string | null; status: string | null; session: string | null; tab_label: string | null };
    assert.deepEqual(panes.map((pane: Row) => [pane.pane, pane.agent, pane.status, pane.session?.slice(0, 8) ?? null, pane.tab_label]),
    [['wR:p1', 'pi', 'working', '11111111', 'agents'], ['wR:p2V', null, null, null, '7'], ['w8:p3', 'pi', 'idle', '22222222', null]]);
    const bySession = withHerdr(dir, {}, 'panes', '--session', '2222', '--agent', 'pi');
    assert.equal(bySession.code, 0, bySession.err);
    assert.match(bySession.out, /^w8:p3\s+w8:t1\s+\*?\s?pi\s+idle\s+22222222 \/other$/m);
    const text = withHerdr(dir, {}, 'panes', '--workspace', 'wR', '--cwd', '/tmp');
    assert.equal(text.out.trim(), 'wR:p2V   wR:t2   * -      -        -        /tmp  7');
    assert.equal(withHerdr(dir, {}, 'panes', '--status', 'idle', '--workspace', 'wR').out, '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('schema prints one method\'s parameters or lists methods without re-reading the whole schema', { skip: skipHerdr }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi schema '));
  try {
    const wait = withHerdr(dir, {}, 'schema', 'agent.wait');
    assert.equal(wait.code, 0, wait.err);
    assert.equal(wait.out, 'agent.wait  params=AgentWaitParams  required=target\n  target               string  *\n  until                array of AgentStatus (idle|working)\n  timeout_ms           integer|null\n');
    const list = withHerdr(dir, {}, 'schema', '--list', 'pane.', '--json');
    assert.deepEqual(JSON.parse(list.out), { methods: ['pane.run'] });
    const unknown = withHerdr(dir, {}, 'schema', 'pane.fly');
    assert.deepEqual({ code: unknown.code, reason: JSON.parse(unknown.out).reason }, { code: 2, reason: 'unknown_method' });
    assert.equal(JSON.parse(withHerdr(dir, {}, 'schema', '--json').out).reason, 'expected_method_name_or_list');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('run returns the command\'s output and exit code from a shell pane and refuses agent or missing panes', { skip: skipHerdr }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi run '));
  try {
    const env = { FAKE_ECHO: 'seq 1 3; false', FAKE_OUT: '1|2|3', FAKE_EXIT: '1' };
    const failing = withHerdr(dir, env, 'run', 'wR:p2V', 'seq 1 3; false', '--json');
    assert.equal(failing.code, 1, failing.err);
    assert.deepEqual(JSON.parse(failing.out), { pane: 'wR:p2V', machine: null, shell: 'sh', finished: true, exit: 1, output: '1\n2\n3', truncated: false });
    const ok = withHerdr(dir, { FAKE_ECHO: 'echo done', FAKE_OUT: 'done' }, 'run', 'wR:p2V', 'echo done', '--machine', 'laptop');
    assert.equal(ok.code, 0, ok.err);
    assert.equal(ok.out, 'done\nhg-run: exit=0 pane=wR:p2V\n');
    const timeout = withHerdr(dir, { FAKE_WAIT: 'timeout' }, 'run', 'wR:p2V', 'sleep 9', '--json');
    assert.equal(timeout.code, 3);
    assert.equal(JSON.parse(timeout.out).state, 'unfinished_or_output_scrolled');
    const closed = withHerdr(dir, { FAKE_WAIT: 'closed' }, 'run', 'wR:p2V', 'exit 3', '--json');
    assert.equal(closed.code, 3);
    assert.equal(JSON.parse(closed.out).state, 'pane_closed');
    const agentPane = withHerdr(dir, {}, 'run', 'wR:p1', 'echo x');
    assert.equal(JSON.parse(agentPane.out).reason, 'pane_has_agent_or_unknown_use_agent_prompt');
    assert.equal(JSON.parse(withHerdr(dir, {}, 'run', 'wR:pZZ', 'echo x').out).reason, 'herdr_pane_not_found');
    assert.equal(JSON.parse(withHerdr(dir, {}, 'run', 'reviewer', 'echo x').out).reason, 'expected_explicit_pane_id');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('wait waits once with a bounded timeout and prints the state and recent lines; a pane without an agent is refused', { skip: skipHerdr }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg pi wait '));
  try {
    const reached = withHerdr(dir, { FAKE_STATE: 'idle' }, 'wait', 'wR:p1', '--lines', '3', '--json');
    assert.equal(reached.code, 0, reached.err);
    assert.deepEqual(JSON.parse(reached.out), { target: 'wR:p1', state: 'idle', reached: true, tail: 'last line' });
    const working = withHerdr(dir, { FAKE_STATE: 'working' }, 'wait', 'wR:p1', '--timeout', '1', '--until', 'blocked');
    assert.equal(working.code, 3);
    assert.equal(working.out, 'hg-wait: wR:p1 state=working reached=no\nlast line\n');
    assert.equal(JSON.parse(withHerdr(dir, {}, 'wait', 'wR:p2V', '--timeout', '1').out).reason, 'target_has_no_agent');
    assert.equal(JSON.parse(withHerdr(dir, {}, 'wait', 'wR:p1', '--until', 'flying').out).reason, 'unknown_wait_state');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
