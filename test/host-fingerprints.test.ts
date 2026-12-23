/**
 * gate-identity #02 (review 2026-12-19, LOW-5/6): fingerprints where a human can compare them.
 *
 * The host's half. A device's PWA shows the host's E2E key as `SHA256:…` and (since this ticket) asks
 * the owner to confirm it on the first handshake — but the owner had nowhere to read the same line on
 * the other side. Two things fix that, both against the real publisher:
 *
 *   - the hello the publisher sends the gate carries `e2eFp`, the fingerprint of its own E2E key, so
 *     the gate's roster and admin page can show it, and a device can cross-check the handshake against
 *     what the host advertised;
 *   - every hello the gate answers makes the publisher write `identity.json` beside its keys: its own
 *     E2E fingerprint, the gate's SSH host key as the gate told it, the gate's URL. `herdgate status`
 *     prints that card. Nothing in it is secret — both lines are hashes of public keys.
 *
 * The expected fingerprint is computed here from the stored key with Node's own WebCrypto, not with
 * the publisher's code.
 *
 *   node --test test/host-fingerprints.test.ts
 */
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import type { AddressInfo } from "node:net";
import { WebSocketServer, type WebSocket } from "ws";

const INDEX = new URL("../plugin/server/index.mjs", import.meta.url).pathname;
/** What a gate says in its hello since this ticket: the fingerprint of its own SSH host key. */
const GATE_FP = "SHA256:" + "A".repeat(43);
const FP_SHAPE = /^SHA256:[A-Za-z0-9+/]{43}$/;

/** A herdr that answers what the publisher asks at start-up. */
function quietHerdr(dir: string): string {
  const snap = { id: "cli:api:snapshot", result: { snapshot: { version: "0.9.5", protocol: 22, workspaces: [], agents: [] } } };
  const panes = { id: "cli:pane:list", result: { panes: [] } };
  const bin = join(dir, "herdr");
  writeFileSync(bin, `#!/bin/sh
case "$1 $2" in
  "api snapshot") printf '%s\\n' '${JSON.stringify(snap)}' ;;
  "pane list") printf '%s\\n' '${JSON.stringify(panes)}' ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  return bin;
}

interface Host {
  stateDir: () => string;
  helloInfo: () => Record<string, unknown>;
  port: number;
  close: () => Promise<void>;
}

/** The real publisher against a gate that is one websocket: it records the hello and answers like a gate. */
async function startHost(dir: string): Promise<Host> {
  const herdr = quietHerdr(dir);
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  let helloInfo: Record<string, unknown> | null = null;
  const sockets = new Set<WebSocket>();
  server.on("upgrade", (req, sock, head) => wss.handleUpgrade(req, sock, head, (ws) => {
    sockets.add(ws);
    ws.on("message", (d) => {
      const m = JSON.parse(String(d)) as { t?: string; info?: Record<string, unknown> };
      if (m.t !== "hello") return;
      helloInfo = m.info ?? {};
      ws.send(JSON.stringify({ v: 1, t: "hello", roomId: "r", devices: [], sshHostKeyFp: GATE_FP }));
    });
  }));
  await new Promise<void>((res) => server.listen(0, "127.0.0.1", res));
  const port = (server.address() as AddressInfo).port;

  const configDir = join(dir, "config");
  const stateDir = join(dir, "state");
  mkdirSync(configDir, { recursive: true });
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(join(configDir, "herdgate.env"), `HERDGATE_URL=http://127.0.0.1:${port}\nHERDGATE_ROOM_TOKEN=rt\n`);
  const child = spawn(process.execPath, [INDEX, "serve"], {
    env: {
      ...process.env,
      HERDR_ENV: "1",
      HERDR_PLUGIN_ID: "dev.herdgate.host",
      HERDR_PLUGIN_CONFIG_DIR: configDir,
      HERDR_PLUGIN_STATE_DIR: stateDir,
      HERDR_BIN_PATH: herdr,
      HERDGATE_SETTINGS: join(dir, "settings.json"),
      HERDGATE_PUBLISHER_CHILD: "1",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (d: Buffer) => (stderr += d));
  const close = async () => {
    for (const ws of sockets) ws.close();
    wss.close();
    child.kill("SIGTERM");
    await new Promise<void>((res) => { child.once("exit", res); setTimeout(res, 5_000); });
    await new Promise<void>((res) => server.close(() => res()));
  };
  for (let i = 0; i < 400 && !helloInfo; i++) await new Promise((r) => setTimeout(r, 25));
  if (!helloInfo) { await close(); throw new Error(`no hello — stderr: ${stderr.slice(0, 400)}`); }
  return { stateDir: () => stateDir, helloInfo: () => helloInfo!, port, close };
}

type Jwk = { kty: string; crv: string; x: string; y: string };

/** `SHA256:` + base64(sha256(uncompressed point)) — the shape `ssh-keygen -l` uses for its own keys. */
async function fingerprintOfJwk(jwk: Jwk): Promise<string> {
  // Only the curve and the point are imported — the stored `alg`/`key_ops` describe the private use.
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, true, []);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  assert.equal(raw.length, 65, "a P-256 point in uncompressed form");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
  return "SHA256:" + Buffer.from(digest).toString("base64").replace(/=+$/, "");
}

async function until(check: () => boolean, message: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.fail(message);
}

test("the publisher's hello carries the fingerprint of its own E2E key", { timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-host-fp-"));
  const host = await startHost(dir);
  try {
    const info = host.helloInfo();
    const fp = info.e2eFp;
    assert.match(String(fp), FP_SHAPE, "the hello's info carries `e2eFp` in the one shape a person can read");
    const { jwk } = JSON.parse(readFileSync(join(host.stateDir(), "e2e-host.json"), "utf8")) as { jwk: Jwk };
    assert.equal(fp, await fingerprintOfJwk(jwk), "and it is the hash of the stored key's public point");
  } finally {
    await host.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("every hello the gate answers rewrites the identity card — public facts only — and the key survives a restart", { timeout: 90_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdgate-host-fp-"));
  const first = await startHost(dir);
  const cardPath = join(first.stateDir(), "identity.json");
  let fpOfFirstRun = "";
  try {
    fpOfFirstRun = String(first.helloInfo().e2eFp);
    await until(() => {
      try { return statSync(cardPath).size > 0; } catch { return false; }
    }, "the card is written once the gate said hello");
    const card = JSON.parse(readFileSync(cardPath, "utf8")) as Record<string, unknown>;
    assert.deepEqual(Object.keys(card).sort(), ["at", "e2eFp", "roomId", "sshHostKeyFp", "url"], "five public facts, nothing else");
    assert.equal(card.e2eFp, fpOfFirstRun, "the host's own line");
    assert.equal(card.sshHostKeyFp, GATE_FP, "the gate's line, as the gate told it");
    assert.equal(card.url, `http://127.0.0.1:${first.port}`);
    assert.equal(card.roomId, "r");
    assert.ok(Number.isFinite(Date.parse(String(card.at))), "when the gate said so");
    assert.equal(statSync(cardPath).mode & 0o777, 0o600);
    assert.ok(!/"d"\s*:/.test(readFileSync(cardPath, "utf8")), "no private half in the card");
  } finally {
    await first.close();
  }

  // The key lives in the state dir, so a restarted publisher says the same line.
  const again = await startHost(dir);
  try {
    assert.equal(again.helloInfo().e2eFp, fpOfFirstRun, "a restart keeps the fingerprint");
  } finally {
    await again.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
