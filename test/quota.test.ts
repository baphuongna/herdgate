import { readHostQuota, redactQuota } from "../plugin/server/quota.mjs";
import * as fs from "node:fs";
import assert from "node:assert/strict";
import * as path from "node:path";
import { execFile as launch } from "node:child_process";
import * as util from "node:util";
import * as http from "node:http";
import * as os from "node:os";
import test, { type TestContext } from "node:test";

const run = util.promisify(launch);
const BIN = new URL("../bin/herdgate.mjs", import.meta.url).pathname;

// --- a home directory with fake credentials (the fakes are the secrets the guard must remove) ---
const FAKE = { claude: "fake-claude-token-0123456789abcdef", codex: "fake-codex-token-0123456789abcdef", codexPi: "fake-pi-codex-token-0123456789", zai: "fake-zai-key-0123456789abcdef" };

function home(t: TestContext, { claude = true, codex = true, zai = true, viaPi = false, providers = ["chiase", "cliproxy"], antigravity = true, claudeExpiresAt = Date.now() + 3_600_000 } = {}) {
  const base = os.tmpdir();
  const dir = fs.mkdtempSync(path.join(base, "hg-quota-home "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const put = (relative: string, body: unknown) => {
    const file = path.join(dir, relative);
    const text = JSON.stringify(body);
    if (!fs.existsSync(path.dirname(file))) fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  if (claude) put(".claude/.credentials.json", { claudeAiOauth: { accessToken: FAKE.claude, expiresAt: claudeExpiresAt, subscriptionType: "pro" } });
  if (codex) put(".codex/auth.json", { tokens: { access_token: FAKE.codex, account_id: "fake-account-id-0001" } });
  if (zai || viaPi) put(".pi/agent/auth.json", { ...(zai ? { zai: { type: "api_key", key: FAKE.zai } } : {}), ...(viaPi ? { "openai-codex": { type: "oauth", access: FAKE.codexPi, accountId: "fake-pi-account-0002" } } : {}) });
  if (providers.length) put(".pi/agent/models.json", { providers: Object.fromEntries(providers.map(name => [name, { apiKey: "fake-provider-key-0123456789", baseUrl: `https://${name}.example/v1` }])) });
  if (antigravity) put(".gemini/antigravity-cli/antigravity-oauth-token", { token: { access_token: "fake-agy-token-0123456789" } });
  return dir;
}

// --- one local server standing in for all three providers, by path ---
type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => void;
interface FakeProviders { seen: { path: string; headers: Record<string, string> }[]; url: (route: string) => string }

/** The one account of `source`; a test that asks for it has just read the host. */
function accountOf<Q extends { accounts: { source: string }[] }>(quota: Q, source: string): Q["accounts"][number] {
  const account = quota.accounts.find(a => a.source === source);
  assert.ok(account, `an account of ${source} was read`);
  return account;
}

function providers(t: TestContext, handlers: Record<string, Handler>): Promise<FakeProviders> {
  const seen: { path: string; headers: Record<string, string> }[] = [];
  const server: http.Server = http.createServer((req, res) => {
    seen.push({ path: req.url ?? "", headers: req.headers as Record<string, string> });
    const handler = handlers[req.url ?? ""];
    if (!handler) { res.writeHead(404); res.end(); return; }
    handler(req, res);
  });
  return new Promise(resolve => server.listen({ host: "127.0.0.1", port: 0 }, () => {
    t.after(() => new Promise(done => server.close(() => done(undefined))));
    const address = server.address() as { port: number };
    resolve({ seen, url: (route: string) => `http://127.0.0.1:${address.port}${route}` });
  }));
}
const json = (status: number, body: unknown): Handler => (_request, res) => {
  const text = JSON.stringify(body);
  res.setHeader("Content-Type", "application/json");
  res.statusCode = status;
  res.end(text);
};

const CLAUDE_BODY = { five_hour: { utilization: 57, utilization_precise: 56.1, resets_at: "2026-12-16T06:59:59.756756+00:00" }, seven_day: { utilization: 74, utilization_precise: 73.8, resets_at: "2026-12-20T10:59:59.756776+00:00" }, limits: [{ kind: "session", percent: 57, resets_at: "2026-12-16T06:59:59.756756+00:00" }, { kind: "weekly_opus", percent: 12, percent_precise: 11.5, resets_at: "2026-12-20T10:59:59.756776+00:00" }] };
const CODEX_BODY = { plan_type: "plus", rate_limit: { allowed: true, limit_reached: false, primary_window: { used_percent: 0, limit_window_seconds: 18000, reset_after_seconds: 18000, reset_at: 1797411331 }, secondary_window: { used_percent: 4, limit_window_seconds: 604800, reset_after_seconds: 604800, reset_at: 1797998131 } } };
const ZAI_BODY = { code: 200, data: { level: "pro", limits: [{ type: "TIME_LIMIT", unit: 5, number: 1, usage: 1000, currentValue: 46, percentage: 4, nextResetTime: 1799397258997 }, { type: "TOKENS_LIMIT", unit: 3, number: 5, percentage: 51, nextResetTime: 1797397894563 }] }, success: true };

async function urls(t: TestContext, handlers: Record<string, Handler>): Promise<FakeProviders & { env: Record<string, string> }> {
  const p = await providers(t, handlers);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hg-quota-state "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { HERDGATE_QUOTA_URL_CLAUDE: p.url("/claude"), HERDGATE_QUOTA_URL_CODEX: p.url("/codex"), HERDGATE_QUOTA_URL_ZAI: p.url("/zai"), HERDGATE_STATE_DIR: path.join(dir, "state") };
  return { ...p, env };
}

test("three providers read once each: windows normalized, live from the snapshot, the rest in statuses", async t => {
  const dir = home(t, { viaPi: true });
  const p = await urls(t, { "/claude": json(200, CLAUDE_BODY), "/codex": json(200, CODEX_BODY), "/zai": json(200, ZAI_BODY) });
  const snapshot = () => ({ panes: [{ agent: "claude", agent_session: { kind: "path", value: "/nowhere/claude.jsonl" } }, { agent: "pi", agent_session: { kind: "path", value: "/nowhere/pi.jsonl" } }] });
  const quota = await readHostQuota({ home: dir, env: p.env, herdgate: "0.19.0-test", host: "lab", snapshot });
  const by = Object.fromEntries(quota.accounts.map(account => [account.source, account]));
  assert.equal(quota.host, "lab");
  assert.equal(quota.herdgate, "0.19.0-test");
  assert.deepEqual(Object.keys(by), ["claude", "pi:openai-codex", "pi:zai", "pi:chiase", "pi:cliproxy", "codex", "antigravity"], "live agents' groups first (claude, pi), then the rest");
  assert.equal(by["pi:zai"].live, true);
  assert.equal(by.antigravity.live, false);
  assert.deepEqual(by.claude.windows, [
    { id: "5h", label: "5h", usedPct: 56.1, resetsAt: Date.parse("2026-12-16T06:59:59.756756+00:00"), windowSeconds: null },
    { id: "wk", label: "wk", usedPct: 73.8, resetsAt: Date.parse("2026-12-20T10:59:59.756776+00:00"), windowSeconds: null },
    { id: "weekly_opus", label: "weekly_opus", usedPct: 11.5, resetsAt: Date.parse("2026-12-20T10:59:59.756776+00:00"), windowSeconds: null },
  ]);
  assert.equal(by.claude.plan, "pro");
  assert.equal(by.claude.status, "ok");
  assert.equal(by.claude.live, true);
  assert.equal(by.codex.status, "ok");
  assert.equal(by.codex.plan, "plus");
  assert.deepEqual(by.codex.windows, [
    { id: "5h", label: "5h", usedPct: 0, resetsAt: 1797411331_000, windowSeconds: 18000 },
    { id: "wk", label: "wk", usedPct: 4, resetsAt: 1797998131_000, windowSeconds: 604800 },
  ]);
  assert.equal(by["pi:openai-codex"].status, "ok");
  assert.equal(by["pi:openai-codex"].plan, "plus");
  assert.equal(by["pi:zai"].status, "ok");
  assert.equal(by["pi:zai"].plan, "pro");
  assert.deepEqual(by["pi:zai"].windows.map(w => [w.id, w.usedPct, w.resetsAt]), [["time", 4, 1799397258997], ["tokens", 51, 1797397894563]]);
  assert.equal(by["pi:chiase"].status, "unknown-source");
  assert.equal(by["pi:chiase"].why, "no-quota-api");
  assert.equal(by["pi:cliproxy"].status, "unknown-source");
  assert.equal(by.antigravity.status, "error");
  assert.equal(by.antigravity.why, "verify-account");
  assert.deepEqual(p.seen.map(s => s.path), ["/claude", "/codex", "/zai", "/codex"], "one call per readable account, in order");
  assert.equal(p.seen[0].headers["anthropic-beta"], "oauth-2025-04-20");
  assert.equal(p.seen[1].headers["chatgpt-account-id"], "fake-pi-account-0002");
  assert.equal(p.seen[3].headers["chatgpt-account-id"], "fake-account-id-0001");
  assert.ok(p.seen[1].headers["user-agent"].startsWith("Mozilla/5.0"));
});

test("no credentials: every account says so and nothing is called", async t => {
  const dir = home(t, { claude: false, codex: false, zai: false, providers: [], antigravity: false });
  const p = await urls(t, {});
  const quota = await readHostQuota({ home: dir, env: p.env, snapshot: () => ({}) });
  assert.equal(quota.accounts.length, 7);
  assert.ok(quota.accounts.every(account => account.status === "no-credential" && account.windows.length === 0));
  assert.equal(p.seen.length, 0);
  assert.equal(quota.secrets?.length, 0);
});

test("a 429 waits the floor, a second read makes no call, after retryAt the read resumes and the strike decays", async t => {
  const now = 1_800_000_000_000;
  const dir = home(t, { zai: false, providers: [], antigravity: false, claudeExpiresAt: now + 10_000_000 });
  let claudeStatus = 429;
  const p = await urls(t, {
    "/claude": (_request, reply) => {
      reply.setHeader("Content-Type", "application/json");
      reply.setHeader("Retry-After", "0");
      reply.statusCode = claudeStatus;
      reply.end(JSON.stringify(claudeStatus === 200 ? CLAUDE_BODY : {}));
    },
    "/codex": json(200, CODEX_BODY),
  });
  const first = await readHostQuota({ home: dir, env: p.env, now, snapshot: () => ({}) });
  const claude = accountOf(first, "claude");
  assert.equal(claude.status, "rate-limited");
  assert.equal(claude.why, "http-429");
  const retryAt = claude.retryAt;
  assert.ok(retryAt !== null && retryAt >= now + 300_000 && retryAt <= now + 360_000, "the floor, with jitter");
  const callsAfterFirst = p.seen.length;
  const second = await readHostQuota({ home: dir, env: p.env, now: now + 1000, snapshot: () => ({}) });
  assert.equal(accountOf(second, "claude").status, "rate-limited");
  assert.equal(accountOf(second, "claude").why, "backoff");
  assert.equal(p.seen.length, callsAfterFirst + 1, "only Codex was called again");
  claudeStatus = 200;
  const third = await readHostQuota({ home: dir, env: p.env, now: now + 3_700_000, snapshot: () => ({}) });
  assert.equal(accountOf(third, "claude").status, "ok");
  const book = JSON.parse(fs.readFileSync(path.join(p.env.HERDGATE_STATE_DIR, "quota", "backoff.json"), "utf8"));
  assert.equal(book.accounts.claude, undefined, "the success decayed the single strike away");
});

test("401 is unauthorized, 500 is http-500, a silent server is timeout — each with no windows", async t => {
  const dir = home(t, { zai: false, providers: [], antigravity: false });
  const p = await urls(t, {
    "/claude": json(401, { error: "invalid token" }),
    "/codex": json(500, { error: "boom" }),
  });
  const quota = await readHostQuota({ home: dir, env: { ...p.env, HERDGATE_QUOTA_URL_ZAI: p.url("/zai") }, timeoutMs: 300, snapshot: () => ({}) });
  const why = Object.fromEntries(quota.accounts.map(account => [account.source, [account.status, account.why]]));
  assert.deepEqual(why.claude, ["error", "unauthorized"]);
  assert.deepEqual(why.codex, ["error", "http-500"]);
  assert.ok(quota.accounts.every(account => account.windows.length === 0));
  const silent = new http.Server();
  await new Promise<void>(resolve => silent.listen({ host: "127.0.0.1", port: 0 }, () => resolve()));
  t.after(() => new Promise(done => silent.close(() => done(undefined))));
  const silentAddress = silent.address() as { port: number };
  const quiet = await readHostQuota({ home: dir, env: { ...p.env, HERDGATE_QUOTA_URL_CLAUDE: `http://127.0.0.1:${silentAddress.port}/claude`, HERDGATE_QUOTA_URL_CODEX: `http://127.0.0.1:${silentAddress.port}/codex` }, timeoutMs: 200, snapshot: () => ({}) });
  assert.deepEqual(quiet.accounts.filter(account => account.agent === "claude" || account.agent === "codex").map(account => account.why), ["timeout", "timeout"]);
});

test("an expired Claude token is an error with no call", async t => {
  const dir = home(t, { claudeExpiresAt: Date.now() - 1000 });
  const p = await urls(t, { "/claude": json(200, CLAUDE_BODY), "/codex": json(200, CODEX_BODY), "/zai": json(200, ZAI_BODY) });
  const quota = await readHostQuota({ home: dir, env: p.env, snapshot: () => ({}) });
  const claude = accountOf(quota, "claude");
  assert.deepEqual([claude.status, claude.why], ["error", "token-expired"]);
  assert.ok(!p.seen.some(s => s.path === "/claude"));
});

test("the guard removes every secret and the document carries no email", async t => {
  const dir = home(t);
  const p = await urls(t, { "/claude": json(200, CLAUDE_BODY), "/codex": json(200, CODEX_BODY), "/zai": json(200, ZAI_BODY) });
  const quota = await readHostQuota({ home: dir, env: p.env, snapshot: () => ({}) });
  const text = redactQuota(JSON.stringify(quota) + " " + FAKE.codex, quota);
  for (const secret of Object.values(FAKE)) assert.ok(!text.includes(secret), `no ${secret.slice(0, 10)} in the document`);
  assert.ok(text.includes("<redacted>"));
  assert.ok(!JSON.stringify(quota).includes("secrets"), "the secrets list is not serialized");
  assert.ok(!/@/.test(text));
  assert.equal(accountOf(quota, "pi:chiase").why, "no-quota-api");
});

test("a Pi pane's last provider is marked serving and reads first among the Pi accounts", async t => {
  const dir = home(t, { viaPi: true });
  const session = path.join(dir, "pi-session.jsonl");
  const filler = JSON.stringify({ message: { content: "x".repeat(70_000), role: "user" }, type: "message" }) + "\n";
  const last = JSON.stringify({ message: { provider: "chiase", role: "assistant" }, type: "message" }) + "\n";
  fs.writeFileSync(session, filler + last);
  const p = await urls(t, { "/claude": json(200, CLAUDE_BODY), "/codex": json(200, CODEX_BODY), "/zai": json(200, ZAI_BODY) });
  const quota = await readHostQuota({ home: dir, env: p.env, snapshot: () => ({ panes: [{ agent: "pi", agent_session: { kind: "path", value: session } }] }) });
  const pi = quota.accounts.filter(account => account.agent === "pi");
  assert.equal(pi[0].source, "pi:chiase", "the serving provider first");
  assert.equal(pi[0].serving, true);
  assert.equal(pi[0].status, "unknown-source", "serving does not make it readable");
  assert.ok(pi.slice(1).every(account => account.serving === false));
  assert.ok(pi.every(account => account.live === true));
});

function cliEnv(dir: string, p: { env: Record<string, string> }) {
  return { ...process.env, ...p.env, HOME: dir, USERPROFILE: dir, CODEX_HOME: path.join(dir, ".codex"), HERDGATE_HERDR_BIN: path.join(dir, "missing-herdr") };
}

test("--account limits provider calls and 429 backoff to one credential even on a shared endpoint", async t => {
  const dir = home(t, { viaPi: true });
  const p = await urls(t, { "/claude": json(429, {}), "/codex": json(429, {}), "/zai": json(429, {}) });
  const env = cliEnv(dir, p);
  const read = async (source: string) => {
    const { stdout } = await run(process.execPath, [BIN, "usage", "--account", source], { env });
    return JSON.parse(stdout).accounts;
  };
  assert.deepEqual(await read("missing"), []);
  assert.equal((await read("pi:chiase"))[0].why, "no-quota-api");
  assert.equal(p.seen.length, 0);
  const selected = await read("pi:openai-codex");
  assert.equal(selected.length, 1);
  assert.equal(selected[0].source, "pi:openai-codex");
  assert.equal(selected[0].why, "http-429");
  assert.equal((await read("pi:openai-codex"))[0].why, "backoff");
  assert.deepEqual(p.seen.map(s => [s.path, s.headers["chatgpt-account-id"]]), [["/codex", "fake-pi-account-0002"]]);
  const book = JSON.parse(fs.readFileSync(path.join(p.env.HERDGATE_STATE_DIR, "quota", "backoff.json"), "utf8"));
  assert.deepEqual(Object.keys(book.accounts), ["pi:openai-codex"]);
});

test("the CLI prints the document, narrows by --account, helps, and refuses a bad flag", async t => {
  const dir = home(t);
  const p = await urls(t, { "/claude": json(200, CLAUDE_BODY), "/codex": json(200, CODEX_BODY), "/zai": json(200, ZAI_BODY) });
  const env = cliEnv(dir, p);
  const all = await run(process.execPath, [BIN, "usage", "--pretty"], { env });
  const document = JSON.parse(all.stdout);
  assert.equal(document.accounts.length, 7);
  assert.equal(all.stderr, "");
  assert.equal(typeof document.herdgate, "string");
  assert.match(document.herdgate, /^\d+\.\d+\.\d+/);
  for (const secret of Object.values(FAKE)) assert.ok(!(all.stdout + all.stderr).includes(secret));
  const asJson = await run(process.execPath, [BIN, "usage", "--json"], { env });
  // promisified execFile rejects on a non-zero exit: reaching here is exit 0 (--json accepted).
  assert.deepEqual(JSON.parse(asJson.stdout).accounts.map((account: { source: string }) => account.source), document.accounts.map((account: { source: string }) => account.source));
  p.seen.length = 0;
  const one = await run(process.execPath, [BIN, "usage", "--account", "codex"], { env });
  assert.deepEqual(JSON.parse(one.stdout).accounts.map((account: { source: string }) => account.source), ["codex"]);
  assert.deepEqual(p.seen.map(s => s.path), ["/codex"]);
  const help = await run(process.execPath, [BIN, "usage", "--help"], { env });
  assert.match(help.stdout, /--account <source>/);
  assert.match(help.stdout, /credentials\s+to the configured quota endpoints/);
  for (const args of [["--bogus"], ["--account"], ["--account", "--pretty"], ["--account", "codex", "--account", "claude"], ["codex"]]) {
    await assert.rejects(run(process.execPath, [BIN, "usage", ...args], { env }), (error: { code: number }) => error.code !== 0);
  }
  assert.equal(p.seen.length, 1, "help and bad arguments do not contact providers");
});

