// O9-6c (Bước 3b): phân trang và lọc Mốc qua Firefox, với bridge loopback chỉ đọc.
// node test/ui/insights-milestones-firefox.mjs [đường-dẫn-build-riêng]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { cursorOf, parseMilestoneCall, toMilestonePage } from "../../src/lib/protocol/milestones.ts";
import { FakeBackend } from "../helpers.ts";
import { firefox } from "./firefox.mjs";

const LIST = "milestone.list";
const BAN_DAU = { limit: 50 };
const CHUP = process.env.HV_INSIGHTS_MILESTONES_SHOTS ?? "/tmp/hv-o96c-shots";
const moc = (i) => {
  const kind = ["request", "verdict", "verify"][i % 3];
  const requestId = `aabbccdd-0000-4000-8000-${i.toString(16).padStart(12, "0")}`;
  return {
    at: new Date(Date.UTC(2026, 11, 8, 0, 0, -i)).toISOString(), kind,
    id: `${kind}:${requestId}`, hostId: "4107fb0e1a7c26d4", workflowId: "abcd",
    workerId: "aabbccdd-0000-4000-8000-000000000100", requestId,
    releaseId: null, sourceRef: null, status: null, label: null,
  };
};
const trangDau = Array.from({ length: 12 }, (_, i) => moc(i + 1));
// Hai dòng cho phần sheet (Bước 3c-2), vẫn qua `toMilestonePage` thật:
// - `release`: id phải đúng `rel_<7 hex>_<version>` — `rel_sua_0.16.11` KHÔNG qua `isReleaseId` và dòng sẽ bị
//   decoder bỏ im lặng, nên phép "mở đúng release" sẽ không chứng minh gì.
// - `request` mất id: `requestId: null` cũng bị `toMilestoneRow` bỏ (nó đòi id đúng dạng và id dòng = `${kind}:${id}`).
//   Dạng DUY NHẤT đi qua được decoder mà `sheetTargetOf` trả `null` là `requestId` hợp lệ + `workerId: null`.
const REL_DUNG = "rel_abc1234_0.16.11";
const REL_MOI = "rel_def5678_0.16.12";
const dongRelease = {
  at: "2026-12-07T23:58:00.000Z", kind: "release.recorded",
  id: `release.recorded:${REL_DUNG}:gate`, hostId: "4107fb0e1a7c26d4", workflowId: null,
  workerId: null, requestId: null, releaseId: REL_DUNG, sourceRef: null, status: null, label: "v0.16.11", environment: "gate",
};
const ID_MAT = "cccccccc-0000-4000-8000-0000000000aa";
const dongMatId = {
  at: "2026-12-07T23:57:00.000Z", kind: "request",
  id: `request:${ID_MAT}`, hostId: "4107fb0e1a7c26d4", workflowId: "abcd",
  workerId: null, requestId: ID_MAT, releaseId: null, sourceRef: null, status: null, label: null,
};
// Hai dòng chen vào CÙNG trang đầu nhưng cũ hơn mọi dòng kia (23:57/23:58 so với 23:59:59 trở về trước),
// nên thứ tự mới-nhất-trước là `trangDau` rồi hai dòng này.
const trangDay = [...trangDau, dongRelease, dongMatId];
// Con trỏ đi trên dây là `cursorOf`, đúng dạng `nextCursor` mà `toMilestonePage` chấp nhận — một chuỗi tự đặt
// như "c2" bị decoder chuẩn hoá về `null` và nút "Tải thêm" không bao giờ hiện, nên phép đếm RPC thành vô nghĩa.
const CON_TRO = cursorOf(trangDau.at(-1));
const trangSau = [trangDau.at(-1), ...Array.from({ length: 4 }, (_, i) => moc(i + 13))];
const trangDocLai = [moc(0), ...trangDau.slice(0, -1), dongRelease, dongMatId];
const idCua = (rows) => rows.map((row) => row.id);
const gop = [...trangDau, ...trangSau.slice(1), dongRelease, dongMatId];
const verdict = (rows) => rows.filter((row) => row.kind === "verdict");

/** Một bản ghi phát hành đúng §2, đủ để `whitelistReleaseRecord` và `readReleaseRecord` nhận. */
const banGhi = (releaseId, version) => ({
  schema: "herdgate.release-proof.v1",
  releaseId,
  repo: { origin: "https://example.invalid/herdgate", commit: (version === "0.16.11" ? "a" : "d").repeat(40), tag: `v${version}`, package: "herdview", version },
  firstRecordedAt: "2026-12-08T00:00:00.000Z",
  updatedAt: "2026-12-08T00:00:00.000Z",
  steps: [{ step: "bump", status: "pass", at: "2026-12-08T00:00:00.000Z", durationMs: 10, source: { kind: "git", ref: `commit ${(version === "0.16.11" ? "a" : "d").repeat(7)}` } }],
  deploys: [],
});
/** Report tối thiểu cho sheet của dòng verdict — chỉ đủ để sheet không rơi vào `error`. */
const reportCua = (requestId) => ({
  requestId, phase: "settled", outcome: "reply", reply: `REPLY ${requestId}`, truncated: false,
  errorClass: null, progress: null, verdict: null, verification: null,
  tree: { branch: "main", headAtStart: null, headAtEnd: null, dirtyAtEnd: false }, usage: null,
});

