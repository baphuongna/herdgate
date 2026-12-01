# Ovis 0.5.9 → Herdview: checklist tính năng theo hành vi

Phạm vi: Ovis web tại pin [`fe3058a`](https://github.com/devswha/ovis/tree/fe3058a39947f73fdcca3ef50aaacb55dc5f326b). Có ghi riêng năng lực desktop/native/CLI để không nhầm với web. Đây là checklist hành vi, không phải số feature do upstream công bố hay chứng nhận đã chạy thử từng tính năng. [Inventory kỹ thuật](2026-11-30-herdview-ovis-inventory.md) chứa danh sách file; [lộ trình SDD](2026-11-30-herdview-ovis-learning-sdd.md) quyết định thứ tự triển khai. Thống kê này **không** cộng module, trang marketing, bản dịch hay các chỉnh sửa nhỏ trong changelog thành feature độc lập.

**Đặc tả các tính năng còn thiếu và thứ tự lát cắt (01/12):** [`2026-12-01-herdview-remaining-features-sdd.md`](2026-12-01-herdview-remaining-features-sdd.md) — lúc mở (00:30) 144 hàng `Chưa`/`Một phần` trong phạm vi xếp thành S2–S8; S1 (fix roster + A13 + A14) đã apply. **01/12 03:50 — S2, S3, S4, S5, S6, S8 đã apply** (6 worker worktree, nghiệm thu trên `herdview` `aceffe81`: typecheck 0, unit 284/284, Firefox 12/12 + catalog + fixture thật — bảng bằng chứng ở SDD §7). A–J trong phạm vi nay: **73 `Có` · 34 `Một phần` · 46 `Chưa`**; cột Herdview của từng hàng đã ghi lát cắt (S2b…S8b, S7a) và phần còn thiếu. **S7 discovery (07:45)**: 30 hàng chat/transcript = 2 có nguồn · 7 một phần · 21 blocked (Herdr 0.9.5/hc 0.1.21 không có transcript/approval/question/plan/usage/context) — S7a đã apply (F19, F34, A03, F39, F27 phần có nguồn), S7b chờ quyết định người vận hành; S9 (7 hàng) chờ upstream.

**Bản đồ nguồn kiểm bằng máy (30/11 23:40, vòng 2):** [`2026-11-30-herdview-ovis-deep-feature-map.md`](2026-11-30-herdview-ovis-deep-feature-map.md) — 244 hàng (A–J có ở 0.5.9, K đã bỏ, U unreleased) trên 12,419 mục nguồn ở 18 bề mặt (thêm ở vòng 2: 95 API name, 97 `OVIS_*`, 3,290 chuỗi UI, 69 hàng Settings, 1,129 bullet docs, release-summaries 4 ngôn ngữ); `docs/specs/tools/ovis-feature-coverage.py` chứng minh mọi bullet CHANGELOG/fragment/setting/shortcut/route/file/heading trỏ về một hàng và mọi hàng có nguồn.

**Cột Herdview:** `Có` = luồng cơ bản hiện diện; `Một phần` = chức năng gần nhất nhưng còn khác Ovis; `Chưa` = chưa làm; `Thay thế` = dùng Herdgate/Gate thay vì nhân đôi; `Ngoài` = chưa thuộc phạm vi. Không hàm ý public/mobile đã nghiệm thu. `C/` = `frontend/ovis/src/components/`; `L/` = `frontend/ovis/src/lib/`; `S/` = `frontend/ovis/server/`; `P/` = `frontend/ovis/public/`; `D/` = tài liệu upstream đọc từ **cùng pin trong bare mirror**, vì vendor bỏ `docs/`; `DESIGN`, `README`, `CHANGELOG` là file ở gốc `frontend/ovis/`. Pin có cả nhánh upstream lẫn code bị tắt trong profile Ovis local-only của Herdgate; đừng lấy sự hiện diện của source làm bằng chứng runtime bật. Xem [UPSTREAM](../../frontend/ovis/UPSTREAM.md).

**Dùng catalog:** chỉ cột gợi ý free/MIT dưới đầu mỗi nhóm là ứng viên triển khai (giữ notice); `—` nghĩa là tiếp tục dùng primitive/backend hiện có, không mặc định phải viết mới. Không dùng các entry Pro chưa xác minh quyền. Catalog không cung cấp hợp đồng backend hay thay cho test.

## A. Terminal — màn hình, cuộn và đọc

Ứng viên UI free: `button`, `badge`, `text-field`, `segmented-control`. Renderer/VT không lấy từ catalog.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| A01 | Hiện shell/TUI thật và gửi phím thô cùng pane | `C/PaneTerminal.tsx`, `D/guide.md#features` | Một phần — hc attach; TUI mirror ANSI, không phải stream |
| A02 | Đổi Chat ↔ Terminal tuỳ pane; khi chat không dùng được có **Keep Terminal**; lệnh terminal-only gửi từ chat mở terminal đè lên chat trong browser đó | `C/LensToggle.tsx`, `L/paneLens.ts`, `D/guide.md#features` | Chưa — Agents chỉ mở pane, không có Chat lens |
| A03 | Peek terminal trên chat rồi quay lại đúng vị trí đọc | `L/terminalPeek.ts` | Một phần — peek terminal chỉ đọc (xterm thứ hai qua `pane.read`/`terminal.read`), giữ vị trí cuộn local, không resize/focus (S7a); chưa có chat để quay về |
| A04 | Giữ lưới gốc khi xem từ client hẹp | `L/useTerminalRefits.ts`, `DESIGN#terminal-host` | Có ở mirror TUI; hc attach tương tác có fit/resize |
| A05 | Wrap lưới rộng để đọc trên mobile; bật lại Original width | `L/terminalFold.ts` | Có — fold lưới ở mirror TUI (second xterm, bật lại Original width) (S2b); hc live giữ lưới PTY |
| A06 | Vẽ bằng lớp libghostty-vt, fallback xterm khi lớp vẽ không dùng được | `L/ghostty/overlay.ts` | Chưa — xterm DOM |
| A07 | Vẽ vị trí/con trỏ từ terminal thật | `L/terminalScreen.ts`, `L/ghostty/screenRows.ts` | Một phần — hc thật, TUI ước lượng |
| A08 | Ghép redraw đồng bộ của ứng dụng (xterm 6 chờ cả frame, tối đa 1 s, như herdr đánh dấu) để không thấy khung dở | `D/guide.md#features` | Một phần — mirror vẽ một snapshot/lần, chưa đối chiếu frame/paint |
| A09 | Hiển thị ảnh Kitty trong terminal | `L/terminalImages.ts`, `L/ghostty/itermKitty.ts` | Chưa |
| A10 | Hiển thị ảnh iTerm và Sixel | `L/itermPictures.ts`, `L/ghostty/sixel.ts` | Chưa |
| A11 | Làm nét box-drawing/block và sửa độ rộng glyph nhiều cell | `L/terminalBoxGlyphs.ts`, `L/terminalGlyphs.ts` | Chưa có lớp sửa riêng |
| A12 | Đồng bộ cuộn lịch sử với Herdr/native client | `L/terminalWheel.ts`, `DESIGN#terminal-host` | Có ở native (01/12, host có `HERDVIEW_HERDR_BIN`, scope `act`) — wheel/Page Up/Down đi `attach.scroll`, Herdr cuộn scrollback thật và chia sẻ vị trí với các client khác (`attach.ts`, `adapter/core.ts`); mirror và `read` vẫn là History snapshot 600 dòng cục bộ |
| A13 | Find trong lịch sử (Mod+Shift+F), số kết quả, trước/sau, highlight; **nhảy/cuộn trong find di chuyển viewport chung cho mọi client kể cả TUI** | `C/FindBar.tsx`, `L/paneFind.ts`, `D/guide.md#features` | Một phần — find cục bộ trên viewport, History 600 và scrollback hc sống (`@xterm/addon-search`, Mod+F, đếm, trước/sau, case, `TerminalFindBar.tsx`, `L/find.ts`); chưa đồng bộ viewport với TUI/app |
| A14 | Jump to bottom khi đang ở trên lịch sử | `C/TerminalViewportTools.tsx` | Bỏ có chủ đích (01/12) — không có nút riêng; native cuộn về cuối bằng wheel/vuốt/Page Down như terminal thật, snapshot mode chỉ giữ **Back to live** để rời History (`TuiTerminalView.tsx`, `XtermView.tsx`) |
| A15 | Đọc toàn bộ output qua chế độ riêng | `L/useWholeOutput.ts` | Có — History 600/2000/5000, ngân sách tính theo byte JSON thật (`MAX_FRAME_BYTES − 512`), adapter trả `frame_too_large` thay vì để socket chết (S2b, fix-r1) |
| A16 | Chuyển wheel/drag cho ứng dụng terminal hỗ trợ chuột (giữ Alt để cuộn nhanh hơn bằng trackpad); drag trong pane OpenCode vào OpenCode, Shift/Option-drag để chọn trong Ovis; Codex chọn/cuộn khi bật thử nghiệm | `L/terminalWheel.ts`, `D/guide.md#features` | Một phần — native: Herdr tự mã hoá SGR chuột cho app đang bật mouse reporting (`wheel_routing`, kèm cột/dòng/modifier), còn lại cuộn scrollback; mirror không hứa passthrough chuột; drag chưa |
| A17 | Touch fling và pacing wheel trên điện thoại | `L/touchFling.ts`, `L/touchWheelPacer.ts` | Có — `touch-wheel-pacer.ts` (S2b); chưa nghiệm thu máy thật |
| A18 | Pinch đổi font terminal | `L/pinchFontSize.ts` | Có — pinch → `s2.fontSize` (S2b) |
| A19 | Chọn font terminal, line height và font cài trên thiết bị | `L/fontFamily.ts`, `L/terminalLineHeight.ts`, `L/installedFonts.ts` | Một phần — chọn font + line height (S2b); chưa nạp font cài trên thiết bị |
| A20 | Mở link HTTP(S) trong terminal | `L/terminalFileLinks.ts` | Có — link HTTP(S) mở `noopener,noreferrer`, tap replay cho `WebLinksAddon` (S2b) |
| A21 | Ngừng đọc nền khi tab ẩn, bắt lại khi hiện | `L/visibility.ts` | Có với polling TUI |
| A22 | Nhường attach khi rời pane, gắn lại khi cần | `L/usePaneAttach.ts`, `L/paneTerminalShared.ts` | Một phần — đóng/mở có stream ID, chưa tương đương lease |
| A23 | Screen-reader đọc hàng terminal và thông báo cập nhật | `L/ghostty/overlay.ts`, `DESIGN#accessibility` | Một phần — `screenReaderMode` xterm 6 (S2b); chưa nghiệm thu với reader thật trên máy thật |

| A24 | Tốc độ wheel 1×–10×, tối đa một wheel report cho mỗi sự kiện wheel | `CHANGELOG#0.3.41`, key `terminalWheelSpeed` | Có — `scrollSensitivity` 1×–10× đổi lúc sheet mở (S3b) |
| A25 | Terminal "mirror" khi herdr không attach được (Windows, PC không có attach): bridge đọc màn hình vài lần/giây, chỉ gửi row đổi và hiện gì mình gõ | `CHANGELOG#0.3.38`, `CHANGELOG#0.3.42`, `S/mirror.ts`, `S/mirror-input.ts` | Một phần — TUI mirror của Herdview là cách này cho Herdr TUI; chưa có mirror cho pane hc không attach được |
| A26 | Trả lời query của chương trình (vị trí con trỏ, mode report) từ terminal web vào hc như input tự động | `CHANGELOG#0.5.0` | Chưa |
| A27 | Chọn hình dạng con trỏ terminal (block/bar/underline) và có nháy không, cho mọi pane; chương trình tự đặt style thì theo chương trình | `CHANGELOG#0.4.7` | Có — hình dạng + nhấp nháy con trỏ, mọi pane (S2b) |

## B. Terminal — thao tác, bàn phím và an toàn nhập

Ứng viên UI free: `kbd`, `button`, `text-area`, `switch`, `form-field`, `notification-stack`. Transport/input dùng hàng đợi và scope hiện có.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| B01 | Hàng phím nhanh cuộn ngang: Esc, Tab, Ctrl, Enter, mũi tên | `C/KeyBar.tsx` | Có — KeyBar (S3b) |
| B02 | Sửa thứ tự/phím của KeyBar và xem trước | `C/KeyBarSettings.tsx` | Có — editor KeyBar (S3b) |
| B03 | Modifier giữ một lần hoặc khoá nhiều lần | `L/keys.ts`, `L/useTypedKeys.ts` | Có — modifier giữ/khoá (S3b) |
| B04 | Pad mũi tên, giữ để lặp phím di chuyển/sửa | `C/KeyBar.tsx`, `L/keyRepeat.ts` | Có — pad mũi tên, giữ để lặp (S3b) |
| B05 | Mở/ẩn bàn phím điện thoại theo thao tác có chủ ý | `L/keyboardControl.ts` | Một phần — nút Keyboard |
| B06 | Giữ preedit, phân biệt Enter chốt IME với Enter gửi | `L/useTerminalSends.ts`, `DESIGN#terminal-host` | Một phần — guard composition IME, ca tổng hợp (S3b); Safari replacement-text/Gboard sau Backspace chưa nghiệm thu máy thật |
| B07 | Nhập nhanh trước khi pane mới attach xong | `L/typeAhead.ts` | Có — type-ahead, đếm queued (S3b) |
| B08 | Composer giữ draft theo pane | `L/terminalDraft.ts`, `C/TerminalInput.tsx` | Có — giữ qua đổi pane trong phiên; không phục hồi qua reload |
| B09 | Insert/Paste không Enter; Send là hành động riêng | `C/TerminalInput.tsx`, `L/useTerminalSends.ts` | Có |
| B10 | Trả lại/giữ input chưa gửi, xem lại sau đứt kết nối | `C/UnsentText.tsx`, `C/PendingMessages.tsx` | Có — unsent text trả lại sau khi gửi bị từ chối (S3b) |
| B11 | Copy selection khi buông drag (tôn trọng `[ui] copy_on_select` của herdr), Ctrl+C copy thay vì interrupt | `L/useSelection.ts`, `D/guide.md#features` | Có — copy-on-release + Ctrl+C copy khi có selection + nút Copy cho pane hc, **cục bộ ở mọi scope**, không gửi byte (S3b, fix-r1) |
| B12 | Đưa đoạn selection vào composer dưới dạng trích dẫn, chưa gửi | `L/terminalQuote.ts` | Có — Quote selection vào draft, kể cả scope read (banner chỉ-đọc vẫn giữ hàng cục bộ), không gửi (S3b, fix-r1) |
| B13 | OSC 52 clipboard có cổng gesture | `L/osc52Clipboard.ts` | Có — cổng OSC 52 ask/allow/deny, cap 100 KB, từ chối ký tự điều khiển (S3b) |
| B14 | Paste đường dẫn thư mục hoặc chèn file từ picker | `L/pasteFolders.ts`, `DESIGN#terminal-host` | Một phần — chèn đường dẫn (S3b); picker file chưa |
| B15 | Chế độ nhập che bí mật trong terminal | `C/SecretInput.tsx` | Có — chế độ nhập che bí mật (S3b) |
| B16 | Điều hướng bằng prefix/phím Herdr | `L/herdrKeys.ts` | Có — điều hướng phím Herdr, chỉ trong terminal/composer (S3b) |
| B17 | Ghi/chỉnh/tắt shortcut và cảnh báo xung đột OS/trình duyệt; mặc định Mod+Shift+K/J/E/B/O/↑↓/PageUp↓/,; phím dấu đọc theo vị trí vật lý (độc lập layout); từ chối hợp reserved, "Save anyway" cho Ctrl/Alt; lưu theo browser | `L/shortcutBindings.ts`, `L/shortcutRecorder.ts`, `D/guide.md#keyboard-shortcuts` | Một phần — ghi/chỉnh shortcut (S3b); cảnh báo xung đột OS/trình duyệt chưa |
| B18 | Command palette tìm pane (theo PC/workspace/nhánh/tab/tiêu đề/loại agent, Recent nhớ PC), tìm Settings theo từ đồng nghĩa, duyệt thư mục `~/`, chạy plugin action | `C/CommandPalette.tsx`, `L/paletteSearch.ts`, `D/guide.md#features` | Có — tìm pane theo host/workspace/tab/title/agent/id (S6b) |
| B19 | Giữ màn hình sáng khi tương tác terminal | `L/wakeLock.ts` | Có — wake lock sau touch thật, có probe (S3b) |
| B20 | Chế độ quan sát: không gửi phím hoặc chiếm lưới/tương tác | `L/paneObserving.ts`, `DESIGN#role` | Có scope `read`; không đồng nghĩa parity lease của Ovis |

| B21 | Chọn chế độ nhập terminal: input line hay gõ thẳng, `Auto` theo thiết bị (desktop và phone từ 0.4.9 mặc định gõ thẳng) | key `terminalInputMode`, `CHANGELOG#0.3.44`, `CHANGELOG#0.4.9`, `D/terminal-input.md` | Có — Auto/line/direct (S3b) |

## C. Workspace, tab, pane và phiên

Ứng viên UI free: `tree-view`, `dialog`, `context-menu`, `resizable`, `tag-input`, `form-field`.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| C01 | Duyệt cây workspace → tab → pane; menu hàng bằng right-click/context key/⋯ trên touch | `C/Sidebar.tsx`, `C/TabStrip.tsx`, `C/RowMenu.tsx` | Có |
| C02 | Tạo workspace theo thư mục chỉ định | `C/NewSessionDialog.tsx` | Có — shell/terminal, chưa có wizard agent |
| C03 | Tạo tab/shell trong workspace hiện có | `C/TabStrip.tsx`, `L/newSession.ts` | Có |
| C04 | Duyệt/chọn thư mục và tạo thư mục mới trong trình duyệt | `C/DirectoryBrowser.tsx`, `D/guide.md#features` | Chưa — nhập đường dẫn |
| C05 | Chọn thư mục gần đây | `C/RecentFolderChips.tsx` | Chưa |
| C06 | Split ngang/dọc và mô tả bố cục split | `C/PaneCanvas.tsx`, `C/SplitDividers.tsx` | Có split tạo pane; pane web không thay lưới thật |
| C07 | Kéo divider để đổi tỉ lệ split trong layout thật | `C/SplitDividers.tsx`, `L/layoutActions.ts` | Có — divider → `layout.set_split_ratio` (S5b) |
| C08 | Đổi tên workspace/tab/pane | `C/Sidebar.tsx`, `C/TabStrip.tsx`, `L/paneName.ts` | Có — đổi tên workspace/tab/pane (S5b) |
| C09 | Đóng pane/tab/workspace, hỏi lại theo ngữ cảnh | `C/ConfirmDialog.tsx`, `D/guide.md#keyboard-shortcuts` | Có — đóng có hỏi theo ngữ cảnh (S5b) |
| C10 | Tự chọn pane hợp lý sau khi đóng hoặc tạo | `L/paneAfterClose.ts`, `L/newSession.ts` | Có |
| C11 | Kéo/long-press hoặc phím để sắp lại workspace | `L/workspaceOrder.ts`, `L/touchReorder.ts` | Có — sắp lại workspace theo thiết bị + thứ tự tab của Herdr (S5b); chưa kéo |
| C12 | Sắp thứ tự tab, xử lý overflow và cuộn dải tab | `L/useTabReorder.ts`, `L/tabOverflow.ts` | Một phần — thứ tự tab qua `tab.move` + dải tab (S5b); overflow/cuộn dải chưa |
| C13 | Kéo/move pane, xem preview drop | `L/paneMove.ts`, `C/SplitDropPreview.tsx` | Một phần — move pane qua lệnh (S5b); kéo/preview drop chưa |
| C14 | Swap/zoom pane | `L/layoutActions.ts`, `DESIGN#tab-strip-and-pane-canvas` | Có — swap/zoom (S5b) |
| C15 | Khoá pane hoặc mute thông báo riêng từng pane | `L/paneLocks.ts`, `L/paneMutes.ts` | Có — mute/lock/pin theo pane, pref thiết bị (S5b) |
| C16 | Nhóm worktree theo repository | `L/repositoryWorkspaces.ts` | Có — nhóm worktree theo repo (`worktree.list`, opt-in `s5.branches`) (S5b) |
| C17 | Chọn nhánh và tạo/mở worktree từ UI | `C/WorktreeDialog.tsx`, `L/worktreeBranches.ts` | Có — dialog tạo/mở worktree (`worktree.create/open`, act) (S5b) |
| C18 | Lịch sử phiên, Resume phiên cũ | `C/SessionHistory.tsx` | Chưa — không nhầm với History output |
| C19 | Thống kê phiên/thời gian turn | `L/sessionStats.ts`, `C/TurnTime.tsx` | Chưa |

| C20 | Đánh dấu NOT RESTORED và hiện lý do của herdr cho pane không khôi phục được sau restart | `CHANGELOG#0.3.34` | Có — NOT RESTORED + `restore_error` (S5b) |
| C21 | Di chuyển tab sang workspace khác (`tab/move`, `tab/move-to-workspace`); kéo tab một pane lên hàng workspace là phần unreleased (U19) | `/api/tab/move-to-workspace`, `CHANGELOG.d/tab-workspace-drag.md` | Một phần — `tab.move` trong workspace (S5b); sang workspace khác chưa |
| C22 | Mỗi cửa sổ mở lại đúng pane của nó sau reload; cửa sổ mới mở pane dùng cuối | `CHANGELOG#0.3.0`, `L/pageRestore.ts`, `L/lastViewedPane.ts` | Có — last pane mỗi cửa sổ (S5b) |

## D. Shell, điều hướng và khả năng tiếp cận

Ứng viên UI free: `tree-view`, `resizable`, `badge`, `breadcrumb`, `skeleton`, `empty-state`.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| D01 | Tìm/lọc workspace và agent tại sidebar | `L/sidebarFilter.ts` | Có cơ bản — lọc Explorer theo chữ/trạng thái/backend |
| D02 | Ghim workspace/agent vào sidebar (thẻ Pinned, kéo/Alt+↑↓ sắp trong thẻ; **Lock agent** trên agent đã ghim để không đóng được); trên hc pin đồng bộ qua label `herdr.pinned` | `L/sidebarPins.ts`, `D/guide.md#herdr-app-terminals` | Một phần — pin theo thiết bị (S5b); sắp trong thẻ/kéo/Alt+↑↓ chưa |
| D03 | Peek pane từ sidebar | `L/sidebarPeek.ts` | Chưa |
| D04 | Đổi rộng sidebar, chia và thay tỉ lệ vùng PCs/Agents | `C/SidebarResizer.tsx`, `C/SidebarSplit.tsx` | Một phần — lưu `s8.explorerWidth` (S8b); kéo divider vùng PCs/Agents chưa |
| D05 | Side-by-side và pane canvas theo tab | `C/PaneCanvas.tsx`, `L/useSplitView.ts` | Một phần — hai pane xem cạnh nhau, không phải toàn canvas Ovis |
| D06 | Header hiển thị ngữ cảnh workspace/tab/pane | `L/headerCrumb.ts`, `L/headerSessions.ts` | Có cơ bản |
| D07 | Chỉ báo trạng thái nối và đường đi hiện tại | `C/ConnectionLine.tsx`, `C/ConnectionRouteMark.tsx` | Có — `ConnectionLine` (S6b) |
| D08 | Drawer/sheet mobile, Back theo từng lớp và safe area | `L/sheetHistory.ts`, `L/edgeSwipe.ts`, `L/safeArea.ts` | Có — `BackLayers`, Back theo lớp (S8b) |
| D09 | Skeleton trạng thái đang tải | `C/Skeleton.tsx` | Có |
| D10 | Trang lỗi render và retry | `C/AppCrash.tsx`, `C/RenderBoundary.tsx` | Có — ErrorBoundary + Retry (S8b) |
| D11 | Contrast/motion/focus/ARIA và thông báo chữ cho screen reader | `L/useAnnouncedText.ts`, `DESIGN#accessibility` | Có — contrast ≥4.5:1 đo 2 theme, ARIA, thông báo chữ (S8b) |
| D12 | Deep link tới pane hoặc trang cài đặt cụ thể | `L/deepLink.ts` | Có — `#pane=`/`#settings/<section>` (S8b) |

| D13 | Hàng workspace hiện nhánh git ở dòng hai; worktree treo dưới repo bằng nhánh cây; đọc nhánh theo lô mỗi 30 s | `CHANGELOG#0.4.12`, `CHANGELOG#0.5.0`, `L/paneBranch.ts` | Có — nhánh ở dòng hai, worktree dưới repo (S5b, opt-in) |
| D14 | Thanh trạng thái desktop dưới pane: PC › workspace › nhánh, đường kết nối, số phiên chờ; PC load có thể bật vào đây | `C/StatusBar.tsx`, `CHANGELOG#0.5.0`, `CHANGELOG#0.5.3` | Có — StatusBar PC › workspace › nhánh, đường nối (S5b) |
| D15 | Quan hệ với cửa sổ herdr TUI: Separate / Use alongside / Follow its focus | key `followHerdrFocus`, `CHANGELOG#0.5.0`, `L/herdrWindow.ts`, `/api/herdr-ui` | Có — Follow its focus (S5b) |
| D16 | Tách "workspaces nền" (tool đánh dấu `role=background`) ra khỏi danh sách thường trên thiết bị này | key `sidebarBackgroundWorkspaces`, `C/Sidebar.tsx`, `C/SettingsDialog.tsx` | Chưa |
| D17 | Hiện agent dưới workspace tương ứng trong danh sách PCs (cây agent trong sidebar) | key `sidebarAgentTree`, `C/SettingsDialog.tsx` (patch Herdgate bật mặc định cho fork) | Một phần — Explorer có tree; chưa theo `role`/label của hc |

## E. Máy, đường kết nối và runtime

Ứng viên UI free: `badge`, `tree-view`, `empty-state`, `otp-input`, `form-field`. Chỉ hiển thị nguồn máy đã xác nhận, không tự tạo đường kết nối.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| E01 | Roster nhiều PC và workspace từ các PC đang nối | `C/MachineSidebar.tsx`, `L/useMachineRoster.ts` | Có — roster host đã pair từ Gate, một host active/lần (S6b) |
| E02 | Trạng thái máy online/offline và thao tác kiểm lại | `C/MachineOffLine.tsx`, `C/NoPcOnline.tsx` | Có — không "Online" từ cache; Check again (S6b) |
| E03 | Chọn đúng pane/workspace xuyên PC từ palette, có Recent | `D/guide.md#features`, `L/machinePalette.ts` | Có — palette xuyên host, Recent nhớ host (S6b) |
| E04 | Thêm/kết nối PC có địa chỉ trực tiếp qua LAN/HTTPS | `C/ConnectStart.tsx`, `S/lan-https.ts`, `D/guide.md#access-and-safety` | Một phần — bridge URL có sẵn, không auto-provision LAN HTTPS |
| E05 | Tìm PC trên Tailscale và kết nối đường trực tiếp | `L/useTailnetNodes.ts`, `D/guide.md#through-tailscale` | Chưa có discovery riêng |
| E06 | Cấu hình/thêm máy SSH và xác nhận host identity | `C/MachineDialog.tsx`, `D/remote-pcs.md` | Có — thêm/kết nối/đổi tên/xoá máy SSH qua hc `machine.*` (act, bridge + operator theo quyết định 01/12); xác nhận identity theo host/version/id — hc 0.1.21 không trả fingerprint (S6c) |
| E07 | Cài/cập nhật bridge trên PC SSH đã chọn | `S/pc-install.ts`, `S/pc-update.ts`, `D/remote-pcs.md` | Ngoài — không tự SSH/cài đặt |
| E08 | Chọn phiên Herdr tìm thấy trên máy hoặc **Start a new herdr here**; tìm hc theo `OVIS_HC_BIN` → thư mục cài → PATH → PATH login shell, chỉ chạy ứng viên thuộc sở hữu user/root, cần protocol generation 1 | `C/FoundHerdrChoices.tsx`, `S/herdr-discovery.ts`, `D/guide.md#herdr-app-terminals` | Một phần — discovery socket/session local theo cấu hình; chưa có picker từ xa |
| E09 | Ẩn/hiện và sắp máy ở sidebar | `L/hiddenMachines.ts`, `C/MachineSidebar.tsx` | Có — ẩn/sắp máy, host active không ẩn (S6b) |
| E10 | CPU/RAM/disk của PC được chọn trong status bar, đọc mỗi 5 s khi trang hiển thị; **machine hc không hiện** | `C/MachineStats.tsx`, `D/guide.md#features` | Một phần — state/target/via/session/version/why/since/temporary từ `machine.list` (S6c); hc không có CPU/RAM/disk |
| E11 | Cho biết PC đang nối bằng direct, relay hoặc đường khác | `C/ConnectionRouteMark.tsx`, `L/connectionTrace.ts` | Có — đường đi local bridge / Cloud Gate, không bịa relay/direct (S6b) |
| E12 | Ghép điện thoại bằng link/QR/mã | `C/PhonePanel.tsx`, `C/CompactPair.tsx` | Thay thế — Gate pairing có, chưa có QR |
| E13 | Chuyển runtime Herdr ↔ herdr-core (một server một runtime, confirm "Show herdr TUI's terminals?") hoặc **Move everything** (dựng lại workspace/tab/split/tên, agent mở lại phiên, chờ agent/shell rảnh; scrollback không đi); trên hc Ovis **trả lời socket API của herdr từ hc** (`S/herdr-core/adapter.ts`) | `L/runtimeSwitch.ts`, `C/RuntimeMove.tsx`, `D/runtime-move.md`, `D/guide.md#herdr-app-terminals` | Có — `s6.defaultBackend` xếp thứ tự khi cả hai online (S6b) |
| E14 | Kết nối lại và nạp inventory đã xác nhận của host | `L/machineEventStream.ts`, `L/reconnectGrace.ts` | Có cho một host; không replay write |
| E15 | Health/diagnostics/connection trace; `HERDR_RPC_COUNT=1` ghi số RPC tới herdr theo method khi server thoát sạch (đo không cần tap ngoài) | `L/healthPresentation.ts`, `S/connection-diagnostics.ts`, `D/guide.md#configuration` | Có — đếm RPC theo backend/method, `HERDVIEW_RPC_COUNT=1` (S6b) |

| E16 | Đặt tên app cài trên từng PC (`OVIS_APP_NAME`, cũ `HERDR_WEB_APP_NAME`) để phân biệt hai PC trên một điện thoại | `CHANGELOG#0.4.4`, `CHANGELOG#0.4.14`, `D/guide.md#configuration` | Thay thế — tên room/host trong Herdview |
| E17 | Gate thao tác theo runtime: trên hc không có rename/move/split/zoom/resize/worktree; layout ghi thành tài liệu `ovis-layout` thay vì sửa lưới thật | `CHANGELOG#0.4.22`, `D/herdr-core-layout.md`, `S/herdr-core/layout-doc.ts`, `S/runtime/capabilities.ts` | Có — `WORKBENCH_OPS` gate theo runtime (S5b) |

## F. Agents, chat, câu hỏi, tác vụ và hạn mức

Ứng viên UI free: `decision-inbox`, `badge`, `button`, `message-actions`, `text-area`, `tag-input`, `progress-tracker`, `notification-stack`. `chat-composer`, `approval-card`, `agent-inbox` và `usage-meter` của Confluence là Pro chưa xác minh; không dùng mặc định.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| F01 | Roster agent với trạng thái chạy/chờ/xong/sẵn sàng; chỉ báo trạng thái Classic/Dots/Symbols; `herdr.agent rename` hiện ngay | `C/AgentSidebar.tsx`, `L/agentRoster.ts` | Có — chỉ báo trạng thái agent (S4b) |
| F02 | Hiện thời gian ở trạng thái, nhóm/sắp agent theo trạng thái hoặc hoạt động | `L/agentStateSince.ts`, `C/AgentGroupNames.tsx` | Có — thời gian ở trạng thái, nhóm/sắp, thống kê (`agent-clock.ts`) (S4b) |
| F03 | Inbox đa pane, ưu tiên việc đang chờ | `C/InboxMode.tsx`, `C/InboxList.tsx` | Có — inbox ưu tiên việc chờ, "Handled" (S4b) |
| F04 | Hiện approval có lựa chọn và kiểm nó còn hiện hành trước khi trả lời | `C/PromptCard.tsx`, `S/approvals/hub.ts` | Chưa — chỉ mở pane, trả lời text/phím có chủ ý |
| F05 | Câu hỏi một/nhiều bước, chọn plan và trả lời từ card | `C/PromptCard.tsx`, `S/dialogs/interaction-plan.ts` | Chưa có hợp đồng card |
| F06 | Đọc transcript gốc theo agent và quay về terminal nếu không hỗ trợ; bảng **Supported agents** 20 dòng: Claude Code đủ; Codex/omp/omo gần đủ; pi/OpenCode/Hermes/Devin/Antigravity/Grok/gjc một phần; còn lại hiện text terminal | `C/ChatView.tsx`, `S/transcript-reader.ts`, `D/guide.md#supported-agents` | Một phần — SessionRef hiện `agent_session` + mở terminal; không có RPC transcript (blocked upstream) (S7b) |
| F07 | Timeline chat và giữ vị trí cuộn khi đọc lại | `C/ChatTimeline.tsx`, `L/chatScrollMemory.ts` | Chưa |
| F08 | Tìm hội thoại cũ (kể cả trang trước, mới nhất trước, không highlight, bỏ tool output/thinking), mở đúng lượt theo kết quả | `C/ConversationSearch.tsx`, `S/conversation-search.ts`, `D/guide.md#features` | Chưa |
| F09 | Minimap nhảy giữa các lượt đã gửi | `C/ChatMinimap.tsx` | Chưa |
| F10 | Markdown, code/table, KaTeX, Mermaid và outline | `C/Markdown.tsx`, `C/MarkdownOutline.tsx`, `C/MermaidLightbox.tsx` | Chưa có renderer chat |
| F11 | Mở ảnh trong chat/tool row: zoom, pan, copy, download | `C/ChatMarkdownImages.tsx`, `C/ImageLightbox.tsx` | Chưa |
| F12 | Copy câu trả lời dưới dạng Markdown/plain text | `L/markdownClipboard.ts`, `D/guide.md#features` | Chưa — copy terminal là luồng khác |
| F13 | Gộp lệnh, edit, tool output và progress thành block theo turn | `L/workBlocks.ts`, `D/guide.md#features` | Chưa |
| F14 | Plan/todo có tiến độ theo bước | `C/BackgroundTasks.tsx`, `L/plan.ts` | Chưa |
| F15 | Xem background task/subagent và kết quả khi kết thúc | `C/BackgroundAgentDetail.tsx`, `S/agent-tasks.ts`, `DESIGN#background-tasks-ended` | Chưa trong Herdview — plugin Agents có vòng đời riêng |
| F16 | Composer có slash-command/skills và `@` file mention; đính kèm theo đường dẫn tới 32 MB; draft theo pane; gửi khi agent đang chạy → lượt sau với ↑ Send now; chip `/name` `$name` khi lệnh của pane biết skill | `C/Composer.tsx`, `L/skillMentions.ts`, `L/mentions.ts`, `D/guide.md#features` | Một phần — menu `templates.list` + `@` theo path người gõ qua `file.read` (giới hạn `$HOME`, pref `s7.anyPath`); không có `file.list` trong hc nên không có cây thư mục (S7b) |
| F17 | Đính kèm file hoặc ảnh trong composer | `L/sendUserFile.ts`, `D/guide.md#features` | Có — đính kèm file/ảnh ≤ 8 MB qua `terminal.put` (một frame, hc không có append/chunk) rồi chèn đường dẫn vào draft (S7b) |
| F18 | Accept gợi ý prompt vào draft, không gửi tự động | `C/Composer.tsx`, `DESIGN#touch-prompt-suggestions` | Chưa |
| F19 | Quick replies cấu hình theo thiết bị | `C/SettingsDialog.tsx`, `DESIGN#composer` | Có — quick replies theo thiết bị (pref `s7.quickReplies`), chip chèn draft không tự gửi (S7a) |
| F20 | Bubble chờ xác nhận sau Send, không lẫn với text đã vào transcript | `C/SentWaiting.tsx`, `L/sentWaiting.ts` | Chưa cho chat |
| F21 | Gửi ở turn sau, Send now hoặc Discard, không gửi trùng | `C/PendingMessages.tsx`, `D/guide.md#features` | Chưa — queue TUI chỉ giữ thứ tự vận chuyển input |
| F22 | Stop/steer agent đang chạy theo capability | `C/Composer.tsx`, `S/codex-steering.ts` | Một phần — phím terminal; chưa có control contract theo agent |
| F23 | Comment/trích dẫn trên câu trả lời | `C/ReplyComments.tsx`, `L/chatQuote.ts` | Chưa |
| F24 | Mở OMP side conversation | `C/OmpBtw.tsx`, `S/omp-btw.ts` | Chưa |
| F25 | Duyệt artifact/đồ thị agent | `C/Artifacts.tsx`, `C/Visualization.tsx` | Chưa |
| F26 | Chọn agent, folder, model/mode khi tạo phiên | `C/AgentPicker.tsx`, `C/NewSessionDialog.tsx`, `L/agentLaunchMode.ts` | Một phần — wizard phiên mới: agent (argv)/thư mục; model = argv theo quy ước, không có field model thật (S7b) |
| F27 | Phát hiện agent đã cài và hướng dẫn cài, đăng nhập, cấu hình riêng agent | `C/AgentSetupCard.tsx`, `C/AgentsSettings.tsx`, `D/agent-catalog.md` | Một phần — bảng agent Herdr biết qua `server.agent_manifests` (read) + "đã cài trên máy này: chưa kiểm được" (S7a); phát hiện cài thật không có RPC |
| F28 | Cảnh báo in-app khi agent chờ/xong/pane kết thúc và lọc loại | `L/useAlerts.ts`, `C/AlertChips.tsx` | Có — chip cảnh báo + lọc, chime sau gesture (S4b); webhook bị CSP operator chặn (chưa) |
| F29 | Âm thanh và webhook alert tùy chọn (preset ntfy/Slack/Discord/Telegram bot token/JSON tuỳ chọn) | `L/alertSound.ts`, `C/AlertWebhookGroup.tsx` | Chưa |
| F30 | Push khi app đã đóng, kiểm trạng thái push | `S/push.ts`, `C/PushHealthNotice.tsx` | Chưa có UI/worker Herdview; Gate có nền push riêng |
| F31 | Xem quota, cửa sổ reset và nguồn của số liệu | `C/UsageMeters.tsx`, `D/guide.md#subscription-usage` | Chưa — cơ chế wake thử không phải usage meter |
| F32 | Quản lý tài khoản usage và hub CLIProxy (URL + management key; đăng nhập CLI chính thức trong tab mới) | `C/UsageAccountDialog.tsx`, `C/UsageHubConnect.tsx` | Ngoài phạm vi hiện tại — không đọc credential để dựng meter |
| F33 | Đọc quota đã ghi từ agent/status line, đánh dấu số cũ | `S/usage-recorded.ts`, `S/statusline-capture.ts`, `D/guide.md#subscription-usage` | Chưa — chỉ cân nhắc khi có hợp đồng dữ liệu read-only |
| F34 | Dictation vào draft bằng trình duyệt hoặc dịch vụ, không tự gửi | `C/VoiceInput.tsx`, `D/guide.md#voice-input` | Một phần — Web Speech API khi trình duyệt có, chèn draft không tự gửi, chỉ scope act (S7a); chưa nghiệm thu mic trên máy thật |
| F35 | Memory theo project | `C/MemorySettings.tsx`, `S/memory/routes.ts` | Chưa — không nằm trong lát cắt Agents cơ bản |

| F36 | Thẻ `/effort` chọn mức effort (low → max) cho phiên hiện tại | `CHANGELOG#0.4.1` | Chưa |
| F37 | Mục tiêu (goal) OmO hiện trên turn kèm trạng thái | `CHANGELOG#0.3.42`, `L/goals.ts` | Chưa |
| F38 | Context ring / `% left` / `k used` (cả trên hàng agent, key `sidebarContext`), reasoning effort, model pill; chọn `/model`, `/effort` cho phiên | `CHANGELOG#0.3.19`, `CHANGELOG#0.3.20`, `CHANGELOG#0.5.2`, `D/chat-mode-audit.md`, `D/guide.md#supported-agents` | Chưa — khác quota ở F31 |
| F39 | Lệnh terminal gửi từ Chat: `/` menu có nhóm "Terminal commands" mang badge Terminal, kết quả theo hook/sự kiện (outcome: transcript/dialog/native/recognized-result); lệnh as data (`/plan`, `/compact`); chip **Open Terminal** khi lệnh đi thành text thường | `D/agent-commands.md`, `CHANGELOG#0.4.13`, `S/command-data-send.ts`, `S/commands.ts` | Một phần — badge trạng thái/lượt cạnh composer chỉ từ `Status`/`turn` có cấu trúc (S7a); menu `/` lệnh terminal + kết quả theo lệnh: không có field nào ở backend (blocked) |
| F40 | Thẻ teammate (Claude agent team) và agent con (ACP) nằm dưới agent cha trong sidebar | `CHANGELOG#0.4.12`, `L/teammateMessage.ts`, `CHANGELOG.d/acp-child-chat.md` | Chưa — phần ACP là unreleased (U05) |
| F41 | Trạng thái đã đọc/seen đồng bộ giữa các thiết bị cùng server; read receipts; mở agent xong ở một browser thì DONE mất ở mọi browser; **trên hc: Ovis và Herdr app thống nhất finish đã nhìn qua label `herdr.seen`** | `CHANGELOG#0.4.13`, `S/seen.ts`, `S/seen-persistence.ts`, `D/performance-audit-2026-10-21.md`, `D/guide.md#herdr-app-terminals` | Có — `herdr.seen` qua label, receipt tươi 20 s (S4b) |

**Độ phủ agent của Ovis không đồng đều** (guide, không phải cam kết của Herdview): Claude Code và Codex có transcript native + approvals/questions; Oh My Pi (`omp`) có transcript native + approvals/questions/model, `omo` có transcript và model picker; Pi và Command Code có một số dialog native; OpenCode 2 có hỏi/duyệt qua service; Letta Code có transcript thử nghiệm + model picker. Gajae Code (`gjc`), Devin CLI, Grok, Hermes, Muse Code, Antigravity, DeepSeek Harness, GitHub Copilot CLI và Kimi Code có các mức transcript riêng, phụ thuộc runtime/hệ điều hành và thường phải trả lời trong terminal. Agent không hỗ trợ thì dùng terminal. Không suy từ danh sách này rằng Herdview có adapter tương tác riêng cho từng provider.

## G. File, tài liệu, diff và PR

Ứng viên UI free nếu mở pha sau: `tree-view`, `dialog`, `code-block`, `text-area`, `resizable`. Không mở quyền ghi file/PR để đạt parity hình thức.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| G01 | Browse files theo thư mục pane | `C/FilesDialog.tsx`, `S/files.ts` | Ngoài lát cắt terminal/ops |
| G02 | Mở file path từ chat và nhảy đến dòng | `C/FilePathLink.tsx`, `D/guide.md#features` | Ngoài |
| G03 | Preview text/source có tô màu và cuộn file lớn | `C/TextFileView.tsx`, `C/VirtualSource.tsx` | Ngoài |
| G04 | Preview ảnh/video/âm thanh/PDF và tải file | `C/FileViewer.tsx`, `D/guide.md#features` | Ngoài |
| G05 | Đọc Markdown và mở ảnh cục bộ | `C/MarkdownDocuments.tsx`, `DESIGN#local-markdown-images-in-chat` | Ngoài |
| G06 | Edit UTF-8 có xác nhận và không ghi đè bản đã đổi | `C/TextFileEditor.tsx`, `S/file-edit.ts`, `D/guide.md#features` | Ngoài |
| G07 | Dock file bên cạnh hoặc popup, giữ file theo tab | `L/useFilePanels.ts`, `D/guide.md#features` | Ngoài |
| G08 | Cây thay đổi Git: working tree, staged hoặc hai commit | `C/RepoChanges.tsx`, `S/repo-diff.ts` | Ngoài |
| G09 | Unified/split diff, tìm trong diff và mở file dòng tương ứng | `C/RepoDiffViewer.tsx`, `L/repoDiffFind.ts` | Ngoài |
| G10 | Ghi note theo dòng (Add to next message → composer), copy path/patch | `L/diffLineNotes.ts`, `D/guide.md#features` | Ngoài |
| G11 | Xem pull request theo ngữ cảnh repository | `C/PullRequestPanel.tsx`, `S/pull-request.ts` | Ngoài |
| G12 | Hiện favicon dự án để nhận diện workspace | `C/WorkspaceFavicon.tsx`, `S/project-favicon.ts` | Có — favicon data-URL, `document.title` (S8b) |

## H. Tài khoản, thiết bị và truy cập từ xa

Ứng viên UI free chỉ cho luồng Gate đã được duyệt: `dialog`, `otp-input`, `text-field`, `badge`. Không clone account/relay Ovis.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| H01 | Đăng nhập bằng GitHub/Google/Apple | `C/RelaySignIn.tsx`, `D/guide.md#through-an-account` | Thay thế — Gate token/pairing; không có tài khoản Ovis |
| H02 | Danh sách PC của account và mở PC đã dùng gần đây | `C/SidebarAccountPcs.tsx`, `L/account/myPcs.ts` | Một phần — chọn room khi pairing, không merged PC list |
| H03 | Thêm PC vào account, QR/number matching | `C/RelayAddPc.tsx`, `C/AddPcByNumber.tsx`, `D/account.md` | Thay thế — Gate cho luồng host/device, không port QR/admission Ovis |
| H04 | Duyệt thiết bị mới từ PC hoặc thiết bị đã tin cậy | `C/AccountApprovalPrompt.tsx`, `D/account.md` | Thay thế — host duyệt Gate `act`; không cùng trust model |
| H05 | Quản lý/gỡ thiết bị và PC; cảnh báo “It's me/Not me” | `C/DevicesPanel.tsx`, `C/AccountDeviceNotices.tsx` | Một phần — Gate revocation riêng; Herdview có Forget cục bộ |
| H06 | Signed account list, thiết bị bảo lãnh và recovery | `C/AccountApprovals.tsx`, `C/VouchedPcApproval.tsx`, `D/account.md` | Ngoài — không sao chép mô hình account list |
| H07 | Relay mã hoá đầu cuối và hosted browser shell | `C/RelayShell.tsx`, `D/relay.md` | Thay thế — Cloud Gate; không suy rằng hai thiết kế mã hoá tương đương |
| H08 | Tuỳ chọn relay tự vận hành và đổi đường direct/relay | `L/relay/directSocket.ts`, `D/relay.md` | Thay thế — Gate/bridge theo cấu hình; không cloning relay |
| H09 | Mời khách qua Portal và giới hạn quyền; đăng nhập Portal: private link (1/7/30/90 ngày), Ethereum wallet (SIWE allow-list), Google/OIDC tuỳ chọn (email/@domain/sub) | `C/PortalInvite.tsx`, `C/PortalAuth.tsx`, `D/guide.md#who-may-open-the-address` | Ngoài |
| H10 | Token gate, strict mode, watch/drive | `C/AccessGate.tsx`, `C/StrictModePanel.tsx`, `DESIGN#role` | Thay thế — `read`/`act` và public operator terminal-only |
| H11 | Quản lý/đổi phương thức đăng nhập, sign out hoặc xoá account | `C/AccountManage.tsx`, `D/guide.md#through-an-account` | Ngoài — logout operator không phải xoá/quản trị tài khoản |

## I. Nền tảng, cài đặt và tuỳ biến

Ứng viên UI free: `segmented-control`, `switch`, `form-field`, `text-field`, `color-picker`, `tips-panel`, `progress-tracker`.

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| I01 | Cài web app từ PWA và hướng dẫn thêm vào Home Screen | `C/InstallHint.tsx`, `P/manifest.webmanifest` | Có — manifest/offline/icon + hướng dẫn Home Screen; nút Install chỉ khi `beforeinstallprompt` (S8b) |
| I02 | Service worker cập nhật shell/cache và phục hồi tải lỗi | `P/sw.js`, `C/RestoreNotice.tsx` | Có — SW thủ công precache `shell.json` (S8b); ca update chưa diễn được trong harness |
| I03 | Settings theo trang, tìm xuyên mục, điều hướng Back | `C/SettingsDialog.tsx`, `L/settingsHistory.ts` | Có — Settings 10 mục, tìm en/vi, Back theo lớp (S8b) |
| I04 | Tiếng Anh/Hàn/Nhật/Trung giản thể | `L/i18n.ts`, `D/guide.md#features` | Một phần — en/vi (S8b); ja/ko/zh chưa |
| I05 | Theme hệ thống/sáng/tối, chọn cặp theme và import bảng màu | `C/ThemeCard.tsx`, `C/ThemeFiles.tsx`, `D/themes.md` | Một phần — cặp sáng/tối `themes.css` (S8b); import bảng màu chưa |
| I06 | Density, font/size interface/chat/terminal và tùy chỉnh composer | `C/SettingsDialog.tsx`, `DESIGN#typography` | Có — density/scale/font terminal (S8b) |
| I07 | Đồng bộ một số preferences giữa thiết bị | `L/preferencesSync.ts`, `S/preferences.ts` | Một phần — export/import prefs file (S8b); sync đa thiết bị chưa (Gate không có kho) |
| I08 | Setup guide nhiều bước và gợi ý lần đầu | `C/SetupGuide.tsx`, `C/FirstStartHints.tsx` | Có — SetupGuide 4 bước (S8b) |
| I09 | Cập nhật Ovis/Herdr, release notes và beta | `C/UpdateControls.tsx`, `D/guide.md#updates` | Ngoài phạm vi Herdview web |
| I10 | Chọn bật/tắt thống kê sử dụng ẩn danh | `C/TelemetryControls.tsx`, `D/guide.md#anonymous-usage-counts` | Ngoài — không port telemetry Ovis |

| I13 | Nén Brotli/gzip cho JS/CSS/JSON, code-splitting, mở app trên ít dữ liệu hơn | `CHANGELOG#0.4.6`, `CHANGELOG#0.4.8`, `CHANGELOG#0.4.9`, `CHANGELOG#0.5.4` | Một phần — code-split SettingsView lazy (S8b); nén Brotli/gzip phía server chưa đo |

## J. Ngoài web lõi — vẫn ghi để không bỏ sót phạm vi sản phẩm

| ID | Ovis làm được | Nguồn Ovis | Herdview |
|---|---|---|---|
| J01 | Desktop app macOS/Windows/Linux, có chế độ dùng terminal riêng | `README#install`, `D/guide.md#the-desktop-app` | Ngoài |
| J02 | iPhone và Android app từ store | `README#install`, `D/native-app.md` | Ngoài — Herdview web responsive |
| J03 | Android thêm/quản lý PC SSH, xác nhận host key và có thể cài Ovis | `CHANGELOG#0.5.8`, `D/ssh-from-phone.md` | Ngoài |
| J04 | Desktop built-in browser, panel/tab riêng, preview và file tải | `C/BrowserSidePanel.tsx`, `CHANGELOG#0.5.9` | Ngoài |
| J05 | Chọn browser tool cho coding agent | `S/browser-mcp.ts`, `CHANGELOG#0.5.8` | Ngoài |
| J06 | Chọn browser desktop mở link | `C/LinkBrowserRow.tsx`, `CHANGELOG#0.5.8` | Ngoài |
| J07 | Mở link web cùng host trong panel web; palette "Open a page on this PC…" (`localhost:`) | `C/WebPanel.tsx`, `DESIGN#same-host-web-links` | Ngoài — chưa nhúng web panel |
| J08 | Màn hình terminal `ovis tui` với mode/menu/chuột/copy | `D/tui.md` | Ngoài — Herdr TUI là backend, không viết TUI thứ hai |
| J09 | Kết nối terminal Herdr app/Windows, chọn startup tương tác/headless | `D/remote-pcs.md`, `DESIGN#windows-remote-startup` | Ngoài pha này — chưa có Windows socket discovery |
| J10 | Cài bằng plugin/installer trên hệ điều hành được hỗ trợ | `README#install`, `INSTALL.md` | Ngoài — Herdview build/bridge độc lập |

| J11 | Website ovis.sh: demo trên phiên hư cấu, FAQ, README đa ngữ, badge store, What's new | `CHANGELOG#0.3.11`, `CHANGELOG#0.3.12`, `CHANGELOG#0.4.14`, `D/brand/README.md` | Ngoài |
| J12 | Fleet preview / machine profile (`OVIS_PREVIEW=fleet`, `OVIS_PROFILE=machine`) và `ovis` CLI (`add`, `login`, `link`, `join`, `approve`) | `CHANGELOG#0.5.5`, `CHANGELOG#0.5.3`, `S/machine-profile.ts` | Ngoài — nhưng là mô hình đa máy gần Herdgate nhất, đáng đọc trước khi làm nhóm E |
| J13 | Agent gọi agent khác trên PC: ACP keeper (`ovis-acp-keeper`), `ovis-agent` tool, setting "Let agents call other agents" (ở pin: tắt; unreleased bật mặc định) | `crates/acp-keeper`, `D/harness-contract.md`, `D/harness-tool.md`, `S/acp/`, `S/agent-tools/`, `C/AgentCallsRows.tsx` | Ngoài — không giao cho worker tự mở worker |
| J14 | Rust PTY host (`pty-sidecar`) mặc định Linux/macOS, không cần Node | `CHANGELOG#0.4.14`, `crates/pty-sidecar`, `D/terminal-flow-control.md` | Ngoài — Herdview dùng attach của hc |
| J15 | Hosted console app.ovis.sh: Overview/PCs/Devices/Relay/Settings, mở thẳng PC dùng cuối | `CHANGELOG#0.5.2`, `CHANGELOG#0.5.6`, `CHANGELOG#0.5.8`, `C/RelayShellScreens.tsx` | Ngoài — Herdview có một domain riêng, không làm console hosted |

## K. Đã bỏ ở Ovis (có trong CHANGELOG nhưng không còn ở 0.5.9) — ghi để không xây lại

Nguồn: cột `Removed` của CHANGELOG và các mục `Changed` nói rõ đã gỡ. Kiểm bằng máy: mỗi mục dưới đây có ít nhất một bullet CHANGELOG trỏ tới (`docs/specs/tools/ovis-feature-coverage.py`).

| ID | Tính năng đã bỏ | Bỏ ở | Herdview |
|---|---|---|---|
| K01 | Workspace cards (gom agent theo thẻ workspace trong sidebar) | 0.4.7 → 0.4.9 | Không làm |
| K02 | Quiet opened finishes (agent đã mở thì mất dot DONE) | 0.4.1 → 0.4.9 | Không làm; Needs You dùng trạng thái current, không dot |
| K03 | Tiếng Thổ Nhĩ Kỳ cho UI và README | → 0.4.9 | Không liên quan |
| K04 | Scrollbar lịch sử cạnh lưới terminal | → 0.4.9 (còn Mod+Shift+PageUp/PageDown, wheel, drag) | Không làm scrollbar riêng |
| K05 | Bảng màu Dark report / Lilac / Forest | 0.3.36, 0.3.52 → 0.4.9 (còn Amber, Charcoal, Catppuccin; Codex là mặc định từ 0.4.12) | Chỉ cân nhắc các bảng còn lại nếu làm I05 |
| K06 | "Move pane to…" trong More menu (API `/api/pane/move` còn; kéo thả C13 thay thế) | → 0.4.9 | Theo C13 |
| K07 | Send right-clicks to pane (chuột phải luôn mở menu) | → 0.4.9 | Không làm |
| K08 | New tab trong More menu của header | → 0.4.9 (còn `+` trên tab strip) | Theo C03/C21 |
| K09 | Command palette trong More menu trên phone; Browse folders in palette | → 0.4.9 | Không làm |
| K10 | Hàng Settings bị gỡ hoặc khoá cố định: History page size, composer New tab, Page overlap, Files at once, Highlight code, PageUp/PageDown, Show pace, Fit 80 cols, In-the-app alerts | → 0.4.9/0.5.0 | Không có Settings tổng |
| K11 | Clawd / biểu tượng Codex thay logo provider | 0.3.36 → 0.3.37 | Không làm |
| K12 | Report a problem (gom phiên bản/browser/turn cho bug report) | 0.3.20 → 0.3.37 | Không làm; Diagnostics của Herdview là thứ khác |
| K13 | Todo pill ở góc phải trên chat | 0.3.8 → 0.3.32 (plan chuyển sang nút background-task ở 0.4.8) | Theo F14 |
| K14 | Nhóm sidebar "By folder" (theo thư mục làm việc) | 0.3.42 → 0.4.0 | Không làm |
| K15 | Nhóm "Needs you" riêng ở đầu sidebar | 0.3.31 → 0.4.0 (chuyển vào Agents list + inbox) | Herdview đang có Needs You đầu Agents view — giữ, vì roster chỉ một host |
| K16 | Gợi ý `/tree` cho pi | → 0.3.41 | Không liên quan |
| K17 | "Install app" ở sidebar | → 0.4.21 (chuyển vào Settings → Phone & devices) | Theo I01 |
| K18 | Menu ⋯ và hộp đổi tên trên từng hàng agent | → 0.4.6 (0.4.9: menu bằng right-click/context key) | Theo C01/D02 |
| K19 | "Rewind in terminal" trên tin nhắn Claude/grok/Antigravity | → 0.5.0 | Không làm |
| K20 | Resize grip của composer (cao theo draft) | → 0.4.12 | Không làm |
| K21 | Nút "Compact context" của composer | → 0.5.1 | Không làm |
| K22 | Pairing qua relay không cần account / lấy code từ PC khác / thêm PC Tailscale qua relay | → 0.5.1 | Không liên quan (Gate pairing riêng) |
| K23 | Nút ⚡ quick replies cạnh hộp tin | → 0.3.20 (thành setting F19) | Theo F19 |
| K24 | Thanh dưới terminal desktop chỉ có một nút bàn phím | → 0.3.45 | Theo B05 |
| K25 | Cột grip để sắp xếp lại workspace | → 0.4.0 (kéo trực tiếp/Alt+↑↓) | Theo C11 |
| K26 | ⚙ ở header, version pill, nút đổi theme ở header | → 0.2.0/0.3.50 | Không làm |
| K27 | Binary riêng cho `ovis tui` (`OVIS_TUI_BIN`) | → unreleased (dựng vào `ovis`) | Ngoài |
| K28 | Tab "Direct" trong Add a connection | → unreleased (còn relay/Tailscale/SSH, U01) | Ngoài |
| K29 | Dòng "herdr web ui v…" ở footer sidebar | → 0.3.50 | Không làm |
| K30 | Setting "In the app" cho alert (giờ luôn bật khi app trên màn hình) | → 0.5.0 | Không làm |

## U. Unreleased sau pin `fe3058a` (thư mục `changelog.d`) — chưa có ở 0.5.9, chỉ ghi để không nhầm là có

| ID | Hướng đi đang làm | Nguồn (`changelog.d/`) | Herdview |
|---|---|---|---|
| U01 | Màn Connect a PC / Add a connection ba tab relay · Tailscale · SSH (bỏ Direct); một màn "My PCs + Add a PC" trên desktop, hosted và phone | `connect-tabs-ssh`, `one-connect-screen*`, `hosted-first-screen`, `phone-first-screen` | Ngoài — kết nối qua Gate pairing |
| U02 | Inbox cạnh bánh răng Settings có badge đếm phiên chờ | `sidebar-inbox-entry` | Cân nhắc cho Needs You |
| U03 | Hàng "Setup: N left" mở checklist cài đặt thay vì cả guide | `setup-row-checklist` | Theo I08 |
| U04 | Chat giữ vị trí đọc khi đổi tab/workspace/terminal; đổi tab không nháy/kéo về tin cũ nhất | `chat-reading-position`, `tab-switch-keeps-chat-scroll` | Theo F07 |
| U05 | Agents gọi agents: ACP keeper bật mặc định, `ovis-agent` tool, agent con dưới agent cha, câu hỏi của agent con | `acp-*`, `delegat*`, `delegation-*`, `hc-pane-delegation`, `local-harness-tool`, `claude-ask-child` | Ngoài — trùng ranh giới "không tự mở worker" |
| U06 | Approval/lệnh as data: Claude permission hook, hook của omp/pi/OmO, Codex app-server, OpenCode permission card, `/plan` `/compact` `/efforts` qua API của agent thay vì gõ | `claude-hook-*`, `codex-app-server-approvals`, `opencode-permission-*`, `approval-hub`, `*-as-data` | Đáng học cho F04/F05: không suy approval từ output |
| U07 | `ovis` CLI (`login`, `link`, `join`, `approve`, `add`, `tui`, `agent`); `ovis` trần mở màn hình | `ovis-command-line`, `bare-ovis-opens-screen`, `own-terminal-screen` | Ngoài |
| U08 | Phone apps mang hosted shell và client trong app; iOS SSH; Tailscale SSH | `android-app-carries-the-shell`, `ios-app-shell-inside-the-app`, `ios-phone-ssh`, `phone-tailscale-ssh` | Ngoài |
| U09 | Account signed list hoàn chỉnh: pinned PC, invite, gossip, migrate, Sign out every device, Remove PC, số 6 chữ số | `account-list-*`, `account-manage-*`, `sign-out-every-device*`, `ssh-add-*`, `approve-*` | Ngoài |
| U10 | Relay ở lại relay (không rơi về direct); sau 10 s nói lý do ("Turn on Ovis on the PC") | `relay-stays-on-relay`, `relay-reconnect-says-why` | E02 nên có lý do rõ thay "Reconnecting…" |
| U11 | hc 0.1.21: đọc input row ngay từ attach paint frame; alternate paint | `herdr-core-attach-paint-frame`, `herdr-core-alternate-paint` | Kiểm lại khi nâng hc: Herdview đang dùng 0.1.21 |
| U12 | Kích thước pane sau health muộn không rơi về size của phone; quay lại từ Chat land ở dòng mới nhất | `pane-size-after-late-health`, `terminal-switch-lands-at-bottom` | Liên quan trực tiếp: nhiều thiết bị xem một pane hc |
| U13 | Giảm CPU replay buffer; phone chậm không mất terminal khi burst rộng | `replay-buffer-cpu`, `slow-phone-wide-text-burst` | Liên quan P0: cùng triệu chứng burst/resize |
| U14 | IME/dictation commit ngoài React vẫn ở draft (Chat + Terminal input line) | `preserve-textarea-drafts` | Liên quan B06 — cần test thật |
| U15 | Desktop: `ovis` command trong PATH; About → Check for updates | `desktop-ovis-command`, `desktop-about-update-check` | Ngoài |
| U16 | My PCs một hàng mỗi PC, Forget PCs nói lý do | `my-pcs-*`, `connect-screen-device-pass` | Ngoài |
| U17 | Command palette Recent tối đa 8 pane | `palette-recent-limit` | Theo B18 |
| U18 | Settings → Memory: notes theo account/project/PC | `settings-memory` | Theo F35 |
| U19 | Kéo tab một pane từ tab strip lên hàng workspace để move tab (UI cho C21) | `tab-workspace-drag` | Theo C21 |
| U20 | Chat: HEIC → JPEG, lý do attach thất bại, bubble contrast, Stop's Escape | `heic-photo-as-jpeg`, `attach-failure-reason`, `chat-bubble-contrast`, `chat-stop-turn` | Ngoài lát cắt hiện tại |

## Đọc checklist theo phần việc

- **Có giá trị ngay trên mobile:** A05, A13, B01–B06, B11. Giữ fixed grid và scope; không coi xterm mirror là PTY stream.
- **Vận hành nhiều máy và Agents:** E01–E03 và F01–F05. Roster/Needs You vừa làm là một phần nhỏ trong nhóm này; bước sau cần dữ liệu host và request identity đáng tin cậy, không đoán approval từ output.
- **Workspace cần kiểm API trước:** C13–C18 (move/swap/zoom/worktree/resume). Đừng mở thêm quyền operator chỉ để ghi trạng thái “có”.
- **Không nằm trong kế hoạch clone:** account/relay Ovis, desktop/native/browser tool; files/diff/PR chỉ xét khi chốt phạm vi mới.
- **Còn lại sau S2–S8 + S7a (01/12 07:45):** S7 chat/transcript — 21 hàng blocked vì backend không có nguồn có cấu trúc (A02, F04–F14 trừ phần F06/F16, F18, F23–F25, F31, F33, F35–F38), 4 hàng S7b chờ duyệt allow-list (`file.read`, `terminal.put`, `templates.list`: F06/F16/F17/F26), xem SDD §7.1; S4 bị chặn API (F15, F20–F22, F40: không có `agent.stop/steer/interrupt`, task/subagent); S5 bị chặn API (C04, C05, C18: không có `fs.*`, `session.history`); S6 bị chặn (E05, E08, E10: không có RPC discovery/stat; E06: `hc machine add` là act, cần quyết định người vận hành); S8 bị chặn (F30 push: cần VAPID + server; E04 LAN: Gate là đường duy nhất; I07 sync: Gate không có kho prefs); ảnh terminal A09–A11 (addon-image, hoãn); nghiệm thu máy thật (B06 IME Safari/Gboard, A05/A17/A18/A23) chưa làm.
