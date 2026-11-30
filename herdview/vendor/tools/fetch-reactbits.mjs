#!/usr/bin/env node
/*
 * fetch-reactbits.mjs — tái lập herdview/vendor/reactbits/ từ repo công khai React Bits.
 *
 * Nguồn: https://reactbits.dev/ → repo https://github.com/DavidHDev/react-bits
 * (GitHub API ghi license NOASSERTION vì license riêng — đọc nguyên văn LICENSE.md:
 * "MIT + Commons Clause License Condition v1.0", Copyright 2026 David Haz: được dùng trong
 * app/sản phẩm, KHÔNG được bán/redistribute chính các component).
 *
 * 4 variant trong repo (tên khác với mô tả phổ biến ở nơi khác):
 *   src/ts-tailwind/  → variant "ts-tw"   (TS + Tailwind)
 *   src/ts-default/   → variant "ts-css"  (TS + CSS riêng)  [tên repo: ts-default]
 *   src/tailwind/     → variant "js-tw"   (JS + Tailwind)
 *   src/content/      → variant "js-css"  (JS + CSS riêng)  [tên repo: content]
 * Metadata (description, docsUrl, category) từ src/constants/Information.js.
 * Danh mục PRO (trả phí, $129+) KHÔNG lấy: chỉ ghi tên danh mục/đếm từ public/pro-manifest.json
 * ("Public catalogue … Metadata only, no source code").
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-reactbits.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm, copyFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const REPO_URL = "https://github.com/DavidHDev/react-bits";
const PIN_SHA = "8252a56864a29d98e990b88e7c45bb0ddb81a124"; // main, 2026-11-28
const HOMEPAGE = "https://reactbits.dev";
const LICENSE = "MIT + Commons Clause v1.0 (custom; xem LICENSE.txt)";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "reactbits");
const repoDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "react-bits", "repo");

const VARIANTS = [
  { id: "ts-tw", src: "src/ts-tailwind", note: "TypeScript + Tailwind (repo: src/ts-tailwind)" },
  { id: "ts-css", src: "src/ts-default", note: "TypeScript + CSS riêng (repo: src/ts-default)" },
  { id: "js-tw", src: "src/tailwind", note: "JavaScript + Tailwind (repo: src/tailwind)" },
  { id: "js-css", src: "src/content", note: "JavaScript + CSS riêng (repo: src/content)" },
];

const kebab = (s) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z])([A-Z][a-z])/g, "$1-$2").toLowerCase();

/** Gói npm từ import specifier (bỏ relative + react). */
function packageOf(specifier) {
  if (specifier.startsWith(".")) return null;
  const parts = specifier.split("/");
  const pkg = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
  if (pkg === "react" || pkg === "react-dom") return null;
  return pkg;
}

