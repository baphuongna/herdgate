// Build the native engine shipped with Database Explorer. Go is needed by the release
// builder (or a checkout), never by the person installing the published mod.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const src = join(root, "herdapp/packages/database-explorer/helper");
const output = join(root, "dist/database-explorer");
const platforms = { darwin: "darwin", linux: "linux", win32: "windows" };
const architectures = { arm64: "arm64", x64: "amd64" };
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--release")) {
  throw new Error("Usage: npm run build:database-explorer [-- --release]");
}
const targets = args.length
  ? Object.keys(platforms).flatMap((platform) => Object.keys(architectures).map((arch) => [platform, arch]))
  : [[process.platform, process.arch]];
function go(args, env, capture = false) {
  const result = spawnSync("go", args, {
    cwd: src,
    env,
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    encoding: "utf8",
  });
  if (result.error?.code === "ENOENT") throw new Error("Building Database Explorer requires Go 1.24+ on PATH.");
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`go ${args[0]} failed for ${env.GOOS}-${env.GOARCH}`);
  return result.stdout ?? "";
}

function notices(env) {
  const goversion = go(["env", "GOVERSION"], env, true).trim();
  const goroot = go(["env", "GOROOT"], env, true).trim();
  const entries = go(["list", "-deps", "-f", '{{with .Module}}{{if .Version}}{{.Path}}{{" "}}{{.Version}}{{"\\t"}}{{.Dir}}{{end}}{{end}}', "."], env, true)
    .trim().split("\n").filter(Boolean);
  const sections = [`Database Explorer includes the Go runtime and these dependencies.\n\nGo ${goversion}\n${readFileSync(join(goroot, "LICENSE"), "utf8")}`];
  for (const entry of [...new Set(entries)].sort()) {
    const [name, dir] = entry.split("\t");
    const files = readdirSync(dir).filter((file) => /^(?:LICEN[CS]E|NOTICE|COPYING|COPYRIGHT)(?:$|[.-])/i.test(file) && !file.endsWith(".go")).sort();
    if (!files.length) throw new Error(`No redistribution notice found for ${name}`);
    const [mod, version] = name.split(" ");
    const source = `https://proxy.golang.org/${mod}/@v/${version}.zip`;
    sections.push(`${name}\nSource: ${source}\n\n${files.map((file) => `${file}\n${readFileSync(join(dir, file), "utf8")}`).join("\n\n")}`);
  }
  return sections.join("\n\n---\n\n") + "\n";
}

for (const [platform, arch] of targets) {
  if (!Object.hasOwn(platforms, platform) || !Object.hasOwn(architectures, arch)) {
    throw new Error(`No Database Explorer build for ${platform}-${arch}`);
  }
  const dir = join(output, `${platform}-${arch}`);
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, platform === "win32" ? "herdr-db.exe" : "herdr-db");
  const env = { ...process.env, CGO_ENABLED: "0", GOOS: platforms[platform], GOARCH: architectures[arch] };
  go(["build", "-trimpath", "-ldflags=-s -w", "-o", dest, "."], env);
  writeFileSync(join(dir, "THIRD-PARTY-NOTICES.txt"), notices(env));
  console.log(`Database Explorer: ${dest}`);
}