function tuiGia() {
  const tui = new FakeBackend("tui");
  const rpc = tui.rpc.bind(tui);
  const pane = { pane_id: "main", label: "Main pane", workspace_id: "w", tab_id: "t", agent_status: "working" };
  const snapshot = { focused_pane_id: "main", panes: [pane], workspaces: [{ workspace_id: "w", label: "Fixture" }], tabs: [{ workspace_id: "w", tab_id: "t", label: "Fixture" }] };
  tui.trangDaTra = [];
  tui.docLai = false;
  tui.rpc = async (method, params, scope) => {
    tui.rpcResult = method === "session.snapshot" ? { snapshot } : method === "pane.read" ? { text: "Fixture\r\n$ " } : {};
    const recorded = await rpc(method, params, scope);
    // `release.read` trả KHOÁ `record`, không phải `records`: đọc đúng MỘT release. Trả thêm một bản ghi mồi
    // bên cạnh để "mở nhầm release" đo được.
    if (method === "release.read") {
      assert.ok(params?.releaseId === REL_DUNG || params?.releaseId === REL_MOI, `release.read cho id lạ: ${params?.releaseId}`);
      return { ok: true, record: banGhi(params.releaseId, params.releaseId === REL_DUNG ? "0.16.11" : "0.16.12") };
    }
    if (method === "agents.report") return reportCua(params.requestId);
    if (method !== LIST) return recorded;
    const call = parseMilestoneCall(method, params);
    assert.ok(call.cursor === undefined || call.cursor === CON_TRO, `con trỏ lạ: ${call.cursor}`);
    const rows = call.cursor === CON_TRO ? trangSau : tui.docLai ? trangDocLai : trangDay;
    const page = toMilestonePage({
      ok: true, rows, nextCursor: call.cursor === CON_TRO ? null : CON_TRO,
      asOf: "2026-12-08T00:01:00.000Z", source: { agents: { workers: 1, reports: 16, skipped: 0 } },
    });
    assert.ok(page.ok);
    assert.deepEqual(idCua(page.rows), idCua(rows), "decoder không được bỏ dòng fixture");
    tui.trangDaTra.push(page);
    return page;
  };
  return tui;
}

const sel = (name) => `[data-testid="${name}"]`;
const KHOI = sel("ins-milestones");
const DONG = `${sel("ins-milestones-list")} ${sel("ins-milestones-row")}`;
const THEM = sel("ins-milestones-more");
const LAI = sel("ins-milestones-reread");
const NHOM = `${sel("ins-milestones-group")} [role="radio"]`;
const loi = [];
const thieu = [];
async function check(muc, doKiem) {
  try { console.log(`${muc}: ${JSON.stringify(await doKiem())}`); }
  catch (error) {
    loi.push(error);
    console.error(`${muc}: FAIL — ${error.message}`);
  }
}
/** Một thiếu hụt đo được: in ra cùng số đo, không nuốt thành "xanh". */
function gap(ten, soDo) {
  thieu.push({ ten, soDo });
  console.log(`GAP ${ten}: ${JSON.stringify(soDo)}`);
}
const loiGoi = (tui) => tui.rpcCalls.filter(({ method }) => method === LIST).map(({ params }) => params);
const idDaVe = (p) => p.eval((s) => [...document.querySelectorAll(s)].map((el) => el.getAttribute("data-id")), DONG);
async function doiDong(p, rows) {
  const ids = idCua(rows);
  await p.until((s, n, first) => {
    const els = document.querySelectorAll(s);
    return els.length === n && els[0]?.getAttribute("data-id") === first;
  }, `${ids.length} dòng, đầu dây ${ids[0]}`, 10_000, DONG, ids.length, ids[0]);
  assert.deepEqual(await idDaVe(p), ids);
}
async function moMoc(p, gon, tui) {
  await p.until(() => !!document.querySelector("button"), "app sẵn sàng", 12_000);
  if (gon) {
    await p.click('[aria-label="Herdview menu"]');
    await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.innerText?.trim() === "Insights"), "menu Insights");
    await p.textClick("Insights", '[role="menuitem"]');
  } else {
    await p.textClick("Insights", '[role="radio"]');
  }
  await p.until(() => [...document.querySelectorAll('[role="tab"]')].some((el) => el.innerText?.trim() === "Milestones"), "tab Milestones", 10_000);
  // Tab chưa mở thì chưa đọc: mốc là việc của tab Mốc, không phải của Insights.
  assert.deepEqual(loiGoi(tui), [], "chưa mở tab Mốc thì chưa được đọc `milestone.list`");
  await p.textClick("Milestones", '[role="tab"]');
  await doiDong(p, trangDay);
}
async function chup(p, ten) {
  // Ảnh chụp sau khi dây chững lại: bỏ qua animation vào của danh sách và của khung, nếu không ảnh
  // là một khung hình giữa đường và không chứng minh được gì về trạng thái đã đứng yên.
  await sleep(1300);
  const path = resolve(CHUP, ten);
  await writeFile(path, await p.screenshot());
  console.log(`ảnh: ${path}`);
}

