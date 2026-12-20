#!/usr/bin/env node
/*
 * fetch-aceternity.mjs — tái lập herdview/vendor/aceternity/ từ phần FREE công khai của Aceternity UI.
 *
 * Nguồn: https://ui.aceternity.com/ — KHÔNG có repo GitHub công khai cho components.
 * Cách lấy (tất cả công khai, không auth):
 *   1. sitemap.xml → danh sách trang /components/<slug> (cả interactions/blocks/templates — Pro).
 *   2. Mỗi trang docs SSR chứa chuỗi `npx shadcn@latest add @aceternity/<name> …` (trong
 *      __rawString__ của payload) — đây là TÊN REGISTRY thật (slug trang ≠ tên registry,
 *      ví dụ trang /components/3d-card-effect → item registry `3d-card`).
 *   3. Fetch https://ui.aceternity.com/registry/<name>.json (kiểu shadcn, files[].content).
 *      Lưu ý: registry trả HTTP 401 cho MỌI tên không nằm trong registry free (item Pro
 *      hoặc tên không tồn tại) — không phân biệt được, ghi vào NOT-OBTAINED với lý do đó.
 *   4. Trang docs còn cho: description (meta), dependencies (`npm i …`), code usage (demo)
 *      trích từ __rawString__ chứa import "@/components/ui/…".
 * License: KHÔNG mở — "…All intellectual property rights are reserved. You may access this
 * from ui.aceternity.com for your own personal use…" (https://ui.aceternity.com/terms).
 * Dùng cá nhân, không phân phối lại.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-aceternity.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const SLEEP_MS = 300;
const HOMEPAGE = "https://ui.aceternity.com";
const LICENSE_LABEL = "Proprietary (personal use per https://ui.aceternity.com/terms)";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "aceternity");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithRetry(url, { label = url } = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA } });
      return { status: res.status, ok: res.ok, text: await res.text() };
    } catch (error) {
      if (attempt === 3) throw new Error(`${label}: ${error.message}`);
      await sleep(attempt * 1500);
    }
  }
}

/** Đọc chuỗi JS escape (__rawString__…) từ payload SSR của trang docs. */
function extractJsStrings(html, key) {
  const out = [];
  const needle = key + ':"';
  let at = html.indexOf(needle);
  while (at !== -1) {
    let i = at + needle.length;
    const buf = [];
    while (i < html.length) {
      const ch = html[i];
      if (ch === "\\") {
        const nxt = html[i + 1];
        i += 2;
        if (nxt === "n") buf.push("\n");
        else if (nxt === "t") buf.push("\t");
        else if (nxt === "r") buf.push("\r");
        else if (nxt === '"') buf.push('"');
        else if (nxt === "\\") buf.push("\\");
        else if (nxt === "'") buf.push("'");
        else if (nxt === "x") { buf.push(String.fromCharCode(parseInt(html.slice(i, i + 2), 16))); i += 2; }
        else if (nxt === "u") { buf.push(String.fromCharCode(parseInt(html.slice(i, i + 4), 16))); i += 4; }
        else buf.push(nxt);
      } else if (ch === '"') break;
      else { buf.push(ch); i += 1; }
    }
    out.push(buf.join(""));
    at = html.indexOf(needle, i + 1);
  }
  return out;
}

const stripTags = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ");

