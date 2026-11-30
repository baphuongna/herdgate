# Ovis 0.5.9 → Herdview: bản đồ tính năng kiểm được bằng máy (đào sâu toàn bộ bề mặt nguồn)

Ngày 30/11/2026 (23:20 +07). Spec cha: [`2026-11-30-herdview-ovis-learning-sdd.md`](2026-11-30-herdview-ovis-learning-sdd.md). Liên quan: [`2026-11-30-herdview-ovis-feature-checklist.md`](2026-11-30-herdview-ovis-feature-checklist.md) (danh sách tính năng chuẩn, nay **242 hàng**), [`2026-11-30-herdview-ovis-inventory.md`](2026-11-30-herdview-ovis-inventory.md) (kiểm kê 193/492/496 file). Chỉ đọc; không chép mã ovis; `frontend/ovis/` không đổi (`git status --porcelain -- frontend/ovis/` rỗng khi kết thúc).

Mục tiêu của lượt này theo yêu cầu "đào kỹ hơn toàn bộ tính năng của ovis không được bỏ sót": chuyển kiểm kê từ **mô tả từng file** sang **mọi bề mặt có chữ** của sản phẩm (CHANGELOG từng bullet, `changelog.d`, `release-summaries.json` 4 ngôn ngữ, `DESIGN.md`, 103 setting, 22 shortcut, 240 literal route, manifest plugin herdr, 3 crate, docs upstream đọc từ mirror trần) rồi **chứng minh bằng máy** rằng mỗi mục đều trỏ về đúng một hàng của checklist và mỗi hàng đều có ít nhất một nguồn.

## 1. Công cụ (trong `docs/specs/tools/`)

| File | Việc |
|---|---|
| `ovis-feature-sources.py` | Gom corpus từ `frontend/ovis` (image upstream ở pin `fe3058a` + patch Herdgate) và mirror trần cho `docs/`. Mỗi file chỉ tồn tại vì patch Herdgate được gắn `fork: true` (7 file: `server/fork.ts`, `server/fork-alerts.ts`, `src/lib/fork.ts`, `src/lib/herdrMachineCatalog.ts`, `src/lib/usageVendors.ts`, `src/lib/account/signInReturn.ts`, `src/theme-regional.ts`) để không đếm thứ của Herdgate là tính năng Ovis. |
| `ovis-feature-map.json` | Bản đồ do người viết: component 193 mục tường minh, setting 103, shortcut 22, plugin/crate, DESIGN 69, docs 41 file + rule theo heading, lib/server/shared theo pattern + mục tường minh, **165 rule regex cho CHANGELOG**, override tường minh cho 82 bullet (các mục Removed, "no longer …", và bullet mà rule không đặt được), 245 fragment (18 file CI/test chỉ có tag `CI`/`TEST`). |
| `ovis-feature-coverage.py` | Đọc corpus + map + checklist; exit 1 nếu có mục chưa map, ID không tồn tại trong checklist, ID trùng, hoặc **hàng checklist không có nguồn nào**. `--unmatched` in ra mục sót; `--json <path>` ghi báo cáo. |

```sh
cd /home/bom/source/herdgate && source scripts/frontend/ovis-common.sh
python3 docs/specs/tools/ovis-feature-sources.py frontend/ovis "$mirror" "$pin" /tmp/hv-ovis-deep/corpus.json
python3 docs/specs/tools/ovis-feature-coverage.py /tmp/hv-ovis-deep/corpus.json docs/specs/tools/ovis-feature-map.json \
  docs/specs/2026-11-30-herdview-ovis-feature-checklist.md --json /tmp/hv-ovis-deep/coverage.json   # exit 0
```

## 2. Kết quả kiểm (23:16 +07, exit 0, `rows 242/242`, không có hàng mồ côi)

