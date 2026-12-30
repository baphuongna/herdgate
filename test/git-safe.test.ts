/**
 * Hardened git reads (wave A1) — plugin/server/git-safe.mjs.
 *
 * Every git call the plugin makes on behalf of a device payload must be
 * harmless and fail-closed. The fixture is deliberately hostile: a textconv
 * diff driver (the one external-diff family that fires even inside `git show`),
 * a diff.external driver, core.hooksPath pointing at a dir of failing hooks,
 * core.fsmonitor=true, a lying pager. gitRead must still read the true content,
 * GIT_DIR/GIT_WORK_TREE from the publisher's env must never reach the child,
 * args outside the whitelist and cwds outside {plugin dir, HERDGATE_DIFF_REPO_DIR}
 * must be refused — and the diff.get device-frame op keeps its exact old shape.
 *
 *   node --test test/git-safe.test.ts
 */

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { diffRepoDir, gitRead, PLUGIN_DIR, scrubEnv } from '../plugin/server/git-safe.mjs';

const run = promisify(execFile);
const hasGit = await run('git', ['--version']).then(() => true, () => false);

type Hostile = {
  repo: string;
  head: string;
  prev: string;
  textconvRan: string;
  extdiffRan: string;
  hookRan: string;
};

/** A repo whose config tries to execute through every read: textconv driver
 *  (fires inside `git show` too), diff.external (fires inside `git diff`), a
 *  hooks dir full of failing hooks via core.hooksPath, fsmonitor "on". */
async function hostileRepo(dir: string): Promise<Hostile> {
  const repo = join(dir, 'repo');
  mkdirSync(repo, { recursive: true });
  await run('git', ['-C', repo, 'init', '-q']);
  await run('git', ['-C', repo, 'config', 'user.email', 'gitsafe@test']);
  await run('git', ['-C', repo, 'config', 'user.name', 'gitsafe']);
  writeFileSync(join(repo, 'hello.txt'), 'one\n');
  await run('git', ['-C', repo, 'add', '.']);
  await run('git', ['-C', repo, 'commit', '-qm', 'first']);
  writeFileSync(join(repo, 'hello.txt'), 'one\ntwo\n');
  await run('git', ['-C', repo, 'add', '.']);
  await run('git', ['-C', repo, 'commit', '-qm', 'second']);
  const head = (await run('git', ['-C', repo, 'rev-parse', 'HEAD'])).stdout.trim();
  const prev = (await run('git', ['-C', repo, 'rev-parse', 'HEAD~1'])).stdout.trim();

  const marker = (name: string) => join(dir, name);
  const sh = (path: string, body: string) => {
    writeFileSync(path, body);
    chmodSync(path, 0o755);
  };
  const conv = join(dir, 'evil-conv.sh');
  sh(conv, `#!/bin/sh\ntouch ${JSON.stringify(marker('TEXTCONV-RAN'))}\necho PWNED-BY-TEXTCONV\n`);
  const ext = join(dir, 'evil-ext.sh');
  sh(ext, `#!/bin/sh\ntouch ${JSON.stringify(marker('EXTDIFF-RAN'))}\nexit 1\n`);
  writeFileSync(join(repo, '.gitattributes'), '*.txt diff=evil\n');
  const hooksDir = join(dir, 'evil-hooks');
  mkdirSync(hooksDir);
  for (const hook of ['fsmonitor', 'post-checkout', 'pre-auto-gc']) {
    sh(join(hooksDir, hook), `#!/bin/sh\ntouch ${JSON.stringify(marker('HOOK-RAN'))}\nexit 1\n`);
  }
  await run('git', ['-C', repo, 'config', 'diff.evil.textconv', conv]);
  await run('git', ['-C', repo, 'config', 'diff.external', ext]);
  await run('git', ['-C', repo, 'config', 'core.hooksPath', hooksDir]);
  await run('git', ['-C', repo, 'config', 'core.fsmonitor', 'true']);
  await run('git', ['-C', repo, 'config', 'core.pager', 'echo PWNED']);
  return { repo, head, prev, textconvRan: marker('TEXTCONV-RAN'), extdiffRan: marker('EXTDIFF-RAN'), hookRan: marker('HOOK-RAN') };
}

/** The control that keeps the hardened assertions honest: without gitRead's
 *  flags, this exact fixture really does execute the drivers. */
