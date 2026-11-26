import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const admin = ["UPSTREAM.md", "SOURCE-MANIFEST.txt"];
const generated = ["node_modules", "dist"];
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const byteOrder = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));

export function listFiles(root, ignored = []) {
  const files = [];
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (!dir && ignored.includes(entry.name)) continue;
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && !/[\r\n\\]/.test(path)) files.push(path);
      else throw new Error(`Cannot represent ${JSON.stringify(path)} in a SHA-256 manifest`);
    }
  }
  walk("");
  return files.sort(byteOrder);
}

export function fileManifest(root, ignored = []) {
  return listFiles(root, ignored).map((path) => `${sha256(join(root, path))}  ${path}\n`).join("");
}

function importInventory(root, ignoreOutputs) {
  if (ignoreOutputs) {
    for (const name of generated) {
      const stat = lstatSync(join(root, name), { throwIfNoEntry: false });
      if (stat && !stat.isDirectory()) throw new Error(`Not a generated directory: ${name}`);
    }
  }
  return listFiles(root, ignoreOutputs ? generated : []).map((path) => {
    const full = join(root, path);
    return `${statSync(full).mode & 0o111} ${sha256(full)}  ${path}\n`;
  }).join("");
}

export function checkImport(staged, existing) {
  if (importInventory(staged, false) !== importInventory(existing, true)) {
    throw new Error(`Existing image differs: ${existing} (preserve it before re-importing)`);
  }
}

export function gitignoreRenames(root) {
  return listFiles(root, generated)
    .filter((path) => basename(path) === ".gitignore.upstream")
    .map((to) => ({ from: to.slice(0, -".upstream".length), to, hash: sha256(join(root, to)) }));
}

function generate(root, pin, date, excluded) {
  // Reserve root-level names even if the archive contains a directory with that name.
  const names = new Set([...admin, "node_modules", "dist"].map((name) => name.toLowerCase()));
  for (const name of readdirSync(root)) {
    if (names.has(name.toLowerCase())) throw new Error(`Reserved image name: ${name}`);
  }
  const paths = listFiles(root);
  const renamed = new Set(paths.map((path) => path.toLowerCase()));
  for (const from of paths.filter((path) => basename(path) === ".gitignore")) {
    const to = `${from}.upstream`;
    if (renamed.has(to.toLowerCase())) throw new Error(`Cannot rename ${from}: ${to} collides with an upstream file`);
    renamed.add(to.toLowerCase());
    renameSync(join(root, from), join(root, to));
  }
  const { version, license } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (license !== "MIT") throw new Error(`Unexpected upstream license: ${license}`);
  readFileSync(join(root, "LICENSE"));
  const manifest = fileManifest(root);
  const renames = gitignoreRenames(root);
  writeFileSync(join(root, "SOURCE-MANIFEST.txt"), manifest);
  writeFileSync(join(root, "UPSTREAM.md"), `# Ovis upstream source

- Repository: https://github.com/devswha/ovis
- Commit: \`${pin}\`
- Commit date: \`${date}\`
- Version: \`${version}\`
- License: [MIT](LICENSE)
- Excluded: ${excluded.map((path) => `\`${path}/\``).join(", ")}
- Herdgate patches: none.

Generated with \`scripts/frontend/vendor-import.sh\` using \`git archive\` from the
local bare mirror. [SOURCE-MANIFEST.txt](SOURCE-MANIFEST.txt) hashes the unpatched
image after the following renames, so upstream ignore rules do not apply in Herdgate.

| Upstream path | Image path | SHA-256 of the original |
| --- | --- | --- |
${renames.map(({ from, to, hash }) => `| \`${from}\` | \`${to}\` | \`${hash}\` |`).join("\n")}

## Build expectations

\`frontend/DIST-MANIFEST.sha256\` records the SHA-256 of every file in the
pristine dist. Keep it for the reference build; a patched image uses the separate
\`frontend/PATCHED-DIST-MANIFEST.sha256\`. \`$T/ovis-build.git\` is disposable
Git metadata, not source: delete it when no build is running and the next build
will recreate it from the mirror.

## Typecheck baseline

This image keeps \`relay/\` and \`site/\` for imports by upstream tests. Upstream
typecheck passes on the full pin. With \`app/\` excluded there are four measured
diagnostics from missing \`app/electron\` imports in \`scripts/plugin.ts\`,
\`src/components/UpdateControls.test.tsx\`, \`server/herdr-core/install.test.ts\`
and \`server/updater-plugin-binary.test.ts\`. Run the upstream typecheck in a
disposable tree: it emits vendor declarations.

## Re-pin and patch

Update the local bare mirror and the pin in \`scripts/frontend/ovis-common.sh\`.
Preserve the old image before re-importing: the importer will not overwrite a
non-identical tree. Keep the generated manifest for the pristine image. Record
any Herdgate changes as \`frontend/patches/000N-*.patch\` (outside this image),
apply them with \`git apply --3way\` from the repository root. Replace \`none.\`
in the patch list above with comma-separated, backtick-quoted repo-relative patch
paths in application order. List the affected paths (relative to \`frontend/ovis\`,
one per line) in \`frontend/PATCHED-FILES.txt\`. Review and re-run vendor and build checks
on each re-pin. Do not put Herdgate patches in Ovis's own \`patches/\` directory.
`);
}

function printDistSummary(root, manifest, exitCode) {
  const files = listFiles(root);
  const bytes = files.reduce((sum, path) => sum + statSync(join(root, path)).size, 0);
  const { revision, dirty } = JSON.parse(readFileSync(join(root, "build.json"), "utf8"));
  console.log(`frontend-summary ${JSON.stringify({ files: files.length, bytes, manifestSha256: sha256(manifest), revision, dirty, exitCode })}`);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [command, root, ...args] = process.argv.slice(2);
  if (command === "generate" && root && args.length >= 2) generate(root, ...args.slice(0, 2), args.slice(2));
  else if (command === "manifest" && root && args.length === 0) process.stdout.write(fileManifest(root));
  else if (command === "check-import" && root && args.length === 1) checkImport(root, args[0]);
  else if (command === "dist-summary" && root && args.length === 2) printDistSummary(root, args[0], Number(args[1]));
  else throw new Error("usage: vendor-manifest.mjs generate DIR PIN COMMIT_DATE [EXCLUDED ...] | manifest DIR | check-import STAGED EXISTING | dist-summary DIR MANIFEST EXIT_CODE");
}