/**
 * Đo vùng đích của nút chép ở MỘT dòng: đi từ tâm ra tới khi con trỏ rời khỏi nút, nên `::before`
 * của `RowAction` (mở 2 px mỗi chiều trên khung cảm ứng) được tính đúng như tay người chạm. `hit`
 * `[0,0]` nghĩa là tâm không bấm trúng nút — lỗi thật, không phải "không đo được".
 * (Thân hàm phải tự đủ: `page.eval` chỉ gửi đi thân cùng tham số JSON.)
 */
const doNutChepMotDong = (p, index) => p.eval((dong, i) => {
  const vuong = (nut) => {
    const r = nut.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
    if (!document.elementFromPoint(cx, cy)) return null;
    const on = (x, y) => { const h = document.elementFromPoint(x, y); return h === nut || nut.contains(h); };
    if (!on(cx, cy)) return [0, 0];
    let l = cx, rt = cx, t = cy, b = cy;
    while (on(l - 1, cy) && cx - l < 60) l--;
    while (on(rt + 1, cy)) rt++;
    while (on(cx, t - 1) && cy - t < 60) t--;
    while (on(cx, b + 1)) b++;
    return [rt - l + 1, b - t + 1];
  };
  const row = [...document.querySelectorAll(dong)][i];
  const nut = row.querySelector('[data-testid="ins-milestones-copy"]');
  if (!nut) return { i, co: false };
  const list = document.querySelector('[data-testid="ins-milestones-list"]').getBoundingClientRect();
  const r = nut.getBoundingClientRect();
  return {
    i, co: true,
    ngoai: r.left < list.left || r.right > list.right || r.top < list.top || r.bottom > list.bottom,
    box: [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10],
    hit: vuong(nut),
  };
}, DONG, index);

/** Các dòng đang thấy, không sát mép khối danh sách: `::before` của `RowAction` mở 2 px mỗi chiều, nên một
 * dòng sát mép bị chính khối cuộn cắt — đó là chuyện của khối cuộn (như ux-frame), không phải của nút. */
const dongDoDuoc = (p) => p.eval((dong) => {
  const list = document.querySelector('[data-testid="ins-milestones-list"]').getBoundingClientRect();
  return [...document.querySelectorAll(dong)].flatMap((row, i) => {
    const r = row.getBoundingClientRect();
    const trong = r.top >= list.top + 3 && r.bottom <= list.bottom - 3 && r.top >= 3 && r.bottom <= innerHeight - 3;
    return trong ? [{ i, x: Math.round(r.left + 24), y: Math.round(r.top + r.height / 2) }] : [];
  });
}, DONG);

/** Kiểm cứng nút chép trên các dòng đang thấy; `hover` rê vào từng dòng trước khi đo (chuột). */
async function kiemNutChep(p, toiThieu, kho, { hover = false } = {}) {
  const dong = await dongDoDuoc(p);
  assert.ok(dong.length > 0, `${kho}: phải có ít nhất một dòng không sát mép để đo`);
  const so = [];
  for (const { i, x, y } of dong) {
    if (hover) await p.hover({ x, y });
    so.push(await doNutChepMotDong(p, i));
  }
  const thieu = so.filter((s) => !s.co || s.ngoai || s.hit === null || s.hit[0] < toiThieu || s.hit[1] < toiThieu);
  console.log(`  nút chép @${kho}: đo ${so.length}/${dong.length} dòng, tối thiểu ${toiThieu}; ví dụ ${JSON.stringify(so[0])}`);
  assert.equal(so.filter((s) => !s.co).length, 0, `${kho}: mỗi dòng phải có nút chép`);
  assert.equal(so.filter((s) => s.ngoai).length, 0, `${kho}: nút chép nằm ngoài khối danh sách`);
  assert.deepEqual(thieu, [], `${kho}: nút chép dưới ${toiThieu}×${toiThieu} hoặc tâm không bấm trúng`);
  return { kho, doDuoc: so.length, toiThieu, hit: so.map((s) => s.hit) };
}
async function trenFirefox(dist, preset, size, kiem) {
  const tui = tuiGia();
  const bridge = createBridge({ core: new HerdviewCore({ backends: [tui] }), dist, vendor: dist, scope: "read", loopback: true, token: null });
  let browser;
  try {
    bridge.server.listen(0, "127.0.0.1");
    await once(bridge.server, "listening");
    browser = await firefox({ preset });
    const p = await browser.page(`http://127.0.0.1:${bridge.server.address().port}/`, size);
    await moMoc(p, preset === "phone", tui);
    await kiem(p, tui, bridge);
  } finally {
    // (5) đã đóng bridge; đóng lần nữa phải là chuyện không xảy ra, nhưng dọn dẹp không được ném.
    try { await browser?.close(); } finally { try { bridge.close(); } catch { /* đã đóng ở (5) */ } }
  }
}

