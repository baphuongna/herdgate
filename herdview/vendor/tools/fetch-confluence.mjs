#!/usr/bin/env node
/*
 * fetch-confluence.mjs — tái lập phần FREE của herdview/vendor/confluence/ (75 item) từ TavrixUI tại SHA ghim.
 *
 * `vendor/confluence` là ảnh ("vendored image") của catalog Confluence UI: 268 item, 75 `access: "free"` + 193 `access: "pro"`.
 * Từ 2026-12-04, nguồn của 75 item free là repo https://github.com/cavaldos/TavrixUI — cùng bộ catalog với
 * cavaldos/confluenceUI `8dc811ad` (ảnh cũ) nhưng mới hơn. Manifest công khai: `public/catalog/components.json`
 * (cùng schema với `catalog.json` ở đây); code: `src/catalog/code/<section>/<id>/`.
 *
 * Tool này làm gì:
 *  - `git clone --depth 1` (User-Agent bên dưới) vào ~/.cache/herdview-vendor/tavrix/repo, ghim PIN_SHA;
 *  - copy byte-for-byte mọi file của 75 item free đè lên `vendor/confluence/code/<section>/<id>/` — thêm file mới
 *    (demo.tsx, demo.css, icons.tsx…), KHÔNG xoá file nào đang có; file còn lại từ ảnh cũ được ghi vào UPSTREAM.md;
 *  - cập nhật TẠI CHỖ mục của 75 item free trong `catalog.json`: `description` theo manifest TavrixUI (khi có),
 *    `codePath`/`stylePath`/`sourceFiles` theo file thật sau khi đè. `id`/`name`/`section`/`access` phải trùng
 *    manifest (lệch là dừng); `status` giữ nguyên (là số liệu workflow của ảnh cũ, herdview không dùng — xem UPSTREAM.md);
 *  - copy `public/catalog/{AFFECTUI-LICENSE.txt,INTER-LICENSE.txt,inter.woff2}` (3 file giấy tờ/font của catalog);
 *  - ghi UPSTREAM.md, NOT-OBTAINED.md và SOURCE-MANIFEST.sha256 — nội dung cố định theo SHA, không ghi giờ chạy,
 *    nên chạy lại tại cùng SHA không sinh diff;
 *  - gỡ mục `tavrix` khỏi `vendor/catalogs.json` nếu còn (thư viện trùng đã gỡ; chỉ ghi file khi có gì đổi).
 *
 * 193 item pro: KHÔNG đụng vào. Chúng là ảnh của cavaldos/confluenceUI `8dc811ad` (code + mục catalog), dựng tay từ
 * "public demo bundles", không có script dựng lại; TavrixUI không phân phối source pro. Vì thế tool cần `catalog.json`
 * hiện có để giữ nguyên 193 mục pro — thiếu file thì dừng, không bịa.
 *
 * Không thêm dependency nào vào herdview/package.json: gặp import gói npm nào khác `react` trong file item free thì dừng.
 *
 * Node 22, không dependency ngoài. Chạy: node herdview/vendor/tools/fetch-confluence.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const REPO_URL = "https://github.com/cavaldos/TavrixUI";
const PIN_SHA = "76878b70c24581e98fbe53295d373f1c09a1547d"; // main, 2026-12-03T15:14:45Z
const HOMEPAGE = "https://tavrixui.vercel.app";
const PRO_HOMEPAGE = "https://www.affectui.com"; // nơi trang catalog của TavrixUI link từng item Pro
const UPSTREAM_MIT = "https://github.com/flohoeller/affectui";
const // Ảnh cũ của cùng 75 item (cavaldos/confluenceUI), chỉ để ghi provenance; tool không fetch repo này.
  OLD_SHA = "8dc811ad7dc73df8fa9424ec81f3e582664f3782";

const MANIFEST = "public/catalog/components.json";
const NOTICE = "public/catalog/AFFECTUI-LICENSE.txt";
const SIBLINGS = ["public/catalog/AFFECTUI-LICENSE.txt", "public/catalog/INTER-LICENSE.txt", "public/catalog/inter.woff2"];
const CODE_ROOT = "src/catalog/code";
const SECTIONS = ["components", "screens", "blocks", "illustrations", "motion"];
const CODE_EXT = new Set([".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json"]);
const SCRIPT_EXT = /\.(?:tsx|ts|jsx|js|mjs)$/;
const ITEM_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MODE = 0o664;
// Các phép đo tay (endpoint sống, so với ảnh cũ 8dc811ad và với upstream affectui) làm ngày 2026-12-04 tại đúng SHA này.
// Ghim SHA khác thì không mang các kết quả đó theo: phải đo lại rồi sửa MEASURED_SHA.
const MEASURED_SHA = "76878b70c24581e98fbe53295d373f1c09a1547d";
const measured = PIN_SHA === MEASURED_SHA;

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "confluence");
const cacheDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "tavrix");
const repoDir = join(cacheDir, "repo");
const keyOf = (item) => `${item.section}/${item.id}`;

const firstComment = (text) => text.match(/^\/\*[\s\S]*?\*\//)?.[0] ?? "";
/** Comment đầu file có trỏ tới notice MIT của Affect UI không. */
const citesNotice = (text) => /MIT/.test(firstComment(text)) && firstComment(text).includes("AFFECTUI-LICENSE.txt");
const backticks = (list) => list.map((name) => "`" + name + "`").join(", ");
const countBy = (list, pick) => list.reduce((acc, item) => { const k = pick(item); acc[k] = (acc[k] ?? 0) + 1; return acc; }, {});