| Bề mặt | Mục | Đã map | Ghi chú |
|---|---:|---:|---|
| CHANGELOG (0.2.0 → 0.5.9 + Unreleased) | 2,788 | 2,788 | Added 514 · Changed 451 · Removed 19 · Fixed 1,661 · Maintenance 141 · Documentation 1 · Development 1; 88 version |
| `changelog.d` (sau pin) | 245 | 245 | 18 file CI/test → tag `CI`/`TEST`; còn lại trỏ về hàng U/K hoặc hàng hiện có |
| `release-summaries.json` (`new`, 4 ngôn ngữ) | 540 | 540 | Bản dịch kế thừa mapping của dòng tiếng Anh cùng chỉ số (độ dài mảng bằng nhau ở cả 33 version — đã kiểm) |
| Setting (`Settings` interface upstream) | 103 | 103 | 103/103 có `SETTING_SCOPE` |
| Shortcut (`CUSTOM_SHORTCUT_IDS`) | 22 | 22 | |
| Literal route `/api/…` trong `server/` | 240 | 235 | 5 route chỉ có ở file fork (`/api/herdgate/fork`, …) — không tính |
| Plugin herdr (`herdr-plugin.toml`) | 10 | 10 | 8 action + 2 pane |
| Crate + thư mục khác (`integrations`, `push-relay`, `relay`, `shared`, `telemetry`, `tui`) | 885 | 885 | chỉ 2 file thuần nội bộ (`shared/lookbehind.ts`, `shared/protocol.ts`) mang tag `INTERNAL` |
| Component `src/components/*` | 193 | 193 | 0 file fork |
| Lib `src/lib/**` (đếm như inventory §0) | 488 | 488 | **4 file fork** bị inventory cũ đếm nhầm là lib Ovis (xem §6) |
| Server `server/**` (không tính test) | 482 | 482 | +12 `*.test-helpers.ts` +2 file fork = 496 của inventory cũ |
| `DESIGN.md` mục `###` | 69 | 69 | |
| Docs upstream (mirror trần) | 451 | 451 | 41 file + 410 heading |
| **Hàng checklist** | 242 | 242 | A 27 · B 21 · C 22 · D 15 · E 17 · F 41 · G 12 · H 11 · I 11 (I01–I10, I13) · J 15 · K 30 · U 20 |

Cách đọc bản đồ: một bullet CHANGELOG có thể trỏ về **nhiều** hàng (hợp của mọi rule khớp) — "chạm tới", không phải "là". Muốn biết hàng nào *được định nghĩa* ở bullet nào, đọc cột `Nguồn Ovis` của checklist; các bullet Added/Removed đã đọc tay toàn bộ (533 mục) khi dựng rule.

## 3. Hàng mới phát hiện (có ở 0.5.9 nhưng checklist 167 hàng chưa có)

| ID | Tính năng | Vì sao sót trước đây |
|---|---|---|
| A24 | Tốc độ wheel 1×–10×, một wheel report mỗi sự kiện (0.3.41) | chỉ có trong CHANGELOG |
| A25 | Terminal **mirror** đọc màn hình vài lần/giây khi herdr không attach được (0.3.38/0.3.42) — đúng cách Herdview đang làm với TUI | mô tả ở `remote-pcs.md`, không có component riêng |
| A26 | Trả lời query của chương trình (cursor position, mode report) vào hc như input tự động (0.5.0) | CHANGELOG 0.5.0 |
| A27 | Hình dạng con trỏ (block/bar/underline) + blink, setting Terminal (0.4.7) | CHANGELOG 0.4.7; rule cursor trước đó chỉ bắt A07 |
| B21 | Chọn input line hay gõ thẳng, `Auto` theo thiết bị (0.3.44 → 0.4.9 mặc định gõ thẳng) | setting `terminalInputMode` + `terminal-input.md` |
| C20 | NOT RESTORED + lý do của herdr cho pane không khôi phục được (0.3.34) | CHANGELOG |
| C21 | `tab/move`, `tab/move-to-workspace`; kéo tab lên hàng workspace là U19 | route có, chưa có hàng |
| C22 | Mỗi cửa sổ mở lại pane riêng sau reload; cửa sổ mới mở pane dùng cuối (0.3.0) | CHANGELOG |
| D13 | Nhánh git ở dòng hai của hàng workspace; đọc nhánh theo lô 30 s (0.4.12/0.5.0) | CHANGELOG |
| D14 | Thanh trạng thái desktop dưới pane: PC › workspace › nhánh, kết nối, số phiên chờ (0.5.0) | `C/StatusBar.tsx` không nằm trong nguồn nào |
| D15 | **Quan hệ với cửa sổ herdr TUI**: Separate / Use alongside / Follow its focus (0.4.13, 0.5.0) | liên quan trực tiếp: Herdview gắn TUI thật |
| E16 | Tên app cài theo PC (`OVIS_APP_NAME`) (0.4.4) | env server |
| E17 | **Gate thao tác theo runtime**: hc không có rename/move/split/zoom/resize/worktree; layout là tài liệu `ovis-layout` + label `herdr.space/tab/seen/pinned` (0.4.22, `herdr-core-layout.md`) | ràng buộc backend hc của Herdview |
| F36 | Thẻ `/effort` (0.4.1) | CHANGELOG |
| F37 | Goal OmO trên turn (0.3.42) | CHANGELOG |
| F38 | Context ring / `% left` / `k used`, reasoning effort, model pill | tách khỏi quota F31 |
| F39 | Lệnh terminal gửi từ Chat + **lệnh as data** (`/plan`, `/compact`) — `agent-commands.md` | docs |
| F40 | Thẻ teammate / agent con dưới agent cha (0.4.12; ACP là U05) | CHANGELOG |
| F41 | **Read state/seen đồng bộ giữa các thiết bị**; read receipts; `S/seen.ts` | cần cho Needs You đáng tin |
| I13 | Brotli/gzip, code-splitting, mở app ít dữ liệu (0.4.6 → 0.5.4) | CHANGELOG |
| J11 | Website/demo/FAQ/README đa ngữ | CHANGELOG |
| J12 | Fleet preview / machine profile / `ovis add` (0.5.5) | CHANGELOG — mô hình đa máy gần Herdgate nhất |
| J13 | ACP keeper + `ovis-agent` tool "Let agents call other agents" (pin: tắt) | `crates/acp-keeper`, `harness-*.md` |
| J14 | Rust PTY host mặc định (0.4.14) | CHANGELOG |
| J15 | Hosted console app.ovis.sh (0.5.2) | CHANGELOG |

