// The shell a report or a trace runs in: on Unix `/bin/sh`; on Windows there is no `sh` on PATH
// (Git for Windows keeps it in its own `usr/bin`), so it is found the way gate.js finds it for
// `exec` — `git --exec-path`, then the two default install folders. In WSL mode the app runs in
// Linux, where `/bin/sh` is there. `null` means no shell was found: the caller runs the program
// directly and the pane closes when it exits.
import { exec, settings, window as app } from "herdr";

let found;
async function search() {
  const places = [];
  try {
    // "C:/Program Files/Git/mingw64/libexec/git-core": Git's folder is three up.
    const r = await exec("git", ["--exec-path"], { timeout: 10_000 });
    const at = r.code === 0 ? r.stdout.trim().replace(/\\/g, "/") : "";
    const root = at.replace(/\/[^/]+\/libexec\/git-core\/?$/i, "");
    if (root && root !== at) places.push(`${root}/usr/bin/sh.exe`, `${root}/bin/sh.exe`);
  } catch { /* no git on the PATH */ }
  places.push("C:/Program Files/Git/usr/bin/sh.exe", "C:/Program Files (x86)/Git/usr/bin/sh.exe");
  for (const p of places) {
    const r = await exec(p, ["-c", "exit 0"], { timeout: 10_000 }).catch(() => null);
    if (r?.code === 0) return p;
  }
  return null;
}

// The shell for this computer: /bin/sh outside Windows (and in WSL mode), Git's sh.exe on it.
export async function shell() {
  if (app()?.platform !== "windows" || settings()?.wsl) return "/bin/sh";
  found ??= await search();
  return found;
}
