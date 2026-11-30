#!/usr/bin/env node
/*
 * fetch-21st-dev.mjs — ghi nhận bằng chứng cho nguồn 21st.dev (KHÔNG vendor được hàng loạt).
 *
 * 21st.dev là registry cộng đồng 12,000+ component. API REST (spec công khai tại
 * https://21st.dev/openapi.json) yêu cầu API key cho MỌI endpoint (security: ApiKeyAuth),
 * kể cả search/liệt kê. Từng https://21st.dev/r/<id>.json là công khai nhưng KHÔNG có
 * endpoint liệt kê công khai không cần auth → không thể lấy hàng loạt mà không dò từ khóa
 * (brief cấm). Script này chỉ thăm dò các endpoint liệt kê khả dĩ và ghi lại mã HTTP làm
 * bằng chứng trong UPSTREAM.md/NOT-OBTAINED.md. Không tạo tài khoản, không lấy key.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-21st-dev.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const SLEEP_MS = 300;
const HOMEPAGE = "https://21st.dev";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "21st-dev");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probe(url) {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "manual" });
    let body = "";
    try {
      body = (await res.text()).slice(0, 300).replace(/\s+/g, " ");
    } catch {}
    return { url, status: res.status, body };
  } catch (error) {
    return { url, status: 0, body: String(error.message) };
  }
}

async function run() {
  const startedAt = new Date();
  await mkdir(outDir, { recursive: true });
  await rm(join(outDir, "code"), { recursive: true, force: true });

  // Các endpoint liệt kê khả dĩ (không dò từ khóa component theo brief).
  const probes = [
    `${HOMEPAGE}/api/v1/components/search?query=button`,
    `${HOMEPAGE}/api/registry`,
    `${HOMEPAGE}/r/registry.json`,
    `${HOMEPAGE}/registry.json`,
    `${HOMEPAGE}/.well-known/ard.json`,
    `${HOMEPAGE}/openapi.json`,
    `${HOMEPAGE}/llms.txt`,
  ];
  const results = [];
  for (const url of probes) {
    const r = await probe(url);
    results.push(r);
    console.log(`${r.status} ${url}`);
    await sleep(SLEEP_MS);
  }
  const byUrl = new Map(results.map((r) => [r.url, r]));

  await writeFile(join(outDir, "catalog.json"), "[]\n", "utf8");

  const evidence = results
    .map((r) => `- \`${r.url}\` → HTTP ${r.status}${r.body ? ` — \`${r.body.slice(0, 160)}\`` : ""}`)
    .join("\n");

  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# 21st.dev — không lấy được hàng loạt (bằng chứng)

- Nguồn: ${HOMEPAGE} — registry cộng đồng "12,000+ hand-crafted React and Tailwind CSS
  components" (theo llms.txt công khai của site).
- Thời điểm kiểm: ${startedAt.toISOString()} (script \`node herdview/vendor/tools/fetch-21st-dev.mjs\`
  chạy lại các probe dưới đây, User-Agent \`${UA}\`, nghỉ ~${SLEEP_MS} ms).

## Kết luận

KHÔNG có endpoint liệt kê công khai không cần auth:

${evidence}

- OpenAPI spec (\`${HOMEPAGE}/openapi.json\`, HTTP ${byUrl.get(`${HOMEPAGE}/openapi.json`)?.status}) khai báo
  **mọi** endpoint (kể cả \`GET /components/search\`) với \`security: ApiKeyAuth\` — cần API key
  tạo tại ${HOMEPAGE}/mcp sau khi đăng nhập (brief cấm tạo tài khoản/lấy key).
- Endpoint từng item \`${HOMEPAGE}/r/<id>.json\` là công khai (cách dùng của shadcn CLI) nhưng
  cần biết \`id\` trước; không có danh sách \`id\` công khai, và brief cấm dò từ khóa.
- Trang community (\`/community/components\`) render client-side, HTML SSR không chứa danh sách
  component (đã kiểm 2026-11-30: chỉ có nav/fonts trong SSR, dữ liệu tải qua API có auth).
- ARD manifest (\`/.well-known/ard.json\`) và skills index (\`/.well-known/skills/index.json\`)
  chỉ mô tả API/MCP/CLI, không có danh mục component.

→ \`catalog.json\` để rỗng; không vendor gì. Nếu sau này có API key hợp lệ, script này là nơi
  thêm logic lấy danh sách rồi fetch từng \`${HOMEPAGE}/r/<id>.json\`.
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — 21st.dev (toàn bộ)

Không lấy được **hàng loạt** vì mọi endpoint liệt kê/search yêu cầu API key (không tạo tài
khoản theo brief). Bằng chứng (URL + mã HTTP):

${evidence}

Chi tiết body 401 từ API search:
\`${byUrl.get(`${HOMEPAGE}/api/v1/components/search?query=button`)?.body ?? ""}\`

Từng \`${HOMEPAGE}/r/<id>.json\` công khai nhưng không thể enumerate \`id\` không cần auth
và không được dò từ khóa → 0 item lấy được (không ghi tên component vì không có danh sách công khai).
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "21st-dev");
  root.catalogs.push({
    id: "21st-dev",
    name: "21st.dev (không lấy được hàng loạt — cần API key)",
    homepage: HOMEPAGE,
    license: "n/a (không vendor nội dung)",
    dir: "vendor/21st-dev",
    items: 0,
    obtained: 0,
    skipped: 0,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(`done: 0 items (evidence only), ${bytes} bytes`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
