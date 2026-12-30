// Linux, opt-in: node scripts/smoke-herdr.mjs [path/to/installed/bin/herdgate.mjs]
// Test the App -> Workers -> local TUI path, without agents, accounts or user config.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { herdrIsInside, herdrStatus, isolatedHerdrEnv, stopIsolatedHerdrServer } from '../test/herdr-isolated.helper.ts';

assert.equal(process.platform, 'linux');
const exec = promisify(execFile);
const cli = realpathSync(process.argv[2] ?? new URL('../bin/herdgate.mjs', import.meta.url));
const root = mkdtempSync('/tmp/hg-app-');
const home = join(root, 'app');
const runtime = join(root, 'run');
const bin = join(root, 'bin');
const env = isolatedHerdrEnv(root, {
  PATH: [bin, dirname(process.execPath), ...process.env.PATH.split(':').filter(path => path.startsWith('/'))].join(':'),
  TMPDIR: root, XDG_RUNTIME_DIR: runtime, XDG_CACHE_HOME: join(root, 'cache'), HERDR_APP_HOME: home,
  LANG: 'C.UTF-8', SHELL: '/bin/sh', TERM: 'xterm-256color', LIBGL_ALWAYS_SOFTWARE: '1',
  HERDGATE_NO_SKILLS: '1', HERDGATE_NO_PI_SKILLS: '1',
}, {});
const options = { cwd: root, env };
const call = async (cmd, ...args) => (await exec(cmd, args, { ...options, timeout: 60000 })).stdout;
const hg = async (...args) => JSON.parse(await call(process.execPath, cli, ...args, '--json'));
const app = async (...args) => JSON.parse(await call('herdr-app', ...args));
const wait = async (label, ready) => {
  for (let i = 0; i < 100; i++) {
    const result = await ready();
    if (result) return result;
    await sleep(150);
  }
  throw new Error(`Timeout: ${label}`);
};
const quote = s => `'${s.replaceAll("'", "'\\''")}'`;
let server, window;
try {
  for (const dir of [bin, home, runtime, dirname(env.HERDR_CONFIG_PATH)]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  writeFileSync(env.HERDR_CONFIG_PATH, 'onboarding = false\n[remote]\nmanage_ssh_config = false\n');
  const shared = { 'frame.welcomed': 'skipped' };
  for (const id of ['codex', 'agy', 'copilot', 'pi']) shared[`agent-usage.${id}QuotaNetwork`] = false;
  writeFileSync(join(home, 'shared.json'), JSON.stringify(shared));
  // Only a real App invocation can write this marker. Never capture worker data.
  const marker = join(root, 'read');
  writeFileSync(join(bin, 'herdgate'), `#!/bin/sh
${quote(process.execPath)} ${quote(cli)} "$@" || exit $?
case "$*" in
  'agents ls --owner --json') echo ready > ${quote(join(root, 'bar'))} ;;
  'agents ls --owner --json -a') echo read > ${quote(marker)} ;;
esac
`, { mode: 0o700 });
  for (const target of ['--tui', '--app']) assert.equal((await hg('doctor', target)).ok, true);
  const install = await hg('mods', 'install');
  assert.equal(install.packages.length, 18);
  assert.equal(install.check.length, 20);
  for (const check of install.check) {
    if (check.result === 'skip' && check.id === 'editor-links') {
      await call('herdr-app', 'check', join(home, 'mods', check.id));
    } else assert.equal(check.result, 'ok', check.id);
  }
  await call('xvfb-run', '--help');
  server = spawn('herdr', ['server'], { ...options, stdio: 'ignore' });
  await wait('private TUI socket', async () => {
    const status = await herdrStatus('herdr', env, root);
    if (status?.running) assert.ok(herdrIsInside(root, status.socket));
    return status?.running;
  });
  assert.ok(JSON.parse(await call(process.execPath, cli, 'agents', 'install')).enabled);
  assert.equal((await hg('agents', 'ls', '--owner')).online, true);
  window = spawn('xvfb-run', ['-a', 'dbus-run-session', '--', 'herdr-app'], {
    ...options, stdio: 'ignore', detached: true,
  });
  await wait('private App socket', async () => existsSync(join(home, 'herdr-app.sock')) &&
    await app('status').then(s => s.layout === 'herdgate-mods', () => false));
  // The App socket can precede Core's layout. Retry only an explicit refusal,
  // never a lost acknowledgement of an action that could have run.
  const { space } = await wait('Core layout', async () => {
    try {
      return await app('do', 'space.new', JSON.stringify({ name: 'Smoke', folder: root, argv: ['/bin/sh'] }));
    } catch (error) {
      if (error.stdout?.includes("layout is unavailable")) return false;
      throw error;
    }
  });
  assert.ok(space);
  try {
    await wait('status bar read', () => existsSync(join(root, 'bar')));
    await app('do', 'herdgate-status.workers');
    await wait('Workers panel read', () => existsSync(marker));
    await app('do', 'mod.open', JSON.stringify({ name: 'go-to' }));
    await wait('Go To overlay', async () => (await app('status')).overlays.includes('go-to'));
    assert.deepEqual((await app('status')).errors, []);
  } finally {
    await app('do', 'space.close', JSON.stringify({ id: space, confirmed: true }));
  }
} finally {
  if (window?.pid && window.exitCode === null) {
    try { process.kill(-window.pid, 'SIGTERM'); } catch { /* already closed */ }
  }
  if (server?.pid && !await stopIsolatedHerdrServer('herdr', env, root)) server.kill();
  const socket = join(runtime, 'herdr-core/default.sock');
  if (existsSync(socket) && lstatSync(socket).isSocket()) {
    // Verify the Core process itself belongs to this test before asking it to stop.
    const { pid } = JSON.parse(await call('hc', 'server', 'status', '--json'));
    const vars = readFileSync(`/proc/${pid}/environ`, 'utf8').split('\0');
    assert.ok(vars.includes(`XDG_RUNTIME_DIR=${runtime}`));
    await call('hc', 'server', 'stop');
  }
  rmSync(root, { recursive: true, force: true });
}
console.log('PASS: 20 mods, local TUI, App workspace, Workers owner read and Go To');