## 4. Đã bỏ ở Ovis (nhóm K, 30 mục) — không xây lại

Đọc cột `Removed` và các mục `Changed` nói "no longer": Workspace cards, Quiet opened finishes, tiếng Thổ Nhĩ Kỳ, scrollbar lịch sử, bảng màu Dark report/Lilac/Forest, Move pane to… (API còn, UI thay bằng kéo thả C13), Send right-clicks to pane, New tab trong More menu, palette trên phone's More menu, 11 hàng Settings bị gỡ/khoá, Clawd/Codex icon, Report a problem, todo pill, nhóm By folder, **nhóm Needs you riêng ở đầu sidebar** (0.4.0 chuyển vào Agents list + inbox — Herdview giữ Needs You đầu Agents view vì roster một host), `/tree` cho pi, Install app ở sidebar, menu ⋯ trên hàng agent, Rewind in terminal, resize grip composer, Compact context, pairing relay không account, nút ⚡, thanh một nút bàn phím, cột grip sắp xếp, ⚙/version pill/theme toggle ở header, `OVIS_TUI_BIN`, tab Direct, dòng version ở footer, setting "In the app". Mỗi mục K có bullet CHANGELOG trỏ tới (override tường minh trong map).

## 5. Unreleased sau pin (nhóm U, 20 mục) — ghi để không nhầm là có ở 0.5.9, và những mục đáng học

- **U06 Approval/lệnh as data** (Claude permission hook, hook omp/pi/OmO, Codex app-server, OpenCode permission card): Ovis đang bỏ hẳn đường đọc màn hình để suy approval — trùng nguyên tắc của SDD "không đoán approval từ output".
- **U11/U12/U13 hc**: đọc input row ngay từ attach paint frame (hc 0.1.21 — đúng phiên bản Herdview đang dùng); kích thước pane sau health muộn không rơi về size của phone; giảm CPU replay buffer, phone chậm không mất terminal khi burst rộng → cùng triệu chứng với P0 của Herdview.
- **U14**: IME/dictation commit ngoài React vẫn ở draft — khớp nợ nghiệm thu thật của B06.
- **U10**: sau 10 s nói lý do thay "Reconnecting…" → E02 của Herdview nên có.
- **U02/U17/U19/U03**: inbox cạnh Settings có badge, palette Recent 8, kéo tab sang workspace, "Setup: N left" — nhỏ, ghi để đối chiếu khi làm F03/B18/C21/I08.
- Ngoài phạm vi: U01 (Connect a PC 3 tab), U05 (agents gọi agents — trùng ranh giới "không tự mở worker"), U07 `ovis` CLI, U08 phone apps, U09 account signed list, U15/U16/U20.

