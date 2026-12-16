/*
 * HostQuota trên dây (protocol/quota.ts): đọc lại tài liệu của `herdgate usage` theo kiểu — cửa sổ hết số
 * thành null, trạng thái lạ thành error, giá trị không phải tài khoản trả null để người gọi nói "chưa đọc
 * được" thay vì bịa danh sách rỗng. Không mạng, không plugin.
 */
import assert from "node:assert/strict";
import { QUOTA_METHOD, toHostQuota } from "../src/lib/protocol/quota.ts";
import { test } from "node:test";

const DOCUMENT = {
  host: "lab",
  herdgate: "0.19.0",
  readAt: 1_800_000_000_000,
  accounts: [
    { source: "claude", agent: "claude", account: "", plan: "pro", status: "ok", why: null, retryAt: null, live: true, serving: false,
      windows: [{ id: "5h", label: "5h", usedPct: 56.1, resetsAt: 1_797_404_399_756, windowSeconds: null }] },
    { source: "pi:chiase", agent: "pi", account: "", plan: null, status: "unknown-source", why: "no-quota-api", retryAt: null, live: true, serving: true, windows: [] },
  ],
};

test("a document keeps its accounts, windows and flags", () => {
  const quota = toHostQuota(DOCUMENT);
  assert.ok(quota);
  assert.equal(quota.host, "lab");
  assert.equal(quota.herdgate, "0.19.0");
  assert.equal(quota.accounts.length, 2);
  assert.deepEqual(quota.accounts[0].windows, [{ id: "5h", label: "5h", usedPct: 56.1, resetsAt: 1_797_404_399_756, windowSeconds: null }]);
  assert.equal(quota.accounts[1].status, "unknown-source");
  assert.equal(quota.accounts[1].why, "no-quota-api");
  assert.equal(quota.accounts[1].serving, true);
});

test("a window without numbers keeps nulls; a status outside the five becomes error with a why", () => {
  const quota = toHostQuota({ ...DOCUMENT, accounts: [
    { source: "codex", agent: "codex", status: "weird", windows: [{ id: "wk", usedPct: "57", resetsAt: "soon" }] },
    { source: "x", agent: "pi", status: "error", windows: "not-a-list" },
  ] });
  assert.ok(quota);
  assert.deepEqual(quota.accounts[0].windows, [{ id: "wk", label: "wk", usedPct: null, resetsAt: null, windowSeconds: null }]);
  assert.deepEqual([quota.accounts[0].status, quota.accounts[0].why], ["error", "unknown-status"]);
  assert.deepEqual(quota.accounts[1].windows, []);
  assert.equal(quota.accounts[1].why, "unknown-status");
});

test("a value that is not a document is null — never an empty list", () => {
  assert.equal(toHostQuota(undefined), null);
  assert.equal(toHostQuota({ online: true }), null);
  assert.equal(toHostQuota({ accounts: "none" }), null);
  assert.equal(toHostQuota({ ...DOCUMENT, accounts: [...DOCUMENT.accounts, "garbage"] }), null);
  assert.equal(toHostQuota({ ...DOCUMENT, accounts: [] })?.accounts.length, 0);
});

test("the secrets list never crosses", () => {
  const withSecrets = Object.assign({ ...DOCUMENT }, { secrets: ["sk-fake"] });
  assert.ok(!JSON.stringify(toHostQuota(withSecrets)).includes("sk-fake"));
  assert.equal(QUOTA_METHOD, "usage.quota");
});
