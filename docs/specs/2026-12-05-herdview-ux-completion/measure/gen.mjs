// Output generator for the Herdview resource measurement: one pane whose output follows /tmp/hv-res/mode.
//   log   — 200 lines/s of ~100 changing characters (a verbose build or test run): ~20 KB/s
//   flood — 45 lines × 118 changing characters, 20 times/s (a full-screen TUI redraw at 20 fps): ~106 KB/s
//   idle  — a line every 2 s (keeps the pane alive)
// Each line ends with a counter so that no two frames are identical (nothing defeats diffing).
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
const modeFile = "/tmp/hv-res/mode";
const mode = () => { try { return readFileSync(modeFile, "utf8").trim(); } catch { return "idle"; } };
const CH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
let n = 0;
const line = (len) => { n++; let s = ""; const off = n % 61; for (let i = 0; i < len; i++) s += CH[(off + i * 7 + (n % 13)) % 61]; return `HV_RES ${String(n).padStart(9, "0")} ${s}`.slice(0, len); };
process.stdout.write("HV_RES generator ready; mode file " + modeFile + "\n");
let last = "";
for (;;) {
  const m = mode();
  if (m !== last) { process.stdout.write(`HV_RES mode ${m}\n`); last = m; }
  if (m === "log") { for (let i = 0; i < 20; i++) { process.stdout.write(line(100) + "\n"); await sleep(5); } } // 20 × 5 ms = 100 ms → 200 lines/s
  else if (m === "flood") { let out = ""; for (let r = 0; r < 45; r++) out += line(118) + "\n"; process.stdout.write(out); await sleep(50); } // 20 fps
  else { process.stdout.write(`HV_RES idle ${n++}\n`); await sleep(2000); }
}
