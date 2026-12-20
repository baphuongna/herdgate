#!/usr/bin/env node
/*
 * fetch-animate-ui.mjs — tái lập herdview/vendor/animate-ui/ từ repo công khai Animate UI.
 *
 * Nguồn: https://animate-ui.com/ → repo https://github.com/imskyleen/animate-ui
 * (GitHub API ghi license NOASSERTION vì license custom — nguyên văn LICENSE.md:
 * "MIT + Commons Clause License Condition", Copyright 2025 Elliot Sutton: được dùng trong
 * app/website/sản phẩm, KHÔNG bán/redistribute component gốc).
 * Registry kiểu shadcn: index ở apps/v1/apps/www/public/r/registry.json (580 item),
 * từng item https://animate-ui.com/r/<name>.json; /registry.json gốc 404 (SPA).
 * Code: apps/v1/apps/www/registry/<category>/<subpath>/index.tsx.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-animate-ui.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm, copyFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const REPO_URL = "https://github.com/imskyleen/animate-ui";
const PIN_SHA = "9873c628afdcdb030e74dc2930774a2aa473bd39"; // main, 2026-11-15
const HOMEPAGE = "https://animate-ui.com";
const LICENSE = "MIT + Commons Clause (custom; xem LICENSE.txt)";
const WWW = "apps/v1/apps/www";

// Bug upstream (có ở cả index public/r/registry.json lẫn registry-item.json trong thư mục):
// item "primitives-headless-tabs" trỏ file của switch. File đúng của Tabs nằm trong
// registry/primitives/headless/tabs/ — override để vendor đúng component.
const REGISTRY_FIXES = {
  "primitives-headless-tabs": "registry/primitives/headless/tabs/index.tsx",
};

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "animate-ui");
const repoDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "animate-ui", "repo");

async function run() {
  const startedAt = new Date();
  await mkdir(join(repoDir, ".."), { recursive: true });

  const git = (...args) => exec("git", ["-C", repoDir, ...args]).then(({ stdout }) => stdout.trim());
  let head;
  try {
    head = await git("rev-parse", "HEAD");
  } catch {
    await exec("git", ["-c", `http.userAgent=${UA}`, "clone", "--depth", "1", REPO_URL, repoDir]);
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

  const registry = JSON.parse(await readFile(join(repoDir, WWW, "public/r/registry.json"), "utf8"));
  const items = registry.items ?? [];

  const catalog = [];
  let fileCount = 0;
  for (const item of items) {
    const name = item.name;
    const files = item.files ?? [];
    if (files.length === 0) {
      // Item "index" (registry:style) — lưu nguyên văn JSON cấu hình.
      if (item.type === "registry:style") {
        const dir = join(outDir, "code/styles", name);
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, `${name}.json`), JSON.stringify(item, null, 2) + "\n", "utf8");
        fileCount++;
        catalog.push({
          id: name,
          name: item.title ?? name,
          section: "styles",
          codePath: `code/styles/${name}/${name}.json`,
          access: "free",
          status: "done",
          ...(item.description ? { description: item.description } : {}),
          sourceFiles: [],
          sourceUrl: `${HOMEPAGE}/r/${name}.json`,
          homepage: HOMEPAGE,
          license: LICENSE,
          dependencies: item.dependencies ?? [],
          registryDependencies: item.registryDependencies ?? [],
        });
      }
      continue;
    }
    // path dạng "registry/<category>/<subpath>/index.tsx" — mirror y nguyên sau "registry/".
    const codePaths = [];
    const sourceFiles = [];
    for (const f of files) {
      const srcPath = REGISTRY_FIXES[name] ?? f.path;
      const rel = srcPath.replace(/^registry\//, "");
      const target = join(outDir, "code", rel);
      await mkdir(dirname(target), { recursive: true });
      await copyFile(join(repoDir, WWW, srcPath), target);
      sourceFiles.push(
        REGISTRY_FIXES[name] && f.path !== srcPath
          ? `${WWW}/${srcPath} (sửa từ ${f.path} — bug upstream)`
          : `${WWW}/${srcPath}`,
      );
      codePaths.push(`code/${rel}`);
      fileCount++;
    }
    const section = files[0].path.split("/")[1] ?? "misc";
    catalog.push({
      id: name,
      name: item.title ?? name,
      section,
      codePath: codePaths[0],
      access: "free",
      status: "done",
      ...(item.description ? { description: item.description } : {}),
      sourceFiles,
      sourceUrl: `${HOMEPAGE}/r/${name}.json`,
      homepage: HOMEPAGE,
      license: LICENSE,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
    });
  }

  await writeFile(join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");
  await writeFile(join(outDir, "LICENSE.txt"), await readFile(join(repoDir, "LICENSE.md"), "utf8"), "utf8");

  const sectionCounts = {};
  for (const i of catalog) sectionCounts[i.section] = (sectionCounts[i.section] ?? 0) + 1;
  const countLines = Object.entries(sectionCounts).sort().map(([s, n]) => `- \`${s}\`: ${n}`).join("\n");

  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# Animate UI (vendored)

- Nguồn: ${HOMEPAGE} → repo ${REPO_URL} (GitHub API ghi license NOASSERTION — license custom).
- Ghim commit: \`${PIN_SHA}\` (main, 2026-11-15, "fix: release 2.4.6…"). Thời điểm lấy: ${startedAt.toISOString()}.
- Cách lấy: \`node herdview/vendor/tools/fetch-animate-ui.mjs\` — \`git clone --depth 1\`
  (User-Agent \`${UA}\`), ghim SHA, copy byte-for-byte từ
  \`${WWW}/registry/<category>/<subpath>/\` theo index \`${WWW}/public/r/registry.json\`
  (${items.length} item registry kiểu shadcn; endpoint sống \`${HOMEPAGE}/r/<name>.json\` công khai,
  \`${HOMEPAGE}/registry.json\` gốc trả 404 — index chỉ có trong repo).
- License: "MIT + Commons Clause License Condition" (Copyright 2025 Elliot Sutton) — nguyên văn
  trong LICENSE.txt. Được dùng trong app/website/sản phẩm; KHÔNG bán/redistribute component gốc
  (đơn lẻ hay bundle). Người dùng dùng cá nhân — phù hợp điều khoản.

## Số item (${catalog.length})

${countLines}

(${fileCount} file vendored. Tên item = tên registry, ví dụ \`components-animate-tabs\`,
\`primitives-base-accordion\`, \`demo-components-radix-button\`, \`icons-clock\`.)

BUG UPSTREAM ĐÃ XỬ LÝ: item \`primitives-headless-tabs\` trong registry của Animate UI trỏ
nhầm sang file của switch (\`registry/primitives/headless/switch/index.tsx\`) — cả index
\`public/r/registry.json\` lẫn \`registry/primitives/headless/tabs/registry-item.json\` đều ghi
path switch. Bản vendor này dùng file ĐÚNG \`registry/primitives/headless/tabs/index.tsx\`
(nguyên văn, không sửa) cho item tabs; xem \`sourceFiles\` của item để đối chiếu.

## Bố cục

\`code/<category>/<subpath>/<file-gốc>\` mirror y nguyên cấu trúc repo sau \`registry/\`:
\`code/components/animate/tabs/index.tsx\`, \`code/primitives/base/accordion/index.tsx\`,
\`code/demo/components/base/button/index.tsx\`, \`code/icons/accessibility/index.tsx\`,
\`code/hooks/use-data-state/index.tsx\`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Components (\`components-*\`) wrap primitives: \`registryDependencies\` dạng
  \`@animate-ui/v1/primitives-…\`; primitives thường chỉ cần \`motion\` + \`@radix-ui/react-*\`.
- Icons: 260 item, mỗi icon 1 file — gộp khi dùng.
- Demo items (\`demo-*\`) import component theo đường dẫn registry — alias khi nối.
- Không có CSS riêng: Tailwind utilities + tokens \`--animate-ui-*\` qua tw-animate-css.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — Animate UI

Không có item pro/behind-auth trong registry công khai: ${catalog.length}/${items.length} item
registry đã lấy (còn lại là item \`registry:style\` không-file đã lưu JSON cấu hình).
Registry index: https://animate-ui.com/r/registry.json không tồn tại (404) — index thật nằm
trong repo; site có gói trả phí nhưng registry component là phần công khai.
`,
    "utf8",
  );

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
    lines.push(`${createHash("sha256").update(await readFile(f)).digest("hex")}  ./${relative(outDir, f)}`);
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "animate-ui");
  root.catalogs.push({
    id: "animate-ui",
    name: "Animate UI",
    homepage: HOMEPAGE,
    license: "MIT + Commons Clause (custom)",
    dir: "vendor/animate-ui",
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
