# Herdview — Explorer: Space → Tab → Pane

Mở rộng UX4 của [SDD Hallmark](./2026-12-01-herdview-ux-redesign-sdd.md). Mục tiêu: nhìn hàng là biết nó thuộc đâu và thao tác trực tiếp trên đối tượng đó, nhất là trên điện thoại. Không mở rộng quyền operator hay sửa `frontend/ovis/`.

## 1. Rà hiện trạng

| Phát hiện | Hệ quả |
|---|---|
| `fromTuiSnapshot` ghép pane chỉ bằng `tab_id`, không đối chiếu `workspace_id`; bản ghi thiếu ID vẫn thành `tui:`/`tab:`. | Snapshot không nhất quán có thể vẽ sai cha; node vô danh vẫn chọn được. Đã thêm regression test và sửa phép chiếu trong lát E1. |
| `WorkspaceTree` có menu chuột phải từng hàng, nhưng nút thường trực là **Current pane actions**. | Trên touch dễ nhầm đang sửa pane mở, không phải Space/Tab mình vừa nhìn. Không dùng long-press làm đường duy nhất. |
| `New terminal or workspace` ở menu toàn cục; thao tác tạo tab theo Space trước đây lập tức tạo tab `shell`. | Không thấy nút tạo Space tại cây, không đặt được tên tab ngay, dễ dùng nhầm Space mặc định. Lát E1 thêm nút **New space** và form tab khóa đúng Space nguồn. |
| `Close workspace…` cố định `close_group: true` và dùng số con lúc mở dialog. | Trong lúc xác nhận, tab/pane có thể thêm/chuyển chỗ; cần kiểm lại danh sách sẽ bị đóng, không chỉ đếm một lần. |
| Nhóm repo/background, dấu pin và thứ tự riêng thay đổi bố cục cây. `Layout Doc` của hc nằm cùng bề mặt. | Quan hệ thật và nhãn tổ chức cục bộ lẫn nhau; cần tách mặc định, không vứt dữ liệu/pref cũ. |

## 2. Cây và nguồn dữ liệu

```text
spaces                          ⌕ + ⋯
▾ ● Herdgate                              ⋯
    ◉ Dev · api        đang chờ           ⋯
    ● Dev · pi         đang chạy          ⋯
    · Logs             shell              ⋯
▸ ○ Sandbox                              ⋯
● herdr-core                              ⋯
    ○ host-a · build                       ⋯
```

**Ngữ pháp Herdr** (`herdr/src/ui/sidebar.rs`, `ui/status.rs`, `config/sidebar.rs`, `workspace/aggregate.rs`) — người dùng chấm bản cây ba cấp là dài dòng so với sidebar Herdr, nên Explorer vẽ theo cùng ngữ pháp:

- **Trạng thái dẫn đầu mỗi dòng, bằng một glyph**: `◉` chờ (warning), `●` đang chạy (info, nhấp nháy chậm) hoặc xong (success), `○` rảnh, `·` shell/không rõ. Glyph của Space là trạng thái to nhất trong các pane con (chờ > chạy > xong > rảnh). Chữ ("needs you", "working") chỉ ở `aria-label`/`title` — Agents view mới là nơi đọc chữ.
- **Tab không là dòng**: theo quy tắc `aggregate.rs` (`multi_tab || !is_auto_named`), tên tab chỉ xuất hiện trong nhãn pane khi Space có nhiều tab hoặc tab được đặt tên (`label !== String(number)`), dạng `Tab · Pane`. Hành động rename/close tab nằm trong menu `⋯` của pane (**Rename tab…**, **Close tab…**) và **New tab in this space…** ở menu Space; `TabStrip` desktop vẫn là nơi sắp thứ tự tab.
- **Header một dòng 36 px** ` spaces` (nhỏ, đậm, muted như Herdr) + ⌕ (mở ô lọc, mặc định ẩn) + `+` + ⋯ (lọc All/Working/Needs you/hc/tui, Follow focus, Branch lines, Expand/Collapse, Layout Doc, Refresh). Lọc đang bật hiện một chip xóa được. Không icon thư mục/lớp, không đường guide, chevron màu accent.
- **Miễn G63 có chủ đích**: dấu `·` trong `Tab · Pane` là separator của Herdr (`tokens::separator`), giữ để khớp ngữ pháp gốc; không dùng `·` ở chỗ khác trong Explorer.
- Chỉ đo được: header desktop 145 → 36 px, điện thoại 165 → 53 px; fixture 2 Space/4 pane còn 6 dòng thay vì 8.