async function mayTinh(p, tui, bridge) {
  await chup(p, "desktop-1440x900.png");
  await check("(i) mount", async () => {
    const calls = loiGoi(tui);
    const dong = (await idDaVe(p)).length;
    console.log(`  RPC mount: ${JSON.stringify(calls)}; dòng: ${dong}`);
    assert.deepEqual(calls, [BAN_DAU]);
    // Dây đã sắp mới nhất trước, nên so theo tập id chứ không theo thứ tự fixture.
    assert.deepEqual(new Set(idCua(tui.trangDaTra[0].rows)), new Set(idCua(trangDay)));
    return { rpc: calls.length, params: calls[0], dong };
  });
  await check("(iii) Tải thêm", async () => {
    const truoc = loiGoi(tui).length;
    const nut = await p.eval((s) => !!document.querySelector(s), THEM);
    console.log(`  trước khi bấm: nextCursor=${JSON.stringify(tui.trangDaTra[0].nextCursor)}; có nút=${nut}`);
    assert.equal(tui.trangDaTra[0].nextCursor, CON_TRO, "con trỏ trang 1 phải qua được decoder thật");
    assert.equal(nut, true, "còn trang sau thì phải có nút Tải thêm");
    await p.click(THEM);
    await doiDong(p, gop);
    const them = loiGoi(tui).slice(truoc);
    const conNut = await p.eval((s) => !!document.querySelector(s), THEM);
    assert.deepEqual(them, [{ limit: 50, cursor: CON_TRO }]);
    assert.equal(tui.trangDaTra[1].nextCursor, null);
    assert.equal(conNut, false, "nextCursor null thì không còn nút Tải thêm");
    return { rpcThem: them.length, params: them[0], dong: (await idDaVe(p)).length, conNut };
  });
  await check("(ii) góc ranh", async () => {
    const ids = await idDaVe(p);
    console.log(`  dòng=${ids.length}; id riêng=${new Set(ids).size}; lặp ở ranh=${trangSau[0].id}`);
    assert.equal(ids.length, 18, "12 + 2 + 5 − 1 (hai dòng sheet chen vào dây)");
    assert.equal(new Set(ids).size, 18);
    assert.deepEqual(ids, idCua(gop));
    return { dong: ids.length, idRieng: new Set(ids).size };
  });
  await check("(iv) lọc cục bộ", async () => {
    const truoc = loiGoi(tui).length;
    const ids = await idDaVe(p);
    const dangCo = ids.length === gop.length ? gop : trangDay;
    await p.textClick("Verdict", NHOM);
    await doiDong(p, verdict(dangCo));
    await sleep(300); // Cửa sổ cho khẳng định âm: đổi nhóm không được sinh RPC nào.
    const them = loiGoi(tui).slice(truoc);
    const sau = (await idDaVe(p)).length;
    assert.notEqual(sau, ids.length);
    assert.deepEqual(them, []);
    await p.textClick("All", NHOM);
    await doiDong(p, dangCo);
    assert.deepEqual(loiGoi(tui).slice(truoc), []);
    return { rpcThem: them.length, dongTruoc: ids.length, dongSau: sau };
  });
  await check("(v) Kiểm lại", async () => {
    const truoc = loiGoi(tui).length;
    const soDong = (await idDaVe(p)).length;
    tui.docLai = true;
    await p.click(LAI);
    await doiDong(p, trangDocLai);
    const them = loiGoi(tui).slice(truoc);
    assert.deepEqual(them, [BAN_DAU]);
    assert.equal((await idDaVe(p)).length, trangDocLai.length, "kiểm lại thay dây, không nối thêm");
    return { rpcThem: them.length, params: them[0], dongTruoc: soDong, dongSau: (await idDaVe(p)).length, dauMoi: trangDocLai[0].id };
  });
  // ---------------- Bước 3c-2: sheet đúng ID, Esc, ngoại tuyến ----------------
  const RQS = sel("review-request");
  const CHECKLIST = sel("release-checklist");
  const GONE = sel("ins-milestones-gone");
  const bamDong = async (id) => {
    // Bấm BẰNG CON TRỎ THẬT vào nút mở của dòng (`<li title=ISO data-id>`): `el.click()` lập trình không
    // dời focus trong Firefox, nên phép kiểm "Esc trả focus về dòng" sẽ đo nhầm thứ do chính harness tạo ra.
    const at = await p.eval((s, want) => {
      const li = [...document.querySelectorAll(s)].find((el) => el.getAttribute("data-id") === want);
      const nut = li?.querySelector(".hv-row__pick");
      if (!nut) return null;
      nut.scrollIntoView({ block: "center", behavior: "instant" });
      const r = nut.getBoundingClientRect();
      return { x: Math.round(r.left + Math.min(40, r.width / 2)), y: Math.round(r.top + r.height / 2) };
    }, DONG, id);
    assert.ok(at, `không tìm thấy nút mở của dòng ${id}`);
    await p.clickAt(at);
  };
  const dongDuocChon = () => p.eval(() => {
    const el = document.activeElement;
    return { tag: el?.tagName ?? null, testid: el?.getAttribute("data-testid") ?? null, cls: String(el?.className ?? "").split(" ")[0] || null,
      trongDong: !!el?.closest?.('[data-testid="ins-milestones-row"]'), id: el?.closest?.('[data-testid="ins-milestones-row"]')?.getAttribute("data-id") ?? null };
  });

  await check("(1) dòng release mở đúng release", async () => {
    const truoc = tui.rpcCalls.filter(({ method }) => method === "release.read").length;
    await bamDong(dongRelease.id);
    await p.until((s) => !!document.querySelector(s), "checklist của release", 10_000, CHECKLIST);
    const doc = await p.eval((s, id) => {
      const el = document.querySelector(s);
      const body = document.querySelector('[role="dialog"]')?.textContent ?? document.body.textContent;
      return { dataRelease: el?.getAttribute("data-release") ?? null, idText: document.querySelector('[data-testid="release-id"]')?.textContent ?? null, coMoi: body.includes(id) };
    }, CHECKLIST, REL_MOI);
    const goi = tui.rpcCalls.filter(({ method }) => method === "release.read").slice(truoc).map(({ params }) => params);
    console.log(`  release.read: ${JSON.stringify(goi)}; data-release=${doc.dataRelease}; release-id=${JSON.stringify(doc.idText)}; có chữ của release mồi=${doc.coMoi}`);
    assert.deepEqual(goi, [{ releaseId: REL_DUNG }], "release.read phải mang ĐÚNG releaseId của dòng, không phải bản mồi");
    assert.equal(doc.dataRelease, REL_DUNG);
    assert.equal(doc.idText, REL_DUNG);
    assert.equal(doc.coMoi, false, `không được có chữ/id của ${REL_MOI}`);
    return { rpc: goi.length, params: goi[0], dataRelease: doc.dataRelease, coMoi: doc.coMoi };
  });

  await check("(4a) Esc đóng sheet release, focus về dòng", async () => {
    await p.key("\uE00C");
    await p.until((s) => !document.querySelector(s), "sheet release đã đóng", 6_000, CHECKLIST);
    const active = await dongDuocChon();
    console.log(`  activeElement: ${JSON.stringify(active)}`);
    if (!(active.trongDong && active.id === dongRelease.id)) {
      gap("Esc trả focus về dòng đã chọn", active);
    }
    return { dong: active.id, trongDong: active.trongDong };
  });

  await check("(2) dòng verdict mở đúng request", async () => {
    const line = gop.find((row) => row.kind === "verdict");
    const truoc = tui.rpcCalls.filter(({ method }) => method === "agents.report").length;
    await bamDong(line.id);
    await p.until((s) => !!document.querySelector(s), "sheet review", 10_000, RQS);
    const doc = await p.eval((s) => ({
      request: document.querySelector(s)?.getAttribute("data-request") ?? null,
      note: !!document.querySelector('[data-testid="review-request-note"]'),
      noteText: document.querySelector('[data-testid="review-request-note"]')?.textContent ?? null,
      coChecklist: !!document.querySelector('[data-testid="release-checklist"]'),
      // Một dòng mốc không mang giao/kiểm/phán quyết: in chúng ở đây là nói ngược lại mốc đã mở sheet.
      facts: [...document.querySelectorAll('[data-fact]')].map((el) => el.getAttribute("data-fact")),
    }), RQS);
    await p.until((s) => !document.querySelector(s), "report đã đọc xong", 6_000, sel("review-request-loading")).catch(() => {});
    const goi = tui.rpcCalls.filter(({ method }) => method === "agents.report").slice(truoc).map(({ params }) => params);
    console.log(`  agents.report: ${JSON.stringify(goi)}; data-request=${doc.request}; note=${doc.note}`);
    assert.deepEqual(goi, [{ id: line.workerId, requestId: line.requestId }], "agents.report phải mang ĐÚNG hai id của dòng");
    assert.equal(doc.request, line.requestId);
    assert.equal(doc.note, true, "phải có review-request-note");
    assert.equal(doc.coChecklist, false, "sheet request không được chứa checklist phát hành");
    assert.deepEqual(doc.facts, [], "sheet mở từ mốc KHÔNG in ba dữ kiện: note thay chúng");
    console.log(`  data-fact trong sheet: ${JSON.stringify(doc.facts)}`);
    return { rpc: goi.length, params: goi[0], request: doc.request, note: doc.note, facts: doc.facts.length };
  });

  await check("(4b) Esc đóng sheet review, focus về dòng", async () => {
    await p.key("\uE00C");
    await p.until((s) => !document.querySelector(s), "sheet review đã đóng", 6_000, RQS);
    const active = await dongDuocChon();
    console.log(`  activeElement: ${JSON.stringify(active)}`);
    const line = gop.find((row) => row.kind === "verdict");
    if (!(active.trongDong && active.id === line.id)) gap("Esc trả focus về dòng đã chọn", active);
    return { dong: active.id, trongDong: active.trongDong };
  });

  await check("(3) dòng mất id: nguồn không truy xuất được", async () => {
    const truoc = tui.rpcCalls.filter(({ method }) => method === "release.read" || method === "agents.report").length;
    await bamDong(dongMatId.id);
    await p.until((s) => !!document.querySelector(s), "sheet nguồn không truy xuất được", 10_000, GONE);
    const doc = await p.eval((g, r, c) => {
      const body = document.querySelector(g)?.textContent ?? "";
      return { chu: body.includes("This source cannot be retrieved."), coRequest: !!document.querySelector(r), coChecklist: !!document.querySelector(c) };
    }, GONE, RQS, CHECKLIST);
    await sleep(300); // cửa sổ cho khẳng định âm: không được đọc gì thêm
    const goi = tui.rpcCalls.filter(({ method }) => method === "release.read" || method === "agents.report").slice(truoc);
    console.log(`  chữ đúng=${doc.chu}; review-request=${doc.coRequest}; checklist=${doc.coChecklist}; RPC thêm=${goi.length}`);
    assert.equal(doc.chu, true, 'phải thấy "This source cannot be retrieved."');
    assert.equal(doc.coRequest, false, "không được mở review-request");
    assert.equal(doc.coChecklist, false, "không được mở checklist");
    assert.deepEqual(goi, [], "dòng mất id không được đọc gì");
    return { chu: doc.chu, coRequest: doc.coRequest, coChecklist: doc.coChecklist, rpcThem: goi.length };
  });

  await check("(4c) Esc đóng sheet 'gone', focus về dòng", async () => {
    await p.key("\uE00C");
    await p.until((s) => !document.querySelector(s), "sheet gone đã đóng", 6_000, GONE);
    const active = await dongDuocChon();
    console.log(`  activeElement: ${JSON.stringify(active)}`);
    if (!(active.trongDong && active.id === dongMatId.id)) gap("Esc trả focus về dòng đã chọn", active);
    return { dong: active.id, trongDong: active.trongDong };
  });

  await check("(vi) nút chép @1440", async () => {
    // Trên chuột, hành động của dòng chỉ hiện khi rê vào dòng — đó là thiết kế, và vẫn phải bấm được.
    const so = await kiemNutChep(p, 24, "1440", { hover: true });
    return so;
  });

  await check("(5) ngoại tuyến: giữ dây, +0 RPC", async () => {
    const ids = await idDaVe(p);
    const truoc = tui.rpcCalls.filter(({ method }) => method === LIST).length;
    await p.eval(() => { window.dispatchEvent(new Event("offline")); Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }); });
    // Rút bridge thật: `bridge.close()` ngắt socket (⇒ phiên xuống `offline`) — `server.close()` chỉ
    // ngừng nhận kết nối mới và giữ socket đang mở, nên phiên vẫn `online` và phép kiểm thành vô nghĩa.
    bridge.close();
    await p.until((s) => !!document.querySelector(s), "dòng 'đã quan sát lúc …' hiện ra", 20_000, sel("ins-milestones-stale"));
    const conLai = await idDaVe(p);
    const conThem = await p.eval((s) => !!document.querySelector(s), THEM);
    if (conThem) await p.click(THEM);
    if (await p.eval((s) => !!document.querySelector(s), LAI)) await p.click(LAI);
    await p.textClick("Verdict", NHOM);
    await sleep(400);
    const goi = tui.rpcCalls.filter(({ method }) => method === LIST).slice(truoc);
    const sauLoc = (await idDaVe(p)).length;
    console.log(`  dòng trước=${ids.length} sau=${conLai.length}; có nút Tải thêm=${conThem}; lọc còn=${sauLoc}; RPC thêm=${goi.length}`);
    assert.deepEqual(conLai, ids, "12+ dòng đã đọc vẫn còn nguyên");
    assert.deepEqual(goi, [], "ngoại tuyến: không một lần đọc nào");
    assert.ok(sauLoc < conLai.length, "lọc vẫn chạy cục bộ khi ngoại tuyến");
    return { dong: conLai.length, rpcThem: goi.length, sauLoc };
  });

}