## 6. Sửa đối với kiểm kê cũ

- Inventory §0 đếm **lib 492** gồm 4 file của patch Herdgate (`fork.ts`, `herdrMachineCatalog.ts`, `usageVendors.ts`, `account/signInReturn.ts`) → lib Ovis thật: **488** (483 `.ts` + 5 `.tsx`).
- Inventory §3 đếm **server 496** gồm 12 `*.test-helpers.ts` (find `-name '*-test-helpers.*'` không khớp `.test-helpers.ts`) và 2 file fork → server Ovis không-test: **482**.
- Component 193 và DESIGN 69 đúng, không có file fork.
- Checklist 167 → **242 hàng** (75 hàng mới: 26 A–J có ở pin, 30 K đã bỏ, 20 U unreleased); "Nguồn Ovis" của các hàng cũ giữ nguyên.

## 7. Doc upstream đáng đọc trước khi làm tiếp (đọc từ mirror trần)

| Doc | Điều rút ra cho Herdview |
|---|---|
| `docs/terminal-flow-control.md` | Flow control bằng ACK từ callback `write()` của xterm: tạm dừng đọc PTY ở **256 KiB** chưa ACK, mở lại khi mọi consumer ≤ **64 KiB**; đuôi replay **128 KiB**; client không ACK trong **2 s + thời gian frame cũ qua link 32 KiB/s** bị đóng `4008`; nút Reconnect chứ không tự nối lại. Đây là mốc để đối chiếu budget trong `session.ts`/`attach.ts` khi đo lại burst (P0). |
| `docs/herdr-core-layout.md` | hc không có workspace/tab/split: Ovis nhóm bằng label trên terminal (`herdr.space`, `herdr.tab`, `herdr.seen`, `herdr.pinned`, `ovis.workspace/tab/pane`) và một document `ovis-layout`; không bao giờ ghi `herdr-app` của Herdr app. **Herdview có thể đọc các label này (read-only) để có C01 trên hc**, và `herdr.seen`/`herdr.pinned` là cách các client Herdr chia sẻ read state — hướng cho F41/Needs You. |
| `docs/terminal-input.md` (mục "Upstream findings and limits") | Các lỗi IME thật: xterm #6089/#6090 (composition dưới tải), Gboard stale editor sau Backspace, Safari 26.6.2 phát `insertReplacementText` **không** có composition event và `isComposing:false`, keydown 229 đến *sau* khi DOM đã đổi; fcitx4 mất candidate chọn bằng digit. Ovis duy trì patch nguồn xterm. Herdview dùng composer riêng nên không chịu bug `onData` của xterm, nhưng **đường replacement-text của Safari thì composer nào cũng gặp** → thêm vào checklist nghiệm thu máy thật cho B06. |
| `docs/tui/performance.md` | Phương pháp đo có thể mượn: cùng PTY, cùng decoder, checkpoint đánh số trong 1.000 block 50 KB, resize 120×40 ↔ 140×44 có serial, đo RSS theo process. Số của họ (Herdr native 0.9.5 vs màn hình Ovis): echo 1 phím 0.7 vs 3.0 ms, resize ổn định 94.6 vs 235 ms, flood 50 MB 570 vs 414 ms — chỉ để biết trật tự độ lớn, không so với ttyd/Cloudflare. |
| `docs/agent-commands.md`, `harness-contract.md`, `harness-tool.md` | Hợp đồng "lệnh as data" và ranh giới an toàn G1–G12 cho agent gọi agent; đọc trước khi đụng F39/J13. |
| `docs/performance-audit-2026-10-21.md` | Cách Ovis tự audit hiệu năng (localStorage scan, bound acknowledgement memory, seen persistence off event loop) — cùng loại vấn đề F41. |

## 8. Những gì lượt này **không** chứng minh

