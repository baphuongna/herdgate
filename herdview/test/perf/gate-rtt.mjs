// node test/perf/gate-rtt.mjs [--n 30] [--gap-ms 500] [--out <file.json>]
//
// The real Round-Trip Time to the running Gate, seen from this machine (O8-3e §1, SDD §4 "Phím qua
// Gate": "p95 phím→echo ≤ RTT p95 + 80 ms" needs an RTT p95). It only ever GETs `/healthz` of the
// public Gate through Cloudflare — no device socket, no token, no `/v1/*` — one `curl` per sample
// under `timeout 20`, `--gap-ms` apart:
//
//   curl -s -o /dev/null -w '%{time_connect} %{time_appconnect} %{time_pretransfer} %{time_starttransfer}\n' \
//        https://gate.phuongnb.io.vn/healthz
//
//   time_connect        TCP to the Cloudflare edge (this machine's network → edge)
//   time_appconnect     + TLS
//   gateRtt             = time_starttransfer − time_pretransfer: request sent → first byte back
//                       (edge → tunnel → Gate → back): the RTT a machine on this network sees
//
// Percentiles are nearest-rank: p50 only when n ≥ 5, p95 only when n ≥ 20 (smaller n lists the samples).
// The JSON is meant for `terminal-perf.mjs --rtt-profile <file>` (it lands in raw.json as `profile.rtt`).
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

export const GATE_HEALTHZ = "https://gate.phuongnb.io.vn/healthz";
const FIELDS = ["timeConnect", "timeAppconnect", "timePretransfer", "timeStarttransfer", "timeTotal"];
const FORMAT = `%{http_code} %{time_connect} %{time_appconnect} %{time_pretransfer} %{time_starttransfer} %{time_total} %{remote_ip}\n`;

/** Nearest-rank percentile of a sorted-able list; `null` below the brief's minimum sample counts. */
export function percentile(values, q) {
  const v = values.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  const min = q >= 0.95 ? 20 : 5; // p50 only when n ≥ 5, p95 only when n ≥ 20
  if (v.length < min) return null;
  return v[Math.ceil(q * v.length) - 1];
}

/** `{ n, p50, p95, max }` by the nearest-rank rule, plus the samples themselves when n < 20. */
export function distribution(values) {
  const v = values.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  const round = (x) => (x == null ? null : Math.round(x * 10) / 10);
  const out = { n: v.length, p50: round(percentile(v, 0.5)), p95: round(percentile(v, 0.95)), max: v.length ? round(v[v.length - 1]) : null };
  if (v.length < 20) out.samples = v.map(round);
  return out;
}

function parseArgs(argv) {
  const out = { n: 30, gapMs: 500, outFile: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--n") out.n = Math.max(1, Math.min(200, Number(argv[++i]) || 30));
    else if (arg === "--gap-ms") out.gapMs = Math.max(0, Number(argv[++i]) || 0);
    else if (arg === "--out") out.outFile = argv[++i];
    else if (arg === "--help" || arg === "-h") out.help = true;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log("usage: node test/perf/gate-rtt.mjs [--n 30] [--gap-ms 500] [--out <file.json>]"); return; }
  const report = { url: GATE_HEALTHZ, started: new Date().toISOString(), n: args.n, gapMs: args.gapMs, samples: [], errors: [] };
  for (let i = 0; i < args.n; i++) {
    const at = new Date().toISOString();
    const res = spawnSync("timeout", ["20", "curl", "-s", "-o", "/dev/null", "-w", FORMAT, GATE_HEALTHZ], { encoding: "utf8", timeout: 25000 });
    if (res.status !== 0 || !res.stdout.trim()) {
      report.errors.push({ i, at, status: res.status, signal: res.signal, stderr: String(res.stderr ?? "").slice(0, 200) });
    } else {
      const [httpCode, timeConnect, timeAppconnect, timePretransfer, timeStarttransfer, timeTotal, remoteIp] = res.stdout.trim().split(/\s+/);
      const sample = { i, at, httpCode: Number(httpCode), remoteIp, timeConnect: +timeConnect, timeAppconnect: +timeAppconnect, timePretransfer: +timePretransfer, timeStarttransfer: +timeStarttransfer, timeTotal: +timeTotal };
      sample.tlsMs = +(sample.timeAppconnect - sample.timeConnect).toFixed(3); // TLS handshake after TCP
      sample.gateRtt = +(sample.timeStarttransfer - sample.timePretransfer).toFixed(3); // request → first byte (edge → tunnel → Gate → back)
      report.samples.push(sample);
    }
    if (i + 1 < args.n) await delay(args.gapMs);
  }
  report.finished = new Date().toISOString();
  const ms = (name) => report.samples.map((s) => s[name] * 1000);
  report.p50Min = 5; report.p95Min = 20; // nearest-rank gates
  report.connect = distribution(ms("timeConnect"));
  report.tls = distribution(report.samples.map((s) => s.tlsMs * 1000));
  report.gateRtt = distribution(report.samples.map((s) => s.gateRtt * 1000));
  report.total = distribution(ms("timeTotal"));
  report.httpCodes = [...new Set(report.samples.map((s) => s.httpCode))];
  if (args.outFile) writeFileSync(args.outFile, JSON.stringify(report, null, 1) + "\n");
  const line = (name, d) => `${name.padEnd(9)} n=${d.n} p50=${d.p50 ?? "—"} p95=${d.p95 ?? "—"} max=${d.max ?? "—"} ms${d.samples ? ` (n<20, mẫu: ${d.samples.join(" ")})` : ""}`;
  console.log(`${GATE_HEALTHZ} · ${report.started} → ${report.finished} · ${report.samples.length}/${args.n} mẫu, HTTP ${report.httpCodes.join(",") || "—"}${report.errors.length ? `, ${report.errors.length} lỗi` : ""}`);
  console.log(line("connect", report.connect));
  console.log(line("tls", report.tls));
  console.log(line("gateRtt", report.gateRtt));
  console.log(line("total", report.total));
  if (report.errors.length) console.log(JSON.stringify(report.errors.slice(0, 5)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => { console.error(error); process.exit(1); });
}
