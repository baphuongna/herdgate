# Handoff O5b-3 — Phone: sheet/menu ngoài frame, Đích vào chip header; dịch nhãn frame; phím 44×44 (D04, D02 E1/E3)

Chủ repo (05/12 22:58): "viết brief O.5b rồi giao tiếp ngay; xong O.5b rồi mới bump." D04 = (a) + **(ii)** (Đích vào chip
header); D02 = E1 + E3 **cùng làm, một baseline**. Số đo: `docs/specs/2026-12-05-herdview-ux-tavrix/04-decisions.md` §D04
(bổ sung đo 20:30), §D02; thiết kế: `02-design-shell.md`, `02-design-act.md`. **Đọc `herdview/AGENTS.md` trước.**
Trạng thái khi giao (06/12 01:45): HEAD `5a18df30`; O5b-1 (`1e419e0b`), O5b-2 (`070e78c8`), O5b-2b (`27c29094`) đã nằm trong cây;
cây sạch trừ `docs/research/2026-12-05-crossdesk/` (không phải của em). Từ vựng trạng thái giờ ở
`src/lib/client/pane-lane.ts` — chữ trạng thái em dùng phải lấy từ đó qua `t()`, không tự viết chữ mới.
Việc nặng về thiết kế: em quyết chi tiết trong phạm vi dưới, mỗi lựa chọn nêu lý do + số đo.

## 1. Phone (D04) — không đổi bố cục frame
Đo hiện tại (ảnh 390×844, `/tmp/hv-d01d04/phone-header.png`, thân pane đã che): header cao **39 px**, 5 nút icon **bước 34 px**
(nhỏ hơn 44×44), chip trạng thái là vòng tròn 34 px chỉ một chấm; chỗ trống ngang 28 + 32 px; dưới 768 px nút chuyển
Board/Danh sách/Subagents bị ẩn (`src/styles/agents4.css:46`, `components/agents/AgentsToolbar.tsx:30–34`) → phone
**không vào Subagents được**. Thân pane 783/844 px.
Làm:
a. **Subagents có lối vào trên phone** (menu Ứng dụng/…), không phụ thuộc nút đang ẩn.
b. **Explorer là sheet** (kit Sheet trên khung compact); mục "Cần bạn" đứng trước pin và gần đây.
c. **New…** cùng một form, trong sheet, một nút chính; chân sheet nâng theo bàn phím mềm (`visualViewport`).
d. **Đích + quyền theo (ii):** chip trạng thái trong ô header thành pill ngắn "● act" / "● read" (quyền `scope` của kết nối
   đang dùng; nhiều host thì theo host trên màn hình); host · pane đã ở khối tiêu đề (▾ để đổi) — chỉ cần chúng đọc được là
   đích. **Mọi nút header ≥ 44×44**: dời 1–2 nút icon vào menu "…". Không thêm hàng riêng, không lấy chiều cao của terminal.
e. Mọi control ngoài frame ≥ 44×44, không hover-only, không gesture riêng. Không thêm nút New, không đổi split,
   không lấy thêm hàng của terminal.
Đo và báo: bounding box từng nút header sau sửa; chiều cao thân pane trước/sau ở 390×844; số chạm để vào Subagents.

## 1b. Việc chuyển từ O5b-1: chip trả lời nhanh mở luôn màn trả lời
[Đ] Sau O5b-1 (`1e419e0b`), chip ở Agents chèn text vào nháp của pane rồi đưa người dùng về pane (`AgentsView.tsx` ~`:354`,
`retry(...)`), nhưng người dùng còn phải bấm **Reply…** để mở composer rồi mới bấm Gửi (suite `s4-agents` còn bước `textClick('Reply…')`).
Làm: sau khi chèn, mở luôn composer của pane đó (màn trả lời) để chỉ còn bấm Gửi; giữ đúng pane, đúng host;
không gửi thay. Sửa suite `s4-agents` cho khớp.

