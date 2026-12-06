# O8-0 — Hợp đồng lõi cho O.8 (HealthSample) + kế hoạch lát, trên phép đo

Tiếp nối các request O7 của bạn (O7-4b đã nghiệm thu `711a1cb3`, docs `82b86577`; đã push, đã build). Làm trên cùng
checkout `/home/bom/source/herdgate` (HEAD `773e6a06`). **Lát này chỉ sinh tài liệu — KHÔNG sửa code sản phẩm, test, `plugin/**`,
`vendor/**`, `herdview/dist`.** Không commit/amend/add/checkout/stash. Đọc trọn trước khi làm: `04-decisions.md` §D05 (dòng
217–260) và §Tổng hợp (616–646: "O.8 — đo và tối ưu: D05 HealthSample; ngân sách §4"); `02-design-operate.md` (cả file, nhất là
§3.3, §5 FleetHealth, §6, §8); `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` §4 (ngân sách hiệu năng); `herdview/AGENTS.md`.

## Vì sao

O.8 cần phần core (adapter/collector/protocol) trước khi UI có số dùng được. Như O.7 có `O7-evidence-core.md` trước O7-1, O.8 cần
một hợp đồng lõi viết trên **phép đo của mã hiện tại** rồi mới cắt lát. Cha chưa đo phần này — bạn là người đo và viết; mọi khẳng
định phải kèm `file:dòng`, ghi rõ **[Đ]** đo hay **[T]** đề xuất.

## Số đo của Cha tại HEAD `773e6a06` [Đ] — kiểm lại

- Chưa có gì của thiết kế Vận hành §3.3 trong mã: 0 khoá `ux.ops.*` ở `herdview/src/lib/i18n.ts`; không có `FleetHealth`,
  `HealthSample`, `LayerObservation` trong `herdview/{src,adapter,server,test}`.
- Màn Machines hiện có: `herdview/src/components/MachinesView.tsx` + `machines/{MachinePage,MachineDetail,MachinesTable,
  PaneSummary,ConnectionLine,HerdrMachinesSection,useGateRoster}.tsx` (~1.600 dòng). Thiết kế §3.1 (sổ máy phân lớp) và §3.2
  (chi tiết host + cửa sổ) đã được làm một phần ở O.5a/O.5b (D05a từ vựng, D06 hạn cửa sổ, D08 nhớ pairing) — **bạn đo xem còn
  thiếu gì**, không suy.
- Điểm móc đo độ trễ đã có: `herdview/adapter/core.ts:231` `handle(channel, payload)` (điểm vào phân phát RPC của thiết bị);
  `herdview/adapter/hc/connection.ts:301,335` (`sentAt`/`heardAt` của đường hc, `performance.now()`); `herdview/src/lib/client/
  session.ts:514` `rpc()` phía trình duyệt; `herdview/src/lib/client/attach.ts:770,827` (dấu thời gian focus/lease). **Không có
  độ trễ p50/p95 nào được đo hay giữ ở bridge/adapter/client hôm nay** (`grep p95|p50|latency|rtt` trong `server/`, `adapter/`,
  `src/lib/client/` chỉ ra 5 dòng trên).
- Hàng đợi đã có số: `herdview/adapter/pacer.ts:51` `Outbox` (`pending` số sự kiện chiều adapter→device, trần `MAX_QUEUED_EVENTS`);
  `herdview/src/lib/client/input-queue.ts:31` `queuedInputCount()` (số mục nhập đang chờ chiều device→adapter).
- Không có nguồn quota/đơn vị theo host nào trong `HostSession` (decisions §D05 "Hôm nay"). Thiết kế yêu cầu quota **nullable**,
  "null ≠ unlimited".
- Harness hiệu năng: `herdview/test/perf/README.md`, `terminal-perf.mjs`, `tui-scroll-invalidation.mjs`. Số nền 05/12 và ngân
  sách [T] ở SDD §4 (ví dụ flood 118×45 @20 fps: renderer ~37% + GPU ~13% đo được, ngân sách ≤30%/≤10%).

## Việc — ba tài liệu trong `docs/specs/2026-12-05-herdview-ux-tavrix/`

### A. `O8-health-core.md` — hợp đồng lõi
1. **Hình dữ liệu** (wire + web): `HealthSample{source, subject, probeKind, observedAt, windowMs, n, p50Ms, p95Ms, quota, queue}` —
   định nghĩa từng trường, đơn vị, null = "không có" (không bao giờ là 0 hay unlimited); `probeKind` là tập đóng lấy từ những thứ
   **đo được thật** ở B; cửa sổ cố định (đề xuất kèm lý do); luật: không bịa percentile, **p95 chỉ hiện khi n ≥ 20** cùng probe +
   cửa sổ, mẫu cũ giữ giờ của nó và **không trộn** vào cửa sổ hiện tại, không cộng các đơn vị.
