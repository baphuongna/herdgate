# D1 — findings trước khi sửa (đo 08/12, Node 22.23.5, env sạch)

Nền [Đ]: `node --test "test/*.test.ts"` trong `herdview/` → **1075 tests / 1072 pass / 2 fail / 1 skip**, khớp brief.

Hai test đỏ, cùng một hình dạng: **khang định cũ mô tả hành vi trước 03/12**, còn mã đã đổi chủ đích ngày 03/12.
Không test nào lộ ra lỗi mã. Chi tiết từng test ở dưới.

---

## 1. `test/hc-backend-robust.test.ts:138` — "a failed reopen of the events stream …"

### (a) Test mô phỏng gì

`startFakeCore` (`:139-149`): `events.subscribe` lần đầu trả `{channel: 10}` rồi đóng channel ngay; mọi lần sau trả
`error {kind:"unavailable", message:"herdr-core is down"}`. Backend thật `HcBackend` trên socket thật, một listener.

Test gọi `await backend.subscribe("A", [], …)` (`:154`) rồi `await until(heard có subscribe_failed, 15_000)` (`:156`).

### (b) Mã hiện tại làm gì

- `adapter/hc-backend.ts:120-124` — `subscribe()` đăng ký listener rồi `await this.#ensureSubscription()`; promise của
  lần mở **đầu tiên** là thứ test đang await.
- `adapter/hc-backend.ts:127-132` — `#ensureSubscription()` dùng chung một promise đang mở.
- `adapter/hc-backend.ts:146-177` — `#openSubscription()` thử 6 lần (`attempt >= 5` → `throw`), backoff 300 ms × (n+1):
  0.3+0.6+0.9+1.2+1.5 = 4.5 s rồi ném.
- `adapter/hc-backend.ts:135-144` — `#reopenSubscription()` bắt lỗi đó và `#failListeners` gửi `subscribe_failed` cho
  **mọi** listener, thông điệp cố định (`herdr-core events stream unavailable`), chi tiết chỉ vào log.

Đo [Đ] với fixture y hệt test (`/tmp/d1probe/repro2.mjs`):

```
subscribe REJECTED @ 4556 ms: HcError unavailable herdr-core is down
opens: 6
after 7s: opens: 6 heard: []
```

Tức là: **cửa sổ test luôn thua cuộc đua.** `await backend.subscribe` ném ở 4,56 s (sau 6 lần mở), còn
`#failListeners` chỉ chạy sau khi `onClose` lên lịch reopen 500 ms (`hc-backend.ts:177`), reopen đó lại thử 6 lần nữa →
`subscribe_failed` tới quanh 15 s. Test chết trước khi nghe được gì. Stack trong brief
(`HcConnection.onMessage connection.ts:428` ← `onFrame:363` ← `:325` ← `:106`) chính là **điểm reject**
`call.reject(new HcReplyError(...))`, không phải một lỗi thoát ra ngoài `onMessage`.

### (c) Hành vi đúng theo thiết kế

- Brief + chú thích test (`:1-6`): "a failed reopen … must not crash the process" và "tells every listener
  `subscribe_failed` instead of crashing".
- `docs/specs/2026-11-30-herdview-frontend.md:64`: "Subscription lỗi báo event `subscribe_failed`; mất event báo
  `events_lost`". Không nói subscribe **ném**.
- Commit `3bb78b13` ("hc events stream no longer crashes the process or duplicates") đã sửa đúng chuyện này: bắt
  rejection của reopen không ai await, gửi `subscribe_failed` cho từng listener.
- Bản `HcBackend` đầu tiên (`6badcb12`, 01/12) **không** có `#reopenSubscription`/`#failListeners`: reopen là
  `void backend.#openSubscription()` → unhandled rejection → Node giết tiến trình. Đó là lỗi cũ, đã sửa 03/12.

### (d) Lỗi nằm ở đâu

**Ở khang định (đường đi của test), không ở mã.** Mã đã đạt đúng hợp đồng đã định; nó chỉ không làm điều test giả định:
(1) lần mở **đầu tiên** không ném khi nó thất bại, và (2) `subscribe_failed` không tới trong ~4,5 s.

Hai khiếm khuyết thật của test, cả hai đều che giấu hành vi:

1. **Đua thời gian**: `await backend.subscribe(...)` là lần mở đầu tiên; nó ném ở ~4,56 s, `until(..., 15_000)` không
   bao giờ chạy tới. Test không hề kiểm cái nó tuyên bố kiểm.
2. **Không kiểm "process không chết"**: một tiến trình chết thì test runner báo fail ở chỗ khác, không phải bằng
   assert; và test không kiểm cả trường hợp **nhiều listener** dù tên nói "every listener".

### (e) Sửa

Chỉ sửa `test/hc-backend-robust.test.ts`, không sửa mã:

- Mở stream trước bằng listener nhận `subscribe_failed` **bắt buộc phải bắt** — tức là `await` một `subscribe` mà
  lần mở đầu thành công, rồi mới để core đóng stream (đúng nghĩa "**re**open"), và `await` lần subscribe thứ hai chỉ
  để đăng ký listener. Bọc `await` đó trong `catch` và khẳng định riêng: lần đăng ký sau khi stream đã mở không ném.