/**
 * Import của một file: bỏ dòng comment rồi khớp `import "x"`, `import … from "x"`, `export … from "x"` và `import("x")`.
 * Regex theo dòng, không phải parser — kết quả chỉ được nhận khi khớp kỳ vọng đã biết của catalog (chỉ `react`),
 * lệch là dừng, không ghi dữ liệu đoán.
 */
function importsOf(text) {
  const code = text.split("\n").filter((line) => !/^\s*(?:\/\/|\/\*|\*)/.test(line)).join("\n");
  const found = [];
  for (const match of code.matchAll(/^[ \t]*import\s+["']([^"'\n]+)["']/gm)) found.push(match[1]);
  for (const match of code.matchAll(/^[ \t]*(?:import|export)\s+(?!type\b)[^;]*?\bfrom\s*["']([^"'\n]+)["']/gm)) found.push(match[1]);
  for (const match of code.matchAll(/\bimport\s*\(\s*["']([^"'\n]+)["']/g)) found.push(match[1]);
  return found;
}

async function walkFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walkFiles(full));
    else out.push(full);
  }
  return out;
}

async function run() {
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
  const commitTime = new Date(await git("show", "-s", "--format=%cI", PIN_SHA)).toISOString().replace(".000Z", "Z");
  const commitSubject = await git("show", "-s", "--format=%s", PIN_SHA);

  // Những sự thật tool này dựa vào, đọc từ chính clone tại SHA ghim; upstream đổi thì dừng, không đoán.
  const expect = async (file, needle, what) => {
    const source = await readFile(join(repoDir, file), "utf8");
    if (!source.includes(needle)) throw new Error(`upstream đổi (${what}) — đọc lại rồi sửa fetch-confluence.mjs`);
  };
  const ROUTE = "src/app/r/[file]/route.ts";
  await expect(ROUTE, 'const licensePath = "public/catalog/AFFECTUI-LICENSE.txt";', "route.ts: licensePath");
  await expect(ROUTE, 'catalog.filter(({ access }) => access === "free")', "route.ts: registry chỉ phát hành item free");
  await expect(ROUTE, "{ path: licensePath, type: \"registry:file\", target: \"@ui/tavrixui/AFFECTUI-LICENSE.txt\" },", "route.ts: notice đi kèm mỗi item");
  await expect("src/app/catalog-detail.tsx", 'const upstream = `https://www.affectui.com/${itemKey(item)}`;', "catalog-detail.tsx: trang item Pro link đi đâu");
  await expect("src/app/catalog.ts", "export const itemKey = (item: CatalogItem) => `${item.section}/${item.id}`;", "catalog.ts: itemKey");
  await expect("src/app/(catalog)/docs/page.tsx", 'Only Free items are available through the registry. They include the <a href="/catalog/AFFECTUI-LICENSE.txt" className={textLink}>Affect UI MIT license</a>.', "docs/page.tsx: câu về license của item free");
  await expect("README.md", "Free items are adapted from an MIT-licensed registry; keep the MIT notice included with the source files", "README.md: mục License");
  await expect("README.md", "Pro entries link to their upstream pages; their source is not distributed here", "README.md: câu về item Pro");
  const readme = await readFile(join(repoDir, "README.md"), "utf8");
  const readmeLocalDemos = /These (\d+) Pro-labeled entries have previews and source built in this repository/.exec(readme)?.[1];
  // Không bịa license: chỉ giữ LICENSE khi chính repo có văn bản MIT thật.
  const notice = await readFile(join(repoDir, NOTICE), "utf8");
  if (!/^MIT License$/m.test(notice) || !notice.includes("Permission is hereby granted, free of charge")) {
    throw new Error(`${NOTICE} không còn là văn bản MIT — dừng; ghi UPSTREAM.md "chưa rõ license" và báo QUESTION`);
  }

  // Ảnh hiện có: 193 mục pro chỉ có ở đây, tool không dựng lại được.
  const catalogPath = join(outDir, "catalog.json");
  const image = JSON.parse(await readFile(catalogPath, "utf8"));
  if (!Array.isArray(image) || image.some((item) => !item || typeof item.id !== "string" || typeof item.section !== "string"
    || !["free", "pro"].includes(item.access))) {
    throw new Error("vendor/confluence/catalog.json: không phải danh sách item free/pro — không thể giữ 193 mục pro");
  }
  const manifest = JSON.parse(await readFile(join(repoDir, MANIFEST), "utf8"));
  if (!Array.isArray(manifest) || manifest.length !== image.length) throw new Error(`${MANIFEST}: khác số item với catalog.json (${manifest.length} vs ${image.length})`);
  // Cùng bộ catalog, cùng thứ tự, cùng cờ access — lệch là quyết định của người vận hành, không phải của tool.
  for (const [index, item] of manifest.entries()) {
    const mine = image[index];
    if (!mine || keyOf(mine) !== keyOf(item) || mine.access !== item.access) {
      throw new Error(`catalog.json[#${index}] (${mine ? keyOf(mine) : "?"}) lệch khỏi manifest (${keyOf(item)}) — upstream đổi bộ catalog, dừng`);
    }
  }
  const free = manifest.filter((item) => item.access === "free");
  const pro = manifest.filter((item) => item.access === "pro");
  const freeIds = new Set(free.map((item) => item.id));

  await mkdir(join(outDir, "code"), { recursive: true });
  const stats = { copied: 0, rewritten: 0, added: 0, left: [] };
  const demo = { items: 0, defaultExport: 0, namedOnly: [], css: 0, icons: [] };
  const header = { indexTsx: 0, indexCss: 0, other: 0, otherCiting: 0, noNoticeIndexTsx: [] };
  const cssImportInIndex = [];
  const indexImportsSibling = [];
  const demoImportsSibling = [];
  let fileCount = 0;
  for (const [index, item] of manifest.entries()) {
    if (item.access !== "free") continue; // 193 mục pro: không đọc, không ghi
    const { id, section } = item;
    const key = keyOf(item);
    if (!ITEM_ID.test(id) || !SECTIONS.includes(section)) throw new Error(`item free không hợp lệ: ${key}`);
    const sourceDir = `${CODE_ROOT}/${section}/${id}`;
    // Cùng bất biến với route registry: một item = index.tsx + index.css cạnh nhau.
    if (item.codePath !== `/catalog/code/${section}/${id}/index.tsx` || item.stylePath !== `/catalog/code/${section}/${id}/index.css`) {
      throw new Error(`${key}: codePath/stylePath lệch khỏi index.tsx/index.css`);
    }
    const entries = await readdir(join(repoDir, sourceDir), { withFileTypes: true });
    // Chỉ nhận file code phẳng (TSX/CSS/JSON). Thư mục, symlink, ảnh… thì dừng: không bỏ qua âm thầm.
    for (const entry of entries) {
      if (!entry.isFile() || !CODE_EXT.has(extname(entry.name).toLowerCase())) {
        throw new Error(`${sourceDir}/${entry.name}: không phải file code (TSX/CSS/JSON) — cập nhật fetch-confluence.mjs`);
      }
    }
    const names = entries.map((entry) => entry.name).sort();
    if (!names.includes("index.tsx") || !names.includes("index.css")) throw new Error(`${sourceDir}: thiếu index.tsx hoặc index.css`);

    const itemDir = join(outDir, "code", section, id);
    await mkdir(itemDir, { recursive: true });
    // File cũ của ảnh trước đó mà upstream không có: giữ nguyên (không xoá), ghi vào UPSTREAM.md.
    for (const name of await readdir(itemDir)) if (!names.includes(name)) stats.left.push(`${key}/${name}`);
    const texts = {};
    for (const name of names) {
      const bytes = await readFile(join(repoDir, sourceDir, name));
      const target = join(itemDir, name);
      const current = await readFile(target).catch(() => null);
      if (current === null) { await writeFile(target, bytes, { mode: MODE }); stats.added++; }
      else if (!current.equals(bytes)) { await writeFile(target, bytes); stats.rewritten++; }
      else continue;
      stats.copied++;
    }
    // Đọc lại mọi file script/css của thư mục (kể cả byte trùng) để kiểm import và thống kê header.
    const onDisk = (await readdir(itemDir)).sort();
    for (const name of onDisk) {
      if (name.endsWith(".css") || SCRIPT_EXT.test(name)) texts[name] = await readFile(join(itemDir, name), "utf8");
    }
    fileCount += onDisk.length;
    const indexTsx = texts["index.tsx"];
    if (citesNotice(indexTsx)) header.indexTsx++; else header.noNoticeIndexTsx.push(id);
    if (citesNotice(texts["index.css"] ?? "")) header.indexCss++;
    for (const [name, text] of Object.entries(texts)) {
      if (name === "index.tsx" || name === "index.css") continue;
      header.other++;
      if (citesNotice(text)) header.otherCiting++;
      if (name === "demo.css") demo.css++;
      if (name === "icons.tsx") demo.icons.push(id);
    }
    if (/^import "\.\/index\.css";/m.test(indexTsx)) cssImportInIndex.push(id);
    if (names.includes("demo.tsx")) {
      demo.items++;
      const source = texts["demo.tsx"];
      if (/^export default\b/m.test(source)) demo.defaultExport++;
      else if (/^export function [A-Z][A-Za-z]*Demo\b/m.test(source)) demo.namedOnly.push(id);
      else throw new Error(`${key}/demo.tsx: không có export default lẫn export <Tên>Demo — đọc rồi sửa catalog-vite.ts/UPSTREAM.md`);
    }
    // Dependencies: gói npm chỉ được là `react` (peer đã có trong herdview); import tương đối chỉ vào chính item
    // hoặc sang item free khác — lệch là dừng, không đoán, không thêm gì vào herdview/package.json.
    for (const [name, text] of Object.entries(texts)) {
      if (!SCRIPT_EXT.test(name)) continue;
      for (const specifier of importsOf(text)) {
        if (!specifier.startsWith(".")) {
          if (specifier !== "react") throw new Error(`${key}/${name}: import gói ngoài "react" (${JSON.stringify(specifier)}) — quyết định rồi sửa fetch-confluence.mjs`);
        } else if (specifier.startsWith("../")) {
          const sibling = /^\.\.\/([a-z0-9-]+)(?:\/.*)?$/.exec(specifier)?.[1];
          if (!sibling || !freeIds.has(sibling)) throw new Error(`${key}/${name}: import tương đối ra ngoài tập item free (${specifier})`);
          (name === "index.tsx" ? indexImportsSibling : demoImportsSibling).push(`${id} → ${sibling}`);
        }
      }
    }
    // Mục catalog: cập nhật tại chỗ, giữ key schema và `status` của ảnh cũ.
    const entry = image[index];
    if (entry.name !== item.name) throw new Error(`${key}: name đổi ("${entry.name}" → "${item.name}") — quyết định rồi sửa fetch-confluence.mjs`);
    if (item.description) entry.description = item.description;
    const files = onDisk.map((name) => `/catalog/code/${section}/${id}/${name}`);
    entry.codePath = `/catalog/code/${section}/${id}/index.tsx`;
    entry.stylePath = `/catalog/code/${section}/${id}/index.css`;
    entry.sourceFiles = files;
  }
  const catalogText = JSON.stringify(image, null, 2) + "\n";
  if ((await readFile(catalogPath, "utf8")) !== catalogText) await writeFile(catalogPath, catalogText);
  for (const file of SIBLINGS) {
    const bytes = await readFile(join(repoDir, file));
    const target = join(outDir, file.slice("public/catalog/".length));
    const current = await readFile(target).catch(() => null);
    if (current === null) await writeFile(target, bytes, { mode: MODE });
    else if (!current.equals(bytes)) await writeFile(target, bytes);
  }

  let proDirsNonEmpty = 0;
  for (const item of pro) {
    // Chỉ stat (không đọc nội dung) để đếm thư mục item Pro trong clone có file khác rỗng.
    let nonEmpty = false;
    try {
      for (const name of await readdir(join(repoDir, CODE_ROOT, item.section, item.id))) {
        if ((await stat(join(repoDir, CODE_ROOT, item.section, item.id, name))).size > 0) nonEmpty = true;
      }
    } catch {
      nonEmpty = false; // không có thư mục: README nói một số item Pro chỉ có preview, không source
    }
    if (nonEmpty) proDirsNonEmpty++;
  }
  const proWithoutDescription = pro.filter((item) => !item.description).length;
  const rootLicense = (await git("ls-files")).split("\n").filter((p) => !p.includes("/") && /^(?:LICEN[CS]E|COPYING)/i.test(p));
  const pkgLicense = JSON.parse(await readFile(join(repoDir, "package.json"), "utf8")).license;
  const overrides = JSON.parse(await readFile(join(repoDir, ".status-overrides.json"), "utf8"));
  const freeStatus = countBy(free, (item) => `${item.status ?? "waiting"}`);
  const freeOverride = countBy(free, (item) => overrides[keyOf(item)] ?? "(none)");

  const countLines = (items) => SECTIONS.filter((s) => items.some((item) => item.section === s))
    .map((s) => `- \`${s}\`: ${items.filter((item) => item.section === s).length}`).join("\n");
  const proLines = SECTIONS.filter((s) => pro.some((item) => item.section === s))
    .map((s) => `## ${s[0].toUpperCase()}${s.slice(1)} (${pro.filter((item) => item.section === s).length})\n\n${pro.filter((item) => item.section === s)
      .map((item) => `- ${item.name} — \`${item.id}\` — ${item.description ?? "(no description in the manifest)"} — ${PRO_HOMEPAGE}/${item.section}/${item.id}`).join("\n")}\n`)
    .join("\n");
  const imageFiles = await walkFiles(join(outDir, "code"));
  const proFiles = imageFiles.filter((f) => !free.some((item) => f.startsWith(join(outDir, "code", item.section, item.id) + "/")));
  let proZero = 0;
  const proZeroSections = {};
  for (const file of proFiles) {
    if ((await stat(file)).size !== 0) continue;
    proZero++;
    const section = relative(join(outDir, "code"), file).split("/")[0];
    proZeroSections[section] = (proZeroSections[section] ?? 0) + 1;
  }
  const proZeroBy = SECTIONS.filter((s) => proZeroSections[s]).map((s) => `${proZeroSections[s]} ${s}`).join(", ");
  const demoFiles = header.other;
  demo.iconsLine = demo.icons.length ? ", " + backticks(demo.icons) + " with `icons.tsx`" : "";
  const siblingLine = (indexImportsSibling.length ? "`index.tsx` imports a sibling Free item: " + backticks(indexImportsSibling) + "." : "`index.tsx` of every Free item imports no other item.")
    + (demoImportsSibling.length ? " Demos import a sibling Free item: " + backticks(demoImportsSibling) + "." : "");

  await writeFile(join(outDir, "UPSTREAM.md"), `# Confluence UI catalog (vendored image)

