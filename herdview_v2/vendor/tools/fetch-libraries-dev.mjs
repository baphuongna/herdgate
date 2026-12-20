#!/usr/bin/env node
/*
 * fetch-libraries-dev.mjs — ghi nhận bằng chứng cho nguồn libraries.dev (không có gì để vendor).
 *
 * libraries.dev là THƯ MỤC LIÊN KẾT/showcase các micro-library "next-gen UI" (12 library,
 * phân phối qua npm, ví dụ `npm install border-beam`) — KHÔNG phải repo component và KHÔNG
 * có JSON danh mục công khai (index.json → 404). Theo brief: không có gì để vendor; script
 * này fetch trang chủ + sitemap, trích danh mục công khai dạng text vào UPSTREAM.md.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-libraries-dev.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const SLEEP_MS = 300;
const HOMEPAGE = "https://libraries.dev";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "libraries-dev");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url) {
  const res = await fetch(url, { headers: { "user-agent": UA } });
  return { status: res.status, text: await res.text() };
}

async function run() {
  const startedAt = new Date();
  await mkdir(outDir, { recursive: true });
  await rm(join(outDir, "code"), { recursive: true, force: true });

  const home = await fetchText(`${HOMEPAGE}/`);
  await sleep(SLEEP_MS);
  const sitemap = await fetchText(`${HOMEPAGE}/sitemap.xml`);
  await sleep(SLEEP_MS);
  const indexJson = await fetchText(`${HOMEPAGE}/index.json`).catch(() => ({ status: 0, text: "" }));
  await sleep(SLEEP_MS);

  // Trích danh mục công khai: các trang library trong sitemap.
  const locs = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const libPages = locs.filter((u) => {
    const p = new URL(u).pathname;
    return p !== "/" && !["/privacy", "/terms", "/pro", "/studio", "/download", "/how-to-use", "/introduction", "/accessibility"].includes(p);
  });
  const libNames = [...home.text.matchAll(/class="lib-name">([^<]+)</g)].map((m) => m[1]);

  await writeFile(join(outDir, "catalog.json"), "[]\n", "utf8");

  const pageList = libPages.map((u) => `- ${u}`).join("\n");
  const nameList = libNames.map((n) => `- ${n}`).join("\n");

  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# libraries.dev — thư mục liên kết, không có gì để vendor

- Nguồn: ${HOMEPAGE} (title: "Libraries.dev: Libraries and models for next-gen UI").
  Repo site: https://github.com/Jakubantalik/Libraries.dev (MIT) — site tĩnh do Jakub Antalik.
- Thời điểm kiểm: ${startedAt.toISOString()} (script \`node herdview/vendor/tools/fetch-libraries-dev.mjs\`,
  User-Agent \`${UA}\`).

## Vì sao không vendor

Đây là **thư mục/showcase**, không phải thư viện component:

- Trang chủ HTTP ${home.status} (${home.text.length} bytes): giới thiệu các "library" là
  micro-package phân phối qua **npm** — ví dụ trang /beam ghi \`npm install border-beam\`
  (React/SwiftUI/React Native), không có source code component nào đăng trực tiếp trên site.
- \`${HOMEPAGE}/index.json\` → HTTP ${indexJson.status} (không có JSON danh mục công khai).
- \`${HOMEPAGE}/sitemap.xml\` → HTTP ${sitemap.status}, ${locs.length} URL — đều là trang
  giới thiệu/docs của từng library, không phải trang component.

Theo brief (#7): "Là thư mục liên kết, không phải component → không có gì để vendor".
Việc cài package (\`npm install border-beam\`…) là bước tích hợp app, không thuộc vendoring
(brief cũng cấm \`npm install\`). Nếu sau này muốn vendor source các package này, lấy tarball
từ registry npm công khai (\`https://registry.npmjs.org/<package>\`) — ngoài phạm vi hiện tại.

## Danh mục công khai (text, trích từ trang chủ + sitemap)

${locs.length} URL trong sitemap; các trang library:

${pageList}

Tên hiển thị trên trang chủ (${libNames.length} library):

${nameList}

Site còn có "Skill" (dạy agent về các library), "Studio" và gói trả phí "Pro" (\`/pro\`) —
sản phẩm dịch vụ, không phải component code.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — libraries.dev

Không có item "bỏ vì pro/auth": nguồn là thư mục liên kết các npm package, không có component
code công khai trên site để vendor (xem UPSTREAM.md). Gói "Studio Pro" (${HOMEPAGE}/pro) là
dịch vụ trả phí, không phải component.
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "libraries-dev");
  root.catalogs.push({
    id: "libraries-dev",
    name: "Libraries.dev (thư mục liên kết — không có gì để vendor)",
    homepage: HOMEPAGE,
    license: "n/a (không vendor nội dung; site MIT)",
    dir: "vendor/libraries-dev",
    items: 0,
    obtained: 0,
    skipped: 0,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(`done: 0 items (directory of links, ${libPages.length} library pages), ${bytes} bytes`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
