import { globSync, lstatSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { databaseRuntimeAssets, shipped } from '../mods/files.mjs';

export const source = resolve(import.meta.dirname, '../..');

// The npm allowlist is the only source of install paths. A per-user command needs
// just its own DB engine, even when installed from a multi-platform tarball.
export function inputs(root = source) {
  const { files } = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
  const include = ['package.json', 'LICENSE', 'README.md', ...files.filter(name => !name.startsWith('!'))];
  const exclude = files.filter(name => name.startsWith('!')).map(name => name.slice(1));
  return globSync(include, { cwd: root, exclude })
    .map(path => path.split(sep).join('/'))
    .filter(name => !name.startsWith('dist/database-explorer/') || databaseRuntimeAssets.includes(name))
    .filter(name => !name.startsWith('herdapp/packages/') || name.split('/').every(shipped))
    .filter(name => lstatSync(join(root, name)).isFile())
    .sort()
    .map(name => [name, join(root, name)]);
}
