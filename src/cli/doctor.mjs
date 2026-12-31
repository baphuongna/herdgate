import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { herdrCli } from '../../plugin/agents/server/herdr.mjs';
import { runtimeHint, supportsNode } from './runtime.mjs';

// Probe versions only. No registry, shell, Core client, session or provider access.
const parse = output => output?.match(/\b\d+\.\d+\.\d+\b/)?.[0] ?? null;

function check(name, minimum, current) {
  // Compare numeric components, not strings (0.9.10 > 0.9.5).
  const required = minimum.split('.').map(Number);
  const delta = current?.split('.').map((v, i) => Number(v) - required[i]).find(d => d !== 0);
  const ok = current !== null && (delta ?? 0) >= 0;
  return { name, minimum, current, ok, hint: ok ? null :
    `Install ${name} ${minimum}+ or check ${name === 'herdr' ? 'HERDR_BIN_PATH and ' : ''}PATH.` };
}

export async function run(args, env, io) {
  const usage = 'usage: herdgate doctor [--tui | --app] [--json]';
  if (args.length === 1 && args[0] === '--help') { io.log(usage); return 0; }
  if (args.some(a => !['--tui', '--app', '--json'].includes(a)) ||
      (args.includes('--app') && args.includes('--tui'))) throw new Error(usage);
  const node = { name: 'node', minimum: '22.13.0', current: process.versions.node,
    path: process.execPath, ok: supportsNode(), hint: supportsNode() ? null : runtimeHint() };
  const targets = [];
  if (!args.includes('--app')) {
    const manifest = readFileSync(new URL('../../plugin/agents/herdr-plugin.toml', import.meta.url), 'utf8');
    const minimum = /^min_herdr_version = "([\d.]+)"/m.exec(manifest)?.[1];
    if (!minimum) throw new Error('Invalid Agents manifest');
    const output = await herdrCli(env).text(['--version'], 3000).catch(() => null);
    targets.push(check('herdr', minimum, parse(output)));
  }
  if (!args.includes('--tui')) {
    const { builtFor } = JSON.parse(readFileSync(new URL('../../mods.manifest.json', import.meta.url), 'utf8'));
    const r = spawnSync('herdr-app', ['--version'], { env, windowsHide: true, timeout: 3000,
      killSignal: 'SIGKILL', maxBuffer: 16384, encoding: 'utf8' });
    targets.push(check('herdr-app', builtFor, r.status === 0 ? parse(r.stdout) : null));
  }
  // One compatible client suffices unless the caller selected a specific one.
  const ok = node.ok && targets.some(t => t.ok);
  const checks = [node, ...targets];
  if (args.includes('--json')) io.log(JSON.stringify({ ok, checks }));
  else for (const c of checks) {
    io.log(`${c.ok ? 'OK' : 'CHECK'}  ${c.name} ${c.current ?? 'unavailable'} (need ${c.minimum}+)${c.path ? ` · ${c.path}` : ''}`);
    if (c.hint) io.log(`  ${c.hint}`);
  }
  return ok ? 0 : 1;
}