async function dienThoai(p, tui, bridge) {
  await chup(p, "phone-390x844.png");
  await check("(vi) nút chép @390", async () => {
    // Khung cảm ứng: hành động của dòng hiện sẵn, không cần rê (không có rê trên điện thoại).
    return kiemNutChep(p, 44, "390");
  });
  await check("(vi) hình học 390×844", async () => {
    const soDo = await p.eval((s, dong) => {
      const khoi = document.querySelector(s);
      const list = document.querySelector('[data-testid="ins-milestones-list"]');
      // Vùng chạm thật: đi từ tâm ra tới khi con trỏ rời khỏi phần tử (kiểu ux-frame), nên một `::before`
      // mở rộng, một hộp bị cắt hay một nút nằm ngoài khung đều lộ đúng số đo. Không cuộn: cuộn khối danh
      // sách sẽ dịch chính phần tử đang đo và làm số đo không còn là "như đang thấy".
      const hit = (el) => {
        const r = el.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        if (cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight) return null;
        if (!document.elementFromPoint(cx, cy)) return null;
        const on = (x, y) => { const h = document.elementFromPoint(x, y); return h === el || el.contains(h); };
        let l = cx, rt = cx, t = cy, b = cy;
        while (on(l - 1, cy) && cx - l < 60) l--;
        while (on(rt + 1, cy)) rt++;
        while (on(cx, t - 1) && cy - t < 60) t--;
        while (on(cx, b + 1) && b - cy < 60) b++;
        return [Math.round((rt - l + 1) * 10) / 10, Math.round((b - t + 1) * 10) / 10];
      };
      const ten = (el) => el.getAttribute("data-testid") ?? (el.getAttribute("role") === "radio" ? "ins-milestones-group" : el.className.split(" ")[0]);
      const gom = (ds) => {
        const out = {};
        for (const el of ds) {
          const k = ten(el);
          const do_ = hit(el);
          out[k] = do_ === null ? { n: (out[k]?.n ?? 0) + 1, ngoaiKhung: true } : out[k] ? { n: out[k].n + 1, w: Math.min(do_[0], out[k].w), h: Math.min(do_[1], out[k].h) } : { n: 1, w: do_[0], h: do_[1] };
        }
        return out;
      };
      const bo = (el) => { const r = el.getBoundingClientRect(); return { rong: Math.round(r.width * 10) / 10, trai: Math.round(r.left * 10) / 10, phai: Math.round(r.right * 10) / 10 }; };
      const srOnly = [...document.querySelectorAll(".hv-sr-only")].map((el) => { const r = el.getBoundingClientRect(); return [r.width, r.height]; });
      // Gộp mọi nút trong khối, KỂ CẢ dòng sát mép khối cuộn: con số ở đây nhỏ hơn số đo cứng phía trên
      // (dòng đầu/cuối bị mép khối cắt 2 px) — đọc `nút chép @390` là số có thẩm quyền.
      return {
        viewport: [innerWidth, innerHeight], coarse: matchMedia("(pointer: coarse)").matches,
        tranNgang: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        dieuKhien: gom([...khoi.querySelectorAll('button, [role="radio"]')].filter((el) => el.getClientRects().length)),
        srOnly,
      };
    }, KHOI, DONG);
    console.log(`  số đo: ${JSON.stringify(soDo)}`);
    assert.deepEqual(soDo.viewport, [390, 844]);
    assert.equal(soDo.coarse, true);
    assert.ok(soDo.tranNgang <= 1, `tràn ngang ${soDo.tranNgang}px`);
    assert.deepEqual(soDo.srOnly.filter(([w, h]) => w > 1 || h > 1), [], ".hv-sr-only vượt 1px");
    // Bộ lọc và hai nút chân khối: gate cứng. Chân khối nằm dưới dây nên phải cuộn khung tới mới đo được.
    await p.eval((s) => document.querySelector(s).scrollIntoView({ block: "center", behavior: "instant" }), LAI);
    const chan = await p.eval((s, t) => {
      const hit = (el) => {
        const r = el.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        if (!document.elementFromPoint(cx, cy)) return [0, 0];
        const on = (x, y) => { const h = document.elementFromPoint(x, y); return h === el || el.contains(h); };
        let l = cx, rt = cx, top = cy, bot = cy;
        while (on(l - 1, cy) && cx - l < 60) l--;
        while (on(rt + 1, cy)) rt++;
        while (on(cx, top - 1) && cy - top < 60) top--;
        while (on(cx, bot + 1) && bot - cy < 60) bot++;
        return [Math.round((rt - l + 1) * 10) / 10, Math.round((bot - top + 1) * 10) / 10];
      };
      return [t, ...(document.querySelector(s) ? [hit(document.querySelector(s))] : [])];
    }, LAI, "ins-milestones-reread");
    console.log(`  chân khối: ${JSON.stringify(chan)}`);
    assert.ok(chan[1][0] >= 44 && chan[1][1] >= 44, `nút Kiểm lại dưới 44×44: ${JSON.stringify(chan[1])}`);
    const cum = ["ins-milestones-group"];
    const nho = Object.entries(soDo.dieuKhien).filter(([k, v]) => cum.includes(k) && (v.w < 44 || v.h < 44));
    assert.deepEqual(nho, [], `bộ lọc dưới 44×44px: ${JSON.stringify(nho)}`);
    // Hai chỗ dưới đây là lỗi CSS của src (không phải của suite): đo, in số, không tự sửa, không nuốt.
    // Mặt dòng: 44×44 trên coarse là luật của kit (`Row` mở vùng chạm 2 px vào rãnh hai bên). Chỉ đo dòng nằm
    // trọn trong khung nhìn của khối cuộn — dòng bị mép cuộn che là chuyện của khối cuộn, không phải của dòng.
    const matDong = await p.eval(() => {
      const list = document.querySelector('[data-testid="ins-milestones-list"]');
      const lr = list.getBoundingClientRect();
      const hit = (el) => {
        const r = el.getBoundingClientRect();
        const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
        const on = (x, y) => { const h = document.elementFromPoint(x, y); return h === el || el.contains(h); };
        let l = cx, rt = cx, t = cy, b = cy;
        while (on(l - 1, cy) && cx - l < 60) l--;
        while (on(rt + 1, cy)) rt++;
        while (on(cx, t - 1) && cy - t < 60) t--;
        while (on(cx, b + 1) && b - cy < 60) b++;
        return [Math.round((rt - l + 1) * 10) / 10, Math.round((b - t + 1) * 10) / 10];
      };
      const all = [...document.querySelectorAll('[data-testid="ins-milestones-row"] button.hv-row__pick')];
      const inView = all.filter((el) => { const r = el.getBoundingClientRect(); return r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5; });
      return { tatCa: all.length, doDuoc: inView.length, nho: inView.map(hit).filter(([w, h]) => w < 44 || h < 44).slice(0, 3), viDu: inView.slice(0, 3).map(hit) };
    });
    console.log(`  mặt dòng @390: ${JSON.stringify(matDong)}`);
    assert.ok(matDong.doDuoc >= 3, `quá ít dòng nằm trọn trong khối cuộn để đo: ${matDong.doDuoc}`);
    assert.deepEqual(matDong.nho, [], `mặt dòng dưới 44×44: ${JSON.stringify(matDong.nho)}`);
    return { tranNgang: soDo.tranNgang, dieuKhien: soDo.dieuKhien, matDong };
  });
}

