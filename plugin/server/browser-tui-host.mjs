// Publisher-side transport for the pinned native TUI client. Unlike Herdr's
// remote-client-bridge, this cannot start a server. It never accepts a socket
// path from the caller or falls back to a different session.
import { execFile } from "node:child_process";
import { connect } from "node:net";
import { isAbsolute, join, dirname, basename } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const [bin, session] = process.argv.slice(2);
try {
  if (!isAbsolute(bin) || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,47}$/.test(session)) throw new Error();
  const { stdout } = await run(bin, ["--session", session, "status", "server", "--json"], {
    windowsHide: true, timeout: 4_000, killSignal: "SIGKILL", maxBuffer: 64 * 1024,
  });
  const status = JSON.parse(stdout);
  if (status.running !== true || status.version !== "0.9.5" || status.protocol !== 22 ||
      status.endpoint_compatible !== true || (status.session ?? "default") !== session ||
      typeof status.socket !== "string" || !isAbsolute(status.socket) || basename(status.socket) !== "herdr.sock") throw new Error();
  const path = join(dirname(status.socket), "herdr-client.sock");
  const peer = connect(process.platform === "win32" ? `\\\\.\\pipe\\${path}` : path);
  const deadline = setTimeout(() => peer.destroy(new Error()), 4_000);
  peer.once("connect", () => {
    clearTimeout(deadline);
    process.stdout.write("herdgate-browser-tui-ready-v1\n");
    process.stdin.pipe(peer);
    peer.pipe(process.stdout, { end: false });
  });
  peer.once("error", () => { process.exitCode = 1; });
  peer.once("close", () => {
    clearTimeout(deadline);
    process.stdin.destroy();
  });
  process.stdin.on("error", () => peer.destroy());
  process.stdout.on("error", () => peer.destroy());
} catch { process.exitCode = 1; }
