# Handoff B — Thiết kế UI/UX Herdview trên TavrixUI (giai đoạn B, trên bản kiểm kê giai đoạn A)

Chủ repo (05/12): "dùng full TavrixUI 268 component đó để thiết kế các tính năng UI và UX, nếu trong đó không
có thì base trên chúng để viết ra UI/UX các tính năng 1 cách hoàn thiện nhất, không được kiểm qua loa cho có".
Giai đoạn A (bản kiểm kê) đã xong và được nghiệm thu; briefing này là **giai đoạn B: thiết kế từng vùng
hiệu năng trên nền bản kiểm kê đó**. Đọc trước: `docs/specs/2026-12-05-herdview-ux-tavrix/README.md`.

## Mục tiêu
Mỗi vùng tính năng trong spec §2 (11 vùng) và phần Shell/điều hướng/phone có **một tài liệu thiết kế** đủ để
một người hiện thực không phải tự quyết định lại: màn nào, bố cục, thành phần TavrixUI theo id, component viết
mới khi thiếu, bảng trạng thái, copy vi/en, hành vi phone, ghi chú hiệu năng, quyết định cần chủ repo chốt.

## Nền (Cha đã kiểm tại `6ac8717c`; nhánh `main`, thư mục thiết kế đã có giai đoạn A)
- Spec: `docs/specs/2026-12-05-herdview-ux-completion-sdd.md` — §1 chẩn đoán (P0/P1 phải được thiết kế
  xử lý), §2 tính năng đích + hợp đồng trạng thái, §3 quy tắc component, §4 ngân sách hiệu năng, §5 vòng
  software factory, §6 quyết định TavrixUI.
- Bản kiểm kê: `docs/specs/2026-12-05-herdview-ux-tavrix/01-catalog-audit.md` và `.json` (268 mục: **dùng 44 /
  có thể 116 / không 108**; cờ `rỗng` 49, `gãy` 3, `gãy inspector` 2, `chỉ demo` 39). Verdict và fit ở đó là
  *đề xuất* — được cải chính nếu đọc code cho thấy khác, nhưng phải dẫn `file:dòng`.
- Code hiện có: `herdview/AGENTS.md` (quy ước; frame terminal đã duyệt ở dòng 15–44), kit
  `herdview/src/components/kit/*` (đã bọc nhiều mục TavrixUI), các view `herdview/src/components/*`,
  `herdview/src/App.tsx`, i18n `herdview/src/lib/i18n.ts`, giao thức `herdview/src/lib/protocol/*`, CSS biến
  `--aui-*`/`--hv-*`, Tailwind 4; app **không có** `motion`/`radix-ui` trong `node_modules`; toàn bộ catalog
  TavrixUI không import package nào ngoài React.
- Nguồn TavrixUI: `herdview/vendor/tavrix/code/<section>/<id>/` (chỉ đọc, không sửa).

## Kết quả — ghi file ngay trong lúc làm; chỉ được tạo/sửa trong `docs/specs/2026-12-05-herdview-ux-tavrix/`
1. `02-design-shell.md` — Shell, điều hướng, **nhãn Đích** (host · workspace · pane · scope read/act), chrome
   phone, thông báo, banner hết hạn cửa sổ.
2. Mười một file `02-design-<vùng>.md`: `connect` (Kết nối), `find` (Tìm), `read` (Đọc), `act` (Hành động),
   `create` (Tạo), `delegate` (Giao), `evidence` (Lấy bằng chứng), `review` (Duyệt/gộp), `release` (Phát hành),
   `operate` (Vận hành), `learn` (Học). Mỗi file đủ **mười mục theo đúng thứ tự**:
   1. *Mục tiêu và việc của người vận hành* (từ §2) + tiêu chí nghiệm thu đo được.
   2. *Hôm nay* — bề mặt hiện có (dẫn `file:dòng` của `herdview/src`) và mục chẩn đoán §1 liên quan.
   3. *Màn và bề mặt đích* — từng màn: bố cục (văn bản + sơ đồ ASCII ở 1440×900 và 390×844), thành phần ghi
      rõ **id TavrixUI** (`section/id` từ bản kiểm kê), recipe kit, hoặc **component mới**.
   4. *Bảng trạng thái*: đang tải / rỗng / lỗi / offline-stale / `read` so với `act` (+ hết hạn cửa sổ nếu áp
      dụng) — mỗi ô: hiển thị gì, hành động nào khả dụng, vì sao.
   5. *Component viết mới* (nếu có): tên; **dựa trên mục TavrixUI nào** (id + `file:dòng` của phần mượn); props
      (tên, kiểu, bắt buộc?); trạng thái; bàn phím/focus; a11y (role/aria); khoá i18n; cỡ ước tính; test cần.
   6. *Copy vi/en* — bảng: khoá | vi | en, cho mọi chuỗi mới.
   7. *Phone 390 px* — giữ gì, chuyển sang sheet/menu gì, vùng chạm 44×44, thứ tự ưu tiên.
   8. *Hiệu năng* — chunk lazy, motion tôn trọng `prefers-reduced-motion`, không socket/poll mới, ngân sách §4.
   9. *Quyết định cần chủ repo chốt* — mọi xung đột với `herdview/AGENTS.md` (frame: `KeyBar`, `PaneToolbar`,
      `TerminalComposer`, `TuiTerminalView`, `XtermView`, `TerminalPane`, `attach`, `session`), mục `pro`
      (giấy phép), dependency mới, đổi hành vi. Không tự coi là được phép đổi.
   10. *Cổng nghiệm thu UI* — cách kiểm: suite Firefox (`herdview/test/ui/manifest.json`), frame-diff, cây
       accessibility, ảnh ở kích thước nào.
