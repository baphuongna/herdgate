# Herdview — rà các dòng chưa tick trong spec 01/12 (09/12/2026)

Mục đích: trả lời "specs đã hoàn thiện chưa" bằng số đo, không suy. Hai danh sách cuối mỗi spec là nơi còn `- [ ]`:
`2026-12-01-herdview-terminal-native-sdd.md:337–342` và `2026-12-01-herdview-ux-blueprint.md:433–439`. Mỗi dòng dưới đây
có trạng thái **xong** (kèm mã/suite) / **đang làm** / **chờ owner**. Đo bởi Cha trên `main` @ `3e967028` (trừ khi ghi khác).

## terminal-native-sdd `:337–342`

| Dòng | Trạng thái | Bằng chứng |
|---|---|---|
| Resize-release (§5.3) | **chờ owner** | Hướng 1 (lease theo focus) đã chạy từ 02/12 — §5.5 (`519ac615`), mã `herdview/src/lib/client/attach.ts`, `adapter/tui-backend.ts`, `adapter/tui-terminal.ts`, `test/tui-lease.test.ts` (7 test). Hướng 2 (observe mặc định) + 3(a) (patch Herdr cho cuộn observe) cần người dùng duyệt UX trước khi làm — không tự mở slice. |
| Explorer E3 + E4 | **xong** (09/12) | E4 `385820e6`: một `pane.move` theo id, `changed` chỉ khi `true`, từ chối bằng lời. E3 `884a35fb`: câu hỏi đóng nói cascade, sau khi đóng chọn pane kế (sibling trước → sau → tab kế → space kế), không bao giờ `tab:`/`ws:`. E3b `63d5218b`: nấc 3 — Herdr đóng cả space (`workspace.rs:1127-1150`); Herdr từ chối `tab.close` tab cuối (`app/api/tabs.rs:245-251`) → hỏi cũng từ chối, không ghi; focus về hàng chọn khi opener mất; dialog lồng trong sheet không còn 70dvh / cắt câu trên phone. Suite `s6-explorer-move` (1440 + 390), unit `explorer-model`; 20 mutant của Cha chết. Đối chiếu Herdr bằng `source-refs`, **chưa chạy server sống**. Trước đó `WorkspaceTree.tsx` chỉ cho dời cạnh sibling cùng tab. |
| UX4/5/6/8/9, UX7b follow-up, G63, KeyBar phone | **xong** | UX4 Explorer: `src/components/explorer/*`, `styles/explorer4.css`, suite `explorer-activity`. UX5 tab strip + menu ⋯: `workbench-ops/TabStrip.tsx:30`. UX6 Settings trong Dialog/Sheet: `SettingsView.tsx:4/:67`. UX8 lối ra bàn phím + bảng phím: S2f (suite `keybindings-firefox.mjs`, manifest `keybindings` — "the keybindings sheet and shortcuts"). UX9 i18n: en **1903** khóa = vi **1903** khóa (`src/lib/i18n.ts`, `i18n.vi.ts`), `test/i18n.test.ts`. UX7b Machines bảng: `machines/MachinesTable.tsx`, `styles/s6.css:4`, suite `s6-machines`. G63: status bar là ô hairline, không dấu chấm — `styles/s5.css:213`; badge "Needs you {n}" không `·` (`i18n.ts:532`). KeyBar phone: `fit-firefox.mjs:381` (hình học hàng phím trên coarse, 12/12 case). |
| Learning log + vòng review trước deploy | **xong (theo cách đã làm)** | Learning log: `2026-12-05-herdview-ux-tavrix/02-design-learn.md`, `03-parent-review.md`, `docs/DEV-LOOP.md` + `DEV-LOOP/LOG-2026-12.md` (mỗi slice một dòng có sha). Trước mỗi deploy public: `verify` đầy đủ trên clone sạch (C43) + Cha tự đọc diff và tự bắn mutant độc lập với worker (các dòng A1–A4, O9-* trong DEV-LOOP). |
| Chấp nhận trên máy thật | **chờ owner** | Không thay được bằng kiểm tự động: cuộn, phím, padding, Pi trên điện thoại/laptop của người dùng. |

## ux-blueprint `:433–439`

| Dòng | Trạng thái | Bằng chứng |
|---|---|---|
| `aria-label`, tên vùng, tablist/tab/`aria-selected` | **xong** | 90 file `.tsx` có `aria-label`; `TabStrip.tsx` 12 tham chiếu `role="tablist"`/`role="tab"`/`aria-selected`; 45 suite UI kiểm `aria-label`. |
| Đích chạm ≥ 44 px khi coarse | **xong** | `fit-firefox.mjs:353` (header controls), `:557` (missed rest/menu/sheet); K1 `rowFaces`/`assertRowFaces44` trong `test/ui/firefox.mjs` (~:230) dùng ở `kit-firefox` + `s4-agents-firefox` (14/14 mặt 44×44). |
| Overlay: focus vào phần tử đầu, Esc trả focus | **xong** | `fit-firefox.mjs:446/:456` (`opened`/`restored`), 28 suite kiểm `activeElement`/focus. |
| Chữ ≥ 11 px mọi viewport ≥ 360×640; ≥ 12 px hàng chính | **xong với ghi chú** | Từ commit này `fit-firefox.mjs` assert chữ UI < 11 px ở **mọi** case (12 case: fine/coarse × 390×740, 360×640, 844×390, 640×360, 1024×768, 1440×900) → 0 node; trước đó chỉ assert ở rộng 360/390. Ghi chú: **chữ trong lưới terminal** theo sàn của màn hình `FONT_MIN_BY_SCREEN = { phone: 9, tablet: 8, desktop: 7 }` (`src/lib/client/read-options.ts:115`, luật S4-fit đã duyệt), đo được 8 px ở 844×390/1024×768 và 10.4 px ở 1440×900 — đây là lưới terminal, không phải chữ UI. Mutant (ép mọi chữ UI 10 px qua CSS build) → đỏ "98 UI text nodes under 11 px". |
| `prefers-reduced-motion` | **xong** | `test/ui/s8-shell-firefox.mjs` (D11); 13 file css có nhánh reduced-motion. |
| Landscape phone + 360×640 | **xong** | Case `[844,390]`, `[640,360]`, `[360,640]` ở `fit-firefox.mjs:140`; `ux-frame-firefox.mjs:487` (844×390, 640×360). |
| Toaster `aria-live` | **xong** | `kit/Toaster.tsx:78` (`role="region" aria-live="polite"`), `ErrorBoundary.tsx:58` (`role="alert" aria-live="assertive"`), 7 file có `aria-live`. |

## Còn mở (không phải của Cha)

- Cloudflare Service Token (`HERDVIEW_ACCESS_CLIENT_ID/SECRET`) — smoke public vẫn 302 Access.
- GPU machine (G2 kiểm tay trên điện thoại), thu hồi 6 thiết bị Gate, echo mặc định / `LastKnownSpaces`, VPS cutover.
- Resize-release hướng 2/3(a); chấp nhận máy thật.
- Herdr sống chưa đối chiếu cho S6: cascade 3 nấc + payload `workspace.closed`; `confirmation_required` khi đóng pane sẽ đóng cả worktree group (`panes.rs:1527-1534`) chưa dịch thành lời.
