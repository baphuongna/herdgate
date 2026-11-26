import { createHash } from "node:crypto";
import { readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const admin = ["UPSTREAM.md", "SOURCE-MANIFEST.txt"];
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

export function gitignoreRenames(root) {
  return listFiles(root, ["node_modules", "dist"])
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
- Herdgate patches: none (F2a).

Generated with \`scripts/frontend/vendor-import.sh\` using \`git archive\` from the
local bare mirror. [SOURCE-MANIFEST.txt](SOURCE-MANIFEST.txt) hashes the unpatched
image after the following renames, so upstream ignore rules do not apply in Herdgate.

| Upstream path | Image path | SHA-256 of the original |
| --- | --- | --- |
${renames.map(({ from, to, hash }) => `| \`${from}\` | \`${to}\` | \`${hash}\` |`).join("\n")}

## Re-pin and patch

Update the local bare mirror and the pin in \`scripts/frontend/ovis-common.sh\`.
Preserve the old image before re-importing: the importer will not overwrite a
non-identical tree. Keep the generated manifest for the pristine image. Record
any Herdgate changes as \`frontend/patches/000N-*.patch\` (outside this image),
apply them with \`git apply --3way\`, update this patch list and list the affected
paths in \`frontend/PATCHED-FILES.txt\`. Review and re-run vendor and build checks
on each re-pin. Do not put Herdgate patches in Ovis's own \`patches/\` directory.
`);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [command, root, ...args] = process.argv.slice(2);
  if (command === "generate" && root && args.length >= 2) generate(root, ...args.slice(0, 2), args.slice(2));
  else if (command === "manifest" && root && args.length === 0) process.stdout.write(fileManifest(root));
  else throw new Error("usage: vendor-manifest.mjs generate DIR PIN COMMIT_DATE [EXCLUDED ...] | manifest DIR");
}
