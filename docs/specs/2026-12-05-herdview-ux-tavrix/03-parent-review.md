# 03 — Cha rà lại toàn bộ thiết kế B v2

Rà lúc 05/12/2026 ~18:30, trên cây tại `d058ee52`, theo yêu cầu "verify kỹ specs, đánh giá chi tiết từng phần".
Mức: **[Đ]** Cha đo/đọc trực tiếp · **[K]** kiểm bằng script · **[T]** đề xuất.

## 0. Phạm vi và cách kiểm

- Đối tượng: 12 file `02-design-*.md` (36 400 từ, 248 KB), `02-design-map.json` (439 dòng rà catalog), so với `01-catalog-audit.json`, spec `2026-12-05-herdview-ux-completion-sdd.md` và code.
- **[Đ] Đọc đủ 12 file theo 10 mục** (bảng "Rà catalog" in từ map, có gắn cờ của bản kiểm kê).
- **[Đ] Đọc đối chiếu code ~150/261 khoảng trích** trong 12 file, chọn theo mức ảnh hưởng (mục "Hôm nay", `basedOn` của 13 component, quyết định, phone, hiệu năng). 254 trích trong cột `adaptation` là vị trí bản kiểm kê đã kiểm ở giai đoạn A (773 trích đúng dòng; 13 mục đọc) — lần này chỉ kiểm bằng script là còn trong giới hạn file.
- **[K] Script:** 171 khoá copy (trùng 0, lệch placeholder vi/en 0; `i18nKeys` của 13 component đều có trong bảng copy); 40 tên kit đều có export trong `herdview/src/components/kit/`; 87 id Tavrix khớp giữa danh sách bề mặt và bảng rà; số liệu mục 8 khớp ngân sách §4 của SDD; D01–D13 nhất quán giữa các vùng (không mâu thuẫn).
- **[Đ] Rà catalog:** đọc 155/200 dòng không tầm thường — toàn bộ 98 dòng bản kiểm kê `dùng` mà thiết kế loại, 18 dòng `điều chỉnh`, 31 dòng nâng cấp `có thể → dùng`, 8 dòng có cờ `chỉ demo`. 146 dòng đồng thuận chỉ kiểm bằng script.
- **Chưa làm:** runtime, Firefox, frame-diff, accessibility, hiệu năng, quyền `pro`; chưa đọc 239 dòng "không" theo từng từ.

## 1. Kết luận

- **Đúng sự thật:** không tìm thấy trích dẫn sai trong ~150 khoảng đã đọc; mọi phát hiện "Hôm nay" khớp code từng dòng.
- **Chắc về hành vi, mỏng về hình ảnh:** mỗi bề mặt có wireframe 3–4 dòng ở 1440 và 390; chưa có kích thước, khoảng cách, điểm gãy 768–1023, token `--aui-*`/`--hv-*` chi tiết, chưa có mockup. Đủ để kỹ sư dựng theo primitive; chưa đủ để xem trước giao diện.
- **Không có vùng Thiết lập:** SDD §1 có P2 "Control hứa nhiều hơn dữ liệu" (`settings/TerminalSection.tsx:27–28,97–98` ghi "UI-only (core later)") — không vùng nào thiết kế mục này.
- **Phát hiện mới quan trọng ngoài thiết kế (§4):** dist đang phục vụ đã chứa demo của 110 component `pro`.

## 2. Đánh giá theo phần