**Tab vẽ nguyên cả (`workbench-ops/TabLayout.tsx`).** Desktop: khi tab của pane đang xem có ≥ 2 pane và Herdr không zoom, mọi pane của tab được vẽ đúng hình chữ nhật của Herdr (`layouts[].panes`, ô), như TUI; mọi pane là mirror trần đồng nhất (tên hiện khi rê chuột); **một thanh công cụ đọc chung** nằm ở dải phía trên mọi pane, là thanh của pane đang focus (trạng thái nằm trong pane đó và được gửi lên thanh chung) nên đổi focus là đổi pane nó tác động; header phía trên cũng gọi tên pane focus. Chạm/-focus pane nào thì pane đó thành pane focus (`session.select`) và được **khung accent** vẽ trong hộp của nó (không dịch layout, không fade). Đổi focus trong tab **không được nạp lại gì**: khung (frame) của tab có một React key chung (`tab:<id>`) thay vì key theo pane, thanh công cụ của dải là **một component duy nhất** (`PaneToolbarBand`/`BandToolbar` trong `PaneToolbar.tsx`) nhận state/hành động pane focus qua `publish`/`serve`, nên header, dải và mọi mirror giữ nguyên node — test `s5-workbench-firefox.mjs` khẳng định cùng node `.xterm` và nút Find sau khi đổi focus. Miễn trừ có ghi nhận: animation vào của breadcrumb (`ui-bcrc-in`) tắt trong `.hv-pane-header` vì đổi focus không phải điều hướng. Điện thoại luôn một pane mỗi màn hình (Herdr mobile cũng vậy); zoom (`pane.zoom`) hoặc so sánh side-by-side thì về một pane. Đường phân cách là **overlay** (`SplitDividers`, dải bắt 14 px phủ lên biên, vạch accent 1 px khi rê/focus/kéo) ghi `layout.set_split_ratio {path, ratio}` — không chiếm hàng hay cột của pane; viền 1 px giữa các pane là `border` trong `box-sizing` của từng pane. Viewport trong tab **fit** theo lưới Herdr; History không bị giới hạn chiều cao để cuộn tự nhiên. Cuộn lên ở đầu Viewport mở History của chính pane đó; **Back to live** quay lại Viewport. `fittingFontSize` đo theo content box. **Divider resize (C07)**: dải grab 14 px phủ lên biên (không chiếm hàng/cột), `touch-action: none`, **grip 36×4 px hiện sẵn** ở giữa biên (muted, accent khi hover/focus/kéo); **cả hai hộp pane và biên đi theo con trỏ trong lúc giữ chuột**, nhưng lưới xterm giữ kích thước Herdr đã xác nhận. Thả mới ghi `layout.set_split_ratio` một lần; dùng path từ `layouts[].splits` thay vì đoán nhánh từ các biên trùng hàng/cột. Handle side-by-side web dùng lại grip của confluence (`withHandle`) với màu của divider (mặc định vendor tối-trên-tối). Sửa lỗi cũ: nút "Jump to bottom" của confluence Button là `position: relative` nên đè utility `absolute` → nằm trong flow, tràn panel side-by-side và sinh scrollbar trắng 12 px; giờ `.hv-term-body > .hv-jump-bottom` định vị tuyệt đối. Nghiệm thu: `s5-workbench-firefox.mjs` (dải ≥14 px, grip, hộp pane đi theo chuột trước khi ghi tỉ lệ) và `terminal-real-firefox.mjs` (kéo trên Firefox + Herdr 0.9.5: hai mép khớp khi giữ chuột, tỉ lệ 0.25 sau khi thả; cuộn bằng wheel qua output thật và quay lại live); `s7-chat` khẳng định panel side-by-side không tràn. Nghiệm thu tab layout: `s5-workbench-firefox.mjs` (2 pane 60/40, đúng một toolbar ở dải chung và hiện grid của pane focus, không pane nào có toolbar riêng, divider nằm đúng biên, pointer đổi focus kèm đổi grid, 390 px không có tab layout).

**Native terminal (bổ sung sau khi đối chiếu GoTTY).** Đoạn Viewport/History ở trên mô tả chế độ snapshot cho host cũ và scope `read`. Khi host cấu hình `HERDVIEW_HERDR_BIN` và có client socket tương ứng, scope `act` dùng `herdr terminal session control` (không takeover). Xterm fit vào từng hộp bằng `ResizeObserver`; trong lúc kéo divider, hộp pane chạy theo chuột, còn kích thước PTY được gửi sau khi lưới ổn định. Herdr vẽ ANSI và xử lý wheel, touch và Page Up/Down ngay trong pane; không chuyển màn History, không tạo scrollback thứ hai ở xterm. Kích thước và vị trí scroll là của PTY thật, không phải bản sao riêng theo thiết bị. `terminal-native-firefox.mjs` kiểm `stty size` khi kéo divider và thu cửa sổ, scroll offset của Herdr, pane bên cạnh không cuộn theo, và một pane tại 390 px.