- Catalog: the 268-item Confluence UI catalog (\`components\` 162, \`screens\` 51, \`blocks\` 16, \`illustrations\` 31,
  \`motion\` 8; 75 \`free\`, 193 \`pro\`) — the same catalog is published by cavaldos/confluenceUI and cavaldos/TavrixUI.
- **Free source (${free.length} items, ${fileCount} files):** repo ${REPO_URL}, commit \`${PIN_SHA}\`
  (main, ${commitTime}, "${commitSubject}"). Public manifest \`${MANIFEST}\`, code at \`${CODE_ROOT}/<section>/<id>/\`.
  Copied byte-for-byte from a shallow clone at that commit by \`vendor/tools/fetch-confluence.mjs\` (User-Agent
  \`${UA}\`); \`diff -rq\` against the clone is empty. It replaces the image of the same ${free.length} items taken from
  cavaldos/confluenceUI \`${OLD_SHA}\` (2026-11-29):${measured ? ` measured 2026-12-04 before the overwrite — 110 files identical, 40 files changed
  (small edits), 109 files added (\`demo.tsx\`, \`demo.css\`, \`icons.tsx\`), 0 files removed, 0 files left from \`${OLD_SHA.slice(0, 8)}\`.` : " not measured at this SHA."}
- **Pro source (${pro.length} items, ${proFiles.length} files):** unchanged — still the image of cavaldos/confluenceUI
  \`${OLD_SHA}\`: reconstructed from Affect UI's public demo bundles, **no license**; ${proZero} are 0-byte placeholders
  (${proZeroBy}) that are empty on the upstream repo too. TavrixUI does not
  distribute Pro source ("Pro entries link to their upstream pages; their source is not distributed here") — see NOT-OBTAINED.md.
- **License of the Free items: MIT, copyright the upstream author** (Florian Höller / adfects, ${UPSTREAM_MIT}).
  The TavrixUI repository itself has **no LICENSE/COPYING file at its root** (\`git ls-files\` at the pinned commit) and
  \`package.json\` has ${pkgLicense ? `\`license: "${pkgLicense}"\`` : "no \`license\` field"}; the MIT text that covers the Free
  code is \`${NOTICE}\`, copied here as \`AFFECTUI-LICENSE.txt\` ("MIT License" / "Copyright (c) 2026 Florian Höller
  (adfects)" / "Permission is hereby granted, free of charge, …"). It applies because:
  1. the shadcn registry route (\`${ROUTE}\`, \`licensePath\`) packs that notice into every Free item;
  2. ${header.indexTsx}/${free.length} \`index.tsx\` and ${header.indexCss}/${free.length} \`index.css\` open with a header that cites
     it ("Adapted|Copied from Affect UI (<file>), MIT. See /catalog/AFFECTUI-LICENSE.txt."); \`index.tsx\` without the
     header: ${backticks(header.noNoticeIndexTsx) || "none"};
  3. README: the "license MIT" badge and the License section ("Free items are adapted from an MIT-licensed registry;
     keep the MIT notice included with the source files"); the catalog docs: "Only Free items are available through the
     registry. They include the Affect UI MIT license";${measured ? `
  4. the upstream ${UPSTREAM_MIT} at \`519c50e5\` carries a \`LICENSE\` whose text is identical to the notice (MIT, same
     copyright line); its \`components/\`, \`blocks/\`, \`illustrations/\`, \`motion/\` are the files the headers name.` : ""}
  ${demoFiles} demo/icon files (${header.otherCiting} with a header citing the notice) sit outside the two files the registry
  ships and are covered by the README/registry statement only. \`INTER-LICENSE.txt\` + \`inter.woff2\`: the catalog's default
  UI font (\`--aui-font\` falls back to Inter), copied unchanged. Keep the notices with anything copied out.
- **2026-12-01:** the Pro sources were removed from this repository's history (\`herdview\` branch, rewritten from
  \`fc68eea2\` with \`git filter-branch\`, dropping \`code/<section>/<id>/\` of the 193 Pro items).
- **2026-12-03:** the operator reversed the removal: every Pro source is back in the branch and the manifest covers all
  tracked files. The app imports Free items only, and a deploy build ships no catalog chunk, so the Pro code lives in
  the repository, not in the product.
- **2026-12-04:** the operator chose "overwrite what is there": the Free items now come from TavrixUI \`${PIN_SHA.slice(0, 8)}\`
  (newer than confluenceUI \`${OLD_SHA.slice(0, 8)}\`, same catalog), and the duplicate \`vendor/tavrix\` library was removed.
  \`catalog.json\` keeps its schema (a list; \`id, name, section, codePath, access, status, stylePath, description, sourceFiles\`):
  the ${free.length} Free entries got \`description\` (from the TavrixUI manifest, when present), \`codePath\`, \`stylePath\` and
  \`sourceFiles\` (as on disk); the ${pro.length} Pro entries are byte-identical to before. \`status\` is upstream's
  workflow bookkeeping, carried over from the \`${OLD_SHA.slice(0, 8)}\` entries (all \`ready\`) and not used by Herdview: at the pinned commit
  the TavrixUI manifest says ${Object.entries(freeStatus).map(([k, v]) => `${v} \`${k}\``).join(", ")} while its
  \`.status-overrides.json\` (what its own UI shows) says ${Object.entries(freeOverride).map(([k, v]) => `${v} \`${k}\``).join(", ")}.