const scratch = process.argv[2] ? null : await mkdtemp("/tmp/hv-o96c-build-");
try {
  const dist = resolve(process.argv[2] ?? scratch);
  if (scratch !== null) {
    execFileSync("npx", ["--no-install", "vite", "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "warn"], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)), stdio: "inherit", timeout: 300_000,
    });
  }
  await mkdir(CHUP, { recursive: true });
  await trenFirefox(dist, "desktop", { width: 1440, height: 900 }, mayTinh);
  await trenFirefox(dist, "phone", { width: 390, height: 844 }, dienThoai);
  if (thieu.length > 0) {
    console.log(`\nGAP (lỗi src, chưa sửa): ${thieu.length}`);
    for (const { ten, soDo } of thieu) console.log(`- ${ten}: ${JSON.stringify(soDo)}`);
  }
  assert.equal(loi.length, 0, `${loi.length} mục chưa đạt`);
  console.log(`\nO9-6c Firefox: mount 1 lần đọc (${trangDay.length} dòng), con trỏ trang sau đúng, khử lặp ở ranh, lọc 0 RPC, kiểm lại thay dây, sheet đúng ID (release/request/nguồn không truy xuất được), ngoại tuyến 0 RPC; 390×844 không tràn ngang, ${thieu.length} thiếu hụt src đo được.`);
} finally {
  if (scratch !== null) await rm(scratch, { recursive: true, force: true });
}