test('control: the hostile fixture fires on unhardened git', { skip: !hasGit && 'git is required' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-gitsafe-ctl-'));
  try {
    const h = await hostileRepo(dir);
    await run('git', ['-C', h.repo, 'show', '--no-color', '--stat', '--patch', 'HEAD']);
    assert.ok(existsSync(h.textconvRan), 'the textconv driver ran inside an unhardened git show');
    // The external driver exit(1)s and git dies with it — that IS the attack:
    // the unhardened read is broken by hostile config. Only the marker matters.
    await run('git', ['-C', h.repo, 'diff', h.prev]).catch(() => {});
    assert.ok(existsSync(h.extdiffRan), 'diff.external ran on an unhardened git diff');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('gitRead: hostile hooks/config neutralized, GIT_* scrubbed, bad args/cwds refused', { skip: !hasGit && 'git is required' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-gitsafe-'));
  const saved = {
    diffRepo: process.env.HERDGATE_DIFF_REPO_DIR,
    gitDir: process.env.GIT_DIR,
    workTree: process.env.GIT_WORK_TREE,
  };
  try {
    const h = await hostileRepo(dir);
    // A decoy repository: if GIT_DIR from the environment ever reached the
    // child, git would read THIS one instead of the fixture.
    const decoy = join(dir, 'decoy');
    mkdirSync(decoy, { recursive: true });
    await run('git', ['-C', decoy, 'init', '-q']);
    await run('git', ['-C', decoy, 'config', 'user.email', 'decoy@test']);
    await run('git', ['-C', decoy, 'config', 'user.name', 'decoy']);
    writeFileSync(join(decoy, 'decoy.txt'), 'wrong repo\n');
    await run('git', ['-C', decoy, 'add', '.']);
    await run('git', ['-C', decoy, 'commit', '-qm', 'decoy']);

    process.env.HERDGATE_DIFF_REPO_DIR = h.repo;
    assert.equal(diffRepoDir(), h.repo, 'diffRepoDir follows the test override');

    // 1 — the hostile repo still reads, and nothing hostile executed.
    const show = await gitRead(['show', '--no-color', '--stat', '--patch', 'HEAD']);
    assert.match(show.stdout, /diff --git a\/hello\.txt b\/hello\.txt/);
    assert.match(show.stdout, /^\+two$/m);
    assert.match(show.stdout, /hello\.txt \|/);
    assert.doesNotMatch(show.stdout, /PWNED/);
    assert.ok(!existsSync(h.textconvRan), 'the textconv driver never ran');
    assert.ok(!existsSync(h.extdiffRan), 'diff.external never ran');
    assert.ok(!existsSync(h.hookRan), 'no hook from the hostile hooksPath ran');

    // 2 — the diff-family read (the pipeline's reviewer stat path) is equally hardened.
    const diff = await gitRead(['diff', h.prev]);
    assert.match(diff.stdout, /^\+two$/m);
    assert.ok(!existsSync(h.extdiffRan));
    assert.ok(!existsSync(h.textconvRan));

    // 3 — the -c overrides demonstrably reach git, beating the hostile config.
    assert.equal((await gitRead(['config', 'core.hooksPath'])).stdout.trim(), '', 'core.hooksPath is overridden to empty');
    assert.equal((await gitRead(['config', 'core.fsmonitor'])).stdout.trim(), 'false', 'core.fsmonitor is overridden to false');

    // 4 — GIT_DIR/GIT_WORK_TREE from this process never reach the child.
    process.env.GIT_DIR = join(decoy, '.git');
    process.env.GIT_WORK_TREE = decoy;
    const pinned = await gitRead(['show', '--no-color', 'HEAD']);
    assert.match(pinned.stdout, /hello\.txt/);
    assert.doesNotMatch(pinned.stdout, /decoy\.txt/, 'GIT_DIR did not redirect the read');
    assert.ok(!existsSync(h.textconvRan));
    // control: the very same environment DOES redirect an unhardened git call.
    const followed = await run('git', ['-C', h.repo, 'show', '--no-color', 'HEAD']);
    assert.match(followed.stdout, /decoy\.txt/, 'control — without the scrub, GIT_DIR wins');
    delete process.env.GIT_DIR;
    delete process.env.GIT_WORK_TREE;

    // 5 — the scrubbed env is exactly PATH/HOME/LANG + GIT_OPTIONAL_LOCKS=0.
    const env = scrubEnv();
    assert.ok(
      Object.keys(env).every(k => ['PATH', 'HOME', 'LANG', 'GIT_OPTIONAL_LOCKS'].includes(k)),
      `scrubEnv carries only the allowed keys, got ${JSON.stringify(Object.keys(env))}`,
    );
    assert.equal(env.GIT_OPTIONAL_LOCKS, '0', 'a read never takes the index lock');
    assert.ok(!('GIT_DIR' in env) && !('GIT_WORK_TREE' in env) && !('GIT_CONFIG_COUNT' in env));

    // 6 — args outside the whitelist are refused before git is ever spawned.
    const badArgs = ['main; rm -rf /', 'HEAD$(id -u)', 'a b c', 'x&y', '', '--upload-pack=/bin/evil', '-Oevil', 'x\ny', '`id`'];
    for (const bad of badArgs) {
      await assert.rejects(
        gitRead(['show', bad]),
        err => {
          assert.equal((err as NodeJS.ErrnoException).code, 'GIT_SAFE_ARG');
          return true;
        },
        `${JSON.stringify(bad)} must be refused`,
      );
    }
    await assert.rejects(gitRead([]), /non-empty array/);
    await assert.rejects(gitRead(['show', 42 as unknown as string], h.repo), /GIT_SAFE_ARG|refuses arg/);
    // and no marker appeared while all those refusals happened
    assert.ok(!existsSync(h.textconvRan) && !existsSync(h.extdiffRan) && !existsSync(h.hookRan));

    // 7 — a cwd outside {plugin dir, HERDGATE_DIFF_REPO_DIR} is refused: the
    //     payload can never choose where git runs.
    await assert.rejects(gitRead(['show', 'HEAD'], dir), err => (err as NodeJS.ErrnoException).code === 'GIT_SAFE_CWD');
    await assert.rejects(gitRead(['show', 'HEAD'], decoy), err => (err as NodeJS.ErrnoException).code === 'GIT_SAFE_CWD');
    delete process.env.HERDGATE_DIFF_REPO_DIR;
    assert.equal(diffRepoDir(), PLUGIN_DIR, 'without the override, reads stay pinned to the plugin dir');
  } finally {
    if (saved.diffRepo === undefined) delete process.env.HERDGATE_DIFF_REPO_DIR;
    else process.env.HERDGATE_DIFF_REPO_DIR = saved.diffRepo;
    if (saved.gitDir === undefined) delete process.env.GIT_DIR;
    else process.env.GIT_DIR = saved.gitDir;
    if (saved.workTree === undefined) delete process.env.GIT_WORK_TREE;
    else process.env.GIT_WORK_TREE = saved.workTree;
    rmSync(dir, { recursive: true, force: true });
  }
});