| Phần | Điểm mạnh | Vấn đề | Mức |
|---|---|---|---|
| 1 Mục tiêu | Mỗi vùng có tiêu chí đo được (600/600 ×10; 0 lệnh merge khi accept; read gửi 0 input/focus/resize; ≤2 chích) | — | OK |
| 2 Hôm nay | ~60 trích `file:dòng` đọc đối chiếu, đúng hết; nêu thẳng giới hạn (không RPC web start/verdict/retire) | Chỉ 6 mã P0/P1; 2 mục P2 và giấy phép không gắn vùng | nhỏ |
| 3 Màn và bề mặt | 32 bề mặt × 6 lớp; phân biệt delivery / verify / verdict; read/act và hết hạn ở mọi bề mặt | Wireframe schematic; một bề mặt gộp hai nguồn (Tìm §3.3) | trung bình |
| Rà catalog | 160/160 mục có kết luận có lý do riêng; loại mục `dùng` của A đều giải thích; không id rỗng/gãy | Nhãn `dùng` cho 43 mục `pro` dễ hiểu là nhập mã (công ước có nói, đề mục thì không) | nhỏ |
| 4 Bảng trạng thái | 6 trạng thái × 32 bề mặt, hành vi cụ thể, nhất quán read/act/expiry | — | OK |
| 5 Component mới | 13 component, `basedOn` đúng dòng, props tối giản, không RPC trong component, test nêu rõ fixture | 10/13 phụ thuộc contract core chưa có | cần owner |
| 6 Copy vi/en | 171 khoá, không trùng, placeholder khớp, dùng lại khoá hiện có | `ux.shell.expiring` chồng nghĩa với `session.expiresIn`; khoá 3 cấp trong khi i18n.ts toàn 2 cấp | nhỏ |
| 7 Phone | Không đụng frame (D02/D04); 44×44; gọi rõ `phone-compact.css:29–31` chưa đạt | — | OK |
| 8 Hiệu năng | Số liệu = ngân sách §4 SDD; không socket/poll mới | Flood ≤30/10% chặt hơn số đo 37/13% → phải tối ưu mới đạt (chưa nói rõ) | nhỏ |
| 9 Quyết định | D01–D13 rõ, mỗi vùng lặp lại không mâu thuẫn | D07 chỉ nói 43 mục pro của thiết kế, chưa tính 110 mục pro đã có trong dist | **quan trọng** |
| 10 Cổng nghiệm thu | Suite nêu tên đều có trong `herdview/test/ui/`; fixture, a11y, frame-diff cụ thể; nói rõ "chưa chạy" | — | OK |

## 3. Đánh giá theo vùng

| Vùng | Kết luận | Ghi chú |
|---|---|---|
| Shell | OK | TargetLabel ← breadcrumb/profile-menu đúng dòng; notification-stack 320 ms/inert đúng |
| Kết nối | OK | Không thêm component; D08 rõ; nêu chưa rõ nút act khi room offline là vô hiệu hay xếp hàng |
| Tìm | OK, 1 việc sửa | Link `#host=&pane=` an toàn; resolver thuần; §3.3 gộp `git.log` + `agents.history` (thiếu requestId) |
| Đọc | OK | "read gửi 0 tới backend" đo được; từ chối đổi renderer |
| Hành động | OK, 1 câu hỏi | Chip Agents hôm nay **gửi thẳng** (`AgentsView.tsx:381`); thiết kế đổi thành chèn nháp (D09) — thêm một chạm |
| Tạo | OK | Phát hiện bug Enter-IME hôm nay (§4) |
| Giao | OK | Trung thành nhất với giao thức: web không spawn/verdict/retire |
| Bằng chứng | OK | Đọc kỹ ở lượt trước; `basedOn` 3 component đối chiếu đúng |
| Duyệt/gộp | OK, 1 câu hỏi | Merge chỉ là đối chiếu tới khi có guard SHA; đường vòng `BranchesTab` merge theo tên vẫn sống (§4) |
| Phát hành | OK | Phụ thuộc core nhiều nhất (D12), ít dùng nhất → làm sau cùng |
| Vận hành | OK | Sửa P1 "2 hosts, 0 Machines"; p95 chỉ khi n ≥ 20 [T] |
| Học | OK | Loop chỉ đọc; note opt-in, thiết bị, trần 200 [T] |

## 4. Phát hiện mới trong code (ngoài thiết kế)