async function run() {
  const startedAt = new Date();
  await mkdir(join(outDir, "code"), { recursive: true });
  await rm(join(outDir, "code"), { recursive: true, force: true });

  // 1. Sitemap công khai → danh sách trang.
  const sitemap = await fetchWithRetry(`${HOMEPAGE}/sitemap.xml`);
  const paths = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => new URL(m[1]).pathname)
    .sort();
  const componentPages = paths.filter((p) => /^\/components\/[^/]+$/.test(p));
  const interactionPages = paths.filter((p) => /^\/interactions\/[^/]+$/.test(p));
  const blockPages = paths.filter((p) => /^\/blocks\/[^/]+\/[^/]+$/.test(p));
  const templatePages = paths.filter((p) => /^\/templates\/[^/]+$/.test(p));
  console.log(
    `sitemap: ${componentPages.length} component pages, ${interactionPages.length} interactions, ${blockPages.length} blocks, ${templatePages.length} templates (pro)`,
  );
  await sleep(SLEEP_MS);

  const catalog = [];
  const notObtained = [];
  for (const p of interactionPages) {
    notObtained.push({ name: p.split("/").pop(), url: `${HOMEPAGE}${p}`, reason: "Pro: trang interactions — trang ghi rõ cần Aceternity Pro registry + ACETERNITY_PRO_TOKEN" });
  }
  for (const p of blockPages) {
    notObtained.push({ name: p.slice("/blocks/".length), url: `${HOMEPAGE}${p}`, reason: "Pro: trang blocks không có code công khai" });
  }
  for (const p of templatePages) {
    notObtained.push({ name: p.split("/").pop(), url: `${HOMEPAGE}${p}`, reason: "Pro: template trả phí" });
  }

  let fileCount = 0;
  let demoCount = 0;
  const docsPages = [];
  const failedPages = [];
  const registryCache = new Map(); // name -> fetch result (tránh refetch, vẫn ghi file cho mọi trang)

  for (const pagePath of componentPages) {
    const slug = pagePath.split("/").pop();
    const pageUrl = `${HOMEPAGE}${pagePath}`;
    const pageRes = await fetchWithRetry(pageUrl);
    await sleep(SLEEP_MS);
    if (!pageRes.ok) {
      failedPages.push(`${slug}: docs page HTTP ${pageRes.status}`);
      continue;
    }
    const html = pageRes.text;
    const raws = extractJsStrings(html, "__rawString__");

    // Tên registry thật từ gợi ý cài đặt.
    const registryNames = [];
    for (const raw of raws) {
      const m = raw.match(/^npx shadcn@latest add ([^\n]+)/);
      if (!m) continue;
      for (const token of m[1].trim().split(/\s+/)) {
        const name = token.startsWith("@aceternity/") ? token.slice("@aceternity/".length) : token;
        if (name && !registryNames.includes(name)) registryNames.push(name);
      }
    }
    if (registryNames.length === 0) {
      docsPages.push(slug);
      continue;
    }

    // Metadata từ trang.
    let description = null;
    const metaDesc = html.match(/<meta name="description" content="([^"]*)"/);
    if (metaDesc) description = metaDesc[1];
    let dependencies = [];
    const npmLine = raws.find((s) => /^npm i /.test(s));
    if (npmLine) dependencies = npmLine.replace(/^npm i /, "").trim().split(/\s+/);
    const demo = raws.find((s) => s.includes("@/components/ui/")) ?? null;

    // Fetch từng item registry.
    const itemDir = join(outDir, "code/components", slug);
    const sourceFiles = [];
    const codePaths = [];
    let firstTitle = null;
    let any401 = false;
    for (const name of registryNames) {
      const itemUrl = `${HOMEPAGE}/registry/${name}.json`;
      let itemRes = registryCache.get(name);
      if (!itemRes) {
        itemRes = await fetchWithRetry(itemUrl);
        registryCache.set(name, itemRes);
        await sleep(SLEEP_MS);
      }
      if (itemRes.status === 401) {
        any401 = true;
        notObtained.push({ name, url: itemUrl, reason: `HTTP 401 — không nằm trong registry free (Pro hoặc không tồn tại; registry trả 401 cho mọi tên lạ)` });
        continue;
      }
      if (!itemRes.ok) {
        failedPages.push(`${slug} → ${name}: registry HTTP ${itemRes.status}`);
        continue;
      }
      let item;
      try {
        item = JSON.parse(itemRes.text);
      } catch {
        failedPages.push(`${slug} → ${name}: registry JSON không parse được`);
        continue;
      }
      if (!firstTitle) firstTitle = item.title ?? null;
      for (const f of item.files ?? []) {
        const fileName = f.path.split("/").pop();
        await mkdir(itemDir, { recursive: true });
        await writeFile(join(itemDir, fileName), f.content ?? "", "utf8");
        sourceFiles.push(f.path);
        codePaths.push(`code/components/${slug}/${fileName}`);
        fileCount++;
      }
    }
    if (sourceFiles.length === 0) continue; // trang không lấy được file nào
    if (demo) {
      await mkdir(itemDir, { recursive: true });
      await writeFile(join(itemDir, "demo.tsx"), demo, "utf8");
      codePaths.push(`code/components/${slug}/demo.tsx`);
      fileCount++;
      demoCount++;
    }
    catalog.push({
      id: slug,
      name: firstTitle ?? slug,
      section: "components",
      codePath: codePaths[0],
      access: "free",
      status: "done",
      ...(description ? { description } : {}),
      sourceFiles,
      sourceUrl: `${HOMEPAGE}/registry/${registryNames[0]}.json`,
      homepage: HOMEPAGE,
      license: LICENSE_LABEL,
      dependencies,
      registryDependencies: [],
      ...(any401 ? { note: "một phần item trong gợi ý cài đặt trả 401 — xem NOT-OBTAINED.md" } : {}),
    });
  }

  await writeFile(join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n", "utf8");

  // License: đoạn "License" trong Terms (công khai) — trích nguyên văn.
  const termsRes = await fetchWithRetry(`${HOMEPAGE}/terms`);
  await sleep(SLEEP_MS);
  let licenseText = `License section từ ${HOMEPAGE}/terms (không lấy được lúc fetch ${startedAt.toISOString()}).\n`;
  if (termsRes.ok) {
    const text = stripTags(termsRes.text);
    const start = text.indexOf("License Unless otherwise stated");
    const end = text.indexOf("User Comments");
    if (start !== -1 && end !== -1) {
      licenseText =
        `# Aceternity UI — Terms (đoạn License)\n\n` +
        `Nguồn: ${HOMEPAGE}/terms — trích nguyên văn ngày ${startedAt.toISOString()}.\n` +
        `Toàn văn terms: ${HOMEPAGE}/terms. License riêng cho item Pro (không vendor): ${HOMEPAGE}/licence.\n\n` +
        text.slice(start, end).trim() + "\n";
    }
  }
  await writeFile(join(outDir, "LICENSE.txt"), licenseText, "utf8");

  const depsCount = catalog.filter((i) => i.dependencies.length > 0).length;
  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# Aceternity UI — phần free (vendored)

- Nguồn: ${HOMEPAGE} — KHÔNG có repo GitHub công khai cho components.
- Thời điểm lấy: ${startedAt.toISOString()}
- Cách lấy: \`node herdview/vendor/tools/fetch-aceternity.mjs\` — đọc
  \`https://ui.aceternity.com/sitemap.xml\` (HTTP 200); với mỗi trang \`/components/<slug>\`
  fetch HTML SSR, trích TÊN REGISTRY thật từ gợi ý \`npx shadcn@latest add @aceternity/<name>\`
  (slug trang ≠ tên registry — ví dụ trang \`3d-card-effect\` → item \`3d-card\`; trang
  \`shooting-stars-and-stars-background\` → 2 item \`shooting-stars\` + \`stars-background\`),
  rồi fetch \`${HOMEPAGE}/registry/<name>.json\` (kiểu shadcn, \`files[].content\`, công khai,
  không auth) lấy code; description từ meta của trang, dependencies từ dòng \`npm i …\`,
  demo từ \`__rawString__\` chứa \`@/components/ui/\`. User-Agent \`${UA}\`, nghỉ ~${SLEEP_MS} ms.
- License: KHÔNG mở. Theo Terms: "Unless otherwise stated, Aceternity Solutions Private Limited
  and/or its licensors own the intellectual property rights for all material on
  ui.aceternity.com. All intellectual property rights are reserved. You may access this from
  ui.aceternity.com for your own personal use…" — xem LICENSE.txt (trích nguyên văn).
  Vendor chỉ phục vụ mục đích cá nhân của người dùng, KHÔNG phân phối lại.
  Item Pro có license riêng (${HOMEPAGE}/licence).

## Số liệu

- Sitemap: ${componentPages.length} trang components, ${interactionPages.length} interactions (Pro),
  ${blockPages.length} blocks (Pro), ${templatePages.length} templates (Pro).
- Lấy được: ${catalog.length} trang components với code (${fileCount} file, trong đó ${demoCount} demo;
  ${depsCount} item có dependencies; ${registryCache.size} tên registry duy nhất).
- ${docsPages.length} trang components là trang docs/cài đặt không có item registry (không có gì để vendor):
  ${docsPages.join(", ")}.
- Bỏ: ${notObtained.length} — chi tiết trong NOT-OBTAINED.md.
${failedPages.length ? `- Lỗi khác: ${failedPages.join("; ")}` : ""}

## Bố cục

\`code/components/<slug-trang>/<file-gốc>\` (nguyên văn từ registry; trang nhiều item lưu hết
các file) + \`demo.tsx\` (code usage trích nguyên văn từ trang docs).

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies phổ biến: \`motion\` (framer-motion), \`clsx\`, \`tailwind-merge\`; một số dùng
  \`three\` + \`@react-three/fiber\` + \`@react-three/drei\`, \`gsap\`, \`@tsparticles/*\`, \`react-icons\`,
  \`next-themes\`: xem \`dependencies\` từng item trong catalog.json.
- Imports dùng \`@/lib/utils\` (cn) và \`@/components/ui/<name>\` — cần alias khi nối vào herdview.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — Aceternity (Pro / trả phí / cần auth)

Không tạo tài khoản, không trả tiền, không lấy token. Chỉ TÊN + URL (từ sitemap công khai
và từ gợi ý cài đặt của trang). Tổng: ${notObtained.length}.

${notObtained.map((n) => `- ${n.name} — ${n.url} — ${n.reason}`).join("\n")}

Bằng chứng: registry endpoint \`${HOMEPAGE}/registry/<name>.json\` trả HTTP 401
\`{"error":"Unauthorized - Please provide a valid API token or sign in"}\` cho mọi tên
không nằm trong registry free (đã thử \`registry/preview-slider.json\`,
\`registry/hero-section-with-beams-and-grid.json\`, \`registry/burn-carousel.json\` → 401;
tên chắc chắn không tồn tại \`registry/zzz-nonexistent-xyz.json\` cũng 401 — 2026-11-30).
Trang interactions ghi rõ: cần thêm Aceternity Pro registry vào components.json và đặt
\`ACETERNITY_PRO_TOKEN\`.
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "aceternity");
  root.catalogs.push({
    id: "aceternity",
    name: "Aceternity UI (free)",
    homepage: HOMEPAGE,
    license: "Proprietary (personal use per Terms)",
    dir: "vendor/aceternity",
    items: catalog.length,
    obtained: catalog.length,
    skipped: notObtained.length,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(
    `done: ${catalog.length} component pages vendored, ${notObtained.length} skipped, ${docsPages.length} docs pages, ${fileCount} files, ${bytes} bytes`,
  );
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
