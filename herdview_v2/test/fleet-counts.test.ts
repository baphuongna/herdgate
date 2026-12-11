/*
 * D05 — số có mẫu số (`fleet-counts.ts`): host, máy herdr-core và máy SSH của Herdr là ba đơn vị;
 * thiếu mẫu số thì "chưa xác nhận", không bao giờ là 0; không cộng khác đơn vị. Không DOM.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  confirmedCount, hcMachineCount, herdrMachineCount, hostsConnected, type HcInventory,
} from "../src/lib/client/fleet-counts.ts";
import { herdrMachinesCount, herdrMachinesNotice } from "../src/lib/client/herdr-machines-state.ts";

test("host kết nối n/N: mẫu số chỉ hiện khi danh sách host đã xác nhận", () => {
  assert.deepEqual(hostsConnected(2, 3), { online: 2, known: 3 });
  assert.deepEqual(hostsConnected(2, null), { online: 2, known: null }, "the Gate has not answered: no denominator");
  assert.deepEqual(hostsConnected(2, Number.NaN), { online: 2, known: null });
  assert.deepEqual(hostsConnected(-1, 0), { online: 0, known: 0 }, "a negative count is not a count");
});

test("máy herdr-core n: chỉ khi mọi host online có kho hiện hành hoặc không có herdr-core; một host đang tra → chưa xác nhận", () => {
  const host = (online: boolean, hc: string, machines: number): HcInventory => ({ online, hc, machines });
  assert.equal(hcMachineCount([host(true, "current", 2), host(true, "current", 1)]), 3, "two hosts' herdr-core fleets, one unit");
  assert.equal(hcMachineCount([host(true, "current", 0), host(true, "unavailable", 0)]), 0, "a confirmed zero is a zero");
  assert.equal(hcMachineCount([host(false, "current", 5)]), null, "no host online: nothing is confirmed");
  assert.equal(hcMachineCount([host(true, "current", 1), host(true, "revalidating", 1)]), null, "one host still re-reading: the total is not confirmed");
  assert.equal(hcMachineCount([host(true, "pending", 1)]), null);
  assert.equal(hcMachineCount([]), null);
  // A host that is offline does not block the count of the ones online, and adds nothing to it.
  assert.equal(hcMachineCount([host(true, "current", 1), host(false, "revalidating", 4)]), 1);
});

test("máy SSH do Herdr lưu n: chỉ khi Herdr đã trả lời và không đang đọc", () => {
  assert.equal(herdrMachineCount(true, false, 4), 4);
  assert.equal(herdrMachineCount(true, false, 0), 0, "an answered empty list is a measured zero");
  assert.equal(herdrMachineCount(false, false, 0), null, "not answered: unconfirmed, not 0");
  assert.equal(herdrMachineCount(true, true, 0), null, "still reading: unconfirmed");
});

test("số chưa xác nhận không bao giờ bị vẽ thành 0", () => {
  assert.deepEqual(confirmedCount(null), { kind: "unconfirmed" });
  assert.deepEqual(confirmedCount(0), { kind: "n", value: 0 });
  assert.deepEqual(confirmedCount(3), { kind: "n", value: 3 });
});

test("mục Herdr machines: một lần đọc lỗi là 'chưa xác nhận', không phải 'không có máy nào'", () => {
  const online = { status: "online", hello: { backends: [{ backend: "tui", online: true }] } };
  const failed = { machines: 0, error: true, loading: false };
  assert.equal(herdrMachinesCount("ready", failed), null);
  assert.deepEqual(herdrMachinesNotice("ready", failed), { key: "herdr.notice.unconfirmed" });
  assert.deepEqual(herdrMachinesNotice("ready", { machines: 0, error: false, loading: false }), { key: "herdr.notice.count", n: 0 }, "answered and empty: a measured zero");
  assert.deepEqual(herdrMachinesNotice("ready", { machines: 0, error: false, loading: true }), { key: "herdr.notice.reading" });
  assert.deepEqual(herdrMachinesNotice("hidden", { machines: 0, error: false, loading: false }), { key: "herdr.notice.count", n: 0 });
});
