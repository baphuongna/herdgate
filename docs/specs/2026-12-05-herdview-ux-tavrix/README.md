# Herdview UX trên TavrixUI — tài liệu thiết kế (05/12/2026)

Quyết định của chủ repo (05/12 15:20, ghi ở
[`../2026-12-05-herdview-ux-completion-sdd.md`](../2026-12-05-herdview-ux-completion-sdd.md) §6): UI/UX
của các tính năng được **thiết kế trên đủ 268 component của TavrixUI**
(`herdview/vendor/tavrix/catalog.json`); chỗ catalog không có thì **dựa trên chúng để viết component
mới**, đầy đủ nhất có thể, "không được kiểm qua loa cho có". Thư mục này giữ tài liệu thiết kế; chưa có
code. Tính năng đích nằm ở spec trên (§2), quy tắc component ở §3, ngân sách hiệu năng ở §4.

## Giai đoạn và cổng kiểm

| Giai đoạn | Nội dung | File | Cổng qua (Cha kiểm trước khi nhận) |
|---|---|---|---|
| **A — Kiểm kê** | 268/268 mục có bằng chứng đã đọc code: file + số dòng, export, props, dependency, chuyển động, a11y, cờ rỗng/gãy, fit cho từng vùng tính năng | `01-catalog-audit.md`, `01-catalog-audit.json`, `01-check.mjs` | `node 01-check.mjs` xanh: đủ 268 id, `section/access/status` khớp catalog, mọi đường dẫn tồn tại, số dòng khớp `wc -l`, mọi export/prop/thuộc tính a11y trích dẫn có thật trong file, 49 mục 0 byte được nêu; Cha đọc thử 20 mục ngẫu nhiên so với code |
| **B — Thiết kế** | Mỗi vùng tính năng (Kết nối, Tìm, Đọc, Hành động, Tạo, Giao, Lấy bằng chứng, Duyệt/gộp, Phát hành, Vận hành, Học) + Shell/điều hướng/phone: màn và bề mặt, bảng trạng thái (tải/rỗng/lỗi/offline/read-act), thành phần TavrixUI theo id, component viết mới (dựa mục nào, API, trạng thái, a11y, i18n vi/en), hành vi phone, ghi chú hiệu năng | `02-…` trở đi | Mỗi vùng §2 có mục; mọi id TavrixUI được nhắc có trong bản kiểm kê giai đoạn A; component mới nêu mục gốc; xung đột với `herdview/AGENTS.md` (frame terminal) nêu thành quyết định cho chủ repo |

## Quy tắc chung

- Mọi nhận định về một component TavrixUI phải dẫn `file:dòng` dưới `herdview/vendor/tavrix/code/`.
- Frame terminal là bản đã duyệt (`herdview/AGENTS.md:15–44`): thiết kế có thể đề nghị thay, nhưng phải nêu
  thành quyết định kèm hệ quả (frame-diff, suite), không tự coi là được phép đổi.
- 49 mục có file nguồn 0 byte: không có gì để dựa ngoài mô tả — thiết kế phải nói rõ là viết mới.
- Giấy phép: 75 mục `free` MIT; 193 mục `pro` không nêu giấy phép (`herdview/vendor/tavrix/UPSTREAM.md`)
  — dùng trong repo là quyết định của chủ repo; trước khi công khai phải rà (blueprint §12.1).
- Thư viện ngoài: Herdview không có `motion`/`framer-motion`/`radix-ui`; component nào cần thì thiết kế
  phải nêu dependency và chi phí thêm.

## Trạng thái

