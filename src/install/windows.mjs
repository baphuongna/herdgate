// Per-user installation. On Windows, directory junctions do not need admin or Developer Mode.
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { runtimeDependencies } from "./dependencies.mjs";
import { inputs, source } from "./manifest.mjs";
const releasePattern = /^tui-[a-f0-9]{16}$/;
const stat = (p) => { try { return lstatSync(p); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
const pathKey = (p) => process.platform === "win32" ? p.toLowerCase() : p;
const samePath = (a, b) => pathKey(a) === pathKey(b);

function directory(path) {
  mkdirSync(path, { recursive: true });
  if (!lstatSync(path).isDirectory()) throw new Error(`expected a real directory: ${path}`);
}

async function installRelease(releases) {
  const paths = inputs();
  // Pi-only scratch packages omit the external skills manifest and library.
  if (paths.some(([name]) => name === "skills.manifest.json")) {
    for (const entry of runtimeDependencies(source)) paths.push(entry);
    paths.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  }
  const files = paths.map(([name, path]) => [name, readFileSync(path)]);
  const hash = createHash("sha256");
  for (const [name, contents] of files) hash.update(`${name}\0${contents.length}\0`).update(contents);
  const id = `tui-${hash.digest("hex").slice(0, 16)}`;
  const dest = join(releases, id);
  if (stat(dest)) {
    if (!lstatSync(dest).isDirectory() || readFileSync(join(dest, "release.txt"), "utf8").trim() !== id) {
      throw new Error(`invalid existing release: ${dest}`);
    }
    return id;
  }
  const stage = mkdtempSync(join(releases, ".stage-"));
  try {
    for (const [name, data] of files) {
      mkdirSync(dirname(join(stage, name)), { recursive: true });
      writeFileSync(join(stage, name), data, { flag: "wx" });
    }
    writeFileSync(join(stage, "release.txt"), `${id}\n`);
    renameSync(stage, dest);
  } finally {
    rmSync(stage, { force: true, recursive: true });
  }
  return id;
}

function selectRelease(root, releases, id, link) {
  if (!releasePattern.test(id)) throw new Error("invalid release ID");
  const dest = join(releases, id);
  if (!stat(dest)?.isDirectory() || readFileSync(join(dest, "release.txt"), "utf8").trim() !== id) {
    throw new Error(`release not installed: ${id}`);
  }
  const current = join(root, link);
  const old = stat(current);
  if (old) {
    if (!old.isSymbolicLink()) throw new Error(`refusing to replace a real file or directory: ${current}`);
    const target = realpathSync(current);
    if (!releasePattern.test(basename(target)) || !samePath(dirname(target), realpathSync(releases))) {
      throw new Error(`refusing to replace a link outside the managed releases: ${current}`);
    }
    if (samePath(target, realpathSync(dest))) return;
  }
  const slot = join(root, `.next-${randomUUID()}`);
  const backup = `${slot}.old`;
  symlinkSync(dest, slot, process.platform === "win32" ? "junction" : "dir");
  try {
    if (old) renameSync(current, backup);
    try { renameSync(slot, current); }
    catch (e) {
      if (old) renameSync(backup, current);
      throw e;
    }
    if (old) unlinkSync(backup);
  } finally {
    if (stat(slot)?.isSymbolicLink()) unlinkSync(slot);
  }
}

function installShim(root, name, target, marker) {
  const bin = join(root, "bin");
  directory(bin);
  const shim = join(bin, name);
  const previous = stat(shim);
  if (previous && (!previous.isFile() || !readFileSync(shim, "utf8").startsWith(marker + "\r\n"))) {
    throw new Error(`refusing to overwrite an unmanaged shim: ${shim}`);
  }
  // Match the Node used for install, not a node.exe from the caller's cwd.
  const node = process.execPath.replaceAll("%", "%%");
  const content = `${marker}\r\n@echo off\r\nsetlocal DisableDelayedExpansion\r\n"${node}" "%~dp0..\\${target}" %*\r\nexit /b %errorlevel%\r\n`;
  // Self-update is running from this batch file; never rewrite an unchanged shim.
  if (previous && readFileSync(shim, "utf8") === content) return;
  const staged = `${shim}.${randomUUID()}`;
  try {
    writeFileSync(staged, content, { flag: "wx" });
    renameSync(staged, shim);
  } finally {
    rmSync(staged, { force: true });
  }
}

/** A different `herdgate` that a PATH lookup finds before `root/bin`, if any. */
export function shadowedBy(root, env = process.env) {
  const bin = join(root, "bin");
  const names = ["herdgate.cmd", "herdgate.exe", "herdgate.bat", "herdgate.ps1", "herdgate"];
  const path = env.PATH ?? env.Path ?? "";
  for (const raw of String(path).split(process.platform === "win32" ? ";" : ":")) {
    const dir = raw.trim().replace(/^"|"$/g, "");
    if (!dir) continue;
    if (samePath(dir, bin)) return null;
    for (const name of names) {
      const hit = join(dir, name);
      if (stat(hit)?.isFile()) return hit;
    }
  }
  return null;
}

function registerUserPath(root) {
  const system = process.env.SystemRoot;
  if (!isAbsolute(system ?? "")) return false;
  const powershell = join(system, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = `
$ErrorActionPreference = 'Stop'
$bin = $env:HERDGATE_INSTALL_BIN
if (!$bin -or $bin.Contains(';')) { exit 1 }
$key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
try {
  $old = $key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
  if ($old -isnot [string]) { exit 1 }
  foreach ($entry in $old.Split(';')) {
    $expanded = [Environment]::ExpandEnvironmentVariables($entry.Trim().Trim([char]34))
    if ($expanded.TrimEnd([char[]]@(92, 47)) -ieq $bin) { exit 0 }
  }
  $new = if ($old -and !$old.EndsWith(';')) { $old + ';' + $bin } else { $old + $bin }
  if ($key.GetValueNames() -contains 'Path' -and $key.GetValueKind('Path') -eq 'ExpandString') {
    if ($bin.Contains('%')) { exit 1 }
    $key.SetValue('Path', $new, [Microsoft.Win32.RegistryValueKind]::ExpandString)
  } else {
    [Environment]::SetEnvironmentVariable('Path', $new, [EnvironmentVariableTarget]::User)
  }
} finally { $key.Dispose() }
exit 0`;
  const result = spawnSync(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script], {
    env: { ...process.env, HERDGATE_INSTALL_BIN: join(root, "bin") }, shell: false, windowsHide: true,
    timeout: 15_000, encoding: "utf8",
  });
  return result.status === 0;
}

if (process.argv[1] && samePath(realpathSync(process.argv[1]), realpathSync(fileURLToPath(import.meta.url)))) try {
  const args = process.argv.slice(2);
  const defaultRoot = process.platform === "win32" && process.env.LOCALAPPDATA ? resolve(process.env.LOCALAPPDATA, "Herdgate", "cli") : null;
  const root = args[0] === "--root" && args[1] ? resolve(args[1]) : defaultRoot;
  const userPath = args[0] !== "--no-path";
  if (args.length && !(args.length === 1 && !userPath) && !(args.length === 2 && args[0] === "--root" && args[1])) {
    throw new Error("usage: herdgate install [--root <dir> | --no-path]");
  }
  if (!root) throw new Error("this installer defaults to %LOCALAPPDATA% on Windows");
  directory(root);
  const releases = join(root, "releases");
  directory(releases);
  const lock = join(root, ".installing");
  mkdirSync(lock);
  try {
    const id = await installRelease(releases);
    if (!releasePattern.test(id) || !stat(join(releases, id, "bin", "herdgate.mjs"))?.isFile()) {
      throw new Error("the standalone command requires the Herdgate npm package");
    }
    installShim(root, "herdgate.cmd", "command\\bin\\herdgate.mjs", "@rem Herdgate CLI");
    selectRelease(root, releases, id, "command");
    const shim = join(root, "bin", "herdgate.cmd");
    if (userPath && defaultRoot && samePath(root, defaultRoot)) {
      if (registerUserPath(root)) console.log(`Herdgate CLI: ${shim}\nOpen a new terminal for User PATH; in the current shell, use the full path above.`);
      else console.log(`Herdgate CLI: ${shim}\nCould not register User PATH; invoke the shim by full path.`);
    } else console.log(`Herdgate CLI: ${shim}`);
    const shadow = shadowedBy(root);
    if (shadow) console.log(`Another herdgate comes first on PATH: ${shadow}\nIt hides this install (${shim}) until it is removed or ${join(root, "bin")} is put before it.`);
    // Only the command junction changes; never start or replace a legacy publisher.
    if (stat(join(source, "src/skills", "pi-skills.mjs"))?.isFile()) {
      const { trySyncPiSkills } = await import("../skills/pi-skills.mjs");
      trySyncPiSkills();
      await (await import("../skills/skills.mjs")).trySyncAgentSkills();
    }
  } finally {
    rmSync(lock, { force: true, recursive: true });
  }
} catch (e) {
  console.error(`herdgate install: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
