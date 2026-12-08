# O12-2 — Echo cục bộ ở view TUI (lane V): **vòng 2 = làm** theo thiết kế đã duyệt

Cùng worker (đã làm vòng 1), checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này.
Thiết kế được duyệt: `docs/specs/2026-12-08-local-echo/O12-1-design.md` (cha nghiệm thu vòng 1: `accept`). Mọi số "trước"
dùng lại §4 của thiết kế (V p50 49 / p95 223; G p50 326 / p95 438; n = 90; relay 81 ms + `rtt.json`). Ghi nhớ phát hiện
§2: **socket Herdr 0.9.5 trả lời theo lưới 100 ms**, không đẩy khung — vì vậy echo cục bộ là "đoán" kiểu mosh, **mặc định TẮT**,
và an toàn là cổng cứng.

## Những gì Cha chốt khác/thêm so với §5 [T → luật]

1. **Mặc định tắt**, pref `herdview.pref.` + khoá `"s2.localEcho"` = `false`. **Có công tắc** trong Settings (mục terminal,
   cùng chỗ với "Input mode"): nhãn "Local echo (experimental)" / tiếng Việt "Echo cục bộ (thử)", i18n en + vi
   (`src/lib/i18n.ts`, `i18n.vi.ts`), một dòng giải thích "vẽ ký tự gõ trước, mờ; xoá khi khung thật tới; không đoán khi
   chương trình không echo". Đổi pref có hiệu lực với pane đang mở không cần reload.
2. **Luật §3 (1–9) là hợp đồng**, kể cả các trường hợp con (cột `cols-1`, tiền tố, quá 1 ô, lỗi gửi, Ctrl-C/D, đổi pane,
   selection không chứa ghost, `document.hidden`, con trỏ ẩn `?25l`). Trần N = 8. Học đủ 3 phím đúng vị trí mới đoán.
3. **Không dùng `content_revision`** ở vòng này (không mở bridge/protocol). Không tăng số RPC/phím.
4. **Ghost vẽ ở lớp riêng** (`.hv-echo-ghost`): mờ (~45 % trộn nền), **không** vào buffer thật/xterm selection/copy;
   `view.write()` (xoá cả màn + vẽ khung thật) luôn thắng: sau mỗi khung thật, ghost chỉ còn phần **tiền tố chưa tới**
   (luật "khớp tiền tố").
5. **Số đo phải tách hai loại**: (a) *ghost hiện* = phím → ký tự (kể cả ghost) xuất hiện lần đầu; (b) *echo thật* = phím →
   khung thật chứa ký tự, ghost đã sạch. Cổng áp cho (a); (b) **không được xấu hơn trước** (V p50 ≤ 49 + 10, G p50 ≤ 326 + 20).
   Thêm hai bộ đếm trong pha echo: `ghostDrawn`, `ghostWrong` (khung thật không khớp tiền tố → xoá sạch) và
   `ghostCorrect` (khung thật khớp); ghi tỷ lệ.
6. **Cổng bật (đề xuất, Cha/chủ repo quyết sau khi đọc số)**: (a) p95 **V giảm ≥ 50 %** (≤ 110 ms) **và** **G giảm ≥ 40 %**
   (≤ 260 ms), đo **V + G + H** n ≥ 30 × 3 vòng trên loadavg ghi lại; (b) `ghostWrong / ghostDrawn ≤ 2 %` trên pha echo
   (gõ chữ thường + Enter trong bash ở pane fixture, 3 vòng); (c) không tăng RPC/phím; (d) **cổng cứng**: 12 unit test
   + pha Firefox `echo`/`echo-off` + **test mật khẩu** xanh: trên pane fixture thật chạy `stty -echo`, gõ 6 ký tự, chụp
   DOM + `pane.read`: **không** chứa ký tự nào, 0 ghost (dùng `heldSend`/FakeBackend cho kịch bản không echo: khung không
   đổi sau ≥ 2 phím ⇒ luật 9). Sai một cái trong cổng cứng ⇒ pref giữ tắt, báo rõ.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. `src/lib/client/local-echo.ts` (thuần) + `test/local-echo.test.ts` 12 test theo §5.2 (thêm test 13: pref tắt ⇒
   `predict()` luôn `null`). Chạy riêng file, rồi `node --test "test/*.test.ts"` (nền hiện tại **1085 = 1084 / 0 fail / 1
   skip** — không thêm fail).
2. Cắm `TuiTerminalView.tsx` (3 điểm), `attach.ts` (`writeGhost`, selection lọc ghost), `styles.css`, Settings + i18n.
   `tsc -p tsconfig.json` = 0.
3. `test/ui/terminal-input-firefox.mjs`: pha `echo` (send chậm 300 ms: ký tự hiện ngay với class ghost; nhả ⇒ ghost biến mất,
   ký tự có đúng một lần), pha `echo-off` (pref tắt ⇒ 0 ghost), pha mật khẩu (khung không đổi ⇒ 0 ghost, DOM không có ký tự).
   Chạy suite này + `fit`, `ux-frame` (không hồi quy); build ra `/tmp`, **không** `herdview/dist`.
4. Đo: `perf-driver.mjs --only h,v,g --phases echo --samples 30 --relay-ms 81 --rtt-profile /tmp/hv-o83e-accept/rtt-profile…`
   (đúng đường dẫn của vòng 1), pref **bật** qua `localStorage` trong trang trước phép đo (harness cho phép tiền cấu hình —
   nếu chưa có thì thêm một cờ `--local-echo` nhỏ ở driver, chỉ đọc pref); ghi (a), (b), `ghostDrawn/Wrong/Correct`,
   RPC/phím, loadavg; so với §4. Nếu máy nặng (loadavg > 5) thì ghi và chạy lại một lần khi nhẹ hơn.
5. Mutant ≥ 10 (bỏ học 3 phím; bỏ dừng-sau-khung-lệch; dự đoán Enter; bỏ trần N; ghost lọt selection; pref tắt vẫn đoán;
   bỏ xoá ghost khi lỗi gửi; bỏ luật cột cuối; tiền tố không giữ; `document.hidden` vẫn đoán), mỗi mutant một `not ok`.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi điểm cắm; số test trước/sau; tsc; ba suite Firefox exit; bảng trước/sau (a), (b) cho V/G/H với n và
loadavg; `ghostDrawn/Wrong/Correct`; RPC/phím trước/sau; test mật khẩu; mutant; **chưa kiểm** nói thẳng (Chrome/Safari,
IME tiếng Việt thật, máy chủ repo). Kết luận một dòng: **đề xuất bật hay giữ tắt** kèm căn cứ. `CANDIDATE commit <file>…`.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không sửa `herdview/server/**`,
`herdview/adapter/**`, `herdview/src/lib/protocol/hv.ts` (content_revision để vòng sau), `plugin/**`, `bin/**`, `src/**`;
không `systemctl`; không đụng Gate đang chạy, `~/.local/share/herdview-operator/**`; không mở cổng mới trừ cổng tạm của
harness trong `/tmp`; một suite/harness một lúc; đóng fixture trong `finally`. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb
timeout <N> <lệnh>`; harness thêm `HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core`.
Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế tiếp. Reply tiếng
Việt, [Đ]/[T].

## Xong — xem `O12-1-design.md` §6 (`146b9de0`; mặc định TẮT, chờ chủ repo quyết bật).
