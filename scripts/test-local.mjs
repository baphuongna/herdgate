// One test entry for npm, CI and the release evidence runner (which parses TAP).
import { spawnSync } from 'node:child_process';

const child = spawnSync(process.execPath, [
  '--test', '--test-reporter=tap', '--test-timeout=3000000',
  'test/*.test.ts', 'herdapp/packages/*/mods/*/*.test.mjs',
], { stdio: 'inherit', cwd: new URL('../', import.meta.url) });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