## 2. Dịch nhãn frame (D02 E1)
[Đ] `src/components/terminal/PaneToolbar.tsx` 0 lời `t()`, nhãn cứng: `:168` "Pane view", `:184, 346` "Find in pane",
`:196` "Re-read pane", `:198` "Keyboard", `:248, 251, 358, 362` "Pane tools", `:331` title "Back to the live viewport".
`src/components/terminal/KeyBar.tsx`: `:165` "Terminal keys", `:187–188` "Edit key bar" + mô tả, `:200` "Key bar keys",
`:223` "Arrow pad". **Tên phím** (Esc, Tab, Ctrl…) giữ nguyên.
Làm: đưa qua `t()` (vi/en). Lưu ý: `PaneToolbar.tsx:318` tìm nút bằng `button[aria-label="Pane tools"]` và suite Firefox
chọn theo nhãn → chuyển sang `data-testid`/thứ tự, không phụ thuộc ngôn ngữ. Nhãn là `aria-label`/`title` nên chữ nhìn thấy
của frame không đổi (trừ dialog "Edit key bar" khi mở).

## 3. Phím phone 44×44 (D02 E3)
[Đ] `src/styles/phone-compact.css:29–33`: phím cao `1.125rem` (18 px), rộng tối thiểu `2.5rem` (40 px).
Làm: **vùng chạm của mỗi phím ≥ 44×44** (đo bằng hit-test tại tâm và bốn góc). Ưu tiên giữ hàng mỏng về hình ảnh; nếu phải
cao hơn thì báo số px thân pane trước/sau. Không thêm hàng nào ngoài hàng phím hiện có.

## 4. Baseline mới (một lần chạm frame)
Chạy `node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline/package/herdview/dist <build> [W H pointer]` ở mọi cỡ trong
AGENTS.md; liệt kê **từng phần tử khác** (kỳ vọng: chỉ hàng phím trên khung touch/phone; khung desktop chuột mịn phải
identical). Thêm vào `herdview/AGENTS.md` một đoạn "Exception (05/12/2026, owner's direction — D02 E1/E3)" mô tả khác biệt
kỳ vọng; baseline mới sẽ là dist gói 0.16.10 (Cha chụp khi bump) — ghi vậy.

## Test
- `npm run typecheck` sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn ở HEAD (`hc-backend-robust` "a failed reopen…",
  `s6-rpc-count` "a real backend counts…"). Chạy từng suite Firefox một, không song song (`s6c-machines` đã flake dưới tải).
- Suite Firefox: cập nhật selector theo nhãn; suite phone (fit/s8-shell/workbench) đo 44×44 cho nút header và phím; thêm
  bước vào Subagents trên phone; New… trong sheet.
- Ảnh chụp sau sửa ở 390×844 và 1440×900 (lưu `/tmp/hv-o5b3/shots/`), liệt kê trong trả lời.

## Ràng buộc
- Trong checkout có thể có thư mục chưa commit không phải của em (ví dụ `docs/research/…`, `docs/` của Cha) — không đọc, không sửa, không xóa, không `git add`/`stash`/`checkout` gì.
- **Được sửa file frame:** `terminal/PaneToolbar.tsx`, `terminal/KeyBar.tsx`, `src/styles/phone-compact.css` và CSS shell
  của header. **Không sửa** `lib/client/{attach,session}.ts`, `terminal/{TuiTerminalView,XtermView,TerminalComposer}.tsx`,
  `TerminalPane.tsx`, `adapter/`, `vendor/`, `server/`, `plugin/`. **Không commit, không push, không bump.**
- **Mọi lệnh bash phải có thời hạn**: bọc `timeout <giây>` — test ≤ 300 s, build ≤ 300 s, một suite Firefox ≤ 900 s.
  Không dùng heredoc `<<EOF` cho script dài: ghi file rồi chạy.
- Env sạch: `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
  TERM=dumb <cmd>`. Build ra `/tmp`. Không deploy, không `systemctl`, không đụng Herdr/pane thật, không mạng.
- Chuỗi qua `i18n.ts` đủ vi/en. UI ghép recipe của `@/components/kit`. Thứ tự 2 → 3 → 4 → 1. Ước lượng 2–3 ngày.
  Sắp hết ngân sách: trả `CANDIDATE` nêu phần đã xong và phần chưa.

## Trả lời cuối (một tin nhắn, `CANDIDATE` ở dòng đầu)
Thay đổi đang có (file:dòng); số đo trước/sau (header, thân pane, phím, số chạm); kết quả frame-diff từng cỡ; ảnh;
kết quả test; câu hỏi cho Cha (nếu có); `git status --short`.