- Kiểm cả hai listener nhận `subscribe_failed` đúng một lần, thông điệp cố định, và **không** lộ chi tiết
  (`herdr-core is down` phải ở log, không ở event).
- Thêm một test riêng (`a failed first open rejects the subscribing device and the process lives on`) chốt hợp đồng
  thật: lần mở đầu thất bại thì `subscribe` **ném** `AdapterError("unavailable")` (đó là đường `core.ts:415-418` biến
  thành `subscribe_failed` cho device), và tiến trình vẫn sống.

Đây không phải nới lỏng: cả hai khẳng định mới đều là hành vi đã định và có thể sai được (xem mutant).

---

## 2. `test/s6-rpc-count.test.ts:149` (assert `:181`) — `detail` khi online

### (a) Test mô phỏng gì

`TuiBackend` trên một fake Herdr server NDJSON thật; gọi `rpc("pane.read")` rồi `status()` và đòi
`{ online: true, detail: path }` (`:181`).

### (b) Mã hiện tại làm gì

`adapter/tui-backend.ts:191-206`: khi online trả `{ online: true, ...(nativeTerminal ? {nativeTerminal:true} : {}) }`
— **không có `detail`**. `detail` chỉ có khi offline (`:194`, `:204`), và là hằng số chung
`SOCKET_UNAVAILABLE = "Herdr TUI socket unavailable"` (`:86`, `:200-204`).

### (c) Hành vi đúng theo thiết kế

`9a8bacc5` (03/12, "TUI backend no longer sends its socket path or raw socket errors to devices") đổi **có chủ đích**:

```
-    assert.deepEqual(await backendOn(server).status(), { online: true, detail: server.path });
+    // No socket path in an online answer: devices hear it on every hello (tui-robust.test.ts).
+    assert.deepEqual(await backendOn(server).status(), { online: true });
```

trong `herdview/test/tui-backend.test.ts:124-133`. Test đó **vẫn xanh** và là bản sao của khang định này. Thêm nữa
`herdview/test/tui-robust.test.ts:54-72` chốt: offline → `detail === GENERIC_DETAIL`, đường dẫn socket chỉ vào log;
`grep -n detail` trên file đó không có assert nào đòi `detail` khi online.

Commit `92545542` (01/12) thêm assert vào `s6-rpc-count.test.ts:181`, tức **trước** `9a8bacc5` hai ngày, và không được
cập nhật cùng lúc.

### (d) Lỗi nằm ở đâu

**Ở khang định.** Mã đúng; khang định cũ mô tả hành vi đã bị gỡ. Chú thích test (`:150-151`) nói mục đích là "cùng
call trả cùng kết quả, cùng method tới socket" — bản thân E15 (`docs/specs/2026-12-01-herdview-remaining-features-sdd.md:75`,
dòng S6, và `:125`) là **đếm RPC**, không phải hình dạng của `status()`.

### (e) Sửa

Thay `:181` bằng một assert đúng hành vi hiện tại **và** có ý nghĩa hơn: `status()` online trả `{ online: true }`
(không `detail`), và `detail` chỉ xuất hiện khi offline. Thêm vào cùng test một nhánh offline (server đóng → `status()`
→ `online:false, detail: SOCKET_UNAVAILABLE`), để khẳng định phủ **cả hai** trạng thái thay vì một.

---

## Chưa kiểm / rủi ro còn lại

- **Chưa đo trên herdr-core thật**: liệu core thật có gửi `error kind:"unavailable"` cho `events.subscribe` khi
  runtime xuống hay không; toàn bộ kết luận ở mục 1 dựa trên fixture (brief cấm chạy herdr-core thật).
- Chưa kiểm cái gì giết bridge khi `subscribe` ném: `adapter/core.ts:415-418` đã bọc `await handler.subscribe` trong
  `try/catch`. Đã đọc, chưa dựng test end-to-end qua `HerdviewCore` (ngoài phạm vi hai test này).
- Con số 6 lần thử và 4,5 s là của `hc-backend.ts:146-177` hiện tại; nếu ai đổi backoff, test mới vẫn đúng (nó dựa
  trên sự kiện, không dựa trên con số) nhưng thời gian chạy sẽ đổi.

---

## Đo sau khi sửa [Đ]

Baseline trước: `herdview node --test "test/*.test.ts"` → **1075 tests / 1072 pass / 2 fail / 1 skip**.

Sau khi sửa (env sạch, cùng máy):

| Lệnh | tests | pass | fail | skip |
|---|---|---|---|---|
| `node --test test/hc-backend-robust.test.ts` | 7 | 7 | 0 | 0 |
| `node --test test/s6-rpc-count.test.ts` | 7 | 7 | 0 | 0 |
| cả hai file | 14 | 14 | 0 | 0 |
| toàn bộ `test/*.test.ts` | 1083 | 1082 | 0 | 1 |