- **Herdr TUI:** `workspace_id` → `tab_id` thuộc workspace đó → `pane_id` thuộc đúng cặp. Dùng ID từ `session.snapshot`; không suy theo label, số hàng, terminal title hay split geometry. Giữ Space/Tab rỗng nếu backend trả. Pane có ID nhưng thiếu/mâu thuẫn cha không chen vào nhánh khác; nếu cần hiển thị để chẩn đoán, đặt trong nhóm **Chưa xác định cha**, đọc được nhưng không có hành động phụ thuộc cha. Split phải vẫn là các pane ngang hàng dưới cùng tab.
- **herdr-core:** `terminal.list` + machine ID; nhóm terminal theo máy thực được báo; terminal local/không có machine ref là một nhóm riêng theo dữ liệu trả về. Không tạo Space/Tab giả. `Layout Doc` nếu giữ thì mở từ menu phụ, ghi rõ chỉ đọc; không dùng tạo cha cho terminal sống.
- **Khung:** desktop rail khoảng 248 px khi mặc định, không vượt giới hạn đã lưu trong `s8.explorerWidth`; hàng 26 px. Mobile sheet trên terminal, 44 px hit target cho hàng và nút hành động; panel cuộn riêng, không làm đổi rect terminal. Header chỉ giữ Create, lọc, ⋯; thời gian cập nhật, expand/collapse all, follow focus và worktree chuyển vào menu phụ. Không dùng nhãn uppercase; trạng thái quan trọng có chữ, không chỉ màu.
- **Điều hướng:** click chevron chỉ mở/thu nhánh; click Space chỉ mở/thu; click pane mở terminal; không gửi `focus` tới Herdr. Nút `⋯` ở mép phải mỗi dòng (desktop hiện khi rê/focus/dòng đang mở; cảm ứng luôn hiện), chạm không chọn dòng/không đóng sheet. Desktop hỗ trợ click phải; `Shift+F10` hoặc Menu key mở cùng hành động; `↑↓←→`, Home/End, typeahead vẫn theo tree. Một tab stop trong cây (nút `⋯` `tabindex=-1`), không nhét toàn bộ nút vào chuỗi Tab. Nếu `TreeView` vendor không hỗ trợ trailing action đúng a11y, dùng component app-owned, không patch vendor.
- **Selection:** pane đang xem, dòng đang focus và pane Herdr focus là ba trạng thái riêng. Lộ đúng đường cha của pane vừa chọn. Tìm kiếm giữ các tổ tiên của kết quả, tìm tên Space/Tab được kể cả không có pane; xóa bộ lọc khôi phục trạng thái mở trước search. Pref pin/mute/background vẫn chỉ cục bộ, không reparent cây mặc định; nhãn sắp xếp cục bộ phải nói rõ “trên thiết bị này”.
- **Peek:** giữ fix-u1/u2: chuột 400 ms, một `pane.read`, không xem trên chạm, không thay kích thước cây/pane, không chiếm watcher của terminal.

## 3. Hành động theo cấp

| Dòng | Tạo | Đổi tên / di chuyển | Đóng |
|---|---|---|---|
| Gốc Herdr TUI | **New space** → `workspace.create {label?, cwd?}`. Backend tạo kèm tab + shell; không gọi thêm `tab.create`. | Không có | Không có |
| Space | **New tab in this space…** → form khóa `workspace_id`. | `workspace.rename`, đổi thứ tự Herdr bằng `workspace.move` nếu người dùng chọn rõ; để khác với thứ tự cục bộ. | `workspace.close`, dùng `close_group: true` **chỉ** khi xác nhận đóng cả nhóm theo danh sách mới nhất. |
| Tab | **Split to add a pane…** → chọn pane mốc trong chính Tab và hướng phải/dưới → `pane.split {target_pane_id, direction}`. Với Tab không có pane mốc, giải thích không thể split; không dùng pane của Tab đang focus. | `tab.rename`, `tab.move` sắp thứ tự trong Space. Không gọi `tab.move` để chuyển qua Space khác. | `tab.close {tab_id}` sau xác nhận số pane sẽ dừng. |
| Pane TUI | **Split right / down** trên chính pane. Khác với **Open side-by-side**, vốn chỉ thay bố cục web. | `pane.rename`; move dùng `pane.move` với picker Space → Tab → pane mốc. Schema cũng có `new_tab`/`new_workspace`, để lát sau; chỉ dùng một RPC cho mỗi move. | `pane.close {pane_id}`, cảnh báo tiến trình sẽ dừng; nếu đây là pane cuối, không hứa giữ nguyên Tab/Space, theo snapshot Herdr. |
| Terminal hc | **New terminal** trên hc; operator không gửi `terminal.run.on`. | `terminal.label`; quản lý máy vẫn ở Machines, không làm giả Move tab. | `terminal.kill`, xác nhận như pane. Không gửi `workspace.*`, `tab.*`, `pane.*` cho hc. |

