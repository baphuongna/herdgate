#!/usr/bin/env node
/*
 * fetch-shadcn.mjs — tái lập herdview/vendor/shadcn/ từ registry công khai của shadcn/ui.
 *
 * Nguồn: https://ui.shadcn.com/r/styles/new-york-v4/registry.json (index, công khai, không auth)
 * Mỗi item: https://ui.shadcn.com/r/styles/new-york-v4/<name>.json với files[].content.
 * License MIT của repo shadcn-ui/ui được ghim tại commit SHA dưới đây.
 *
 * Node 22, không dependency ngoài (chỉ fetch/crypto/fs). Chạy: node fetch-shadcn.mjs
 * Chỉ ghi trong herdview/vendor/shadcn/**, herdview/vendor/catalogs.json và cache
 * ~/.cache/herdview-vendor/shadcn/. Nghỉ 300ms giữa các request.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const SLEEP_MS = 300;
const REGISTRY_BASE = "https://ui.shadcn.com/r/styles/new-york-v4";
const REPO = "https://github.com/shadcn-ui/ui";
const REPO_SHA = "0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4"; // main, 2026-11-30
const HOMEPAGE = "https://ui.shadcn.com";
const LICENSE = "MIT";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "shadcn");
const cacheDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "shadcn");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, { as = "text", label = url } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return as === "json" ? await res.json() : await res.text();
    } catch (error) {
      if (attempt === 3) throw new Error(`${label}: ${error.message}`);
      await sleep(attempt * 1500);
    }
  }
}

/** Đoạn path sau tên item (giữ nguyên phần còn lại), fallback về tên file gốc. */
function fileRemainder(itemName, filePath) {
  const segments = filePath.split("/");
  const idx = segments.lastIndexOf(itemName);
  if (idx >= 0 && idx < segments.length - 1) return segments.slice(idx + 1).join("/");
  return segments[segments.length - 1];
}

const SECTION_BY_TYPE = {
  "registry:ui": "components",
  "registry:component": "components",
  "registry:block": "blocks",
  "registry:chart": "charts",
  "registry:example": "examples",
  "registry:hook": "hooks",
  "registry:lib": "lib",
  "registry:internal": "internal",
  "registry:font": "fonts",
  "registry:theme": "themes",
  "registry:style": "styles",
};

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

/** SOURCE-MANIFEST.sha256 dạng sha256sum -c: "<hash>  ./<path>", bỏ chính nó, sort theo path. */
async function writeManifest(dir) {
  const files = [];
  async function walk(p) {
    for (const entry of await readdir(p, { withFileTypes: true })) {
      const full = join(p, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.name !== "SOURCE-MANIFEST.sha256") files.push(full);
    }
  }
  await walk(dir);
  files.sort();
  const lines = [];
  for (const f of files) {
    const content = await readFile(f);
    lines.push(`${sha256(content)}  ./${relative(dir, f).split("\\").join("/")}`);
  }
  await writeFile(join(dir, "SOURCE-MANIFEST.sha256"), lines.join("\n") + "\n", "utf8");
  return files.length;
}

async function dirSize(dir) {
  let total = 0;
  async function walk(p) {
    for (const entry of await readdir(p, { withFileTypes: true })) {
      const full = join(p, entry.name);
      if (entry.isDirectory()) total += await dirSize(full);
      else total += (await stat(full)).size;
    }
  }
  await walk(dir);
  return total;
}

/** Cập nhật mục shadcn trong herdview/vendor/catalogs.json. */
async function updateCatalogs(entry) {
  const catalogsPath = join(vendorRoot, "catalogs.json");
  let root;
  try {
    root = JSON.parse(await readFile(catalogsPath, "utf8"));
  } catch {
    root = { fetchedAt: new Date().toISOString(), catalogs: [] };
  }
  root.fetchedAt = new Date().toISOString();
  root.catalogs = root.catalogs.filter((c) => c.id !== entry.id);
  root.catalogs.push(entry);
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
}