2. **Bảng nguồn — phép đo [Đ]**: với mỗi số có thể có, ghi nơi lấy được hôm nay (`file:dòng`), ai đo (bridge/adapter/trình duyệt),
   và những gì **không** có nguồn (ghi "chưa có nguồn", không đề xuất bịa): (a) round trip RPC theo backend (`tui`, `hc`) và theo
   họ lệnh (terminal/pane/session/agents…) — có móc ở `core.ts:231` chưa có đồng hồ; (b) chân Gate (mốc presence/roster:
   `src/lib/client/gateRoster.ts`, `useGateRoster.ts`); (c) round trip PTY phím→echo phía trình duyệt (`attach.ts`,
   `input-queue.ts`); (d) hàng đợi: `pacer.ts` Outbox (sự kiện) và `input-queue.ts` (mục nhập) — nêu loại, không suy "concurrency";
   (e) hc `sentAt`/`heardAt`; (f) quota — không có nguồn theo host (nêu rõ nguồn nào TỒN TẠI nhưng không phải cấp host, ví dụ lỗi
   `billing`/`resetAt` của provider ở plugin agents, nếu bạn tìm thấy — chỉ để ghi "không dùng").
3. **Vận chuyển**: cách web lấy mẫu **không mở polling/socket mới** (thiết kế §3.3): so sánh (i) piggyback vào lần refresh đang có
   (nêu đúng lần refresh nào, `file:dòng`, tần suất) và (ii) đọc có chủ ý khi mở Vận hành / bấm "Kiểm tra lại" (RPC read-scope
   mới hay mở rộng bản trả lời của RPC đang có). Khuyến nghị một phương án kèm lý do; nói rõ scope cho phép (D09: read được xem,
   act mới chỉnh giờ yên), kích thước gói tối đa, mẫu không mang chữ.
4. **Luật thu thập ở bridge/adapter**: đếm ở đâu, giữ bao nhiêu (vòng ring theo cửa sổ), bỏ mẫu khi thiết bị rời, chi phí CPU của
   việc đo (không đo từng khung hình), sampler lề (lỗi/timeouts có vào mẫu không).
5. **Kế hoạch test**: hàm thuần gộp mẫu (đúng percentile, n<20, cửa sổ, mẫu cũ, junk); test bridge với backend giả trả chậm; fixture
   Firefox cho `FleetHealth`.

### B. `O8-plan.md` — kế hoạch lát
- **O8-1** (core): thu thập + RPC + mô hình thuần, file dự kiến, cổng (test node ở `herdview/`, không đụng frame terminal).
- **O8-2** (web): `FleetHealth` theo thiết kế §3.3/§5 + nhúng vào Machines, i18n `ux.ops.*` vi/en, suite Firefox.
- **O8-3** (ngân sách §4): với **từng** đường nóng của SDD §4, ghi: cách đo hôm nay (harness nào, lệnh), đã đo được chưa, lệch ngân
  sách bao nhiêu nếu đo được, và ứng viên tối ưu kèm `file:dòng` (ví dụ renderer flood: chỉ vẽ pane thấy được / A-B addon WebGL
  theo SDD). **Chỉ đo nếu harness chạy xong trong ≤ 15 phút trên máy này** (mỗi lệnh có `timeout`, env sạch, một lần một
  harness); không chạy được thì ghi "chưa đo" + lý do, không đoán số.
- Thiếu gì của thiết kế Vận hành §3.1/§3.2 so với mã hiện tại (đo, liệt kê ngắn, không làm).

### C. `briefs/O8-1-….md` — brief cho lát kế tiếp
Viết sẵn brief O8-1 theo khuẩn các brief O7 (≤ 12 KiB, mọi lệnh có `timeout`, số đo kèm `file:dòng`, cổng, ràng buộc, dòng
`CANDIDATE` cuối). Cha sẽ rà và sửa trước khi gửi.

## Ràng buộc
- Mọi lệnh bash có `timeout`; test nếu có chạy: env sạch `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom
  LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`; **không build vào `herdview/dist`**; không cài/đổi plugin; không đọc hay in giá
  trị bí mật (không `systemctl cat`, không in biến môi trường — chỉ đọc tên biến nếu cần).
- Không đụng `docs/research/2026-12-05-crossdesk/` (của đội khác).

## Trả
Kết thúc bằng đúng **một** dòng: `CANDIDATE: <ba tài liệu> — <phép đo nổi bật> — <còn thiếu>`. Mỗi khẳng định kèm `file:dòng`, ghi rõ
đo hay suy; lệch so với brief/thiết kế nói thẳng.