**+8 test so với nền, không phải +1.** Phần của tôi là **+1** (thêm test "a first open that herdr-core
refuses…"; file kia chỉ đổi assert). Đo tách để tách nhiễu:

```
node --test <mọi file ngoài deploy.test.ts>   → 1066 tests / 1065 pass / 0 fail / 1 skip
grep -cE "^test\(" test/deploy.test.ts        → 17 (HEAD: 10)
```

7 test còn lại là của `herdview/test/deploy.test.ts`, do **một worker khác (O11-2, Cloudflare Access smoke +
ghim pinned)** thêm vào **cùng checkout trong lúc tôi đang chạy** — lúc tôi bắt đầu `git status --short` trống,
lúc kết thúc nó hiện `M herdview/test/deploy.test.ts` (+220 dòng) cùng `DEPLOY.md`, `herdview/scripts/*`,
`herdview/AGENTS.md`, `herdview/test/perf/*`. **Không phải thay đổi của tôi, không được gộp vào CANDIDATE dưới đây.**
Số của tôi: nền 1075 (trừ 7 của họ = 1068 ở thời điểm họ chưa sửa) → 1066 + deploy; delta ròng của tôi là +1 test và
−2 fail.

## Mutant ≥ 4 (tôi không sửa mã sản phẩm — mutant để chứng minh khẳng định mới **có thể sai**)

Mỗi mutant: sửa tạm `adapter/hc-backend.ts` / `adapter/tui-backend.ts`, chạy file test, khôi phục (md5 khớp lại
`76c1a8db…` / `c7887320…`; `git diff herdview/adapter/` rỗng).

| # | Đột biến | Kết quả |
|---|---|---|
| M1 | `#failListeners` chỉ báo listener đầu (`slice(0, 1)`) | `# pass 6 # fail 1` — not ok |
| M2 | `#failListeners` gửi `message` thô thay câu cố định | `# pass 6 # fail 1` — not ok |
| M3 | `onClose` không mở lại stream sau khi stream chết | `# pass 6 # fail 1` — not ok |
| M4 | lần mở đầu thất bại bị `return` thay vì `throw` | `# pass 5 # fail 2` — not ok (cả test mới lẫn test 1) |
| M5 | `status()` online trả lại `detail: socketPath` | `# pass 6 # fail 1` — not ok |
| M6 | `status()` offline bỏ `detail` | `# pass 6 # fail 1` — not ok |

## Đã đổi gì

- `herdview/test/hc-backend-robust.test.ts` — test `:138` viết lại (fixture đóng stream **sau** khi mở xong, đó mới là
  reopen; hai listener thay vì một; đòi đúng một `subscribe_failed` mỗi listener, câu cố định, không lộ message của
  core; kiểm backend mở lại được sau khi core trở lại) + **1 test mới** `:181` chốt hợp đồng lần-mở-đầu-thất-bại:
  `subscribe` reject bằng chính `HcError("unavailable")` của core (không phải lỗi thoát ra từ `onMessage`), rồi cùng
  backend vẫn mở được stream. Đổi `import` sang `{ HcConnection, HcError }`, bỏ `AdapterError`.
- `herdview/test/s6-rpc-count.test.ts` — `:181` → `status()` online = `{ online: true }`; thêm nhánh offline sau khi
  đóng server: `{ online: false, detail: "Herdr TUI socket unavailable" }`, và `ping` bị đếm `calls: 2, failed: 1`
  (chứng minh probe sức khoẻ cũng là RPC — đúng mục đích E15).
- **Không dòng mã sản phẩm nào bị sửa.** `herdview/adapter/**` sạch (`git diff --stat herdview/adapter/` → rỗng).

## Chưa kiểm / rủi ro

- **Chưa sửa, chỉ ghi nhận:** `HcBackend.subscribe` reject bằng `HcError` thô, không như `rpc`/`openAttach` (bọc
  `AdapterError`). `core.ts:415-418` vẫn bắt được (catch mọi thứ) nên device nhận `backend_error` + câu chung
  (`core.ts:31,428`), **không** nhận `unavailable` như đường `rpc`. Đó là chỗ không nhất quán [T]: nên bọc
  `AdapterError` trong `subscribe`/`#openSubscription` để device thấy đúng loại lỗi. Không sửa vì (a) ngoài phạm vi
  "hai test", (b) đổi nó là đổi `core.ts` public error path, cần một brief riêng.
  → **Đã sửa B2 `502ebbda`** (08/12 09:55, worker `fa23a92a`): `subscribe` bọc `AdapterError` như `rpc`/`openAttach`, không phải đổi `core.ts`
  (`#publicError` đã đúng; chỉ lỗi ném trần là sai). Xem `B2-hc-subscribe-adapter-error.md`.
- **Chưa đo trên herdr-core thật** (brief cấm chạy): chưa biết core thật có trả `error kind:"unavailable"` cho
  `events.subscribe` khi runtime xuống. Toàn bộ mục 1 dựa trên fixture.
- Thời gian chạy test 1 là ~5 s (6 lần thử × backoff). Nếu ai đổi backoff ở `hc-backend.ts:171-176`, `until(...,20_000)`
  vẫn đủ nhưng sẽ chậm hơn.
