#!/usr/bin/env node
/*
 * fetch-magicui.mjs — tái lập herdview/vendor/magicui/ từ phần FREE công khai của Magic UI.
 *
 * Nguồn free: repo https://github.com/magicuidesign/magicui (MIT, branch main),
 * registry free ở registry.json (chỉ mục) + apps/www/registry/{magicui,example,lib}/ (code).
 * Phần PRO (https://pro.magicui.design/, $199) KHÔNG lấy: chỉ ghi tên vào NOT-OBTAINED.md
 * từ các trang liệt kê công khai. Không tạo tài khoản, không trả tiền, không vượt paywall.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-magicui.mjs
 * Clone --depth 1 vào ~/.cache/herdview-vendor/magicui/repo, ghim commit SHA dưới đây.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const REPO_URL = "https://github.com/magicuidesign/magicui";
const PIN_SHA = "1278d872938a718a27fd026da314f3c0f48d85e6"; // main, 2026-11-28
const HOMEPAGE = "https://magicui.design";
const PRO_HOMEPAGE = "https://pro.magicui.design";
const LICENSE = "MIT";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "magicui");
const cacheDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "magicui");
const repoDir = join(cacheDir, "repo");

const SECTION_BY_TYPE = {
  "registry:ui": "components",
  "registry:component": "components",
  "registry:example": "examples",
  "registry:lib": "lib",
  "registry:style": "styles",
  "registry:hook": "hooks",
  "registry:block": "blocks",
  "registry:theme": "themes",
  "registry:chart": "charts",
};

const PRO_ITEMS = [
  // Danh mục PRO lấy từ sidebar công khai của https://pro.magicui.design/docs/sections/hero
  // và https://pro.magicui.design/ (chỉ tên + URL, không code — trả phí $199).
  ["Templates: Codeforge", `${PRO_HOMEPAGE}/docs/templates/codeforge`],
  ["Templates: AI Agent", `${PRO_HOMEPAGE}/docs/templates/agent`],
  ["Templates: Dev Tool", `${PRO_HOMEPAGE}/docs/templates/devtool`],
  ["Templates: Mobile", `${PRO_HOMEPAGE}/docs/templates/mobile`],
  ["Templates: SaaS", `${PRO_HOMEPAGE}/docs/templates/saas`],
  ["Templates: Startup", `${PRO_HOMEPAGE}/docs/templates/startup`],
  ["Templates: Portfolio", `${PRO_HOMEPAGE}/docs/templates/portfolio`],
  ["Sections: Header", `${PRO_HOMEPAGE}/docs/sections/header`],
  ["Sections: Hero", `${PRO_HOMEPAGE}/docs/sections/hero`],
  ["Sections: Social Proof", `${PRO_HOMEPAGE}/docs/sections/social-proof`],
  ["Sections: Feature", `${PRO_HOMEPAGE}/docs/sections/feature`],
  ["Sections: Feature Scroll", `${PRO_HOMEPAGE}/docs/sections/feature-scroll`],
  ["Sections: Feature Slideshow", `${PRO_HOMEPAGE}/docs/sections/feature-slideshow`],
  ["Sections: Feature Cards", `${PRO_HOMEPAGE}/docs/sections/feature-cards`],
  ["Sections: Carousel", `${PRO_HOMEPAGE}/docs/sections/carousel`],
  ["Sections: Pricing", `${PRO_HOMEPAGE}/docs/sections/pricing`],
  ["Sections: Call To Action", `${PRO_HOMEPAGE}/docs/sections/call-to-action`],
  ["Sections: FAQ", `${PRO_HOMEPAGE}/docs/sections/faq`],
  ["Sections: Footer", `${PRO_HOMEPAGE}/docs/sections/footer`],
];

async function run() {
  const startedAt = new Date();
  await mkdir(cacheDir, { recursive: true });

  let head;
  const git = (...args) => exec("git", ["-C", repoDir, ...args]).then(({ stdout }) => stdout.trim());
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

  const registry = JSON.parse(await readFile(join(repoDir, "registry.json"), "utf8"));
  const items = registry.items ?? [];

  const catalog = [];
  let fileCount = 0;
  for (const item of items) {
    const name = item.name;
    const section = SECTION_BY_TYPE[item.type] ?? "misc";
    const files = item.files ?? [];
    const itemDir = join(outDir, "code", section, name);
    const sourceFiles = [];
    let codePath = null;
    for (const f of files) {
      const fileName = f.path.split("/").pop();
      await mkdir(itemDir, { recursive: true });
      await writeFile(join(itemDir, fileName), await readFile(join(repoDir, "apps/www", f.path)), "utf8");
      sourceFiles.push(f.path);
      codePath = `code/${section}/${name}/${fileName}`;
      fileCount++;
    }
    // Metadata nguyên văn của item (title/description/deps/cssVars…).
    await mkdir(itemDir, { recursive: true });
    await writeFile(join(itemDir, `${name}.registry.json`), JSON.stringify(item, null, 2) + "\n", "utf8");
    fileCount++;
    if (!codePath) codePath = `code/${section}/${name}/${name}.registry.json`;
    catalog.push({
      id: name,
      name: item.title ?? name,
      section,
      codePath,
      access: "free",
      status: codePath ? "done" : "no-source",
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
    `# Magic UI — phần free (vendored)

- Nguồn free: repo ${REPO_URL} (MIT), ghim commit \`${PIN_SHA}\` (main, 2026-11-28, "fix(tweet-card)…").
  Registry free: \`registry.json\` ở gốc repo (index) — đã đối chiếu endpoint sống
  \`https://magicui.design/r/registry.json\` (HTTP 200, 2026-11-30) và từng item
  \`https://magicui.design/r/<name>.json\` (HTTP 200) — nhưng bản vendored lấy từ clone
  tại SHA ghim để có provenance cố định.
- Nguồn PRO (KHÔNG lấy): ${PRO_HOMEPAGE} — trả phí $199, license riêng; xem NOT-OBTAINED.md.
- Thời điểm lấy: ${startedAt.toISOString()}
- Cách lấy: \`node herdview/vendor/tools/fetch-magicui.mjs\` — \`git clone --depth 1\`
  (User-Agent \`${UA}\`) vào \`${repoDir}\`, ghim SHA, copy byte-for-byte
  \`apps/www/registry/{magicui,example,lib}/<file>\` theo index \`registry.json\`
  (${items.length} item), kèm \`<name>.registry.json\` (metadata item nguyên văn).
- License: MIT (LICENSE.md trong repo, xem LICENSE.txt) — áp dụng cho phần free đã vendor.

## Số item (${items.length})

${countLines}

(${fileCount} file vendored, gồm code + metadata JSON từng item.)

## Bố cục

\`code/<section>/<name>/<file-gốc>\` + \`<name>.registry.json\`.
Ví dụ: \`code/components/magic-card/magic-card.tsx\`, \`code/examples/magic-card-demo/magic-card-demo.tsx\`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies phổ biến: \`motion\` (framer-motion), \`lucide-react\`, \`clsx\`, \`tailwind-merge\`,
  \`next-themes\` (một số demo), \`canvas-confetti\`…: xem \`dependencies\` từng item.
- Component dùng Tailwind utilities + \`cn()\` (\`@/lib/utils\`) — khớp Tailwind v4.
- \`.registry.json\` có \`cssVars\`/\`css\` (keyframes) cho một số item (line-shadow-text, aurora-text…):
  cần gộp vào CSS global khi dùng item đó.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — Magic UI Pro (trả phí, không lấy)

Phần Pro của ${PRO_HOMEPAGE} bán $199 (license riêng tại ${PRO_HOMEPAGE}/license).
Theo quy tắc brief: không tạo tài khoản, không trả tiền, không vượt paywall — chỉ ghi TÊN
và URL từ các trang liệt kê công khai (sidebar docs + trang chủ pro, 2026-11-30).

${PRO_ITEMS.map(([n, u]) => `- ${n} — ${u}`).join("\n")}

Mỗi mục section chứa nhiều block/component Pro; tên từng block không hiển thị công khai
(trang category chỉ hiện preview + giá $199, không code, không danh sách item đầy đủ).
Repo free (đã vendor) không chứa code Pro.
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "magicui");
  root.catalogs.push({
    id: "magicui",
    name: "Magic UI (free)",
    homepage: HOMEPAGE,
    license: LICENSE,
    dir: "vendor/magicui",
    items: catalog.length,
    obtained: catalog.length,
    skipped: PRO_ITEMS.length,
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