function importsOf(code) {
  const out = new Set();
  for (const m of code.matchAll(/(?:^|\n)\s*import\s[^'"]*?from\s+['"]([^'"]+)['"]/g)) {
    const pkg = packageOf(m[1]);
    if (pkg) out.add(pkg);
  }
  return [...out];
}

/** Parse componentMetadata từ src/constants/Information.js (không cần eval JS). */
function parseInformation(text) {
  const positions = [];
  const entryRe = /'([A-Za-z]+\/[A-Za-z0-9]+)':\s*\{/g;
  let m;
  while ((m = entryRe.exec(text)) !== null) {
    positions.push({ key: m[1], start: m.index + m[0].length });
  }
  const meta = new Map();
  for (let i = 0; i < positions.length; i++) {
    const key = positions[i].key;
    const bodyEnd = i + 1 < positions.length ? positions[i + 1].start : text.length;
    const body = text.slice(positions[i].start, bodyEnd);
    const desc = body.match(/description:\s*'((?:[^'\\]|\\.)*)'/);
    const name = body.match(/name:\s*'([^']*)'/);
    const docsUrl = body.match(/docsUrl:\s*'([^']*)'/);
    const category = body.match(/category:\s*'([^']*)'/);
    const tags = body.match(/tags:\s*\[([^\]]*)\]/);
    meta.set(key, {
      description: desc ? desc[1].replace(/\\'/g, "'") : null,
      name: name ? name[1] : key.split("/").pop(),
      docsUrl: docsUrl ? docsUrl[1] : null,
      category: category ? category[1] : key.split("/")[0],
      tags: tags ? [...tags[1].matchAll(/'([^']*)'/g)].map((t) => t[1]) : [],
    });
  }
  return meta;
}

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

  const infoText = await readFile(join(repoDir, "src/constants/Information.js"), "utf8");
  const metadata = parseInformation(infoText);
  // Tra metadata không phân biệt hoa thường (AsciiText vs ASCIIText).
  const metaByKey = (key) =>
    metadata.get(key) ??
    [...metadata.entries()].find(([k]) => k.toLowerCase() === key.toLowerCase())?.[1] ??
    null;

  const catalog = [];
  let fileCount = 0;
  const variantCounts = {};

  for (const variant of VARIANTS) {
    const srcRoot = join(repoDir, variant.src);
    const categories = (await readdir(srcRoot, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    let count = 0;
    for (const category of categories) {
      const components = (await readdir(join(srcRoot, category), { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort();
      for (const comp of components) {
        const key = `${category}/${comp}`;
        const meta = metaByKey(key);
        const slug = meta?.docsUrl ? meta.docsUrl.split("/").filter(Boolean).pop() : kebab(comp);
        const itemDir = join(outDir, "code", variant.id, slug);
        await mkdir(itemDir, { recursive: true });
        const files = (await readdir(join(srcRoot, category, comp))).filter((f) => !f.startsWith("."));
        files.sort();
        let mainFile = null;
        let cssFile = null;
        const sourceFiles = [];
        for (const file of files) {
          await copyFile(join(srcRoot, category, comp, file), join(itemDir, file));
          sourceFiles.push(`${variant.src}/${category}/${comp}/${file}`);
          if (/\.(tsx|jsx)$/.test(file) && file.replace(/\.(tsx|jsx)$/, "") === comp) mainFile = file;
          if (/\.css$/.test(file)) cssFile = file;
          fileCount++;
        }
        const mainContent = mainFile ? await readFile(join(itemDir, mainFile), "utf8") : "";
        catalog.push({
          id: slug,
          name: meta?.name ?? comp,
          section: variant.id,
          codePath: `code/${variant.id}/${slug}/${mainFile ?? files[0]}`,
          ...(cssFile ? { stylePath: `code/${variant.id}/${slug}/${cssFile}` } : {}),
          access: "free",
          status: "done",
          ...(meta?.description ? { description: meta.description } : {}),
          ...(meta ? { category: meta.category } : {}),
          sourceFiles,
          sourceUrl: meta?.docsUrl ?? `${REPO_URL}/blob/${PIN_SHA}/${variant.src}/${category}/${comp}`,
          homepage: HOMEPAGE,
          license: LICENSE,
          variant: variant.id,
          dependencies: importsOf(mainContent),
          registryDependencies: [],
        });
        count++;
      }
    }
    variantCounts[variant.id] = count;
  }

  await writeFile(join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

  const licenseText = await readFile(join(repoDir, "LICENSE.md"), "utf8");
  await writeFile(join(outDir, "LICENSE.txt"), licenseText, "utf8");

  // Danh mục PRO (metadata công khai, không code) cho NOT-OBTAINED.
  const proManifest = JSON.parse(await readFile(join(repoDir, "public/pro-manifest.json"), "utf8"));
  const proCounts = proManifest.counts;
  const proGroups = proManifest.groups ?? {};
  const proLines = [];
  if (Array.isArray(proGroups.components)) proLines.push(`- Pro components (${proCounts.components}): ${proGroups.components.join(", ")}`);
  const families = (proGroups.componentFamilies ?? []).map((f) => `${f.category} (${f.families.join("; ")})`);
  if (families.length) proLines.push(`- Pro component families: ${families.join(" | ")}`);
  proLines.push(`- Pro blocks: ${proCounts.blocks} trong ${proCounts.blockCategories} danh mục`);
  proLines.push(`- Pro app UI blocks: ${proCounts.appUi} trong ${proCounts.appUiCategories} danh mục`);
  proLines.push(`- Pro templates: ${proCounts.templates}`);
  proLines.push(`- Pro agent skills: ${proCounts.agentKit}`);

  const comps = catalog.length / VARIANTS.length;
  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# React Bits (vendored)

- Nguồn: ${HOMEPAGE} → repo ${REPO_URL} (GitHub API ghi license NOASSERTION vì license custom).
- Ghim commit: \`${PIN_SHA}\` (main, 2026-11-28, "remove message"). Thời điểm lấy: ${startedAt.toISOString()}.
- Cách lấy: \`node herdview/vendor/tools/fetch-reactbits.mjs\` — \`git clone --depth 1\`
  (User-Agent \`${UA}\`) vào \`${repoDir}\`, ghim SHA, copy byte-for-byte từng thư mục component
  của 4 variant; metadata (description, docsUrl, category, tags) parse từ
  \`src/constants/Information.js\`; dependencies suy ra từ import của file chính.
- License: "MIT + Commons Clause License Condition v1.0" (Copyright 2026 David Haz) — nguyên văn
  trong LICENSE.txt. Commons Clause: được dùng trong app/website/sản phẩm (kể cả thương mại),
  KHÔNG được bán/sub-license/redistribute chính các component (đơn lẻ, bundle, hay port).
  Người dùng dùng cá nhân — phù hợp điều khoản.

## Số liệu

- ${comps} component × 4 variant = ${catalog.length} item, ${fileCount} file vendored:
${VARIANTS.map((v) => `  - \`${v.id}\`: ${variantCounts[v.id]} component — ${v.note}`).join("\n")}
- Metadata đầy đủ cho ${[...metadata.keys()].length} component (Information.js); 1 lệch tên thư mục
  (AsciiText/ASCIIText) đã đối chiếu không phân biệt hoa thường.

## Bố cục

\`code/<variant>/<slug>/<file-gốc>\` — slug theo docsUrl của React Bits
(ví dụ \`code/ts-tw/animated-content/AnimatedContent.tsx\`);
variant ts-css/js-css kèm file \`.css\` gốc (ghi cả vào \`stylePath\`).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies hay gặp: \`motion\` (framer-motion), \`three\`, \`@react-three/fiber\`,
  \`@react-three/drei\`, \`gsap\`, \`letter-composing\`…: xem \`dependencies\` từng item
  (parse từ import — đã bỏ react/react-dom).
- 3D/shader component import \`three\` — cẩn thận bundle size khi nối.
- Không copy \`sounds/\`, \`tools/\`, asset demo của repo (ngoài phạm vi component code).
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — React Bits Pro (trả phí, không lấy)

React Bits Pro (https://pro.reactbits.dev) bán từ $${proManifest.startingPrice}/lifetime.
Không tạo tài khoản, không trả tiền. Danh mục dưới đây lấy từ \`public/pro-manifest.json\`
của repo — manifest tự mô tả: "Public catalogue of React Bits Pro. Metadata only, no source
code or protected content." (chỉ tên danh mục + số đếm, ${proCounts.total} item Pro):

${proLines.join("\n")}

Tên từng component Pro không liệt kê trong manifest công khai này.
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "reactbits");
  root.catalogs.push({
    id: "reactbits",
    name: "React Bits",
    homepage: HOMEPAGE,
    license: "MIT + Commons Clause v1.0 (custom)",
    dir: "vendor/reactbits",
    items: catalog.length,
    obtained: catalog.length,
    skipped: proCounts.total,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(`done: ${catalog.length} items (${comps} components × ${VARIANTS.length} variants), ${fileCount} files, ${bytes} bytes`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