\`SOURCE-MANIFEST.sha256\` hashes every file below except itself (${imageFiles.length + 6} lines: ${imageFiles.length} under \`code/\` plus the catalog, the two licences, the font and these two notices; sorted by byte order).
Nothing in this directory is edited except the notices and the manifest: changes belong to the app that imports it.

| Source in the clone | Image path | What |
| --- | --- | --- |
| \`${CODE_ROOT}/{components,blocks,illustrations,motion}/<id>/\` | \`code/\` | the ${free.length} Free items, every file (${fileCount}); the 193 Pro folders are untouched |
| \`${MANIFEST}\` | \`catalog.json\` (Free entries only) | \`id\`, \`name\`, \`section\`, \`access\`, \`status\`, \`description\`, \`codePath\`, \`stylePath\`, \`sourceFiles\` (paths are \`/catalog/code/...\`, served by the catalog site; read them as \`code/...\` here) |
| \`${NOTICE}\` | \`AFFECTUI-LICENSE.txt\` | MIT notice of the Free items; keep it with anything copied out |
| \`public/catalog/INTER-LICENSE.txt\`, \`inter.woff2\` | same | the catalog's default UI font |

## What an item is

Every item is one folder: \`index.tsx\` (default export or named exports), \`index.css\`, and — for ${demo.items} of the ${free.length}
Free items — the upstream demo \`demo.tsx\` (${demo.defaultExport} with an \`export default\`, ${demo.namedOnly.length} with only a named
\`<Name>Demo\` export: ${backticks(demo.namedOnly)}), ${demo.css} with \`demo.css\`${demo.iconsLine}. The only import is \`react\`. There is no
animation library, no Radix, no icon package: an icon prop takes any \`ReactNode\` (Ovis's \`lucide-react\` works) or a Hugeicons icon
object, drawn inline.

- Markup uses semantic classes \`ui-<4 letters>…\` (\`ui-bdgc__dot\`) with \`data-*\` variants (\`data-tone\`, \`data-size\`, \`data-status\`); 38 Pro items also use Tailwind utility classes inline.
- CSS is Tailwind CSS v4: every declaration is wrapped \`@apply [prop:value];\`, keyframes sit in \`@theme static {}\`. Import the item's CSS after \`@import "tailwindcss";\`.
- ${cssImportInIndex.length} Free items import their own stylesheet from \`index.tsx\` (\`import "./index.css";\`: ${backticks(cssImportInIndex)}) — the
  registry-file packaging; importing the CSS a second time is harmless (same module).
- ${siblingLine}
- Colors are \`var(--aui-<token>, <fallback>)\`. The \`--aui-*\` tokens (\`--aui-surface\`, \`--aui-subtle\`, \`--aui-border\`, \`--aui-ink\`, \`--aui-muted\`, \`--aui-primary\`, \`--aui-info|success|warning|danger[-soft]\`, \`--aui-radius[-sm|-lg]\`, \`--aui-font\`, \`--aui-font-mono\`, \`--aui-focus\`, shadows) are **optional global overrides**: nothing defines them, each file carries its own fallback. Set them once on \`:root\` to re-theme the whole catalog (the integration point for Herdgate's palette).
- Dark mode is per file: \`:where(.dark, [data-theme="dark"]) .ui-…\` re-declares the local variables.

## Known integration notes

- \`code/components/diff-timeline/index.tsx\` (Pro) imports \`@/components/landing-page\` and \`@/lib/plans\`, two modules of the catalog site that are not in the image; patch that one file in the app that uses it.
- The catalog site's own sheets (\`src/app/globals.css\`, \`catalog-styles.css\`, \`design-system/dsx.css\`) are not copied: no component rule depends on them.
- Herdview's live preview (\`scripts/catalog-vite.ts\`) loads \`demo.tsx\` when an item has one, else a reviewed export of \`index.tsx\`; Herdview-owned fixtures live in \`src/components/catalog/PreviewFixtures.tsx\`.
- Items most relevant to a Herdr client (terminal grid, workspace tree, agent status, approvals): free \`badge\`, \`button\`, \`icon-button\`, \`dialog\`, \`dropdown-menu\`, \`context-menu\`, \`tooltip\`, \`kbd\`, \`switch\`, \`skeleton\`, \`empty-state\`; \`command-menu\` is Pro, as are \`agent-fleet\`, \`agent-tree\`, \`agent-lanes\`, \`agent-inbox\`, \`agent-monitor\`, \`agent-recap\`, \`approval-gates\`, \`approval-card\`, \`decision-card\`, \`away-summary\`, \`context-window\`, \`chat-composer\`, \`thinking-state\`, \`toaster\`, \`usage-meter\`. No item renders a terminal.

## Re-pin

Change \`PIN_SHA\` in \`herdview/vendor/tools/fetch-confluence.mjs\`, re-measure the hand-measured facts it embeds
(\`MEASURED_SHA\`), run \`node herdview/vendor/tools/fetch-confluence.mjs\`, and commit. The tool refreshes the ${free.length}
Free folders and their catalog entries only; the ${pro.length} Pro folders and entries are kept as they are in the repository
(there is no script that rebuilds them from the demo bundles), and the manifest is regenerated over every file in this
directory. Files that a newer upstream no longer ships are not deleted: the tool lists them here —${stats.left.length ? ` ${backticks(stats.left)}.` : " none today."}
`, "utf8");

  await writeFile(join(outDir, "NOT-OBTAINED.md"), `# NOT-OBTAINED — Confluence UI Pro (${pro.length} items, not obtained)

${pro.length}/${manifest.length} items are \`access: "pro"\` in the public manifest \`${MANIFEST}\` of ${REPO_URL} @ \`${PIN_SHA}\`
(the same catalog as cavaldos/confluenceUI \`${OLD_SHA}\`). README: "Pro entries link to their upstream pages; their source is not
distributed here"; the TavrixUI catalog links each Pro item to ${PRO_HOMEPAGE}/<section>/<id> (\`src/app/catalog-detail.tsx\`).
Rule: no account, no payment, no paywall bypass, no authenticated API — only the NAMES from the public manifest are listed here.${proWithoutDescription ? ` ${proWithoutDescription} items have no description in the manifest.` : ""}

What the ${pro.length} Pro folders under \`code/\` in this image are: the unchanged copies from cavaldos/confluenceUI \`${OLD_SHA}\`,
described there as "ported or reconstructed from public demo bundles", "not the upstream Pro source" — **no license**, not in
the registry, kept in the repository by the operator's 2026-12-03 decision and never imported by the app. ${proZero} of them are
0-byte placeholders. The fetch tool does not read or write them. For transparency: at the pinned commit, ${proDirsNonEmpty}/${pro.length} Pro item
folders in the TavrixUI clone contain non-empty files (README "Local demos" ${readmeLocalDemos ? `says ${readmeLocalDemos} entries` : "gives no number"})
— not taken either.

${proLines}`, "utf8");

  const files = (await walkFiles(outDir)).filter((f) => f !== join(outDir, "SOURCE-MANIFEST.sha256")).sort();
  const lines = [];
  for (const f of files) lines.push(`${createHash("sha256").update(await readFile(f)).digest("hex")}  ./${relative(outDir, f)}`);
  await writeFile(join(outDir, "SOURCE-MANIFEST.sha256"), lines.join("\n") + "\n", "utf8");

  // Thư viện trùng `tavrix` (ảnh của chính 75 item này) đã gỡ: mục của nó không được nằm lại trong vendor/catalogs.json.
  const catalogsPath = join(vendorRoot, "catalogs.json");
  const root = JSON.parse(await readFile(catalogsPath, "utf8"));
  if (root.catalogs.some((c) => c.id === "tavrix")) {
    root.catalogs = root.catalogs.filter((c) => c.id !== "tavrix");
    root.fetchedAt = new Date().toISOString();
    await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  }

  console.log(`done: ${free.length} free items from ${REPO_URL}@${PIN_SHA.slice(0, 8)} (${stats.copied} files written: ${stats.added} added, ${stats.rewritten} rewritten; ${stats.left.length} left from the old image), ${pro.length} pro items untouched, ${lines.length} manifest lines`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