- **A — xong, Cha nghiệm thu 16:05.** Worker `f59aba50` (`openai-codex/gpt-6.2-astra`, `max`) ghi xong ba
  file lúc 15:49–15:53 rồi dừng vì `usage_limit` của provider lúc 15:55, không kịp gửi tin `FINDINGS` cuối.
  Phương pháp của nó: duyệt cú pháp toàn bộ nguồn bằng TypeScript API (export, props, import, thuộc tính
  a11y, motion, CSS) rồi tự đọc và ghi nhận xét từng mục — không suy từ `description`.
  - Cổng của worker: `node docs/specs/2026-12-05-herdview-ux-tavrix/01-check.mjs` → `PASS 268/268 id;
    748 file; 49 mục 0 byte`; dùng 44 / có thể 116 / không 108; cờ: chỉ demo 39, gãy 3, gãy inspector 2.
  - Cổng riêng của Cha (script ngoài repo): 773 tên export trích dẫn kèm dòng đều có mặt ở đúng dòng đó
    (0 lệch); 219 mục có nguồn đều trỏ `file:dòng` trong giới hạn; 13 mục đọc và đối chiếu code — 13 đúng.
  - Toàn bộ catalog **không import package ngoài React** (các chuỗi `@hugeicons/core-free-icons` chỉ nằm
    trong chú thích; icon được vẽ inline).
  - File tạm của worker (`.rows-*`, `.audit-*.cjs`, `.audit-*.json`) đã dời ra khỏi repo; bản render lại
    bằng chúng khác văn bản với ba file đã nhận (script là bản dở sau đó), nên không giữ làm provenance.
- **B — xong, Cha nghiệm thu 17:35 (bản v2).** Cùng worker, cùng phiên (`briefs/B-design.md` → `B-resume.md` →
  `B2-widen.md`). Bản đầu (16:45, commit `57521acc`) chỉ dùng 17 id TavrixUI nên bị trả lại (*need evidence*).
  Bản v2 (17:21): 12 vùng, 32 bề mặt × 6 lớp, 13 component mới dựa trên mục chuyên biệt, 171 khoá copy vi/en;
  160/160 mục `dùng` + `có thể` của bản kiểm kê có kết luận theo vùng; 87 id được dùng (69 có nguồn hiện có,
  18 sau contract core; 44 `free`, 43 `pro`; không id rỗng/gãy). Cổng của worker `02-check.mjs` PASS B2; cổng
  riêng của Cha: dựng lại tập ứng viên từ bản kiểm kê (khớp 160, lệch 0), 515 citation trong giới hạn, 22
  citation đọc đúng. Mô hình đổi trong pane lúc 16:52 từ `gpt-6.2-astra` sang `gpt-6.2-sol` (max) nên phần
  lớn v2 do `gpt-6.2-sol` làm. Chưa kiểm: runtime, Firefox, frame-diff, a11y, hiệu năng, giấy phép 43 mục `pro`.
  (Dòng trạng thái này bị sót trong commit nghiệm thu `d058ee52` do lỗi script của Cha; ghi bổ sung lúc rà lại.)
- **Cha rà lại toàn bộ (18:35, `03-parent-review.md`):** đọc đủ 12 file, đối chiếu ~150/261 khoảng trích,
  155/200 dòng rà catalog không tầm thường; không trích sai. Kết luận: chắc về hành vi, mỏng về hình ảnh;
  thiếu vùng Thiết lập. **Phát hiện ngoài thiết kế: dist đang phục vụ có demo của 110 component `pro`**
  (`kit/insights/shelf.ts`, view Catalog, tab Lab); chưa đo khách công khai có mở được không.
