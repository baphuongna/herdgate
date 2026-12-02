// Resize-hold probe against the disposable Herdr fixture (/tmp/hv-real.*), never the user's session.
// Question: who owns the PTY size of a pane while a web client (control attach) is open, and does
// a real Herdr TUI get the size back? Measures `stty size` from inside the pane (fixture shell).
import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { NdjsonClient } from "/home/bom/source/herdgate/herdview/adapter/index.ts";

const scratch = process.argv[2];
if (!scratch || !/^\/tmp\/hv-real\.[a-zA-Z0-9]+$/.test(scratch)) throw new Error("pass the disposable fixture directory");
const bin = "/home/bom/.local/bin/herdr";
const socket = join(scratch, "config/herdr/sessions/hv-e2e/herdr.sock");
const env = { ...process.env, HERDR_SOCKET_PATH: socket, XDG_CONFIG_HOME: join(scratch, "config"), HERDR_ENV: "" };
const api = new NdjsonClient(socket);
const snapshot = async () => { const r = await api.request("session.snapshot", {}); return r.snapshot ?? r; };
const tmuxSocket = join(scratch, `hold-probe-${process.pid}.sock`);
const tmux = (...a) => execFileSync("tmux", ["-S", tmuxSocket, "-f", "/dev/null", ...a], { timeout: 4000, stdio: ["ignore", "pipe", "pipe"] }).toString();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

let tab, pane;
try {
  const ws = (await snapshot()).workspaces[0].workspace_id;
  const label = `Hold probe ${Date.now()}`;
  await api.request("tab.create", { workspace_id: ws, label, focus: true });
  tab = (await snapshot()).tabs.find((t) => t.label === label).tab_id;
  pane = (await snapshot()).panes.find((p) => p.tab_id === tab).pane_id;
  log("pane", pane, "tab", tab);

  const size = async (stamp) => {
    await api.request("pane.send_input", { pane_id: pane, text: `printf '${stamp} '; stty size`, keys: ["Enter"] });
    for (let n = 0; n < 40; n++) {
      const text = JSON.stringify(await api.request("pane.read", { pane_id: pane, source: "recent", lines: 30 }));
      const m = new RegExp(`${stamp} (\\d+) (\\d+)`).exec(text);
      if (m) return [Number(m[1]), Number(m[2])];
      await sleep(100);
    }
    throw new Error(`${stamp}: size not reported`);
  };
  const attach = (mode) => {
    const child = spawn(bin, ["terminal", "session", mode, pane, "--cols", "100", "--rows", "30"], { env, stdio: ["pipe", "pipe", "pipe"] });
    let bytes = 0; child.stdout.on("data", (c) => { bytes += c.length; }); child.stderr.on("data", () => {});
    const h = { child, mode, bytes: () => bytes, end: () => child.stdin.end(), kill: () => child.kill("SIGTERM") };
    child.on("exit", (code, sig) => { h.exit = `${code ?? sig}`; });
    return h;
  };

  // 1. A real Herdr TUI (full app client) in a private tmux server, 126x42, pointed at the fixture only.
  tmux("new-session", "-d", "-x", "126", "-y", "42", "-e", `HERDR_SOCKET_PATH=${socket}`, "-e", `XDG_CONFIG_HOME=${join(scratch, "config")}`, "-e", "HERDR_ENV=", bin);
  await sleep(2500);
  const s0 = await size("S0_TUI_126x42");
  log("A. TUI 126x42 owns:            ", s0.join("x"));

  // 2. TUI window grows: the pane follows the TUI (nobody holds it).
  tmux("resize-window", "-x", "154", "-y", "50");
  await sleep(800);
  const s1 = await size("S1_TUI_154x50");
  log("B. TUI 154x50 → pane:          ", s1.join("x"), s1[0] > s0[0] && s1[1] > s0[1] ? "(TUI resized it)" : "(!! not resized)");

  // 3. Herdview-style control attach at the browser grid 100x30.
  const control = attach("control");
  await sleep(1200);
  const s2 = await size("S2_CONTROL_100x30");
  log("C. control attach 100x30 → PTY:", s2.join("x"), control.exit ? `!! attach exited ${control.exit}` : "");

  // 4. TUI window changes again while the control attach is open.
  tmux("resize-window", "-x", "110", "-y", "32");
  await sleep(1200);
  const s3 = await size("S3_TUI_110x32_WHILE_OPEN");
  log("D. TUI 110x32 while open → PTY:", s3.join("x"), s3[0] === 30 && s3[1] === 100 ? "(held by the web client)" : "(followed the TUI)");

  // 5. Web client disconnects.
  control.end(); await sleep(300); control.kill();
  await sleep(1200);
  const s4 = await size("S4_AFTER_DISCONNECT");
  log("E. control closed → PTY:       ", s4.join("x"), s4[0] !== 30 || s4[1] !== 100 ? "(TUI size restored)" : "(!! still held)");

  // 6. Observe attach: frames only, no ownership.
  const observe = attach("observe");
  await sleep(1200);
  const s5 = await size("S5_OBSERVE_100x30");
  log("F. observe attach 100x30 → PTY:", s5.join("x"), s5[0] === 30 && s5[1] === 100 ? "(!! resized)" : "(not resized)", observe.exit ? `!! observe exited ${observe.exit}` : "", `${observe.bytes()} bytes streamed`);
  tmux("resize-window", "-x", "126", "-y", "42");
  await sleep(1000);
  const s6 = await size("S6_TUI_126x42_WHILE_OBSERVE");
  log("G. TUI 126x42 while observe:   ", s6.join("x"), s6[0] === s0[0] && s6[1] === s0[1] ? "(TUI still owns)" : "(!! did not follow)");
  observe.end(); await sleep(200); observe.kill();
} finally {
  try { execFileSync("tmux", ["-S", tmuxSocket, "kill-server"], { stdio: "ignore" }); } catch {}
  if (tab) { try { const t = (await snapshot()).tabs.find((x) => x.tab_id === tab); await api.request("tab.close", { tab_id: tab, workspace_id: t.workspace_id }); } catch (e) { log("cleanup:", String(e).slice(0, 80)); } }
  api.close?.();
  process.exit(0);
}
