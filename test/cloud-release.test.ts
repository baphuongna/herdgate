import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { encode } from '../src/protocol/envelope.ts';
import { exportTree } from './util2.ts';

const repo = join(import.meta.dirname, '..');
const token = 'release-test-owner-only';
const host = 'gate.fixture.invalid';
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('HERDGATE_')));

function run(cwd: string, bin: string, ...args: string[]): string;
function run(timeout: number, cwd: string, bin: string, ...args: string[]): string;
function run(a: number | string, b: string, c: string, ...rest: string[]) {
  const [limit, cwd, bin, args] = typeof a === 'number' ? [a, b, c, rest] : [25_000, a as string, b, [c, ...rest]];
  const r = spawnSync(bin, args, { cwd, env, encoding: 'utf8', timeout: limit });
  assert.ifError(r.error);
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

test('release set contains a clean compiled Cloud that serves the PWA and preserves pairing and pins', {
  skip: process.platform !== 'linux', timeout: 240_000,
}, async () => {
  const stage = mkdtempSync(join(tmpdir(), 'hg cloud release '));
  const version = (JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')) as { version: string }).version;
  const out = join(stage, 'out');
  const cloudName = `herdgate-cloud-${version}`;
  const cloud = join(stage, cloudName);
  const archive = join(out, cloudName + '.tar.gz');
  const npm = `bom0792-herdgate-${version}.tgz`;
  const hostZip = `herdgate-host-${version}.zip`;
  const state = join(stage, 'state');
  const tokenFile = join(stage, 'owner-token');
  const sshKey = join(state, 'ssh_host_ed25519.json');
  const vapid = join(state, 'vapid.json');
  const cloudEnv = {
    ...env, HERDGATE_ACCOUNT_TOKEN_FILE: tokenFile, HERDGATE_STATE: join(state, 'state.json'),
    HERDGATE_PUBLIC_HOST: host, HERDGATE_PUBLIC_URL: `https://${host}`, HERDGATE_PORT: '0',
    HERDGATE_SSH_PORT: '0', HERDGATE_SSH_HOST: 'ssh.fixture.invalid', HERDGATE_SSH_PUBLIC_PORT: '2299',
  };
  let child: ReturnType<typeof spawn> | undefined;
  const stop = async () => {
    if (!child) return;
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      const timer = setTimeout(() => child?.kill('SIGKILL'), 2500).unref();
      try { await exited; } finally { clearTimeout(timer); }
    }
    child = undefined;
  };
  const start = async () => {
    let log = '';
    child = spawn(process.execPath, ['--no-experimental-strip-types', 'runtime/cloud/main.js'], {
      cwd: cloud, env: cloudEnv, stdio: ['ignore', 'ignore', 'pipe'],
    });
    child.stderr?.on('data', (chunk) => { log += String(chunk); });
    for (let i = 0; i < 100; i++) {
      const port = log.match(/listening on http:\/\/127\.0\.0\.1:(\d+)/)?.[1];
      if (port) return `http://127.0.0.1:${port}`;
      assert.equal(child.exitCode, null, log);
      await delay(25);
    }
    throw new Error(`Cloud did not start: ${log}`);
  };
  const request = (base: string, path: string, options: { method?: string; body?: string; headers?: Record<string, string> } = {}) =>
    new Promise<Response>((resolve, reject) => {
      const req = httpRequest(base + path, {
        method: options.method, signal: AbortSignal.timeout(2000),
        headers: { Host: host, ...options.headers },
      }, async (res) => {
        try {
          const chunks = [];
          for await (const chunk of res) chunks.push(chunk as Buffer);
          resolve(new Response(new Uint8Array(Buffer.concat(chunks)), { status: res.statusCode }));
        } catch (err) { reject(err); }
      });
      req.once('error', reject);
      req.end(options.body);
    });
  const hello = async (base: string) => {
    const ws = new WebSocket(base.replace('http:', 'ws:') + '/v1/device/ws', { headers: { Host: host } });
    try {
      const signal = AbortSignal.timeout(2000);
      ws.once('open', () => ws.send(encode({ t: 'hello', accountToken: token })));
      const [message] = await once(ws, 'message', { signal });
      return JSON.parse(String(message)) as { t: string; agents: { roomId: string }[]; ssh: { host: string; port: number } };
    } finally { ws.terminate(); }
  };
  try {
    // Bài học C34: the script now builds the herdview frontend and the view runtime into the tree it runs in, so it runs
    // in a COPY of this tree — never in the checkout, whose `herdview/dist` is the build the owner was told about. The
    // copy holds nothing git ignores: no `herdview/dist`, no `dist/view-runtime`. What the npm tarball ships of those is
    // what the script itself built.
    // A clean clone has no `herdview/dist` at all: then there must still be none afterwards (a checkout that has one
    // must keep it, to the millisecond).
    const checkoutDist = join(repo, 'herdview/dist/index.html');
    const distStamp = existsSync(checkoutDist) ? statSync(checkoutDist).mtimeMs : null;
    const tree = join(stage, 'tree');
    exportTree(repo, tree);
    assert.equal(existsSync(join(tree, 'herdview/dist')), false, 'the copy starts without a frontend build');
    assert.equal(existsSync(join(tree, 'dist/view-runtime')), false, 'the copy starts without a view runtime');
    run(180_000, tree, 'bash', 'scripts/build-release.sh', out);
    assert.equal(existsSync(checkoutDist) ? statSync(checkoutDist).mtimeMs : null, distStamp, 'the release script built into the checkout');
    assert.equal(run(out, 'sha256sum', '-c', 'SHA256SUMS').split('\n').length, 3);
    const cloudFiles = run(out, 'tar', '-tzf', archive).split('\n');
    const npmFiles = run(out, 'tar', '-tzf', npm).split('\n');
    // The npm package carries what `herdgate view` runs — built by the script from this tree (a clean tree shipped 215
    // files, none of them a frontend, before Bài học C34 was fixed: the registry's 0.16.10 has 850).
    const frontend = npmFiles.filter((f) => f.startsWith('package/herdview/dist/'));
    const viewRuntime = npmFiles.filter((f) => f.startsWith('package/dist/view-runtime/') && f.endsWith('.js'));
    assert.ok(frontend.includes('package/herdview/dist/index.html'), 'the npm package ships the herdview frontend');
    assert.ok(frontend.length > 500, `with its assets (${frontend.length} files)`);
    assert.ok(viewRuntime.includes('package/dist/view-runtime/herdview/server/bridge.js'), 'the npm package ships the view runtime');
    assert.ok(viewRuntime.length > 20, `with its modules (${viewRuntime.length} files)`);
    run(stage, 'tar', '-xzf', join(out, npm));
    for (const file of ['herdview/dist/index.html', 'dist/view-runtime/herdview/server/bridge.js']) {
      assert.ok(readFileSync(join(stage, 'package', file)).equals(readFileSync(join(tree, file))), `${file} in the tarball is the build the script made: ${file}`);
    }
    assert.ok(cloudFiles.includes(`${cloudName}/runtime/cloud/ssh-tcp-edge.js`));
    assert.ok(cloudFiles.includes(`${cloudName}/package-lock.json`));
    assert.ok(npmFiles.includes('package/.agents/skills/herdr/SKILL.md'));
    const hostFiles = run(out, 'unzip', '-Z1', hostZip).split('\n');
    assert.ok(hostFiles.includes('templates/herdgate-via.mjs'));
    for (const file of ['herdr-plugin.toml', 'README.md', 'server/index.mjs', 'server/install.mjs', 'server/delegate.mjs', 'server/pi-inbox.mjs', 'server/return.mjs', 'server/layout.mjs', 'server/control.mjs', 'server/herdr.mjs', 'server/state.mjs', 'server/panel.mjs', 'server/transcript.mjs', 'server/report.mjs', 'server/config.mjs', 'server/lifecycle.mjs']) {
      assert.ok(hostFiles.includes(`plugin/agents/${file}`), `host ZIP carries Agents ${file}`);
      assert.ok(npmFiles.includes(`package/plugin/agents/${file}`), `npm carries Agents ${file}`);
    }
    for (const file of [...cloudFiles, ...npmFiles]) {
      assert.doesNotMatch(file, /\/(?:\.env|owner-token|state\.json|vapid\.json|ssh_host_ed25519\.json|node_modules|herdgate-win-[^/]+|[^/]+\.tgz)(?:\/|$)/);
    }
    run(stage, 'tar', '-xzf', archive);
    // Unit/e2e suite is offline; the release smoke check installs the locked dependencies separately.
    symlinkSync(realpathSync(join(repo, 'node_modules')), join(cloud, 'node_modules'), 'dir');
    mkdirSync(state, { mode: 0o700 });
    writeFileSync(tokenFile, token + '\n', { mode: 0o600 });
    writeFileSync(vapid, 'existing key fixture must not be read or replaced when push is off', { mode: 0o600 });
    let base = await start();
    assert.equal((await request(base, '/v1/push/key')).status, 404, 'release defaults to push off');
    assert.equal((await request(base, '/healthz', { headers: { Host: 'other.fixture.invalid' } })).status, 421);
    assert.equal(await (await request(base, '/healthz')).text(), 'ok');
    assert.match(await (await request(base, '/')).text(), /id="signin"/);
    assert.match(await (await request(base, '/app.js')).text(), /import \{ hgFuzzy \} from "\/fuzzy\.js"/);
    assert.equal((await request(base, '/fuzzy.js')).status, 200, 'the PWA entry module can load its fuzzy search dependency');
    const { hgFuzzy } = await import(pathToFileURL(join(cloud, 'runtime/web/fuzzy.js')).href);
    assert.equal(typeof hgFuzzy?.matchAndRank, 'function', 'the shipped JS actually has the named export');
    assert.match(await (await request(base, '/sw.js')).text(), /const SHELL = \[[^\n]*"\/fuzzy\.js"/, 'the dependency is available on an offline reload');
    // Every file the shell names is in the release set: index.html's scripts, the entry module's
    // imports, the service worker's SHELL. A file `scripts/build-release.sh` forgot would 404 on an
    // installed gate and take the whole PWA down with its entry module (fuzzy.js once, devicekey.js once).
    const indexHtml = await (await request(base, '/')).text();
    const appJs = await (await request(base, '/app.js')).text();
    const shellLine = (await (await request(base, '/sw.js')).text()).match(/const SHELL = \[([^\]]*)\]/)?.[1] ?? '';
    const shell = [
      ...indexHtml.matchAll(/<script src="(\/[^"?]+\.js)"/g),
      ...appJs.matchAll(/from "(\/[^"]+\.js)"/g),
      ...shellLine.matchAll(/"(\/[^"]+)"/g),
    ].map((m) => m[1]!);
    assert.ok(['/e2e.js', '/fuzzy.js', '/devicekey.js', '/app.js'].every((f) => shell.includes(f)), `the shell lists were read: ${shell.join(' ')}`);
    for (const file of new Set(shell)) assert.equal((await request(base, file)).status, 200, `${file} is in the release set`);
    // The owner's console ships with the release set and answers under its pretty URL.
    for (const file of ['admin.html', 'admin.js', 'admin.css', 'admin-model.js']) {
      assert.ok(cloudFiles.includes(`${cloudName}/runtime/web/${file}`), `the release set carries ${file}`);
    }
    const admin = await request(base, '/admin');
    assert.equal(admin.status, 200, '/admin is the console');
    assert.match(await admin.text(), /id="signin"/);
    for (const file of ['/admin.js', '/admin-model.js', '/admin.css']) assert.equal((await request(base, file)).status, 200, `${file} is served`);
    assert.equal((await request(base, '/v1/admin/overview')).status, 401, 'the admin API is the owner\'s alone');
    assert.ok(Buffer.from(await (await request(base, '/herdgate-host.zip')).arrayBuffer()).equals(readFileSync(join(out, hostZip))));
    assert.equal((await request(base, '/owner-token')).status, 404);
    assert.deepEqual((await hello(base)).agents, []);
    const minted = await request(base, '/v1/agent/code', { method: 'POST', body: '{"name":"fixture"}' });
    const { code } = await minted.json() as { code: string };
    const approved = await request(base, '/v1/agent/approve', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ code }) });
    assert.equal(approved.status, 200);
    const { roomId } = await approved.json() as { roomId: string };
    const old = [sshKey, vapid].map(file => readFileSync(file));
    await stop();
    base = await start();
    const owner = await hello(base);
    assert.equal(owner.t, 'hello');
    assert.deepEqual(owner.agents.map(agent => agent.roomId), [roomId]);
    assert.deepEqual(owner.ssh, { host: 'ssh.fixture.invalid', port: 2299 });
    [sshKey, vapid].forEach((file, i) => assert.ok(readFileSync(file).equals(old[i]), 'existing identity is unchanged'));
    await stop();
    writeFileSync(sshKey, 'invalid fixture');
    const corrupt = spawnSync(process.execPath, ['runtime/cloud/main.js'], { cwd: cloud, env: cloudEnv, encoding: 'utf8', timeout: 5000 });
    assert.equal(corrupt.status, 1);
    assert.match(corrupt.stderr, /cannot load existing SSH host key/);
    assert.equal(readFileSync(sshKey, 'utf8'), 'invalid fixture');
  } finally {
    await stop();
    rmSync(stage, { recursive: true, force: true });
  }
});