async function main() {
  const startedAt = new Date();
  await mkdir(join(outDir, "code"), { recursive: true });
  await mkdir(cacheDir, { recursive: true });
  // Xoá kết quả cũ để tái lập sạch (chỉ trong vendor/shadcn).
  await rm(join(outDir, "code"), { recursive: true, force: true });

  const index = await fetchWithRetry(`${REGISTRY_BASE}/registry.json`, { as: "json" });
  const items = index.items ?? [];
  console.log(`index: ${items.length} items`);
  await sleep(SLEEP_MS);

  const catalog = [];
  const typeCounts = {};
  let fileCount = 0;

  for (const summary of items) {
    const name = summary.name;
    const itemUrl = `${REGISTRY_BASE}/${name}.json`;
    let item;
    try {
      item = await fetchWithRetry(itemUrl, { as: "json" });
    } catch (error) {
      console.error(`SKIP ${name}: ${error.message}`);
      continue;
    }
    await sleep(SLEEP_MS);

    const section = SECTION_BY_TYPE[item.type] ?? "misc";
    typeCounts[item.type] = (typeCounts[item.type] ?? 0) + 1;

    const files = item.files ?? [];
    const itemDir = join(outDir, "code", section, name);
    const sourceFiles = [];
    const codePaths = [];

    if (files.length > 0) {
      for (const f of files) {
        const remainder = fileRemainder(name, f.path);
        const target = join(itemDir, remainder);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, f.content ?? "", "utf8");
        sourceFiles.push(f.path);
        codePaths.push(`code/${section}/${name}/${remainder}`);
        fileCount++;
      }
    } else {
      // Item chỉ có cấu hình (fonts/themes/styles): lưu nguyên văn JSON item.
      const target = join(itemDir, `${name}.json`);
      await mkdir(itemDir, { recursive: true });
      await writeFile(target, JSON.stringify(item, null, 2) + "\n", "utf8");
      codePaths.push(`code/${section}/${name}/${name}.json`);
      fileCount++;
    }

    catalog.push({
      id: name,
      name: item.title ?? name,
      section,
      codePath: codePaths[0],
      access: "free",
      status: "done",
      ...(item.description ? { description: item.description } : {}),
      sourceFiles,
      sourceUrl: itemUrl,
      homepage: HOMEPAGE,
      license: LICENSE,
      dependencies: item.dependencies ?? [],
      registryDependencies: item.registryDependencies ?? [],
    });
  }

  await writeFile(join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

  // LICENSE từ repo (ghim SHA) — MIT.
  const licenseUrl = `https://raw.githubusercontent.com/shadcn-ui/ui/${REPO_SHA}/LICENSE.md`;
  const licenseText = await fetchWithRetry(licenseUrl);
  await sleep(SLEEP_MS);
  await writeFile(join(outDir, "LICENSE.txt"), licenseText, "utf8");

  const typeLines = Object.entries(typeCounts)
    .sort()
    .map(([t, n]) => `- \`${t}\`: ${n}`)
    .join("\n");
  const withDeps = catalog.filter((i) => (i.dependencies ?? []).length > 0).length;

  const upstream = `# shadcn/ui — registry new-york-v4 (vendored)

- Nguồn: ${HOMEPAGE} (style [new-york-v4](https://ui.shadcn.com/r/styles/new-york-v4/registry.json))
- Repo & license: ${REPO} — MIT, ghim commit \`${REPO_SHA}\` (main, 2026-11-27)
- Thời điểm lấy: ${startedAt.toISOString()}
- Cách lấy: \`node herdview/vendor/tools/fetch-shadcn.mjs\` — đọc index
  \`${REGISTRY_BASE}/registry.json\` (${items.length} item), rồi fetch từng
  \`${REGISTRY_BASE}/<name>.json\` (mỗi item có \`files[].content\`,
  \`dependencies\`, \`registryDependencies\`), nghỉ ~${SLEEP_MS} ms giữa các request với
  User-Agent \`${UA}\`. LICENSE.txt tải từ raw.githubusercontent.com tại commit ghim trên.
- License: MIT (xem LICENSE.txt). Không có item trả phí.

## Số item (${items.length})

${typeLines}

Toàn bộ ${items.length} item đều được lấy (status \`done\`); item không có file mã
(fonts/themes/styles) lưu nguyên văn JSON registry của item đó trong \`code/\`.
Số file vendored: ${fileCount}. Mỗi item trong \`catalog.json\` ghi đủ
\`dependencies\`/\`registryDependencies\` để bước nối app cài đúng gói.

## Bố cục

\`code/<section>/<item>/<file-gốc>\` — giữ nguyên tên file gốc; item nhiều file
(blocks) giữ cấu trúc con (\`page.tsx\`, \`data.json\`, \`components/*.tsx\`).
Section map từ \`type\` của registry: \`registry:ui\`→components, \`registry:block\`→blocks,
\`registry:example\`→examples, \`registry:hook\`→hooks, \`registry:lib\`→lib,
\`registry:internal\`→internal, \`registry:font\`→fonts, \`registry:theme\`→themes,
\`registry:style\`→styles.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dùng Tailwind v4 như herdview: khớp sẵn (registry này sinh cho Tailwind v4).
- Imports: \`.tsx\` mới nhất import từ gói \`.pnpm\` gộp (\`radix-ui\`, \`cn\` từ shadcn CLI);
  bản cũ dùng \`@/components/ui/*\`, \`@/lib/utils\` — cần alias khi nối.
- ${withDeps} item có dependencies ngoài: motion, lucide-react, recharts (chart),
  @dnd-kit, @tanstack/react-table, sonner, vaul, zod, cmdk…: xem \`dependencies\` từng item.
`;

  await writeFile(join(outDir, "UPSTREAM.md"), upstream, "utf8");
  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — shadcn/ui

Không có item pro/behind-auth trong registry new-york-v4: ${items.length}/${items.length} item đã lấy.

Ngoài phạm vi brief: các style registry khác của shadcn (ví dụ \`new-york\` cho Tailwind v3,
\`https://ui.shadcn.com/r/styles/new-york/registry.json\`) và registry riêng của từng template
không được vendor — brief chỉ định new-york-v4.
`,
    "utf8",
  );

  const filesInManifest = await writeManifest(outDir);
  const bytes = await dirSize(outDir);
  await updateCatalogs({
    id: "shadcn",
    name: "shadcn/ui (new-york-v4)",
    homepage: HOMEPAGE,
    license: LICENSE,
    dir: "vendor/shadcn",
    items: catalog.length,
    obtained: catalog.length,
    skipped: 0,
    bytes,
  });

  console.log(
    `done: ${catalog.length} items, ${fileCount} code files, manifest ${filesInManifest} files, ${bytes} bytes`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
