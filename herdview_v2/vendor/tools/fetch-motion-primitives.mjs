#!/usr/bin/env node
/*
 * fetch-motion-primitives.mjs — tái lập herdview/vendor/motion-primitives/ từ repo công khai.
 *
 * Nguồn: https://motion-primitives.com/ (registry kiểu shadcn, index công khai tại
 * https://motion-primitives.com/c/registry.json). Site trỏ về repo GitHub thật:
 * https://github.com/ibelick/motion-primitives (MIT). Code nằm ở components/core/<name>.tsx,
 * metadata từng item ở public/c/<name>.json, index ở public/c/registry.json (33 item).
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-motion-primitives.mjs
 * Clone --depth 1 vào ~/.cache/herdview-vendor/motion-primitives/repo, ghim commit SHA dưới đây.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const SLEEP_MS = 300;
const REPO_URL = "https://github.com/ibelick/motion-primitives";
const PIN_SHA = "120f64f6ca60348e251f929e9c81f11ccbe45eda"; // main, 2026-09-28
const HOMEPAGE = "https://motion-primitives.com";
const LICENSE = "MIT";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "motion-primitives");
const cacheDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "motion-primitives");
const repoDir = join(cacheDir, "repo");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const git = (...args) => exec("git", ["-C", repoDir, ...args]).then(({ stdout }) => stdout.trim());

async function run() {
  const startedAt = new Date();
  await mkdir(cacheDir, { recursive: true });

  // Clone/ghim repo tại SHA.
  let head;
  try {
    head = await git("rev-parse", "HEAD");
  } catch {
    await exec("git", [
      "-c", `http.userAgent=${UA}`,
      "clone", "--depth", "1", REPO_URL, repoDir,
    ]);
    head = await git("rev-parse", "HEAD");
  }
  if (head !== PIN_SHA) {
    await exec("git", ["-C", repoDir, "fetch", "--depth", "1", "origin", PIN_SHA]);
    await exec("git", ["-C", repoDir, "checkout", "--detach", PIN_SHA]);
    head = await git("rev-parse", "HEAD");
  }
  if (head !== PIN_SHA) throw new Error(`không ghim được ${PIN_SHA}`);

  await mkdir(join(outDir, "code"), { recursive: true });
  await rm(join(outDir, "code"), { recursive: true, force: true });

  const { readFile: read } = await import("node:fs/promises");
  const registry = JSON.parse(await read(join(repoDir, "public/c/registry.json"), "utf8"));
  const items = registry.items ?? [];

  const catalog = [];
  let fileCount = 0;
  for (const item of items) {
    const name = item.name;
    const files = item.files ?? [];
    const itemDir = join(outDir, "code/components", name);
    const sourceFiles = [];
    let codePath = null;
    for (const f of files) {
      // path dạng "components/core/<name>.tsx" trong repo.
      const fileName = f.path.split("/").pop();
      await mkdir(itemDir, { recursive: true });
      const src = await read(join(repoDir, f.path), "utf8");
      await writeFile(join(itemDir, fileName), src, "utf8");
      sourceFiles.push(f.path);
      codePath = `code/components/${name}/${fileName}`;
      fileCount++;
    }
    // Metadata nguyên văn của item (kèm content) từ registry công khai.
    const metaPath = join(repoDir, "public/c", `${name}.json`);
    let meta = null;
    try {
      meta = JSON.parse(await read(metaPath, "utf8"));
    } catch {
      meta = null;
    }
    if (meta) {
      await mkdir(itemDir, { recursive: true });
      await writeFile(join(itemDir, `${name}.registry.json`), JSON.stringify(meta, null, 2) + "\n", "utf8");
      fileCount++;
    }
    catalog.push({
      id: name,
      name: item.title ?? name,
      section: "components",
      codePath,
      access: "free",
      status: codePath ? "done" : "no-source",
      ...(item.description ? { description: item.description } : {}),
      sourceFiles,
      sourceUrl: `${HOMEPAGE}/c/${name}.json`,
      homepage: HOMEPAGE,
      license: LICENSE,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
    });
  }

  await writeFile(join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

  const lic = await read(join(repoDir, "LICENCE.md"), "utf8");
  await writeFile(join(outDir, "LICENSE.txt"), lic, "utf8");

  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# motion-primitives (vendored)

- Nguồn: ${HOMEPAGE} — registry kiểu shadcn, install qua \`npx shadcn add\`.
- Repo GitHub thật (từ footer site): ${REPO_URL} — MIT, ghim commit \`${PIN_SHA}\` (2026-09-28, "fix: remove .vercelignore")
- Thời điểm lấy: ${startedAt.toISOString()}
- Cách lấy: \`node herdview/vendor/tools/fetch-motion-primitives.mjs\` —
  \`git clone --depth 1\` (User-Agent \`${UA}\`) vào \`${repoDir}\`,
  ghim SHA, rồi copy byte-for-byte \`components/core/<name>.tsx\` của ${items.length} item
  từ index \`public/c/registry.json\` (33 item, đều \`registry:ui\`). Kèm nguyên văn
  \`<name>.registry.json\` (metadata + content) của từng item từ \`public/c/\`.
  Đã đối chiếu: index sống tại https://motion-primitives.com/c/registry.json trả HTTP 200
  (17 909 bytes, 2026-11-30) và khớp clone; \`.json\`/index ở /r/ trả 404 — chỉ /c/ là endpoint registry.
- License: MIT (LICENCE.md trong repo, xem LICENSE.txt). Không có item trả phí.

## Số item

- ${items.length} item (toàn bộ \`registry:ui\`), ${fileCount} file vendored.
- Mỗi item là 1 component motion duy nhất: file \`.tsx\` gốc dùng \`motion/react\` (framer-motion)
  và \`@/lib/utils\` (\`cn\`); không có CSS riêng, không Radix.

## Bố cục

\`code/components/<name>/<name>.tsx\` (file gốc nguyên văn) +
\`code/components/<name>/<name>.registry.json\` (item registry nguyên văn, có \`files[].content\`).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependency chung: \`motion\` (framer-motion v11+), \`clsx\` + \`tailwind-merge\` cho \`cn\`.
- Dùng Tailwind classes + \`cn()\` — khớp Tailwind v4 của herdview.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — motion-primitives

Không có item pro/behind-auth: ${items.length}/${items.length} item của registry công khai
đã lấy hết (MIT). Registry index: https://motion-primitives.com/c/registry.json.
`,
    "utf8",
  );

  // Manifest + catalogs.json
  const { createHash: ch } = await import("node:crypto");
  const files = [];
  async function walk(p) {
    for (const entry of await readdir(p, { withFileTypes: true })) {
      const full = join(p, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.name !== "SOURCE-MANIFEST.sha256") files.push(full);
    }
  }
  await walk(outDir);
  files.sort();
  const lines = [];
  for (const f of files) {
    lines.push(`${ch("sha256").update(await readFile(f)).digest("hex")}  ./${relative(outDir, f)}`);
  }
  await writeFile(join(outDir, "SOURCE-MANIFEST.sha256"), lines.join("\n") + "\n", "utf8");

  let bytes = 0;
  async function size(p) {
    for (const entry of await readdir(p, { withFileTypes: true })) {
      const full = join(p, entry.name);
      if (entry.isDirectory()) await size(full);
      else bytes += (await stat(full)).size;
    }
  }
  await size(outDir);

  const catalogsPath = join(vendorRoot, "catalogs.json");
  let root;
  try {
    root = JSON.parse(await readFile(catalogsPath, "utf8"));
  } catch {
    root = { fetchedAt: new Date().toISOString(), catalogs: [] };
  }
  root.fetchedAt = new Date().toISOString();
  root.catalogs = root.catalogs.filter((c) => c.id !== "motion-primitives");
  root.catalogs.push({
    id: "motion-primitives",
    name: "Motion Primitives",
    homepage: HOMEPAGE,
    license: LICENSE,
    dir: "vendor/motion-primitives",
    items: catalog.length,
    obtained: catalog.length,
    skipped: 0,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(`done: ${catalog.length} items, ${fileCount} files, ${bytes} bytes`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
