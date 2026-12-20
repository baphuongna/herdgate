#!/usr/bin/env node
/*
 * fetch-cult-ui.mjs — tái lập herdview/vendor/cult-ui/ từ repo công khai Cult UI.
 *
 * Nguồn: https://www.cult-ui.com/ → repo GitHub thật (từ footer site):
 * https://github.com/nolly-studio/cult-ui (MIT — LICENSE.md ghi "Copyright (c) 2023
 * Jordan-Gilliam"; repo trước đây tên khác, site trỏ nolly-studio).
 * Registry kiểu shadcn: index ở apps/www/public/r/registry.json (307 item),
 * từng item https://www.cult-ui.com/r/<name>.json (đã verify HTTP 200);
 * /registry.json gốc 404. Code: apps/www/registry/default/{ui,example}/<name>.tsx.
 *
 * Node 22, không dependency ngoài. Chạy: node fetch-cult-ui.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile, rm, copyFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const UA = "herdview-vendor-check (+https://github.com/bom0792/herdgate)";
const REPO_URL = "https://github.com/nolly-studio/cult-ui";
const PIN_SHA = "d71b1428b811c2779d46ea41b7ef8c9f9c9991c2"; // main, 2026-10-28
const HOMEPAGE = "https://www.cult-ui.com";
const LICENSE = "MIT";

const here = dirname(fileURLToPath(import.meta.url));
const vendorRoot = resolve(here, "..");
const outDir = join(vendorRoot, "cult-ui");
const repoDir = join(process.env.HOME ?? ".", ".cache", "herdview-vendor", "cult-ui", "repo");

const SECTION_BY_TYPE = {
  "registry:ui": "components",
  "registry:component": "examples",
  "registry:example": "examples",
  "registry:lib": "lib",
  "registry:hook": "hooks",
  "registry:block": "blocks",
};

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

  const registry = JSON.parse(
    await readFile(join(repoDir, "apps/www/public/r/registry.json"), "utf8"),
  );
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
      await copyFile(join(repoDir, "apps/www", f.path), join(itemDir, fileName));
      sourceFiles.push(`apps/www/${f.path}`);
      codePath = `code/${section}/${name}/${fileName}`;
      fileCount++;
    }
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
  const aliasCount = catalog.filter((i) => i.status === "no-source").length;

  await writeFile(
    join(outDir, "UPSTREAM.md"),
    `# Cult UI (vendored)

- Nguồn: ${HOMEPAGE} → repo GitHub thật (link từ footer site): ${REPO_URL} — MIT.
  (Repo KHÔNG tồn tại dưới tên \`nollystudio/cult-ui\` — đúng là \`nolly-studio/cult-ui\`.)
- Ghim commit: \`${PIN_SHA}\` (main, 2026-10-28, "Merge pull request #41…"). Thời điểm lấy: ${startedAt.toISOString()}.
- Cách lấy: \`node herdview/vendor/tools/fetch-cult-ui.mjs\` — \`git clone --depth 1\`
  (User-Agent \`${UA}\`), ghim SHA, copy byte-for-byte \`apps/www/registry/default/{ui,example}/<file>\`
  theo index \`apps/www/public/r/registry.json\` (${items.length} item). Endpoint sống đã verify:
  \`${HOMEPAGE}/r/text-animate.json\` → HTTP 200 (kiểu shadcn); \`${HOMEPAGE}/registry.json\` gốc 404.
- License: MIT (LICENSE.md, "Copyright (c) 2023 Jordan-Gilliam" — xem LICENSE.txt). Không có item pro.

## Số item (${items.length})

${countLines}

- ${fileCount} file vendored.
- ${aliasCount} item là ALIAS ĐÃ DEPRECATED không có file (description gốc: "Deprecated alias
  for <tên-mới>. Prefer npx shadcn add <tên-mới>") — ghi status \`no-source\`, không có code
  (registry của chúng cũng không có files).

## Bố cục

\`code/components/<name>/<name>.tsx\` và \`code/examples/<name>-demo/<name>-demo.tsx\`
(file gốc nguyên văn). Ví dụ: \`code/components/text-animate/text-animate.tsx\`.

## Ghi chú tích hợp (đề xuất, chưa làm)

- Dependencies hay gặp: \`motion\` (framer-motion), \`clsx\`, \`tailwind-merge\`, \`lucide-react\`,
  \`@tsparticles/react\`, \`@react-three/fiber\`…: xem \`dependencies\` từng item trong catalog.json.
- Component dùng Tailwind utilities + \`cn()\` (\`@/lib/utils\`) — khớp Tailwind v4.
- Registry cũng có \`.json\` riêng từng item tại \`${HOMEPAGE}/r/<name>.json\` (công khai).
`,
    "utf8",
  );

  await writeFile(
    join(outDir, "NOT-OBTAINED.md"),
    `# NOT-OBTAINED — Cult UI

Không có item pro/behind-auth: ${items.length} item của registry công khai đều được xử lý
(${items.length - aliasCount} có code đã vendor, ${aliasCount} alias deprecated không-file).
Repo có 1 file \`apps/www/registry/default/block/authentication-01.tsx\` không nằm trong
registry index — không vendor (ngoài registry công khai).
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
  root.catalogs = root.catalogs.filter((c) => c.id !== "cult-ui");
  root.catalogs.push({
    id: "cult-ui",
    name: "Cult UI",
    homepage: HOMEPAGE,
    license: LICENSE,
    dir: "vendor/cult-ui",
    items: catalog.length,
    obtained: catalog.length - aliasCount,
    skipped: 0,
    bytes,
  });
  root.catalogs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(catalogsPath, JSON.stringify(root, null, 2) + "\n", "utf8");
  console.log(`done: ${catalog.length} items (${aliasCount} alias no-source), ${fileCount} files, ${bytes} bytes`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
