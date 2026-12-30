import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const entry = join(import.meta.dirname, '..', 'bin', 'herdgate.mjs');
test('home TUI setup installs a durable publisher without changing the pairing or managing an unrelated service', { skip: process.platform !== 'linux' }, () => {
  const home = mkdtempSync(join(tmpdir(), 'hg-home-cli-'));
  const systemBin = join(home, '.local', 'bin');
  const config = join(home, '.config', 'herdr-app', 'herdgate', 'config');
  const unit = join(home, '.config', 'systemd', 'user', 'herdgate-home-tui.service');
  const pi = join(home, 'pi');
  const piSkill = join(pi, 'skills', 'herdgate', 'herdr', 'SKILL.md');
  const env = { ...process.env, HOME: home, PI_CODING_AGENT_DIR: pi, HERDGATE_NO_PI_SKILLS: undefined, HERDGATE_NO_SKILLS: '1', XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'), PATH: `${systemBin}:${process.env.PATH}` };
  try {
    mkdirSync(systemBin, { recursive: true });
    mkdirSync(config, { recursive: true });
    const calls = join(home, 'systemctl.log');
    writeFileSync(join(systemBin, 'systemctl'), `#!/bin/sh
printf '%s\\n' "$*" >> "${calls}"
case "$*" in *InvocationID*) printf '%s\\n' a0123456789abcdef0123456789abcde;; esac
`, { mode: 0o700 });
    const journal = join(systemBin, 'journalctl');
    const online = '#!/bin/sh\nprintf "herdgate: connected to https://example.invalid (room r_fixture, 1 device(s))\\n"\n';
    writeFileSync(journal, online, { mode: 0o700 });
    writeFileSync(join(systemBin, 'herdr'), '#!/bin/sh\nprintf \'{"running":true,"compatible":true,"version":"0.9.5"}\\n\'\n', { mode: 0o700 });
    const pair = 'HERDGATE_URL=https://example.invalid\nHERDGATE_ROOM_TOKEN=fixture-only\n';
    writeFileSync(join(config, 'herdgate.env'), pair, { mode: 0o600 });
    mkdirSync(join(home, '.config', 'systemd', 'user'), { recursive: true });
    const legacy = '[Unit]\nDescription=Herdgate publisher for the home Herdr TUI\n[Service]\nEnvironment=HERDR_PLUGIN_CONFIG_DIR=%h/.config/herdr-app/herdgate/config\nExecStart=%h/.nvm/versions/node/v22.23.1/bin/node %h/source/herdgate/plugin/server/index.mjs serve\n';
    writeFileSync(unit, legacy);
    const refused = spawnSync(process.execPath, [entry, 'setup'], { env, encoding: 'utf8' });
    assert.notEqual(refused.status, 0);
    assert.equal(readFileSync(unit, 'utf8'), legacy);
    writeFileSync(journal, '#!/bin/sh\nprintf "herdgate: disconnected; retrying in 1000ms\\n"\n');
    const offline = spawnSync(process.execPath, [entry, 'migrate'], { env, encoding: 'utf8', timeout: 20_000 });
    assert.equal(offline.status, 1);
    assert.match(offline.stderr, /did not receive a Gate hello/);
    assert.equal(existsSync(piSkill), false);
    assert.equal(readFileSync(unit, 'utf8'), legacy, 'restores the old service if the new worker never connects');
    assert.equal(readFileSync(join(config, 'herdgate.env'), 'utf8'), pair);
    writeFileSync(journal, online);
    const migrated = execFileSync(process.execPath, [entry, 'migrate'], { env, encoding: 'utf8' });
    assert.match(migrated, /connected to Gate/);
    assert.ok(existsSync(piSkill));
    assert.match(readFileSync(calls, 'utf8'), /show .*InvocationID/);
    assert.ok(existsSync(unit));
    execFileSync(process.execPath, [entry, 'status'], { env });
    const installed = readFileSync(unit, 'utf8');
    assert.match(installed, /Restart=always/);
    assert.match(installed, /herdgate\/home-tui\/releases\//);
    assert.ok(!installed.includes('fixture-only'));
    assert.equal(readFileSync(join(config, 'herdgate.env'), 'utf8'), pair);
    const foreign = '[Service]\nExecStart=/bin/false\n';
    writeFileSync(unit, foreign);
    assert.notEqual(spawnSync(process.execPath, [entry, 'migrate'], { env }).status, 0);
    assert.equal(readFileSync(unit, 'utf8'), foreign);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
// gate-identity 02: `herdgate status` is where an owner reads this machine's two fingerprints — its own E2E
// host key (what a device's PWA shows and asks them to confirm) and the gate's SSH host key as the gate told
// this machine (what every ssh client is asked to pin). The publisher writes the card; the CLI only prints.
test('home TUI status prints the two fingerprints from the card the publisher keeps, and says so when there is none', { skip: process.platform !== 'linux' }, () => {
  const home = mkdtempSync(join(tmpdir(), 'hg-home-status-'));
  const systemBin = join(home, '.local', 'bin');
  const unit = join(home, '.config', 'systemd', 'user', 'herdgate-home-tui.service');
  const cardPath = join(home, '.config', 'herdr-app', 'herdgate', 'state', 'identity.json');
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'), PATH: `${systemBin}:${process.env.PATH}` };
  const status = () => spawnSync(process.execPath, [entry, 'status'], { env, encoding: 'utf8' });
  try {
    mkdirSync(systemBin, { recursive: true });
    writeFileSync(join(systemBin, 'systemctl'), '#!/bin/sh\nprintf "herdgate-home-tui.service - active (running)\\n"\n', { mode: 0o700 });
    mkdirSync(join(home, '.config', 'systemd', 'user'), { recursive: true });
    writeFileSync(unit, '# Managed by Herdgate CLI\n[Service]\nExecStart=/bin/true\n');

    const fresh = status();
    assert.equal(fresh.status, 0);
    assert.match(fresh.stdout, /active \(running\)/, 'the unit comes first, as before');
    assert.match(fresh.stdout, /E2E host key:\s+\(not yet/);
    assert.match(fresh.stdout, /Gate SSH host key:\s+\(not yet/);

    // Base64 with `+` and `/` in it: whatever prints these must not mangle them, and the checks below are literal.
    const e2e = 'SHA256:' + ('a+/e'.repeat(10) + 'a+/');
    const ssh = 'SHA256:' + 's'.repeat(43);
    assert.equal(e2e.length, 'SHA256:'.length + 43);
    mkdirSync(join(home, '.config', 'herdr-app', 'herdgate', 'state'), { recursive: true });
    writeFileSync(cardPath, JSON.stringify({ url: 'https://example.invalid', roomId: 'r_fixture', e2eFp: e2e, sshHostKeyFp: ssh, at: '2026-12-23T01:02:03.000Z' }));
    const printed = status().stdout;
    assert.ok(printed.includes(`E2E host key:      ${e2e}`), 'the host\'s own line, as `herdgate status` on this machine is quoted');
    assert.ok(printed.includes(`Gate SSH host key: ${ssh}`));
    assert.match(printed, /https:\/\/example\.invalid/, 'and which gate said so');
    assert.ok(!printed.includes('not yet'));

    // A gate that does not say (older, or no sshd) is a blank, not a wrong line.
    writeFileSync(cardPath, JSON.stringify({ url: 'https://example.invalid', roomId: 'r_fixture', e2eFp: e2e, sshHostKeyFp: null, at: '2026-12-23T01:02:03.000Z' }));
    const half = status().stdout;
    assert.ok(half.includes(`E2E host key:      ${e2e}`));
    assert.match(half, /Gate SSH host key:\s+\(this gate did not say\)/);

    // Nothing is printed in another shape than the one: a torn or forged card cannot put arbitrary text
    // on the terminal under a "host key" heading.
    writeFileSync(cardPath, JSON.stringify({ url: 'https://x.invalid', e2eFp: 'SHA256:short', sshHostKeyFp: 'md5:1:2', at: 5 }));
    const odd = status();
    assert.equal(odd.status, 0, 'status never fails over the card');
    assert.match(odd.stdout, /E2E host key:\s+\(unknown/);
    assert.match(odd.stdout, /Gate SSH host key:\s+\(this gate did not say\)/);
    assert.ok(!odd.stdout.includes('md5'));
    writeFileSync(cardPath, '{');
    assert.match(status().stdout, /E2E host key:\s+\(not yet/);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