1. **[Đ] Dist đang phục vụ có demo của 110 component `pro`.** (Phân loại theo đầu file từng component — 36 có header MIT, 54 "reconstructed", 20 không header — ở `04-decisions.md` §D07.) `herdview/src/components/kit/insights/shelf.ts` nạp demo "mọi mục Tavrix mà herdview chưa có dữ liệu" qua dynamic import; `App.tsx:394` đưa view `Catalog` vào danh sách view chính; `InsightsView.tsx:33` có tab `Lab`. [K] `herdview/src` import 161 component Tavrix: 51 `free`, **110 `pro`** (kể cả `agent-inbox` qua `kit/AgentBoard.tsx`, `agent-tree` qua `kit/SubagentTree.tsx`). [Đ] `/home/bom/.local/share/herdview-operator/dist` (cửa sổ công khai) có 603 asset, cùng số với `herdview/dist`, và có chunk `kpi-chart-*.js` v.v. Không tìm thấy cờ tắt theo môi trường. **Chưa đo:** khách của cửa sổ công khai có mở được view Catalog/tab Lab không (cửa sổ đang đóng; `curl` trả 530).
2. **[Đ] `NewTerminalDialog.tsx:184–187`:** `enterCreates.onKeyDown` chỉ nhận `{key, defaultPrevented}` — Enter lúc IME đang composing sẽ tạo Space/Tab/Pane. Không có `isComposing`; suite `new-dialog-firefox.mjs` không có case này.
3. **[Đ] `AgentsView.tsx:381`:** `onReply: (text) => void reply.send(selectedTerminal, text)` — chip trả lời nhanh ở Agents gửi thẳng vào pane; ở ChatDock `QuickReplies.tsx:39–41,87` chỉ chèn nháp.
4. **[Đ] Merge theo tên nhánh:** `BranchesTab.tsx:65` → `git.ts:154` `{path, branch, ffOnly}` → `adapter/git.ts:135–136`; không có SHA kỳ vọng. Thiết kế nêu trong D11 nhưng đây là rủi ro hiện hữu, không phụ thuộc thiết kế mới.
5. [K] `components/time-picker`, `progress-tracker`, `scroll-area` có `status: pending` trong catalog (có nguồn); thiết kế không nhắc tới `status`.

## 5. Cần sửa trong tài liệu (nhỏ, không đổi kết luận)

- Shell §6: nói rõ `ux.shell.expiring` thay `session.expiresIn` (`i18n.ts:1470/2933`) ở cửa sổ công khai, hoặc dùng lại khoá cũ.
- Công ước: chốt 2 hay 3 cấp cho khoá `ux.*`; ghi một dòng về `status` của catalog.
- Tìm §3.3: đổi tiêu đề thành "Tìm mốc Git" hoặc tách bề mặt verify (phụ thuộc D10).
- Đọc §8: ghi rõ flood ≤30/10% là **đích** cần tối ưu (SDD O.8), số đo hiện tại 37/13%.
- D07: tách "44 mục `free` (MIT) có thể import như app đang làm" khỏi "43 mục `pro` chỉ là căn cứ"; thêm phạm vi 110 mục pro đã trong dist.

## 6. Thiếu so với spec

- Không có vùng **Thiết lập** (P2 "UI-only (core later)").
- P2 "Cây lớn, việc chính chìm" chỉ chạm ở phần hiệu năng (Tìm §8), không có bề mặt.
- Chưa map bề mặt → lát §14.O.5–O.9 và cỡ S/M/L của SDD §2; chưa có mockup.

## 7. Câu hỏi cho chủ repo (ngoài D01–D13)

1. Đo và quyết về 110 mục `pro` trong dist công khai trước khi làm gì khác với D07?
2. Sửa ngay hai bug nhỏ không đụng frame: Enter-IME ở New…, và khóa SHA cho `git.merge`?
3. Chip Agents: giữ gửi thẳng (một chạm) hay đổi sang chèn nháp (an toàn hơn, thêm một chạm)?
4. Có cần một lượt thiết kế hình ảnh (mockup 32 bề mặt hoặc ít nhất các bề mặt P0) trước khi hiện thực, hay kỹ sư dựng thẳng theo primitive?