- **Quyết định D01–D13 đã chốt (20:11):** `04-decisions.md` — phân tích từng quyết định (vấn đề đo được, lựa chọn, chi phí) và lựa chọn của chủ repo: 12 quyết định chọn phương án đầy đủ, D03 bỏ, D07 giữ nguyên (rủi ro ghi nhận). Tổng ước tính ~35–40 ngày công; thứ tự đề xuất O.5a → O.5b → O.7 → O.8 → O.9. Hai điểm phụ đã chốt 20:52: link dùng vân tay host (D01), Đích trên phone vào chip header (D04). D02: E1 và E3 cùng làm trong O.5b (20:58). Không còn điểm chờ. **O.5a xong (05/12 23:25):** D01 link mang host `915eb038`; guard gộp + Enter-IME + hết hạn `7249d590` (`briefs/O5a-1-target.md`, `briefs/O5a-2-guard.md`; bằng chứng ở `04-decisions.md` §O.5a). Chưa deploy, chưa phát hành. **O.5b bắt đầu 23:35** (chủ repo: "xong O.5b rồi mới bump"): `briefs/O5b-1-host-keys.md` **xong `1e419e0b`** → `O5b-2-words-loop-notes.md` **xong `070e78c8`** → `O5b-2b-consent.md` **xong `27c29094`** (ghi chú mặc định lưu, tắt phải xác nhận — sửa mục Ghi chú của D13) → `O5b-3-phone-frame.md` **xong `445b5e54`** (khép lại `O5b-3b-close.md` **xong `c3b8b3f5`**: flake `s5-workbench` có sẵn từ trước — đua với cửa sổ `busy` của Explorer — suite sửa; `AGENTS.md` sửa câu sai; verify đầy đủ 34/0), giao tuần tự; bằng chứng ở `04-decisions.md` §O5b-2, §O5b-3. **Bump 0.16.10 `41efa12a`, tag `v0.16.10`, đã push; published npm 06/12 08:48 (`latest`, shasum `0a93861b…`, cài prefix sạch OK) — chưa update máy nào. Cửa sổ công khai mở 06/12 09:57–11:57 với 0.16.10 (build từ worktree tag, dist trùng bản phát hành; verify-public 12/12 chạy tay; sửa bug `deploy` bỏ qua verify `7279b420`).**
- **O.7 bắt đầu 06/12 09:45** (chủ repo: "2"; hợp đồng lõi `O7-evidence-core.md` — VerifyProof, RunUsage/RunEvent, HandoffEvent): `briefs/O7-1-verify-proof.md` **xong `3e663dc0`** → `briefs/O7-2-run-usage.md` **xong `b3fec557`** → `briefs/O7-3-handoffs.md` **xong `4341d2b7`** (cạnh handoff trên `history`, web biên; bundle `8b73faee…` cài 11:56 = `6ad0299f`, bundle `aa18916f…` cài 12:47 = `ce525c49`) → `briefs/O7-4a-evidence-panel.md` **xong `db94c85b`** (chọn request, EvidencePanel, RunMetrics trong panel Subagents) → `briefs/O7-4b-timeline-handoffs.md` + `briefs/O7-4b-continue.md` **xong `711a1cb3`** (RunTimeline theo con trỏ + HandoffLanes trong panel Subagents, phone 3 tab; lần gửi 1 dừng vì billing của provider) → kế tiếp O.8; bằng chứng ở `04-decisions.md` §O7-1…§O7-4b.
- **O.8 bắt đầu 06/12 16:17** (chủ repo: "làm tiếp 0.8"): `O8-health-core.md` (hợp đồng lõi HealthSample — `probeKind` đóng 4 giá trị, cửa sổ 60 s, ngưỡng 5/20, `health.ask` + `hello.health`, không polling/socket mới) + `O8-plan.md` (O8-1 core → O8-2 `FleetHealth` → O8-3a harness → O8-3 ngân sách §4) **xong `6755ace9`** → `briefs/O8-1-health-core.md` **xong `07918839`** (ring thuần, `adapter/health.ts`, hai mốc ở `core.ts`, `Session.health()`, dấu `gate.hello` ở cả hai đường; Cha tự sửa 5 lỗi red → green + mutant; node 961/964, 4 suite Firefox + frame-diff 5/5 sạch). Kế tiếp O8-2.
- **O8-2 xong `894c1052`** (18:11): `FleetHealth` trong trang máy — lớp Gate → adapter → backend mỗi lớp một mốc, bảng chữ chỉ mẫu của đúng host (p50/p95 chỉ khi có, mẫu cũ giữ giờ, hàng đợi dòng riêng, "Chưa có nguồn quota"), suite `fleet-health`; Cha đo lại: node 975/978, 5/5 suite Firefox, mutant 6 lỗi bị giết. **O8-3a xong `6732738a`** (21:25): harness đo được H (p50 11 / p95 24 ms), burst, G qua Gate loopback, driver trong repo; phát hiện: hc-live mất nhập khi >120 frame/s (bridge đóng 1008 "rate") — việc của O8-3. **O8-3b xong `d61beb8c`** (21:45): gom `attach.input` theo microtask trên đường hc-live (1 frame mỗi task, thứ tự tuyệt đối, ≤ 64 KiB, `onInputDropped`); Cha đo: H burst 600 ký tự **0/10 → 10/10**, echo p50 11 ms không đổi, frame-diff 5/5, node 985 = 982/2 cũ/1 skip, mutant 7/8 (1 tương đương) — `O8-plan.md` §O8-3b. **O8-3c xong `05f80000`** (07/12 01:40): từ điển VI ra chunk (`tsc` vẫn bắt thiếu khoá; `main.tsx` đợi chunk trước render đầu) + lazy `MachinesView` — entry JS **331 609 → 291 357 B gz** (−12,1 %; còn 76 317 B tới 210 KiB), CSS 55 786 → 55 220; Cha đo: unit 992 = 989/2 cũ/1 skip, frame-diff 5/5, verify 11/11, màn hình đầu đúng ngôn ngữ 20/20, V p50 40 ms không đổi, mutant 11/12; Cha sửa: nút đổi ngôn ngữ báo khi chunk không tải được; giá: VI lạnh thêm một request tuần tự (FCP +23…+42 ms loopback) — `O8-plan.md` §O8-3c. Kế tiếp: O8-3d [T] (modulepreload chunk VI) và các phép đo còn lại. **Hướng riêng của Gate** (chủ repo, 17:40): xác thực web Gate bằng khoá trên điện thoại — hợp đồng lõi `docs/specs/2026-12-06-gate-device-key/` (G2-0); "lấy token chủ trên web" (G1) tạm gác. **G2-1 Gate xong `4039259f`** (21:15): thử thách–ký ES256, hello bằng khoá, HTTP bằng chữ ký, thêm/xoá khoá, 32 test; **G2-2 PWA xong `80e8693a`** (23:30): `src/web/devicekey.js` (ES256, không extract, IndexedDB theo Gate) + `app.js` hello bằng khoá, HTTP hai bước, Settings (tạo/gắn, xoay, "Key only"), 13 test trước Gate loopback thật; Cha đo Firefox thật: khoá sống qua reload, log Gate `connected by key`; Cha sửa 5 chỗ (thiếu `devicekey.js` trong `build-release.sh`, từ chối của Gate giấu nút, `no-such-key`, token chết hỏi, `unsupported-alg`); mutant 15/15. **G2-3a Gate xong `a8802936`** (07/12 01:14): hello thứ ba (kid + pub, chứng minh bằng chính khoá) → `pair.propose` → `pair.offered` (mã chỉ tới trình duyệt) / `pair.offer` (không mã) tới đúng `act` của phòng → `pair.approve` ký ES256 / `pair.deny`; `act` vẫn hỏi host; thiết bị sinh ra password+key; 11 test; Cha sửa: trần theo địa chỉ (4 socket/2 offer mỗi IP, `busy` không strike) + 2 case (hai điện thoại duyệt cùng nhịp → 1 thiết bị); mutant 24/26 (2 tương đương). **G2-3b PWA xong `3b04c185`** (07/12 02:55): form "Pair by phone" + mã lớn + đếm ngược phía đề nghị, `<dialog id="offer">` gõ mã/Duyệt/Từ chối phía điện thoại `act`, `sw.js` v21; 22 test trước Gate loopback thật, Firefox thật hai phía; Cha sửa 3 lỗi (tên >64/ký tự định dạng bị Gate từ chối; đồng hồ 70 s của brief cắt offer 5 phút — theo `expiresAt` của Gate, chờ host khi đã duyệt; `proposer` là `error` không phải lý do đóng) + 6 test; mutant 32/32. **G2-4 xong `287afc40`** (07/12 04:14: cột Danh tính + Quên khoá đăng nhập trên `/admin`, công tắc `HERDGATE_DEVICE_KEYS=0`, DEPLOY/README); **O8-3d xong `299d3619`** (07/12 05:03: `lang-boot.ts` xin chunk VI song song entry; luật giữ sửa sang profil 40 ms/20 Mbps — VI −82/−66 ms, EN +8/+3; loopback −7/0); release 0.16.11 đã lên Gate thật 07/12 07:32 — các đo "qua Gate thật" còn lại của O8-3 giờ làm được.
- **O.9 bắt đầu 07/12 09:25** (chủ repo: "làm tiếp 0.8 và 0.9"): `O9-plan.md` (7 lát: DiffProof, ReviewSummary, StepProof, Release đọc + UI, chỉ mục mốc, MetricSeries, DecisionRecord), hợp đồng `O9-review-core.md`; gửi **O9-1 DiffProof** + **O8-3e** (hai worker mới song song — hai worker cũ bị retire khi hết hold 08:43).
- **Đọc từ đâu:** `02-design-shell.md` → `02-design-map.json` (bảng phủ, thành phần, D01–D13) → các vùng
  theo thứ tự Kết nối → … → Học → `03-parent-review.md`.