- Mapping là hợp các rule khớp nên **độ phủ** là chắc, **độ chính xác từng cặp** thì không: một bullet Fixed về Claude chat có thể nhận thêm F16 vì chữ "skill". Không dùng map để suy "Ovis có tính năng X vì bullet Y khớp X" nếu X chỉ đến từ một rule chung.
- 1,661 bullet Fixed được map bằng từ khóa, không đọc tay từng dòng; 533 bullet Added/Removed và các bullet "no longer" đã đọc tay. Hai bullet Maintenance chỉ có tag `DEV`.
- Docs chỉ đọc heading (410) và nội dung của 4 file ghi ở §7; nội dung 37 file còn lại chưa đọc trong lượt này.
- Bản dịch `release-summaries` kế thừa mapping tiếng Anh theo chỉ số mảng; không có kiểm tra ngữ nghĩa.
- Không có gì ở đây thay đổi runtime Herdview, không triển khai, không mở cửa sổ public.

## 9. Việc tiếp theo đề xuất (theo thứ tự giá trị)

1. **Độc lập review lát cắt roster P1.5** (vẫn nợ từ spec roster) rồi mới bàn deploy.
2. P1.1 máy thật: thêm ca **Safari replacement-text** và **Gboard sau Backspace** vào kịch bản nghiệm thu B06; ghi kết quả như bằng chứng, không suy từ Firefox synthetic.
3. E17 + `herdr.space/tab/seen/pinned`: kiểm trên fixture `hv-e2e` xem hc 0.1.21 có label nào không (`hc ls --json`), rồi mới quyết định có làm C01-on-hc/F41 bằng label hay không.
4. P0 nếu tiếp tục: đối chiếu budget với mốc 256 KiB/64 KiB/128 KiB/2 s của Ovis và đòi timestamp phía server như spec đã ghi.

---

# Vòng 2 (30/11 23:20 → 23:40 +07): đưa mọi bề mặt *đã viết* còn lại vào máy kiểm

Lượt 1 kiểm changelog/fragment/summary/settings/shortcut/route/plugin/crate/component/lib/server/DESIGN/docs-heading. Lượt 2 trả lời câu hỏi còn lại: **những gì Ovis *viết* ra nhưng chưa nằm trong các danh sách trên** — tên method API herdr/hc, tên biến môi trường, chuỗi UI (`t("…")`), hàng SettingsDialog, bullet trong 41 file docs, và các mảng `new`/`improved`/`fixed` của release-summaries ở **cả 4 ngôn ngữ** (lượt 1 chỉ lấy tiếng Anh).

## 10. Bề mặt mới và kết quả (23:40 +07, exit 0, `rows 244/244`, 0 hàng mồ côi)

| Bề mặt | Cách lấy | Số mục | Kết quả |
|---|---|---|---|
| `api` | literal `pane.*`, `tab.*`, `workspace.*`, `worktree.*`, `agent.*`, `layout.*`, `server.*`, `session.*`, `terminal.*`, `machine.*`, `doc.*` trong `src/`, `server/`, `tui/` (trừ test) | **95** | 95/95 (map tường minh + pattern theo nhóm prefix) |
| `env` | `OVIS_*` theo file (loại TEST/FAKE/FIXTURE) | **97** | 97/97 (map tường minh từng tên) |
| `ui_strings` | regex `t("…")` ngoài `i18n*`/test | **3,290** | 3,290/3,290; 0 `tag_only` (3 chuỗi `api.ts` map tường minh → F05 H03 F17 E14) |
| `settings_rows` | parse khối `<SettingsRow>` trong `SettingsDialog.tsx` (label/description/keys) | **69** | 69/69 (54 hàng có key, 61 key; hàng không key → mặc định I03 trừ khi rule bullet khớp) |
| `doc_bullets` | bullet > 40 ký tự, không checkbox/URL, trong 41 file docs | **1,129** | 1,129/1,129 (rule theo text/section trước, rồi map theo file) |
| `summaries` (mở rộng) | `new` + `improved` + `fixed`, cả `en/ja/ko/zh` | **1,768** (từ 540) | 1,768/1,768 (+32 rule regex cho dòng improved/fixed; bản dịch kế thừa mapping tiếng Anh theo chỉ số mảng, độ dài mảng đã kiểm bằng nhau ở 33 version) |

Tổng **12,419 mục** trên 18 bề mặt, tất cả có ít nhất một ID tồn tại trong checklist. Số hàng checklist **242 → 244**.