### Hợp đồng create / rename / close

1. Dialog có đúng một tiêu đề và một nút đóng, nền đặc, focus vào ô tên khi tạo/đổi tên; backdrop, Esc và Back chỉ đóng lớp trên cùng. Hiện breadcrumb mục tiêu, ví dụ `Herdgate / Dev / pi`. Nút **Đóng pane/Đóng tab/Đóng cả space** rõ hơn **Xóa** vì không xóa repo, worktree hay file.
2. Ghi chỉ khi `act`, backend đích online và inventory đích là `current`. Kiểm lại connection identity + ID + quan hệ cha trước submit. Trong `read`, vẫn lọc, mở, pin và mute không RPC ghi. Khi offline/stale giữ dữ liệu đã biết ở trạng thái chỉ xem, không kết luận “không có Space”; phân biệt syncing, empty, no match, stale và unavailable.
3. Từ snapshot **không lọc** lấy danh tính/tập tab/pane bị ảnh hưởng và agent đang chờ/chạy trước khi đóng. Nếu tập thay đổi trước confirm, đổi nội dung xác nhận và yêu cầu xác nhận lại; nếu target đã biến mất hoặc host đổi thì không gửi. Đây là kiểm phía client, không phải precondition nguyên tử phía Herdr.
4. Chặn double-submit, không tự gửi lại write. Sau RPC, đợi inventory; nếu kết quả chưa rõ, giữ thông báo “Kiểm tra lại” thay vì đóng/move lần nữa. Thành công: reveal hàng mới và pane mới được backend trả; sau close, ưu tiên pane sống cùng Tab rồi cùng Space, nếu không thì fallback theo snapshot; trả focus về hàng còn sống hoặc nút tạo.

## 4. Cắt triển khai và nghiệm thu

- **E1 — Hàng đúng cha + tạo tại đúng cấp.** `model.ts`, `NewTerminalDialog.tsx`, `WorkspaceTree.tsx`, `session.ts`. Có nút New space, nhập tên/CWD; form tạo tab khóa ID Space của dòng nguồn. Tạo qua RPC đã có; giữ nguyên đường rename/close cũ. Kiểm ID bị thiếu, cha sai, tên trùng, tạo tab khi Space đang focus khác Space nguồn.
- **E2 — Sidebar/sheet và `⋯` theo hàng (đã làm theo ngữ pháp Herdr, xem §2).** Menu cho Space và pane không cần chuột phải, hành động tab nằm trong menu pane; test 1440×900 và 390×740 trong `s5-workbench-firefox.mjs` (tạo Space/Tab đúng cha, menu theo hàng) và `ux-overlay-firefox.mjs` (rect không đổi khi peek/menu mở). Còn lại: tách `ExplorerTree`/`ExplorerToolbar` khỏi `WorkspaceTree` khi sửa tiếp.
- **E3 — Áp dụng chung cho rename, đóng và split.** `ExplorerActionDialog` nhận target theo ID, trả focus; thêm kiểm tra cascade và tự chọn sibling sau close. Test xác nhận lại khi danh sách con đổi, cancel gửi 0 RPC, confirm đúng 1 RPC đúng cấp, pane cuối, bằng fixture hai Space tên trùng. Chạy cùng kịch bản read và stale: 0 write.
- **E4 — Picker move và sắp xếp.** Di chuyển qua Space/Tab chỉ qua `pane.move` được schema hỗ trợ; chọn cha thật, xử lý source cuối tab, không kéo/thả mơ hồ. Pin/repo/background là nhóm tùy chọn, không thay cây ownership.

Căn cứ: schema Herdr API protocol 22 (`frontend/ovis/scripts/herdr-schema.json`, đọc để đối chiếu, không sửa), schema hc 0.1.21, `herdview/src/lib/{model.ts,client/session.ts}`, `herdview/server/operator.ts`, `herdview/test/ui/s5-workbench-firefox.mjs`, `herdview/test/ui/ux-overlay-firefox.mjs`. Nghiệm thu dùng fixture cô lập; không chạy thao tác đóng trên phiên operator thật.
