// npm may hoist dependencies outside Herdgate (especially under npx). Resolve from
// each importer, then materialize private copies so the npm cache can disappear.
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

function resolvePackage(parent, name) {
  if (!/^(?:@[\w~-][\w.~-]*\/)?[\w~-][\w.~-]*$/.test(name)) throw new Error(`invalid dependency name: ${name}`);
  // Locate package.json without requiring it to be exposed through "exports".
  for (let dir = parent; ; dir = dirname(dir)) {
    if (basename(dir) !== 'node_modules') {
      const candidate = join(dir, 'node_modules', name);
      if (statSync(join(candidate, 'package.json'), { throwIfNoEntry: false })?.isFile()) return realpathSync(candidate);
    }
    if (dirname(dir) === dir) throw new Error(`missing runtime dependency ${name} from ${parent}; reinstall Herdgate with npm`);
  }
}

function* packageFiles(dir, dest) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const path = join(dir, entry.name);
    const name = `${dest}/${entry.name}`;
    if (entry.isDirectory()) yield* packageFiles(path, name);
    else if (entry.isFile()) yield [name, path];
    else throw new Error(`unsupported runtime dependency file: ${path}`);
  }
}

// Keep the resolved version under its importer. A cycle can reuse its ancestor
// through Node's normal lookup. Never copy unrelated siblings or .bin links.
export function* runtimeDependencies(root, dest = '', ancestors = new Set()) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  for (const name of Object.keys(pkg.dependencies ?? {}).sort()) {
    const dir = resolvePackage(root, name);
    if (ancestors.has(dir)) continue;
    const target = `${dest}node_modules/${name}`;
    yield* packageFiles(dir, target);
    yield* runtimeDependencies(dir, `${target}/`, new Set([...ancestors, dir]));
  }
}