## 11. Hàng mới (2)

| ID | Tính năng | Nguồn | Herdview |
|---|---|---|---|
| **D16** | Hiện workspace đang chạy nền tách biệt (key `sidebarBackgroundWorkspaces`) | `L/sidebarWorkspaces.ts` | Chưa |
| **D17** | Liệt kê agent dưới workspace của nó trong danh sách PCs (key `sidebarAgentTree`) | `C/AgentSidebar.tsx` | Một phần — roster P1.5 có nhóm nhưng chưa lồng theo workspace |

## 12. Ghi chú chi tiết bổ sung vào 25 hàng có sẵn (đọc tay, có dẫn nguồn)

Các ghi chú này không đổi trạng thái Herdview, chỉ làm rõ hành vi Ovis để lúc làm không phải đọc lại nguồn: A02 (Keep Terminal; lệnh terminal-only mở terminal đè lên chat), A08 (xterm 6 chờ cả frame, tối đa 1 s, như herdr đánh dấu), A13 (**nhảy trong find di chuyển viewport chung cho mọi client kể cả TUI**), A16 (Alt cuộn nhanh; drag vào OpenCode; Shift/Option-drag để chọn), B11 (`[ui] copy_on_select` của herdr), B17 (bảng mặc định; phím dấu theo vị trí vật lý; từ chối hợp reserved; "Save anyway"), B18 (palette tìm theo PC/workspace/nhánh/tab/tiêu đề/loại agent; tìm Settings theo từ đồng nghĩa; `~/` browse), C01 (menu hàng bằng right-click/context key/⋯ trên touch), D02 (**Lock agent** trên agent đã ghim; pin đồng bộ qua label `herdr.pinned`), E08 (hc lookup: `OVIS_HC_BIN` → thư mục cài → PATH → PATH login shell; chỉ chạy ứng viên thuộc sở hữu user/root; cần protocol generation 1), E10 (status bar đọc mỗi 5 s khi trang hiển thị; **machine hc không hiện**), E13 (một server một runtime; confirm "Show herdr TUI's terminals?"; **Ovis trả lời socket API của herdr từ hc**), E15 (`HERDR_RPC_COUNT=1` in số RPC theo method khi server thoát sạch), F01 (chỉ báo Classic/Dots/Symbols), F06 (bảng **Supported agents** 20 dòng), F08 (trang trước, mới nhất trước, không highlight), F16 (attach theo đường dẫn tới 32 MB; gửi khi agent chạy → lượt sau, ↑ Send now), F29 (preset ntfy/Slack/Discord/Telegram bot token/JSON), F32 (URL + management key; đăng nhập CLI chính thức), F38 (context ring ở cả hàng agent; `/model`, `/effort` chọn cho phiên), F39 (outcome transcript/dialog/native/recognized-result; chip **Open Terminal**), F41 (**Ovis và Herdr app thống nhất finish đã nhìn qua label `herdr.seen`**), G10 (Add to next message), H09 (Portal auth: private link 1/7/30/90 ngày, Ethereum wallet SIWE allow-list, Google/OIDC tuỳ chọn), J07 (palette "Open a page on this PC…").

## 13. Phát hiện kiến trúc đáng ghi cho adapter Herdview