3. `02-design-map.json` — bản máy đọc: `{ "areas": [ { "id", "file", "surfaces": [ { "name", "tavrix":
   ["section/id", …], "kit": […], "newComponents": [ { "name", "basedOn": "section/id", "props": […],
   "states": […], "a11y": […], "i18nKeys": […] } ], "states": { "loading", "empty", "error", "offline",
   "readAct" } } ], "decisions": [ … ], "fixesDiagnosis": [ "P0-đích", "P0-chữ", "P1-done", "P1-phone",
   "P1-máy", "P1-hết-hạn", … ] } ] }` (`areas` có 12 phần tử: `shell` + 11 vùng).
4. `02-check.mjs` — tự kiểm (chạy từ gốc repo): đủ 12 area và 12 file; mọi id ở `tavrix`/`basedOn` có trong
   `01-catalog-audit.json`; id dùng có verdict `dùng` hoặc `có thể` (một id `không` chỉ được dùng nếu xuất hiện
   trong `decisions` kèm lý do); không dùng id cờ `rỗng`/`gãy`/`gãy inspector`; mọi surface có 5 trạng thái
   khác rỗng; mọi component mới có `basedOn` + ≥3 props + states + a11y + i18nKeys; khoá i18n có trong bảng
   copy của file; sáu mục chẩn đoán P0/P1 mỗi mục thuộc ≥1 area; mỗi file có đủ 10 mục theo thứ tự; mọi nhắc
   tới file của frame đều có mục tương ứng trong `decisions`. In số liệu; exit ≠ 0 khi thiếu.

## Ràng buộc
- Chọn component từ bản kiểm kê; với **mọi** id dùng trong thiết kế phải mở nguồn của nó và dẫn `file:dòng`
  cho prop/hành vi dựa vào. Không thiết kế trên mô tả. Không dùng mục `rỗng`, `gãy`.
- Không data giả trong bề mặt thật (dữ liệu mẫu chỉ ở Catalog/Lab). `read` không bao giờ hiện nút ghi; trả lời
  bằng chữ không thành Approve; accept không tự merge; hết hạn cửa sổ không thành "mất máy".
- Cổng a11y: 44×44 px vùng chạm coarse, tương phản chữ ≥4,5:1, mọi thao tác có đường bàn phím, IME tiếng
  Việt, reduced-motion. Thứ tự ưu tiên trong mỗi vùng: sửa P0/P1 trước, tính năng mới sau.
- Được tạo/sửa **chỉ** trong `docs/specs/2026-12-05-herdview-ux-tavrix/`. Không commit; không sửa code, kit,
  `vendor/`; không build/install; không đụng server/Herdr/pane; không mạng. Lệnh chỉ đọc được phép.
- Ghi file sau mỗi vùng; hết thời gian thì ghi rõ đã làm tới vùng nào. Ước lượng 2–4 giờ.
- Mở lại nếu: chủ repo đổi ưu tiên (mobile-first), quyết định giấy phép §12.1 đổi, hoặc bản kiểm kê bị cải
  chính ở mục đang dùng.

## Trả lời cuối (một tin nhắn, `FINDINGS` ở dòng đầu)
Số vùng xong/12; số id TavrixUI dùng (dùng/có thể/không), số component mới; **danh sách quyết định cần chủ
repo** (gom, mỗi quyết định một dòng); kết quả `02-check.mjs`; những gì chưa thiết kế sâu; phạm vi ghi đã trả
lại hay giữ lại.