1. **Ovis trên hc là một shim, Herdview là hai backend.** `server/herdr-core/adapter.ts` mở đầu: *"herdr's socket API, answered from herdr-core"* — nó lắng nghe ngay chỗ client herdr nối (`HERDR_SOCKET`) và trả lời `ping`, `session.snapshot`, `pane.get`, `agent.get`, `pane.process_info`, `pane.read` từ terminal record + layout doc + `terminal.read`; `pane.send_text` là byte gõ vào terminal qua attach stream ngắn ở đúng lưới hiện tại; `pane.send_keys` là byte hoặc `terminal.keys`; `agent.prompt` là `terminal.send`. Nhờ vậy mọi caller của Ovis chỉ biết một runtime. Herdview chọn cách ngược (`adapter/core.ts` + `tui-backend`/`hc-backend` với availability tường minh) — giữ cách đó, vì Herdview cần nói thẳng cái gì backend *không* có (E17) thay vì giả vờ có.
2. **Label là giao thức chia sẻ giữa các client Herdr.** `herdr.seen` (finish đã nhìn), `herdr.pinned`, `herdr.space`/`herdr.tab` (chỉ Ovis viết), không bao giờ ghi `herdr-app`. Đây là đường chính đáng cho F41 và D02 trên hc; kiểm tra lại trên hc 0.1.21 bằng `hc ls --json` (fixture `hv-e2e`) trước khi thiết kế.
3. **Đo RPC không cần tap ngoài:** `HERDR_RPC_COUNT=1` của Ovis đếm theo method khi server thoát sạch. Herdview có thể thêm cờ tương đương ở `adapter/transport.ts` để có số liệu P0 khi chưa có timestamp server (vẫn không giải thích được đuôi 100 ms — cái đó cần phía Herdr).
4. **Quy tắc tìm hc an toàn** (sở hữu file/thư mục, sticky `/tmp`, Homebrew `admin` group, nsswitch, Windows profile-only, chỉ chạy `--version`) là một spec nhỏ nhưng dày kinh nghiệm; `adapter/discovery.ts` hiện chỉ tìm socket — nếu Herdview bao giờ *chạy* hc thay vì chỉ nối thì đọc lại mục đó nguyên văn.
5. **Hai hành vi phía server mà Ovis được hưởng và Herdview nên hỏi upstream trước khi tự làm:** redraw đồng bộ có đánh dấu (A08) và find di chuyển viewport chung (A13). Cả hai nằm ngoài kiểm soát của client; không hứa trong checklist khi chưa kiểm API.

## 14. 42 key setting không có hàng SettingsDialog (vẫn được map, chỉ để biết chỗ đổi)

`keyBarExtras`/`keyBarItems`/`keyBarExpanded`/`terminalFoldKeyBar` → B01/B02; `shortcutOverrides` → B17; `foldHelpers` → F01; `pcLoad` → E10; `lockedAgents`/`agentGroupNames`/`agentGroupOf` → F02; `palette`/`paletteLight`/`paletteDark`/`darkTheme`/`lightTheme`/`customThemes` → I05; `terminalAttachButton` → A22; `terminalKeyboardOnRequest` → B05; **`terminalMirrorWrap` → A04/A25** (setting wrap của mirror — liên quan trực tiếp A05); `followHerdrFocus` → D15; `fileFontSize`/`fileFontBase` → I06; `enterSends` → F16; `alertsOn`/`alertDone` → F28; `quickReplies` → F19; `showUsage`/`usageCount`/`usageGlance`/`usageOrder`/`usageHidden` → F31; `voiceLanguage` → F34; `diffStyle` → G09; `filesPanel` → G07; `claude*/codex*Launch*` → F26; `agentBrowserTools` → J05; `agentHarnessTool` → J13.

## 15. Những gì vòng 2 **không** chứng minh, và việc tiếp

- `ui_strings` map theo *mọi file chứa chuỗi* nên cũng là "chạm" chứ không phải "là"; 3,290 chuỗi không đọc tay từng chuỗi — chỉ đọc bối cảnh của các chuỗi bị tag hoặc có vẻ lạ (Classic/Dots/Symbols, Bot token, Screenshot, Published page, Open Terminal, Keep Terminal).
- `doc_bullets` đã map hết nhưng 37/41 file docs vẫn chỉ đọc heading + bullet khớp rule; nội dung đầy đủ chỉ đọc ở `guide.md` (Features, Herdr app terminals, Supported agents), `terminal-flow-control.md`, `herdr-core-layout.md`, `terminal-input.md`, `tui/performance.md`.
- Map tường minh của 95 API name và 97 env name là do tôi gán theo tên + file sử dụng, không kiểm từng method với `herdr api schema --json`; khi làm E17/C01 phải đối chiếu schema, không dựa vào map.
- Không đổi runtime Herdview, không deploy, không mở cửa sổ public, `frontend/ovis/` không đổi (`git status --porcelain -- frontend/ovis/` rỗng).

Việc tiếp theo **không đổi** so với §9 (review roster → P1.1 máy thật với 2 ca IME mới → E17/label trên fixture → P0 với mốc Ovis); mục đào thêm chỉ còn nếu người dùng yêu cầu đọc nội dung 37 file docs còn lại.
