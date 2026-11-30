# Kiểm kê tính năng ovis web (W-INV, vòng 1) → Herdview

Ngày 30/11/2026. Spec cha: [`2026-11-30-herdview-ovis-learning-sdd.md`](2026-11-30-herdview-ovis-learning-sdd.md) §1–§4. Chỉ đọc; mô tả bằng lời, không chép mã ovis. Để xem mỗi tính năng người dùng một dòng kèm trạng thái Herdview mới hơn, dùng [checklist hành vi](2026-11-30-herdview-ovis-feature-checklist.md); file này là kiểm kê kỹ thuật.

**Viết tắt:** `c/` `l/` `s/` = `frontend/ovis/{src/components,src/lib,server}`; `hvC/` = `herdview/src/components/`, `hvL/` = `herdview/src/lib/client/`. Backend: **Herdr** = Herdr API bridge, **hc** = herdr-core, **Host** = API máy Herdgate, **Gate** = Cloud Gate, **—** = client. Bảng A: bằng chứng mặc định `c/<tên cột 1>`; cột 8 = bổ sung. §4: không ghi "HV…" = chưa có. ✳ nhóm: H không tài khoản, J browser/brand, G files sau P3; ✳ khác ghi tại dòng.

## 0. Cách đếm và độ phủ

```sh
cd frontend/ovis
ls src/components/*.ts src/components/*.tsx | grep -v '\.test\.' | grep -v '\.css' | wc -l        # 193
find src/lib -name '*.ts' ! -name '*.test.*' ! -name '*.generated.*' ! -name 'fixtures-*' \
  ! -path 'src/lib/i18n/*' ! -name 'i18n.ja.ts' ! -name 'i18n.ko.ts' ! -name 'i18n.zh.ts' | wc -l # 487
find server -name '*.ts' ! -name '*.test.*' ! -name '*-test-helpers.*' | wc -l                   # 496
```

- **Bổ sung controller (đối chiếu máy 18:55)**: 4 file `.tsx` trong `src/lib` bị sót (chatRowState, machineContext, machineSessionContext, sidebarActivity) đã thêm cuối Bảng B; lượt lập checklist đối chiếu lại thấy thêm `relay/shell.tsx`, nay đủ **492** (487 `.ts` + 5 `.tsx`). 2 ghi chú HV sai đã sửa (visibility, terminalFileLinks); bảng §0b quyền catalog thêm theo critic F6.
- **Component 193/193** (brief ghi 194; 186 `.tsx` + 7 `.ts`; đọc header/export từng file). **Lib 487/487** (giữ 2 `*.test-helpers.ts` vì tên không khớp `*.test.*`; `i18n.ts` 1 dòng đại diện, 74 file từ điển chỉ đếm). **Server 496/496** (gồm vài `*.fixture`/`*.fake`).
- `DESIGN.md`: 69 mục `###`; terminal host tóm ở §5. README Features đã đọc.
- **Sửa đếm 30/11 23:20 (bản đồ nguồn):** Bảng B đếm 492 gồm **4 file của patch Herdgate** (`l/fork.ts`, `l/herdrMachineCatalog.ts`, `l/usageVendors.ts`, `l/account/signInReturn.ts`) → lib Ovis thật **488**. Bảng C đếm 496 gồm 12 `server/**/*.test-helpers.ts` (find `-name '*-test-helpers.*'` không khớp `.test-helpers.ts`) và 2 file fork (`server/fork.ts`, `server/fork-alerts.ts`) → server Ovis không-test **482**. Component 193, DESIGN 69 đúng. Xem [`2026-11-30-herdview-ovis-deep-feature-map.md`](2026-11-30-herdview-ovis-deep-feature-map.md) §6.
- Catalog: `catalogs.json` 9 nhà; code vendored `herdview/vendor/confluence/code/components/` = **162** component. Catalog chỉ nêu tên trong 162 đó; "—" = không có.

## 0b. Quyền sử dụng các mục catalog được gợi ý (controller kiểm bằng máy, 30/11)

Nguồn: `herdview/vendor/confluence/catalog.json` (`access` = free/pro; 75 free · 193 pro). **Chỉ mục `free` được dùng ngay** (MIT, giữ notice); mục `pro` **chưa xác minh quyền sử dụng/phân phối** (spec cha §8) — không dùng cho tới khi xác minh grant; nếu mục pro là lựa chọn duy nhất thì dùng primitives/wrapper có sẵn hoặc chờ grant. | distinct | 45 | free | 23 | pro | 21 | not found | 1 ['Catalog']

| Mục | access | section |
|---|---|---|
| `badge` | free | components |
| `breadcrumb` | free | components |
| `code-block` | free | components |
| `color-picker` | free | components |
| `context-menu` | free | components |
| `decision-inbox` | free | components |
| `dialog` | free | components |
| `empty-state` | free | components |
| `form-field` | free | components |
| `kbd` | free | components |
| `message-actions` | free | components |
| `notification-stack` | free | components |
| `otp-input` | free | components |
| `progress-tracker` | free | components |
| `resizable` | free | components |
| `segmented-control` | free | components |
| `skeleton` | free | components |
| `switch` | free | components |
| `tag-input` | free | components |
| `text-area` | free | components |
| `text-field` | free | components |
| `tips-panel` | free | components |
| `tree-view` | free | components |
| `Catalog` | NOT FOUND |  |
| `agent-fleet` | pro | components |
| `agent-inbox` | pro | components |
| `agent-plan` | pro | components |
| `ai-answer` | pro | components |
| `approval-card` | pro | components |
| `chat-composer` | pro | components |
| `combobox` | pro | components |
| `command-menu` | pro | components |
| `comments-panel` | pro | components |
| `data-table` | pro | components |
| `diff-timeline` | pro | components |
| `flow-builder` | pro | components |
| `inline-diff` | pro | components |
| `memory-panel` | pro | components |
| `petri-net` | pro | components |
| `setup-guide` | pro | components |
| `stat-card` | pro | components |
| `stepper-form` | pro | components |
| `tool-activity` | pro | components |
| `usage-meter` | pro | components |
| `voice-session` | pro | components |

## 1. Bảng A — 193 component

Nhóm A–J theo spec §3. HV: ✅ · ◐ một phần · ○ chưa · ✳ ngoài phạm vi. Ưu tiên: P0 hiệu năng · P1 trải nghiệm terminal · P2 máy/agents · P3 nền tảng · ✳.

| Component | Nhóm | Hành vi | HV | Backend | Catalog | Ưu tiên | Bổ sung |
|---|---|---|---|---|---|---|---|
| AccessGate | H | cổng strict mode/token/pairing | ✳ | — | — | ✳ | — |
| AccountApprovalPrompt | H | duyệt thiết bị, number matching | ✳ | — | — | ✳ | — |
| AccountApprovals | H | duyệt thiết bị, ký list PC | ✳ | — | — | ✳ | l/account/join.ts |
| AccountDeviceNotices | H | "It's me/Not me" admission | ✳ | — | — | ✳ | — |
| AccountHead | H | đầu trang account | ✳ | — | — | ✳ | — |
| AccountJoinRequests | H | yêu cầu join directory | ✳ | — | — | ✳ | — |
| AccountManage | H | quản lý/xóa PC | ✳ | — | — | ✳ | — |
| AccountPcs | H | chọn provider đăng nhập | ✳ | — | — | ✳ | — |
| AccountSection | H | sign-in theo ngữ cảnh | ✳ | — | — | ✳ | l/account/signin.ts |
| AddAgentPanel | F | form thêm agent | ○ | Host | setup-guide | P2 | — |
| AddPcByNumber | H | thêm PC bằng số list | ✳ | — | — | ✳ | — |
| AddPcSheet | H | sheet bước thêm PC | ✳ | — | — | ✳ | — |
| AgentCallsRows | F | hàng lệnh agent CLI | ○ | Herdr | tool-activity | P2 | — |
| AgentGroupNames | F | tên nhóm agent (≤12) | ○ | Herdr | agent-fleet | P3 | l/namedAgentGroups.ts |
| AgentMark | F | logo từng agent | ◐ hvC/AgentsView.tsx | — | — | P2 | l/agentMark.ts |
| AgentPicker | F | chọn agent khi tạo | ○ | Herdr | combobox | P2 | — |
| AgentSetupCard | F | card cài agent theo bước | ○ | Host | setup-guide | P2 | — |
| AgentSidebar | F | roster, tuổi trạng thái | ◐ hvC/AgentsView.tsx | Herdr | agent-fleet | P2 | l/agentStateSince.ts |
| AgentsSettings | F | launch mode từng agent | ○ | Host | segmented-control | P2 | l/agentLaunchMode.ts |
| agentSvgMarks | F | SVG marks agent khác | ◐ hvC/AgentsView.tsx | — | — | P3 | — |
| AgentTile | F | ô chọn agent cài/khóa | ○ | Host | agent-fleet | P2 | — |
| AlertChips | F | chip "báo tôi khi…" | ○ | — | tag-input | P2 | l/alertFilters.ts |
| AlertsChecking | F | trạng thái kiểm alert | ○ | — | — | P3 | — |
| AlertWebhookGroup | F | webhook alert | ○ | Host | form-field | P3 | s/alert-webhook.ts |
| AnimatedHeight | D | animate chiều cao | ○ | — | — | P3 | l/animatedHeight.ts |
| AppCrash | D | trang crash render | ○ | — | empty-state | P3 | l/crashProbe.ts |
| approveOnLine | H | nhãn duyệt dòng | ✳ | — | — | ✳ | — |
| Artifacts | F | artifact Claude Code | ○ | Herdr | — | P3 | s/claude-artifacts.ts |
| BackgroundAgentDetail | F | chi tiết task OmO | ○ | Herdr | progress-tracker | P2 | l/omoTasks.ts |
| BackgroundTasks | F | task nền, plan, subagent | ○ | Herdr | agent-plan | P2 | l/plan.ts |
| BlockOutcomes | H | kết quả "Not me" | ✳ | — | — | ✳ | — |
| BrowserPanel | J | panel trình duyệt pane | ✳ | — | — | ✳ | s/browser-mcp.ts |
| BrowserSidePanel | J | side panel browser | ✳ | — | — | ✳ | l/desktopBrowser.ts |
| BrowserTabsGroup | J | nhóm tab browser | ✳ | — | — | ✳ | — |
| ChatMarkdownImages | F | ảnh md chat viewer | ○ | hc | ai-answer | P2 | l/chatImages.ts |
| ChatMinimap | F | minimap lượt chat | ○ | — | — | P3 | l/chatMinimap.ts |
| chatTimelineLoader | F | nạp timeline lazy | ○ | — | — | P3 | — |
| ChatTimeline | F | timeline, neo range | ○ | Herdr | message-actions | P2 | l/chatRows.ts |
| ChatView | F | view chat, failure, prompt | ◐ hvC/AgentsView.tsx | Herdr | chat-composer | P2 | l/conversationRefresh.ts |
| CLIProxyLogin | F | đăng nhập CLIProxy | ○ | Host | — | P3 | s/cliproxy.ts |
| codeFailureText | H | chữ lỗi theo mã | ✳ | — | — | ✳ | — |
| CommandPalette | B | palette lệnh, tìm pane | ✅ hvC/CommandPalette.tsx | Herdr | command-menu | P1 | l/paletteSearch.ts |
| CompactPair | E | QR + mã ghép đôi | ◐ hvC/ConnectionDialog.tsx | Gate | otp-input | P2 | — |
| Composer | F | composer slash/mention/ảnh | ◐ hvC/AgentsView.tsx | Herdr | chat-composer | P2 | l/composerDraft.ts |
| ComposerNotices | F | notice composer | ○ | — | notification-stack | P2 | l/composerNotices.ts |
| ConfirmDialog | D | hỏi trước việc hủy được | ◐ hvC/WorkspaceTree.tsx | — | dialog | P2 | — |
| ConnectionLine | D | line trạng thái nối | ◐ hvC/TerminalPane.tsx | — | badge | P3 | — |
| ConnectionRouteMark | E | đánh dấu đường đi | ○ | — | badge | P2 | l/connectionRoute.ts |
| ConnectPhoneDialog | E | nối phone: tab, QR, poll | ◐ hvC/ConnectionDialog.tsx | Gate | otp-input | P2 | — |
| ConnectStart | E | màn bắt đầu nối máy | ◐ hvC/ConnectionDialog.tsx | Gate | setup-guide | P2 | — |
| ConversationSearch | F | tìm hội thoại | ○ | Herdr | command-menu | P2 | s/conversation-search.ts |
| DevicePairedNotice | H | notice thiết bị pair | ✳ | — | — | ✳ | l/deviceNotices.ts |
| DevicesPanel | H | panel thiết bị | ✳ | — | — | ✳ | — |
| DiffWorkerPool | G | pool worker diff | ✳ | — | — | ✳ | — |
| DirectoryBrowser | G | duyệt thư mục | ✳ | — | tree-view | ✳ | — |
| Droplet | F | hiệu ứng outcome | ○ | — | — | P3 | l/droplet.ts |
| EnrollmentStatus | H | trạng thái thêm máy | ✳ | — | — | ✳ | — |
| FileGlyph | G | icon file theo tên | ✳ | — | — | ✳ | l/fileIcons.ts |
| FilePanelResizer | G | kéo rộng panel file | ✳ | — | resizable | ✳ | l/filePanelWidth.ts |
| FilePathLink | G | link path mở viewer | ✳ | — | — | ✳ | — |
| FileReader | G | tab reader file | ✳ | — | code-block | ✳ | l/fileReader.ts |
| FilesDialog | G | dialog files + diff | ✳ | — | data-table | ✳ | s/files.ts |
| FilesPanelRow | G | setting files cạnh pane | ✳ | — | switch | ✳ | — |
| FileTextSizeRow | G | setting cỡ chữ file | ✳ | — | — | ✳ | — |
| FileViewer | G | viewer text/ảnh/md | ✳ | — | code-block | ✳ | l/filePreviewText.ts |
| FindBar | B | thanh tìm terminal | ○ | Herdr | command-menu | P1 | l/paneFind.ts |
| FirstStartHints | I | hint lần đầu | ○ | — | tips-panel | P3 | l/firstHints.ts |
| FoldHelpersRow | F | toggle gập helper | ○ | — | switch | P3 | — |
| FoundHerdrChoices | E | chọn phiên herdr thấy | ◐ hvC/ConnectionDialog.tsx | Herdr | — | P2 | — |
| HighlightedCode | G | tô màu off-thread | ✳ | — | code-block | ✳ | l/highlight.ts |
| ImageLightbox | F | lightbox ảnh chat | ○ | — | dialog | P3 | — |
| InboxList | F | agent chờ bạn | ◐ hvC/AgentsView.tsx | Herdr | agent-inbox | P2 | l/useInboxQuestions.ts |
| InboxMode | F | chế độ inbox, thread | ◐ hvC/AgentsView.tsx | Herdr | decision-inbox | P2 | l/inboxMode.ts |
| InboxRail | F | rail inbox + alert | ◐ hvC/AgentsView.tsx | — | decision-inbox | P2 | — |
| InstallHint | I | gợi ý cài PWA | ○ | — | tips-panel | P3 | l/installHint.ts |
| InvitePc | H | mời PC vào account | ✳ | — | — | ✳ | — |
| JoinWait | H | chờ PC join | ✳ | — | — | ✳ | — |
| KeyBar | B | hàng phím mobile | ◐ hvC/TerminalPane.tsx | Herdr | kbd | P1 | l/keyBar.ts |
| KeyBarSettings | B | cài KeyBar + preview | ○ | — | kbd | P1 | — |
| KeyId | H | nhóm key id | ✳ | — | — | ✳ | — |
| LanExposureNotice | E | cảnh báo LAN HTTPS | ○ | Host | badge | P2 | s/lan-https.ts |
| LensToggle | D | chuyển lens Chat↔Terminal | ○ | — | segmented-control | P2 | l/paneLens.ts |
| LinkBrowserRow | J | setting browser link | ✳ | — | — | ✳ | — |
| ListAlarmNotice | H | cảnh list hai lịch sử | ✳ | — | — | ✳ | — |
| ListChangeNotice | H | thẻ thay đổi list | ✳ | — | — | ✳ | — |
| ListDeviceNotices | H | notice thiết bị mới | ✳ | — | — | ✳ | — |
| ListDevices | H | thiết bị theo list | ✳ | — | — | ✳ | — |
| ListMoveNotice | H | báo move lên list | ✳ | — | — | ✳ | — |
| ListReason | H | giải thích list | ✳ | — | — | ✳ | — |
| MachineDialog | E | dialog thêm/sửa máy SSH | ◐ hvC/ConnectionDialog.tsx | Host | stepper-form | P2 | s/account/ssh-add-list.ts |
| MachineHeader | E | header máy gập/mở | ◐ hvC/WorkspaceTree.tsx | — | breadcrumb | P2 | — |
| MachineOffLine | E | máy offline + recheck | ◐ hvC/WorkspaceTree.tsx | — | empty-state | P2 | — |
| MachineSidebar | E | sidebar máy, drawer | ◐ hvC/WorkspaceTree.tsx | Herdr | tree-view | P2 | — |
| MachineStats | E | meter CPU/mem ≥85 % | ○ | Herdr | stat-card | P2 | s/system-stats.ts |
| MarkdownDocuments | G | danh sách md | ✳ | — | — | ✳ | — |
| MarkdownLinkMenu | F | menu giữ link md | ○ | — | context-menu | P3 | — |
| MarkdownOutline | F | outline heading | ○ | — | — | P3 | l/markdownOutline.ts |
| Markdown | F | render md + KaTeX | ○ | — | ai-answer | P2 | l/katex.ts |
| MermaidLightbox | F | lightbox Mermaid | ○ | — | flow-builder | P3 | l/mermaid.ts |
| MemorySettings | F | cài memory agent | ○ | Host | memory-panel | P3 | s/memory/routes.ts |
| NewPcNotices | H | notice PC mới | ✳ | — | — | ✳ | — |
| NewPcRowTag | H | tag "mới" PC | ✳ | — | — | ✳ | — |
| NewSessionDialog | C | dialog phiên mới | ◐ hvC/NewTerminalDialog.tsx | Herdr | stepper-form | P1 | l/newSession.ts |
| NoPcOnline | E | không máy online | ◐ hvC/WorkspaceTree.tsx | — | empty-state | P2 | — |
| OmpBtw | F | hội thoại OMP btw | ○ | Herdr | — | P2 | s/omp-btw.ts |
| OvisMark | J | logo ovis | ✳ | — | — | ✳ | — |
| OwnJoins | H | join của máy này | ✳ | — | — | ✳ | — |
| PaneCanvas | C | khung pane tab/split | ◐ hvC/WorkspaceTree.tsx | Herdr | tree-view | P1 | l/paneCanvas.ts |
| PaneOpenFile | G | mở file tại pane | ✳ | — | — | ✳ | — |
| PaneTerminal | A | terminal chính xterm/attach | ✅ hvC/TerminalPane.tsx | hc+Herdr | — | P0 | l/useTerminalMount.ts |
| pcAddRefusals | H | chữ chối thêm PC | ✳ | — | — | ✳ | — |
| PendingKeys | H | key proof chờ | ✳ | — | — | ✳ | — |
| PendingMessages | B | tin giữ: receipt, hold | ◐ hvC/TerminalPane.tsx | Herdr | decision-inbox | P1 | l/pendingMessages.ts |
| PhonePanel | E | panel phone URL + QR | ◐ hvC/ConnectionDialog.tsx | Gate | otp-input | P2 | — |
| PortalAuth | H | form auth portal | ✳ | — | — | ✳ | l/portalAuth.ts |
| PortalInvite | H | invite portal | ✳ | — | — | ✳ | — |
| PortalPanel | H | panel portal + QR | ✳ | — | — | ✳ | l/portal.ts |
| PromptCard | F | card prompt agent | ◐ hvC/AgentsView.tsx | Herdr | approval-card | P2 | l/promptText.ts |
| PullRequestPanel | G | panel pull request | ✳ | — | diff-timeline | ✳ | s/pull-request.ts |
| PushHealthNotice | I | notice push hỏng | ○ | Gate | notification-stack | P3 | l/pushHealth.ts |
| PushTestControls | I | nút test push | ○ | Gate | switch | P3 | l/push.ts |
| QrCode | E | vẽ QR SVG | ◐ hvC/ConnectionDialog.tsx | — | — | P2 | — |
| RecentFolderChips | C | chips thư mục gần đây | ○ | Herdr | tag-input | P1 | l/recent-directories.ts |
| RelayAddPc | H | thêm PC relay/SSH | ✳ | — | — | ✳ | — |
| relayFailureText | H | chữ lỗi relay | ✳ | — | — | ✳ | — |
| RelayNotice | H | notice relay | ✳ | — | — | ✳ | l/relayNotice.ts |
| RelayOnlyWarning | H | cảnh chỉ relay | ✳ | — | — | ✳ | — |
| RelayPairingPrompt | H | prompt pair đầu | ✳ | — | — | ✳ | — |
| RelayPanel | H | panel trạng thái relay | ✳ | — | — | ✳ | — |
| relayPcState | H | PC ngoài tầm với | ✳ | — | — | ✳ | — |
| RelayRenderedPage | H | trang rendered shell | ✳ | — | — | ✳ | — |
| RelayShellScreens | H | màn shell relay | ✳ | — | — | ✳ | — |
| RelayShell | H | shell hosted code/QR | ✳ | — | — | ✳ | — |
| RelaySignIn | H | đăng nhập relay | ✳ | — | — | ✳ | — |
| RelayStepFrame | H | khung bước relay | ✳ | — | — | ✳ | — |
| RenderBoundary | D | giới hạn lỗi render | ○ | — | — | P3 | — |
| ReplyComments | F | comment reply | ○ | Herdr | comments-panel | P3 | l/replyComments.ts |
| RepoChanges | G | thay đổi repo | ✳ | — | diff-timeline | ✳ | s/repo-diff.ts |
| RepoDiff | G | diff ảo hóa | ✳ | — | inline-diff | ✳ | — |
| RepoDiffViewer | G | viewer diff + note | ✳ | — | inline-diff | ✳ | l/diffLineNotes.ts |
| RestoreNotice | I | notice nạp lại app | ○ | — | — | P3 | l/pageRestore.ts |
| RowMenu | D | menu ngữ cảnh hàng | ◐ hvC/WorkspaceTree.tsx | — | context-menu | P2 | c/useRowMenuPosition.ts |
| RuntimeMove | E | chuyển runtime máy | ○ | Host | stepper-form | P2 | l/runtimeMove.ts |
| RuntimeMoveViews | E | view pane move | ○ | Host | — | P2 | — |
| SecretInput | B | nhập bí mật che | ○ | hc | text-field | P1 | l/secretScreen.ts |
| SentWaiting | B | send chờ xác nhận | ○ | Herdr | — | P1 | l/sentWaiting.ts |
| SessionHistory | C | lịch sử + Resume | ○ | Herdr | data-table | P1 | l/sessionHistory.ts |
| SettingsControls | I | khung settings | ○ | — | — | P3 | — |
| SettingsDialog | I | dialog settings | ○ | — | segmented-control | P3 | l/settings.ts |
| SetupGuide | I | guide nhiều bước | ○ | — | setup-guide | P3 | l/setupGuideFlow.ts |
| SetupProgressRow | I | hàng tiến độ | ○ | — | progress-tracker | P3 | — |
| SheepMascot | J | mascot cừu | ✳ | — | — | ✳ | l/relay/mascot.ts |
| ShellPcs | H | hàng PC shell | ✳ | — | — | ✳ | — |
| SidebarAccountPcs | D | PC account sidebar | ✳ | — | — | ✳ | — |
| SidebarResizer | D | kéo rộng sidebar | ○ | — | resizable | P3 | l/sidebarWidth.ts |
| SidebarSplit | D | chia đôi sidebar | ○ | — | resizable | P3 | — |
| Sidebar | D | sidebar chính, fold | ◐ hvC/WorkspaceTree.tsx | Herdr | tree-view | P2 | l/sidebarPins.ts |
| SignInReturn | H | trang sau sign-in | ✳ | — | — | ✳ | — |
| SignOutRow | H | hàng đăng xuất | ✳ | — | — | ✳ | — |
| Skeleton | D | khung xương load | ✅ hvC/ViewSkeleton.tsx | — | skeleton | P3 | — |
| SplitDividers | C | divider split | ◐ hvC/WorkspaceTree.tsx | Herdr | resizable | P1 | — |
| SplitDropPreview | C | preview kéo split | ○ | — | — | P1 | l/paneDrag.ts |
| StatusBar | D | status bar ≥769 px | ◐ hvC/TerminalPane.tsx | Herdr | badge | P2 | — |
| StatusDot | D | dot trạng thái | ◐ hv/App.tsx | — | badge | P3 | — |
| StrictModePanel | H | strict mode PC | ✳ | — | — | ✳ | — |
| TabStrip | D | dải tab, reorder | ◐ hvC/WorkspaceTree.tsx | Herdr | — | P1 | l/tabOrder.ts |
| TelemetryControls | I | điều khiển telemetry | ○ | — | switch | P3 | s/telemetry.ts |
| TerminalCommandRow | B | hàng chạy lệnh handoff | ○ | Herdr | command-menu | P2 | — |
| TerminalInput | B | nhập draft + Send/Insert | ✅ hvC/TerminalPane.tsx | Herdr | chat-composer | P1 | l/terminalDraft.ts |
| TerminalViewportTools | A | overlay find + jump | ○ | Herdr | command-menu | P1 | l/terminalViewport.ts |
| TextFileEditor | G | sửa file + draft | ✳ | — | text-area | ✳ | s/file-edit.ts |
| TextFileView | G | xem file ảo hóa | ✳ | — | code-block | ✳ | l/sourcePreview.ts |
| ThemeCard | I | thẻ chọn theme | ○ | — | segmented-control | P3 | l/themeFor.ts |
| ThemeFiles | I | theme người dùng | ○ | Host | color-picker | P3 | l/customThemes.ts |
| TurnTime | F | thời gian turn | ○ | — | — | P3 | — |
| UnconfirmedPcNotices | H | notice PC chưa duyệt | ✳ | — | — | ✳ | — |
| UnsentText | B | khôi phục unsent | ○ | — | — | P1 | l/paneLifetime.ts |
| UpdateControls | I | cập nhật app/herdr | ○ | Host | — | P3 | s/updater.ts |
| UsageAccountDialog | F | dialog usage/hub | ○ | Host | usage-meter | P2 | — |
| UsageHubConnect | F | nối usage hub | ○ | Gate | usage-meter | P2 | — |
| UsageLocalLogin | F | login usage terminal ẩn | ○ | Host | — | P2 | s/usage-login.ts |
| UsageMeters | F | meter usage window | ○ | Herdr | usage-meter | P2 | l/usage.ts |
| UsageRemoveAccount | F | xóa tài khoản usage | ○ | Host | — | P3 | — |
| UsageSignInDialog | F | sign-in usage CLI | ○ | Host | — | P2 | — |
| usePcRemoval | H | helper xóa PC | ✳ | — | — | ✳ | — |
| useRowMenuPosition | D | định vị RowMenu | ◐ hvC/WorkspaceTree.tsx | — | — | P3 | — |
| VirtualSource | G | nguồn ảo viewer | ✳ | — | — | ✳ | — |
| Visualization | F | preview DAG | ○ | Herdr | petri-net | P3 | — |
| VoiceInput | F | dictation transcribe | ○ | Host | voice-session | P3 | l/voice.ts |
| VouchedPcApproval | H | duyệt PC bảo lãnh | ✳ | — | — | ✳ | — |
| WebPanel | J | panel web nhúng | ✳ | — | — | ✳ | l/webPanel.ts |
| WorkspaceFavicon | D | favicon workspace | ○ | Host | — | P3 | s/project-favicon.ts |
| WorktreeDialog | C | dialog git worktree | ○ | Host | stepper-form | P1 | l/worktreeBranches.ts |

## 2. Bảng B — 492 module lib

⌨ = liên quan terminal. Nhóm A–J theo spec §3.

| Module (l/) | Việc | Nhóm |
|---|---|---|
| account/accountDevice | ký hàng PC | H |
| account/accountList | bản list ký | H |
| account/accountList.test-helpers | test list | H |
| account/addThisPc | tự thêm PC | H |
| account/deleteAccount | xóa account | H |
| account/desktop | sign-in desktop | H |
| account/deviceSignIn | device flow | H |
| account/fleet-block | ký block | H |
| account/hostedSignIn | sign-in shell | H |
| account/join | API qua PC | H |
| account/knownPcs | nhớ PC | H |
| account/leave | rời account | H |
| account/listAdd | thêm PC list | H |
| account/listAllow | vào list thiết bị | H |
| account/listAnswers | parse trả lời | H |
| account/listCarriedPc | PC move vào | H |
| account/listFollow | đọc lại list | H |
| account/listGenesis | entry 0 | H |
| account/listGossip | chào list | H |
| account/listInvited | join invite | H |
| account/listInvite | tạo invite | H |
| account/listKeys | khóa thành viên | H |
| account/listLeave | rút khỏi list | H |
| account/listMigrate | move lên list | H |
| account/listMigrate.test-helpers | test migrate | H |
| account/listNamed | tên qua QR | H |
| account/listNames | mở tên epoch | H |
| account/listNotices | thiết bị cần báo | H |
| account/listPcs | PC của list | H |
| account/listRemoveDevice | đuổi thành viên | H |
| account/listRemove | đuổi PC | H |
| account/listShadow | chênh list-dir | H |
| account/listStore | lưu list | H |
| account/listWrite | ký entry | H |
| account/lock | strict mode | H |
| account/myPcs | merge máy | H |
| account/native | sheet mobile | H |
| account/newPcNotice | key notice | H |
| account/noticeAnswer | "Not me" socket | H |
| account/openPc | PC chối sign-in | H |
| account/ownWindow | cửa sổ riêng | H |
| account/pageList | list trang | H |
| account/pcProof | proof PC | H |
| account/seenPcs | nhớ session E2E | H |
| account/service | API account | H |
| account/signInKey | key sign-in | H |
| account/signInReturn | đọc return | H |
| account/signin | OAuth PKCE | H |
| account/sshAdd | thêm qua SSH | H |
| account/store | state account | H |
| account/unsentBlocks | block chờ gửi | H |
| account/useAccountPcs | hook PC | H |
| account/useAccountSignedIn | hook tên | H |
| account/useLinkPageSignIn | sign-in tab | H |
| account/vouched-pc | bằng chứng PC | H |
| accountQrWatch | poll QR | H |
| actions | preset máy | E |
| addConnectionRequest | vào Add connection | E |
| adjacentTarget | pane kề | C |
| agentCopy | copy text agent | F |
| agentInbox | filter inbox | F |
| agentLaunchMode | mode chạy agent | F |
| agentList | section agent | F |
| agentMark | mark agent | F |
| agentRoster | hàng roster | F |
| agentRowTokens | token dòng | F |
| agentSetup | bước setup | F |
| agentsPage | trang agents | F |
| agentStateSince | stamp trạng thái | F |
| agentStateWatch | học cái bỏ lỡ | F |
| alertFilters | filter alert | F |
| alertsBell | chuông | F |
| alertSound | chime audio | F |
| alertTurns | turn alert | F |
| animatedHeight | animate cao | D |
| api-request-id | fetch + id | E |
| api | fetch API | F |
| appCounting | đếm dùng | I |
| appShell | client app bundle | I |
| authLink | unlock `#auth=` | H |
| bridgeProgress | stage bridge | E |
| builtins | polyfill Safari | I |
| cardText | text thẻ | F |
| changeTree | cây thay đổi | G |
| chatImages | ảnh gallery | F |
| chatLane | neo lane | F |
| chatMinimap | minimap | F |
| chatQuote | quote draft | F |
| chatReadDeadline | hạn đọc | F |
| chatRows | hàng chat | F |
| chatScrollMemory | nhớ cuộn | F |
| chatTimestamp | dấu thời gian | F |
| checklist⌨ | plan → hàng chung | F |
| clipboard⌨ | copy ảnh | B |
| colorMath | vector màu | I |
| composerDraft | nháp composer | F |
| composerImageMime | mime ảnh | F |
| composerLabelFit | đo nhãn | F |
| composerLength | maxLength | F |
| composerMenuHighlight | highlight menu | F |
| composerNotices | notice composer | F |
| composerStrip | strip | F |
| compose | payload pane | F |
| connectionRoute | suy đường nối | E |
| connectionTrace | vết nối | E |
| conversationRefresh | refresh chat | F |
| coveredPane⌨ | box khi pane che | B |
| crashProbe | cờ demo | I |
| customThemes | theme Base16 | I |
| dagPane | pane DAG | F |
| deepLink | link dialog | D |
| deleteRepeat⌨ | ⌫ lặp iOS | B |
| demo | nhận demo | I |
| desktopBrowser | bridge browser | J |
| desktopLink | link desktop | J |
| desktopUpdate | update desktop | I |
| deviceNotices | notice journal | H |
| deviceNoticeWire.fixture | cờ notice | H |
| diffLineNotes | note diff | G |
| diff | dòng diff | G |
| directNotice | host direct | E |
| draft⌨ | nháp mất nối | B |
| droplet | droplet | F |
| edgeSwipe | vuốt mép | D |
| eventStream | mở lại stream | E |
| externalLink | mở link ngoài | D |
| fileFailure | lỗi file | G |
| fileIcons | icon file | G |
| fileNameLookup | tra tên | G |
| filePanelWidth | rộng panel | G |
| filePaths | tên code | G |
| filePresentation | panel/popup | G |
| filePreviewText | giới hạn parse | G |
| fileReader | reader | G |
| firstHints | hint đầu | I |
| focus⌨ | focus frame sau | B |
| followFocus⌨ | theo focus | B |
| followScroll | bỏ cuộn chờ | D |
| fontFaces⌨ | font load | B |
| fontFamily⌨ | stack font đo | B |
| fork | cờ fork | I |
| ghostty/capture⌨ | ghostty-only | A |
| ghostty/controls⌨ | xterm giữ input | A |
| ghostty/hyperlinks⌨ | link ghostty | A |
| ghostty/itermKitty⌨ | lưới Kitty | A |
| ghostty/itermPictureWriter⌨ | ghi ảnh layer | A |
| ghostty/overlay⌨ | lớp libghostty | A |
| ghostty/screenRows⌨ | hàng reader | A |
| ghostty/selection⌨ | selection | A |
| ghostty/sixel⌨ | decode sixel | A |
| ghostty/viewMoved⌨ | không đọc lại | A |
| ghostty/vt⌨ | nạp wasm | A |
| goals | goal agent | F |
| greeting | chat trống | F |
| headerConnection | trạng thái header | D |
| headerCrumb | breadcrumb | D |
| headerSessions | tab header | D |
| healthPresentation | health fail 1 lần | E |
| heldRows | hàng keyboard chiếm | D |
| herdrKeys⌨ | prefix herdr | B |
| herdrMachineCatalog | máy herdr lưu | E |
| herdrUi | copy_on_select | B |
| herdrUpdate | bản herdr | I |
| herdrWindow | lựa cửa sổ | E |
| hermesStop | Hermes Ctrl+C | F |
| hiddenMachines | ẩn PC | E |
| highlightOffThread | highlight off-thread | G |
| highlight | role syntax | G |
| highlight.worker | worker | G |
| historyKeys | key history | D |
| historyNavigation | entry gốc | D |
| hostKey | fingerprint SSH | E |
| i18n | t() English key | I |
| idleLease | dispose khi trống | I |
| imageBox | ảnh md | F |
| imageViewer | gallery | F |
| inboxMode | địa chỉ inbox | F |
| inboxRow | hàng inbox | F |
| indexedDB.fake | fake IDB | I |
| inputRow⌨ | đọc hàng input | B |
| installedFonts⌨ | queryLocalFonts | B |
| installHint | hint PWA | I |
| install | cài PWA | I |
| integrations | kết quả integrations | F |
| itermPicturePayload | caps ảnh | A |
| itermPictures⌨ | gói iTerm2 | A |
| katex | KaTeX lazy | F |
| keyBar⌨ | cấu hình hàng phím | B |
| keyboardControl⌨ | tap vs đo keyboard | B |
| keyboard⌨ | dismiss bàn phím | B |
| keyRepeat⌨ | lặp phím | B |
| keys⌨ | phím + modifier | B |
| lastSeen | "seen cách đây" | E |
| lastViewedPane | pane xem cuối | C |
| latestRead | ghim đọc mới | C |
| layoutActions | action layout | C |
| layoutMap | đo pane.resize | C |
| layoutTargets | target rename | C |
| layoutTree | cây split | C |
| lazyChunk | chunk cần | I |
| legacyStorage | key cũ | I |
| localDay | ngày địa phương | F |
| machineEventStream | socket máy | E |
| machineNotice | key notice máy | E |
| machinePalette | pane gần đây | D |
| machineSession⌨ | session máy | E |
| markdownClipboard | selection → text | F |
| markdownCommonmark | parse md | F |
| markdownImages | ảnh md | F |
| markdownOutline | outline | F |
| markdownPreview | preview md | F |
| markdownPreview.worker | worker | F |
| memory | action memory | F |
| mentions | trigger @ | F |
| mermaid | render Mermaid | F |
| messageQueue | tin giữ | B |
| modelName | id → tên model | F |
| moreMenu | More menu | B |
| namedAgentGroups | nhóm agent | F |
| narrowPaneFont⌨ | 80 cột min | B |
| nativeApp | bridge Capacitor | I |
| newSession | tạo phiên | C |
| notifications | trạng thái notify | I |
| notificationTarget | view đích | I |
| offThread | worker chung | I |
| omoTasks | task OmO | F |
| osc52Clipboard⌨ | giữ chỗ clipboard | B |
| osc52⌨ | parse OSC 52 | B |
| outcomeChip | hàng sent tạm | F |
| pageQuery | query trang | D |
| pageRestore | khôi phục reload | I |
| pageScroll | hướng cuộn | D |
| pairedNotices | notice pair | H |
| pairing⌨ | pair trình duyệt | H |
| paletteFolders | duyệt folder | D |
| paletteSearch | fuzzy filter | D |
| paletteSeed | seed query | D |
| paletteSettings | trang settings | I |
| paneAfterClose⌨ | pane sau đóng | C |
| paneBranch⌨ | nhánh pane | C |
| paneCanvas⌨ | solo pane | C |
| paneCommandCache⌨ | cache command | B |
| paneDrag⌨ | drag split | C |
| paneFind⌨ | find stale | B |
| paneLens⌨ | lens mặc định | B |
| paneLifetime⌨ | unsent theo đời | B |
| paneLocks⌨ | khóa pane | C |
| paneMove⌨ | chuyển ID mới | C |
| paneMutes⌨ | mute | C |
| paneName⌨ | tên tab | D |
| paneObserving⌨ | pane bị xem | B |
| panePresentation⌨ | pane che modal | B |
| paneRegion⌨ | region tab | D |
| paneSubmitContext⌨ | context submit | B |
| paneSubmitRetention⌨ | giữ gửi | B |
| paneTabCache⌨ | cache tab | C |
| paneTerminalShared⌨ | hằng attach | B |
| pasteFolders⌨ | paste_dir PC | B |
| pendingMessages⌨ | tin chờ receipt | B |
| phone | trang phone | E |
| pinchFontSize⌨ | pinch clamp | B |
| plan | sóng plan | F |
| pluginRun | poll plugin | F |
| portalAuth | form portal | H |
| portal | hook portal | H |
| preferencesSync | đồng bộ settings | I |
| presence | trang đang dùng | E |
| pressedButton⌨ | giữ nút dịch | B |
| previewAppUpdate | update preview | I |
| projectFavicon | favicon repo | D |
| promptAnswer | trả lời prompt | F |
| promptText | tên option | F |
| pullRequest | check PR | G |
| pushConfirm | xác nhận push | I |
| pushHealth | vấn đề push | I |
| push | pushSupported | I |
| reachablePcs | PC với tới | E |
| receiptResume | id receipt | B |
| recent-directories⌨ | thư mục gần đây | C |
| reconnectGrace | ân hạn nối lại | E |
| relay/accountController | điều khiển shell | H |
| relay/accountOpenPeer.fixture | frame chối peer | H |
| relay/boot | entry URL | H |
| relay/channel | kênh relay | H |
| relay/device | thiết bị | H |
| relay/directSocket⌨ | carrier mobile | H |
| relay/firstLink | chối link đầu | H |
| relay/joinHold | chờ join | H |
| relay/mascotData | dữ liệu mascot | J |
| relay/mascot | mascot động | J |
| relay/networkRetry | gửi lại | H |
| relay/newPcHere | PC mới | H |
| relay/pairCode | mã pair | H |
| relay/pcPick | PC tự mở | H |
| relay/pcStatus | trạng thái PC | H |
| relay/pcSweep | probe PC | H |
| relay/pcTap | nhớ PC bấm | H |
| relay/resources | giới hạn blob | H |
| relay/sheepBadges | badge | J |
| relay/shellState | key shell | H |
| relay/skew | lệch phiên bản | H |
| relay/transport | transport | H |
| relay | lazy kênh | H |
| relayNotice | notice relay | H |
| relay/updateFlow | version | H |
| replyComments | comment | F |
| repoDiffFind | tìm diff | G |
| repoDiff | so sánh repo | G |
| repositoryWorkspaces | workspace gốc | C |
| runningVersion | nhãn version | I |
| runtimeMove | tông move | E |
| runtimeSwitch | switch deadline | E |
| safeArea | safe area | D |
| saveImage | lưu ảnh iOS | F |
| secretScreen⌨ | che mật khẩu | B |
| seenFinishes | finish đã xem | F |
| selectionMark | dấu chọn | F |
| sendInOrder⌨ | gửi đúng lượt | B |
| sendUserFile | gửi file | F |
| sentWaiting | send chờ | B |
| sessionHistoryRetry | đọc lại history | C |
| sessionHistory | history + Resume | C |
| sessionStats | thống kê phiên | C |
| settingsHistory | Back dialog | I |
| settings.legacy-fixture | settings test | I |
| settings⌨ | settings + theme | I |
| setupGuideFlow | state guide | I |
| setupGuide | mở guide | I |
| sheetHistory | history sheet | D |
| sheets | ngưỡng sheet | D |
| shellMode | relay mode | H |
| shortcutBindings⌨ | 22 action chord | B |
| shortcutRecorder⌨ | ghi phím tắt | B |
| shortcuts⌨ | phím mặc định | B |
| shownFrame⌨ | sau frame vẽ | B |
| sidebarAgents | mark agent | D |
| sidebarFilterContext | view filter | D |
| sidebarFilter | lọc fuzzy | D |
| sidebarOrder | thứ tự seen | D |
| sidebarPeek | peek | D |
| sidebarPins | pin PC | D |
| sidebarSplit | order split | D |
| sidebarWidth | rộng sidebar | D |
| signInOutcome | kết quả sign-in | H |
| signOut | điều kiện out | H |
| skeleton | rộng khung | D |
| skillActivity | skill turn | F |
| skillMentions | mention skill | F |
| snapshotRequests | xin snapshot | C |
| snapshot | áp snapshot | C |
| sourcePreview | nguồn ảo | G |
| sourceTheme | theme mã nguồn | G |
| split | phía split | C |
| sshOutput | output SSH link | E |
| status | chữ trạng thái | F |
| svgFigure | figure SVG | F |
| systemReport | ngưỡng 85 % | E |
| system | poll 5 s | E |
| tabLabels | từ đầu chia sẻ | D |
| tabName | tên tab | D |
| tabOrder | biên tab.move | D |
| tabOverflow | tab min | D |
| tabStripScroll | cuộn strip | D |
| teammateMessage | tin teammate | F |
| telemetrySurface | bề mặt đếm | I |
| terminalBoxGlyphs⌨ | vẽ box-drawing | A |
| terminalDispose⌨ | dispose sau frame | A |
| terminalDraft⌨ | nháp dòng | B |
| terminalFileLinks⌨ | lọc OSC 8 | A |
| terminalFold⌨ | gập grid rộng | A |
| terminalGlyphs⌨ | spacing CJK | A |
| terminalImages⌨ | caps ảnh | A |
| terminalLabel⌨ | nhãn pane | A |
| terminalLineHeight⌨ | cao dòng Hangul | A |
| terminalPeek⌨ | peek chat | B |
| terminalQuote⌨ | quote terminal | B |
| terminalReplies⌨ | input người vs reply | B |
| terminalScreen⌨ | đọc screen | A |
| terminalViewport⌨ | cell + validScroll | A |
| terminalWheel⌨ | wheel herdr/xterm | A |
| terminalWidths⌨ | rộng Unicode | A |
| textPreview | preview/code | G |
| themeBoot | dark/light/system | I |
| themeContrast | WCAG AA | I |
| themeCss | chuẩn hóa theme | I |
| themeDerive | derive 16 seed | I |
| themeFor | theme theo mode | I |
| themeRoles | hợp đồng role | I |
| themes | kiểu ThemeId | I |
| todos | tool todo | F |
| toolVerbs | read/edit/run | F |
| touchFling⌨ | fling decay | A |
| touchReorder | reorder giữ | D |
| touchWheelPacer⌨ | pacer wheel | A |
| transcript⌨ | read → transcript | F |
| transport | WebSocketLike | E |
| turnRevision | revision turn | F |
| typeAhead⌨ | phím trước tab | B |
| typography | font UI | I |
| uncaughtErrors | lỗi uncaught | I |
| updateNotes | lý do reload | I |
| updateProgress | bước update | I |
| updates | hook update | I |
| usageCounters | đếm telemetry | F |
| usage | ngưỡng usage | F |
| usageVendors | refresh vendor | F |
| useAccess | bảo mật trang | H |
| useAddressBar | pop unread | J |
| useAgentSetup | setup agent | F |
| useAgentSkills | poll skill | F |
| useAgentStateSince | hook stamp | F |
| useAlertSignals | tín hiệu alert | F |
| useAlerts | tùy chọn alert | F |
| useAnnouncedText | live region | I |
| useChatCallbacks | callback chat | F |
| useCommandPalette | mở palette | D |
| useComposerSends | gửi composer | F |
| useConnectionChip | chip nối | E |
| useDeviceNotices | hook notice | H |
| useEdgeFades | fade mép | D |
| useFilePanels | panel file | G |
| useFileViewer | viewer | G |
| useFocusTrap | Tab trong modal | D |
| useInboxQuestions | câu hỏi chờ | F |
| useInboxSummaries | tóm tắt inbox | F |
| useInbox | shell inbox | F |
| useLayoutNotice | notice layout | C |
| useListAdd | list-add | H |
| useLocalHealth | health local | E |
| useMachineDialog | dialog máy | E |
| useMachineRoster | roster máy | E |
| useMediaQuery | media query | I |
| useNewSessionDialog | máy dialog tạo | C |
| useNotifications | subscribe push | I |
| useOffline | máy offline | E |
| useOwnWindowPrompts | prompt riêng | H |
| usePageFocusGuard⌨ | chặn steal focus | B |
| usePairedNotices | notice pair | H |
| usePaneAttach⌨ | vòng đời attach | B |
| usePaneCommands⌨ | slash command | B |
| usePaneCoverage⌨ | coverage pane | B |
| usePaneLens⌨ | chủ lens | B |
| usePeekReturn | về từ peek | B |
| useRecentResumes | Resume chạy | C |
| useRelay | relay shell | H |
| useRenameRequest | xin rename | C |
| useRepoDiffViewer | viewer diff | G |
| userError | lỗi người dùng | I |
| useResourceUrl | URL tài nguyên | E |
| userFonts⌨ | font người dùng | B |
| userMessageFold | gập message | F |
| useSearchRequest | request tìm | F |
| useSelection | link chọn | F |
| useSessionHistoryOffered | probe history | C |
| useSettingsDialog | mở settings | I |
| useSetupGuide | facts guide | I |
| useSidebarLayout | nhấn 2 split | D |
| useSplitView | selection lưu | D |
| useTabReorder | drag tab | D |
| useTabSheet | sheet tab | D |
| useTailnetNodes | node tailnet | E |
| useTellAppWhichPc | báo app PC | I |
| useTerminalMount⌨ | mount xterm chính | B |
| useTerminalRefits⌨ | refit font/grid | B |
| useTerminalSends⌨ | gửi submit/IME | B |
| useTypedKeys⌨ | phím KeyBar + IME | B |
| useUnsentRecovery | hook unsent | B |
| useWebPanel | web panel | J |
| useWholeOutput⌨ | whole output | B |
| useWorktreeBranches | nhánh worktree | C |
| viewportIntent⌨ | gate viewport | B |
| viewportResume | resume ẩn/hiện | B |
| viewport | viewport mobile | D |
| visibility⌨ | dừng poll khi ẩn | B |
| voice | dictation | F |
| wakeLock⌨ | giữ màn | B |
| webPanel | target link | J |
| wheelSteps⌨ | 3 dòng/report | A |
| workBlocks | part tool | F |
| workFoldHeight | cao fold | F |
| workImages | ảnh work | F |
| workRowLabel | nhãn work | F |
| workspaceOrder | move workspace | C |
| workspacePath | resolve root | C |
| worktreeBranches | nhánh | C |
| worktreeName | tên worktree | C |
| ws⌨ | socket submit | B |
| chatRowState (.tsx) | bộ nhớ trạng thái dòng chat (toggle/output/run, focus) qua context | F |
| machineContext (.tsx) | context máy hiện tại + `LayoutOffer` (rename/split/move/arrange/worktree/zoom) | C, E |
| machineSessionContext (.tsx) | provider registry phiên theo máy (`MachineSessionsProvider`) | E |
| sidebarActivity (.tsx) | provider hoạt động sidebar (trạng thái agent, seen finish, presence front/loading/covered) | D, F |
| relay/shell (.tsx) | khởi tạo hosted relay shell và điều phối kết nối/admission | H |

## 3. Bảng C — 496 module server, nhóm theo tiền tố

| Nhóm (s/) | Số | Việc | Agent/hệ |
|---|---|---|---|
| account/ | 55 | list ký, pairing, mailbox, recovery, SSH-add | ovis account |
| acp/ | 12 | client ACP keeper | agent ACP |
| agent-tools/ | 15 | tool agent: hub pane-call, mcp, launch | mọi agent |
| agent-* + agents-routes | 10 | catalog, identity, launch, tasks | mọi agent |
| approvals/ | 10 | adapter duyệt/question từng agent | claude, codex, pi, omo, omp, acp, relay |
| claude-* | 10 | transcript, store, subagents, plan | Claude Code |
| codex* | 6 | daemon, queue, steering | Codex CLI |
| core/ | 14 | core: socket, input, pending, terminals | herdr local |
| dialogs/ | 31 | dialog tương tác từng agent | mọi agent |
| file* | 9 | files routes, edit, pool, worker | — |
| herdr* + herdr-core/ | 40 | client Herdr API + bridge hc | Herdr + hc |
| machine* | 9 | api, events, pairing, tunnel | máy |
| memory/ | 5 | store memory agent | agent memory |
| omo-* | 10 | jobs, control, questions, status | OmO |
| omp* | 6 | ask, btw, input, process | OMP |
| opencode* | 6 | native, prompt, service, subagents | OpenCode |
| pi* | 8 | pi + ask-bridge, models, tree | Pi CLI |
| đọc transcript CLI khác | 25 | agy, copilot, devin, dsh, gjc, grok, hermes, kimi, kiro, letta, muse → turns | các CLI đó |
| pty/ | 3 | host, session, sidecar PTY | shell |
| relay* | 17 | identity, pair-code, direct, admissions | ovis relay |
| runtime* | 5 | runtime-move + capabilities | máy |
| session* | 5 | history, plan + reader | — |
| ssh* | 11 | config/lookup/askpass/include | SSH |
| statusline* | 4 | capture/context/install | Claude/Codex |
| tailnet/tailscale | 3 | node, PCs, CLI | Tailscale |
| transcript* | 4 | reader/records/store/turns | mọi agent |
| conversation* | 6 | conversation, search, monitor | — |
| usage* | 9 | vendors + login CLI ẩn + recorded | Claude/Codex + hub |
| remote* | 6 | host/bundle/json/move/websocket | PC từ xa |
| windows* + powershell + darwin | 6 | launch, processes, share | Windows/macOS |
| update/pc-install/preview… | 7 | update-api/state, updater, pc-install/update, notes | — |
| nền + gốc khác | 105 | http/auth/access/static, main, bridge, mirror, dispatch, push, voice, telemetry, user-fonts, portal, cliproxy, supervisor, skills (21), fixtures… | — |

## 4. Terminal — chi tiết để làm parity

Mỗi mục: vào/ra — luật then chốt — Herdview. `l/` = `frontend/ovis/src/lib/`. (Chỗ không ghi HV = chưa có.)

**keys.ts** — kiểu `KeyBarKey` (23 phím + ctrl-c/d/z, pipe/tilde/slash) + extras. Luật: `stepModifier` off→held→locked→off (như Shift iOS); held mang 1 phím, locked mọi phím; Ctrl+C/V native. HV: `hvL/keys.ts` decode phím → tên Herdr/raw byte; chưa có sticky modifier.
**keyBar.ts** — cấu hình hàng phím: 33 key gồm F1–F12, max 32 item; F-key → `ESC O`/`ESC [n~`; migrate từ extras cũ. HV: hàng phím phụ hard-code trong TerminalPane.
**KeyBar.tsx (c/)** — hàng phím cuộn ngang fade mép; More keys mở hàng 2 + pad mũi tên (repeat khi giữ); paste/attach/keyboard toggle; không stole focus.
**keyRepeat.ts** — chỉ lặp phím di chuyển/sửa (mũi tên, Backspace/Delete/Home/End/PgDn); delay 400 ms, interval 50 ms; >10 px hủy.
**useTypedKeys.ts** — gửi phím KeyBar: commit IME/dictation pending trước, áp held/locked, repeat, chặn khi agent không nhận phím. HV: `keys.ts` + `input-queue.ts`, không latch.
**useTerminalSends.ts** — submit input line/paste/upload, IME composing, keyboard held; giữ thứ tự. HV: `input-queue.ts` có thứ tự, 1 send đang bay, không retry.
**useTerminalMount.ts** — thủ phần chính (2633 dòng): tạo xterm, attach hc, fit font, wheel, IME, KeyBar wiring, peek, mirror. HV: `hvC/TerminalPane.tsx` tương đương một phần.
**useTerminalRefits.ts** — refit đổi cỡ: base font, pinch, narrow font, fit, fixed grid (không resize pty), keyboard-holds-grid; settle 120 ms. HV: fit cơ bản.
**usePaneAttach.ts** — vòng đời attach: cached/watched/covered/defer, frame gate, reset link, nhường pane, mirror. HV: `hvL/attach.ts` (attachReady ✅).
**paneTerminalShared.ts** — settle 120 ms; nhường pane sau 1 s tab rời/10 s idle; chờ input resume 5 s. HV: không nhường attach (1 client).
**typeAhead.ts** — giữ phím gõ sau "New terminal" trước khi tab tồn tại; `handTo` pane mới, gửi theo thứ tự khi attach nhận; paste/phím rời focus → `held` chờ review.
**pendingMessages.ts** — tin chờ/giữ: receipt `held_until`+`server_time` ≤10 phút, mốc = min offset frame; `delivery:"hold"` giữ qua reload; resend có generation. HV: queue đơn giản, không receipt.
**draft.ts / terminalDraft.ts** — draft mất nối giữ cho review; terminal draft per-owner: version, giới hạn 32 768 ký tự, đời theo herdr. HV: draft per pane ✅.
**deleteRepeat.ts** — iOS chỉ lặp ⌫ khi field có text → tự gửi Backspace lặp.
**osc52.ts / osc52Clipboard.ts** — parse OSC 52 (shared, cap byte); Safari chỉ ghi clipboard trong gesture → click tạo `ClipboardItem` với promise, OSC 52 điền sau, timeout 1 s fail-closed. **clipboard.ts** — copy ảnh: PNG bytes hoặc canvas encode, item tạo trong click.
**secretScreen.ts** — đọc dòng mật khẩu che terminal. **pasteFolders.ts** — `paste_dir` từ features frame từng PC; escape regex đọc path space.
**wakeLock.ts** — request `screen` khi focus+visible+secure; hủy an toàn; refuse thử lần sau. **visibility.ts** — poll dừng khi tab ẩn, lên khi về. HV: poll 200/700 ms theo focus **và đã dừng khi `document.hidden`/pane không hiển thị** (`TerminalPane.tsx` `isVisible`) — controller kiểm.
**pinchFontSize.ts** — size = round(start·dist/startDist), clamp MIN/MAX. HV: font 7–13 px đo từ `.xterm-screen`, không pinch.
**wheelSteps.ts** — 3 dòng/report; steps = trunc(pix/step); `finalStep` ±1 khi rest ≥ nửa bước. **touchWheelPacer.ts** — ≤6 report/frame, ≤64 chờ, drop đếm `data-touch-wheel-dropped`; hủy khi touch mới/keydown/đổi pane. **touchFling.ts** — tốc = 100 ms cuối, dừng nếu đứng 40 ms, slop 8 px, max 8 px/ms, decay 0.998/ms.
**terminalWheel.ts** — phân biệt wheel thật/forward; herdr sở hữu history (`pane.scroll`), xterm encode mouse report cho app. HV: mirror không cuộn history.
**narrowPaneFont.ts** — 80 cột tối thiểu full-screen; hàm trả base (giữ chỗ).
**fontFamily.ts** — stack: `"Symbols Nerd Font Mono"` (PUA, không đo cell) + `"JetBrains Mono Web"` (mọi thiết bị cùng cell) + fallback coding + Hangul riêng; bỏ font không đo được. HV: stack spell-out cho xterm ✅. **installedFonts/userFonts/fontFaces.ts** — queryLocalFonts (Chromium), thêm FontFace từ server.
**terminalLineHeight.ts** — lineHeight nhỏ nhất làm cao row = ink Hangul 0.913em + gap 0.35em, floor theo device pixel; 1 nếu font line đủ. HV: mặc định 1.
**terminalBoxGlyphs.ts** — vẽ box-drawing/block bằng hình thay glyph; ký tự còn trong DOM để copy. **terminalGlyphs.ts** — sửa letter-spacing DOM renderer: glyph 2 cell thiếu → widen trước enlarge, căn giữa, clip đuôi underline.
**terminalFold.ts** — grid rộng hơn mount (mirror Windows, attach watch) vẽ lại pre-wrap theo SGR runs; grid thật giữ cho input/find; fold mặc định coarse/≤768 px; menu Original width/Wrap; không bao giờ resize pty.
**terminalReflow.ts** — **không tồn tại** (chỉ `terminalReflow.test.ts`); reflow do xterm/fit khi resize — spec §3 cần sửa tên này.
**terminalImages.ts / itermPictures.ts** — caps ảnh: touch 2048² px/16, desktop 4096²/64; OSC handler nhận payload từng khúc (>10 M ký tự bỏ qua handler thường).
**terminalFileLinks.ts** — lọc OSC 8: chỉ http(s)/file mở được, link lạ swallow; `reset` theo `term.reset`. HV: có `WebLinksAddon` (http) ◐, chưa lọc OSC 8 — controller kiểm.
**terminalViewport.ts** — reader cell/rect cho find; `validScroll` kiểm offset/viewport_rows. **terminalScreen.ts** — đọc screen duy nhất: rows/cells/cursor/selection từ xterm buffer hoặc ghostty overlay. HV: đọc `pane.read` ANSI.
**terminalPeek.ts** — peek đè chat khi chạy lệnh; tự đóng khi input row trở lại (Claude: notice `local_command`); composer tránh gõ vào screen cũ. **terminalReplies.ts** — phân biệt input người vs reply DA/cursor/mode: đọc `coreService.onUserInput` (private xterm).
**terminalDispose.ts** — dispose sau 1 frame + task, tránh renderer đang parse. **terminalLabel/Widths/Quote/Draft** — nhãn pane từ title; rộng Unicode theo herdr; quote selection thành draft. HV: nhãn có trong tree.
**paneAfterClose.ts** — chọn pane kế sau đóng bằng so sánh roster trước/sau. HV: auto-select sau close ✅.
**paneFind.ts** — find stale (`stale_content`) → null; tìm là POST find herdr (cap 1024 range).
**paneCommandCache.ts + usePaneCommands.ts** — cache slash command 60 s, share in-flight, vô hiệu theo pane/move; retry 2/5/15/30 s; `read_only` không hỏi lại.
**paneObserving.ts** — pane "watched" khi mọi mount đều watching. HV: có scope read-only ở core, chưa có watching UI.
**herdrKeys.ts** — prefix herdr (Ctrl+B theo config PC) + binding → action app; chữ/digit theo vị trí phím, punctuation theo ký tự.
**shortcutBindings.ts** — 22 action id; chord `ctrl+alt+shift+meta+key`; mặc định Mod+Shift+key; cảnh báo xung đột trình duyệt. **shortcutRecorder.ts** — ghi phím: Mod+Shift+key hoặc exact chord; ignore composing/229; Escape hủy; reserved → invalid.
**usePageFocusGuard/viewportIntent** — chặn `window.focus()` script chiếm phím; gate write viewport. **useWholeOutput.ts** — đọc toàn bộ output. HV: chỉ `pane.read visible`.
**ghostty/* (11 module)** — overlay vẽ libghostty-vt (wasm) đè lên xterm: text/cursor/ảnh Kitty do layer vẽ, xterm giữ input/selection/scroll; layer fail thì xterm vẽ lại. HV: không — hướng renderer P0+.

## 5. DESIGN.md — Terminal host, key bar and drawer (luật thiết kế, ≤25 dòng)

1. Terminal vẽ bằng lớp libghostty-vt đè lên xterm; xterm giữ input/selection/link/search/cuộn; layer không nhận pointer; xterm chỉ tự vẽ khi layer fail hoặc có ảnh iTerm/sixel.
2. Không scrollbar history: grid full rộng mount; wheel/touch/PageUp qua `pane.scroll` (viewport chia sẻ mọi client).
3. Find: Mod+Shift+F, thanh trên grid; Enter ngược trước rồi tiến; Esc đóng trả focus không đổi viewport; highlight ≤1024 range; output/reflow làm stale.
4. Jump to bottom: nút tròn góc phải-dưới khi viewport trên đáy và pane tương tác; gửi `pane.scroll` offset 0.
5. Grid rộng hơn mount → fold pre-wrap theo SGR runs (không resize pty); menu Original width/Wrap; phone mặc định fold; tap folded rows không phải click.
6. Preedit Safari (Hangul/dictation) chờ trong editor, gửi 1 lần khi commit; chord với modifier gửi preedit trước như text.
7. Touch swipe: wheel report từ animation frame, ≤6/frame, ≤64 chờ; fling decay 0.998/ms; pan folded rows riêng, không glide.
8. Key bar: khởi đầu Esc, Tab, ^C, sticky Ctrl/Alt/Shift, Enter, mũi tên; không bao giờ raise keyboard; modifier off→held→locked; More keys mở hàng 2 + pad mũi tên, repeat khi giữ.
9. Show/Hide keyboard là nút có "lời" (tap intent) tách khỏi giá trị đo (settle 700 ms, quiet 120 ms); Hide blur field pane này; `terminalKeyboardOnRequest` raise-only-by-request.
10. Input line: Insert (không Enter, 1 dòng) + Send; draft chỉ xóa khi bridge xác nhận; paste key bar có luật stale (đổi pane/role trước khi clipboard trả lời → bỏ).
11. Banner: ended/reconnecting/view only/held input, phải-trên, wrap trong pane.
12. herdr-core (terminal-history): xterm giữ 2000 dòng cục bộ, attach replay lại; không có Find/scroll chia sẻ.
13. Mod+Shift+PageUp/PageDown page từng pane, chat giữ focus; page đợi native scroll gửi trước khi tiếp.
14. Key bar fold được (thu hồi ~48 px cho input); Send luôn ở mép phải.
15. Attach files (setting, touch only): system picker, path chèn như paste, không Enter.

## 6. Danh sách file đã phủ (đối chiếu máy)

**Components (193):** AccessGate.tsx AccountApprovalPrompt.tsx AccountApprovals.tsx AccountDeviceNotices.tsx AccountHead.tsx AccountJoinRequests.tsx AccountManage.tsx AccountPcs.tsx AccountSection.tsx AddAgentPanel.tsx AddPcByNumber.tsx AddPcSheet.tsx AgentCallsRows.tsx AgentGroupNames.tsx AgentMark.tsx AgentPicker.tsx AgentSetupCard.tsx AgentSidebar.tsx AgentsSettings.tsx agentSvgMarks.ts AgentTile.tsx AlertChips.tsx AlertsChecking.tsx AlertWebhookGroup.tsx AnimatedHeight.tsx AppCrash.tsx approveOnLine.ts Artifacts.tsx BackgroundAgentDetail.tsx BackgroundTasks.tsx BlockOutcomes.tsx BrowserPanel.tsx BrowserSidePanel.tsx BrowserTabsGroup.tsx ChatMarkdownImages.tsx ChatMinimap.tsx chatTimelineLoader.ts ChatTimeline.tsx ChatView.tsx CLIProxyLogin.tsx codeFailureText.ts CommandPalette.tsx CompactPair.tsx ComposerNotices.tsx Composer.tsx ConfirmDialog.tsx ConnectionLine.tsx ConnectionRouteMark.tsx ConnectPhoneDialog.tsx ConnectStart.tsx ConversationSearch.tsx DevicePairedNotice.tsx DevicesPanel.tsx DiffWorkerPool.tsx DirectoryBrowser.tsx Droplet.tsx EnrollmentStatus.tsx FileGlyph.tsx FilePanelResizer.tsx FilePathLink.tsx FileReader.tsx FilesDialog.tsx FilesPanelRow.tsx FileTextSizeRow.tsx FileViewer.tsx FindBar.tsx FirstStartHints.tsx FoldHelpersRow.tsx FoundHerdrChoices.tsx HighlightedCode.tsx ImageLightbox.tsx InboxList.tsx InboxMode.tsx InboxRail.tsx InstallHint.tsx InvitePc.tsx JoinWait.tsx KeyBarSettings.tsx KeyBar.tsx KeyId.tsx LanExposureNotice.tsx LensToggle.tsx LinkBrowserRow.tsx ListAlarmNotice.tsx ListChangeNotice.tsx ListDeviceNotices.tsx ListDevices.tsx ListMoveNotice.tsx ListReason.tsx MachineDialog.tsx MachineHeader.tsx MachineOffLine.tsx MachineSidebar.tsx MachineStats.tsx MarkdownDocuments.tsx MarkdownLinkMenu.tsx MarkdownOutline.tsx Markdown.tsx MemorySettings.tsx MermaidLightbox.tsx NewPcNotices.tsx NewPcRowTag.tsx NewSessionDialog.tsx NoPcOnline.tsx OmpBtw.tsx OvisMark.tsx OwnJoins.tsx PaneCanvas.tsx PaneOpenFile.tsx PaneTerminal.tsx pcAddRefusals.ts PendingKeys.tsx PendingMessages.tsx PhonePanel.tsx PortalAuth.tsx PortalInvite.tsx PortalPanel.tsx PromptCard.tsx PullRequestPanel.tsx PushHealthNotice.tsx PushTestControls.tsx QrCode.tsx RecentFolderChips.tsx RelayAddPc.tsx relayFailureText.ts RelayNotice.tsx RelayOnlyWarning.tsx RelayPairingPrompt.tsx RelayPanel.tsx relayPcState.tsx RelayRenderedPage.tsx RelayShellScreens.tsx RelayShell.tsx RelaySignIn.tsx RelayStepFrame.tsx RenderBoundary.tsx ReplyComments.tsx RepoChanges.tsx RepoDiff.tsx RepoDiffViewer.tsx RestoreNotice.tsx RowMenu.tsx RuntimeMove.tsx RuntimeMoveViews.tsx SecretInput.tsx SentWaiting.tsx SessionHistory.tsx SettingsControls.tsx SettingsDialog.tsx SetupGuide.tsx SetupProgressRow.tsx SheepMascot.tsx ShellPcs.tsx SidebarAccountPcs.tsx SidebarResizer.tsx SidebarSplit.tsx Sidebar.tsx SignInReturn.tsx SignOutRow.tsx Skeleton.tsx SplitDividers.tsx SplitDropPreview.tsx StatusBar.tsx StatusDot.tsx StrictModePanel.tsx TabStrip.tsx TelemetryControls.tsx TerminalCommandRow.tsx TerminalInput.tsx TerminalViewportTools.tsx TextFileEditor.tsx TextFileView.tsx ThemeCard.tsx ThemeFiles.tsx TurnTime.tsx UnconfirmedPcNotices.tsx UnsentText.tsx UpdateControls.tsx UsageAccountDialog.tsx UsageHubConnect.tsx UsageLocalLogin.tsx UsageMeters.tsx UsageRemoveAccount.tsx UsageSignInDialog.tsx usePcRemoval.tsx useRowMenuPosition.ts VirtualSource.tsx Visualization.tsx VoiceInput.tsx VouchedPcApproval.tsx WebPanel.tsx WorkspaceFavicon.tsx WorktreeDialog.tsx

**Lib (487 `.ts`; 5 `.tsx` ở cuối Bảng B):** account/accountDevice.ts account/accountList.test-helpers.ts account/accountList.ts account/addThisPc.ts account/deleteAccount.ts account/desktop.ts account/deviceSignIn.ts account/fleet-block.ts account/hostedSignIn.ts account/join.ts account/knownPcs.ts account/leave.ts account/listAdd.ts account/listAllow.ts account/listAnswers.ts account/listCarriedPc.ts account/listFollow.ts account/listGenesis.ts account/listGossip.ts account/listInvited.ts account/listInvite.ts account/listKeys.ts account/listLeave.ts account/listMigrate.test-helpers.ts account/listMigrate.ts account/listNamed.ts account/listNames.ts account/listNotices.ts account/listPcs.ts account/listRemoveDevice.ts account/listRemove.ts account/listShadow.ts account/listStore.ts account/listWrite.ts account/lock.ts account/myPcs.ts account/native.ts account/newPcNotice.ts account/noticeAnswer.ts account/openPc.ts account/ownWindow.ts account/pageList.ts account/pcProof.ts accountQrWatch.ts account/seenPcs.ts account/service.ts account/signInKey.ts account/signInReturn.ts account/signin.ts account/sshAdd.ts account/store.ts account/unsentBlocks.ts account/useAccountPcs.ts account/useAccountSignedIn.ts account/useLinkPageSignIn.ts account/vouched-pc.ts actions.ts addConnectionRequest.ts adjacentTarget.ts agentCopy.ts agentInbox.ts agentLaunchMode.ts agentList.ts agentMark.ts agentRoster.ts agentRowTokens.ts agentSetup.ts agentsPage.ts agentStateSince.ts agentStateWatch.ts alertFilters.ts alertsBell.ts alertSound.ts alertTurns.ts animatedHeight.ts api-request-id.ts api.ts appCounting.ts appShell.ts authLink.ts bridgeProgress.ts builtins.ts cardText.ts changeTree.ts chatImages.ts chatLane.ts chatMinimap.ts chatQuote.ts chatReadDeadline.ts chatRows.ts chatScrollMemory.ts chatTimestamp.ts checklist.ts clipboard.ts colorMath.ts composerDraft.ts composerImageMime.ts composerLabelFit.ts composerLength.ts composerMenuHighlight.ts composerNotices.ts composerStrip.ts compose.ts connectionRoute.ts connectionTrace.ts conversationRefresh.ts coveredPane.ts crashProbe.ts customThemes.ts dagPane.ts deepLink.ts deleteRepeat.ts demo.ts desktopBrowser.ts desktopLink.ts desktopUpdate.ts deviceNotices.ts deviceNoticeWire.fixture.ts diffLineNotes.ts diff.ts directNotice.ts draft.ts droplet.ts edgeSwipe.ts eventStream.ts externalLink.ts fileFailure.ts fileIcons.ts fileNameLookup.ts filePanelWidth.ts filePaths.ts filePresentation.ts filePreviewText.ts fileReader.ts firstHints.ts focus.ts followFocus.ts followScroll.ts fontFaces.ts fontFamily.ts fork.ts ghostty/capture.ts ghostty/controls.ts ghostty/hyperlinks.ts ghostty/itermKitty.ts ghostty/itermPictureWriter.ts ghostty/overlay.ts ghostty/screenRows.ts ghostty/selection.ts ghostty/sixel.ts ghostty/viewMoved.ts ghostty/vt.ts goals.ts greeting.ts headerConnection.ts headerCrumb.ts headerSessions.ts healthPresentation.ts heldRows.ts herdrKeys.ts herdrMachineCatalog.ts herdrUi.ts herdrUpdate.ts herdrWindow.ts hermesStop.ts hiddenMachines.ts highlightOffThread.ts highlight.ts highlight.worker.ts historyKeys.ts historyNavigation.ts hostKey.ts i18n.ts idleLease.ts imageBox.ts imageViewer.ts inboxMode.ts inboxRow.ts indexedDB.fake.ts inputRow.ts installedFonts.ts installHint.ts install.ts integrations.ts itermPicturePayload.ts itermPictures.ts katex.ts keyBar.ts keyboardControl.ts keyboard.ts keyRepeat.ts keys.ts lastSeen.ts lastViewedPane.ts latestRead.ts layoutActions.ts layoutMap.ts layoutTargets.ts layoutTree.ts lazyChunk.ts legacyStorage.ts localDay.ts machineEventStream.ts machineNotice.ts machinePalette.ts machineSession.ts markdownClipboard.ts markdownCommonmark.ts markdownImages.ts markdownOutline.ts markdownPreview.ts markdownPreview.worker.ts memory.ts mentions.ts mermaid.ts messageQueue.ts modelName.ts moreMenu.ts namedAgentGroups.ts narrowPaneFont.ts nativeApp.ts newSession.ts notifications.ts notificationTarget.ts offThread.ts omoTasks.ts osc52Clipboard.ts osc52.ts outcomeChip.ts pageQuery.ts pageRestore.ts pageScroll.ts pairedNotices.ts pairing.ts paletteFolders.ts paletteSearch.ts paletteSeed.ts paletteSettings.ts paneAfterClose.ts paneBranch.ts paneCanvas.ts paneCommandCache.ts paneDrag.ts paneFind.ts paneLens.ts paneLifetime.ts paneLocks.ts paneMove.ts paneMutes.ts paneName.ts paneObserving.ts panePresentation.ts paneRegion.ts paneSubmitContext.ts paneSubmitRetention.ts paneTabCache.ts paneTerminalShared.ts pasteFolders.ts pendingMessages.ts phone.ts pinchFontSize.ts plan.ts pluginRun.ts portalAuth.ts portal.ts preferencesSync.ts presence.ts pressedButton.ts previewAppUpdate.ts projectFavicon.ts promptAnswer.ts promptText.ts pullRequest.ts pushConfirm.ts pushHealth.ts push.ts reachablePcs.ts receiptResume.ts recent-directories.ts reconnectGrace.ts relay/accountController.ts relay/accountOpenPeer.fixture.ts relay/boot.ts relay/channel.ts relay/device.ts relay/directSocket.ts relay/firstLink.ts relay/joinHold.ts relay/mascotData.ts relay/mascot.ts relay/networkRetry.ts relay/newPcHere.ts relayNotice.ts relay/pairCode.ts relay/pcPick.ts relay/pcStatus.ts relay/pcSweep.ts relay/pcTap.ts relay/resources.ts relay/sheepBadges.ts relay/shellState.ts relay/skew.ts relay/transport.ts relay.ts relay/updateFlow.ts replyComments.ts repoDiffFind.ts repoDiff.ts repositoryWorkspaces.ts runningVersion.ts runtimeMove.ts runtimeSwitch.ts safeArea.ts saveImage.ts secretScreen.ts seenFinishes.ts selectionMark.ts sendInOrder.ts sendUserFile.ts sentWaiting.ts sessionHistoryRetry.ts sessionHistory.ts sessionStats.ts settingsHistory.ts settings.legacy-fixture.ts settings.ts setupGuideFlow.ts setupGuide.ts sheetHistory.ts sheets.ts shellMode.ts shortcutBindings.ts shortcutRecorder.ts shortcuts.ts shownFrame.ts sidebarAgents.ts sidebarFilterContext.ts sidebarFilter.ts sidebarOrder.ts sidebarPeek.ts sidebarPins.ts sidebarSplit.ts sidebarWidth.ts signInOutcome.ts signOut.ts skeleton.ts skillActivity.ts skillMentions.ts snapshotRequests.ts snapshot.ts sourcePreview.ts sourceTheme.ts split.ts sshOutput.ts status.ts svgFigure.ts systemReport.ts system.ts tabLabels.ts tabName.ts tabOrder.ts tabOverflow.ts tabStripScroll.ts teammateMessage.ts telemetrySurface.ts terminalBoxGlyphs.ts terminalDispose.ts terminalDraft.ts terminalFileLinks.ts terminalFold.ts terminalGlyphs.ts terminalImages.ts terminalLabel.ts terminalLineHeight.ts terminalPeek.ts terminalQuote.ts terminalReplies.ts terminalScreen.ts terminalViewport.ts terminalWheel.ts terminalWidths.ts textPreview.ts themeBoot.ts themeContrast.ts themeCss.ts themeDerive.ts themeFor.ts themeRoles.ts themes.ts todos.ts toolVerbs.ts touchFling.ts touchReorder.ts touchWheelPacer.ts transcript.ts transport.ts turnRevision.ts typeAhead.ts typography.ts uncaughtErrors.ts updateNotes.ts updateProgress.ts updates.ts usageCounters.ts usage.ts usageVendors.ts useAccess.ts useAddressBar.ts useAgentSetup.ts useAgentSkills.ts useAgentStateSince.ts useAlertSignals.ts useAlerts.ts useAnnouncedText.ts useChatCallbacks.ts useCommandPalette.ts useComposerSends.ts useConnectionChip.ts useDeviceNotices.ts useEdgeFades.ts useFilePanels.ts useFileViewer.ts useFocusTrap.ts useInboxQuestions.ts useInboxSummaries.ts useInbox.ts useLayoutNotice.ts useListAdd.ts useLocalHealth.ts useMachineDialog.ts useMachineRoster.ts useMediaQuery.ts useNewSessionDialog.ts useNotifications.ts useOffline.ts useOwnWindowPrompts.ts usePageFocusGuard.ts usePairedNotices.ts usePaneAttach.ts usePaneCommands.ts usePaneCoverage.ts usePaneLens.ts usePeekReturn.ts useRecentResumes.ts useRelay.ts useRenameRequest.ts useRepoDiffViewer.ts userError.ts useResourceUrl.ts userFonts.ts userMessageFold.ts useSearchRequest.ts useSelection.ts useSessionHistoryOffered.ts useSettingsDialog.ts useSetupGuide.ts useSidebarLayout.ts useSplitView.ts useTabReorder.ts useTabSheet.ts useTailnetNodes.ts useTellAppWhichPc.ts useTerminalMount.ts useTerminalRefits.ts useTerminalSends.ts useTypedKeys.ts useUnsentRecovery.ts useWebPanel.ts useWholeOutput.ts useWorktreeBranches.ts viewportIntent.ts viewportResume.ts viewport.ts visibility.ts voice.ts wakeLock.ts webPanel.ts wheelSteps.ts workBlocks.ts workFoldHeight.ts workImages.ts workRowLabel.ts workspaceOrder.ts workspacePath.ts worktreeBranches.ts worktreeName.ts ws.ts

**Server (496):** access.ts account/account-catch-up.ts account/account-device-state.ts account/account-devices.test-helpers.ts account/account-devices.ts account/account-merge.ts account/account-order.ts account/account-row-rights.ts account/account-row-source.ts account/account-signin.ts account-add-channel.ts account/admission-order.ts account/catch-up-gate.ts account/device-journal.ts account/dispatch-rights.ts account/handed-lift.ts account/holds.ts account/introductions.ts account/join-hold.ts account/key-proof.test-helpers.ts account/key-proof.ts account/list-add.ts account/listed-pc.test-helpers.ts account/list-follow.ts account/list-keys.ts account/list-notices.ts account/list.test-helpers.ts account/list-vouches.ts account/local-confirm.child.fixture.ts account/local-confirm.ts account/lock-routes.ts account/mailbox.ts account/migrate.test-helpers.ts account/migrate-time.ts account/one-press.ts account/pairing.test-helpers.ts account/pc-binding.ts account/pending-routes.ts account/pending.ts account/promoted-holds.ts account/readmission.ts account/records.ts account/recovery-acts.ts account/recovery-server.ts account/recovery.ts account/removal-evidence.ts account/revoke-all-intent.ts account/routes.ts account/row-drop-evidence.ts account/row-expiry.ts account/safety-log.ts account/snapshot-ports.ts account/snapshot-read.ts account/ssh-add-list.ts account/ssh-add-pc.child.fixture.ts account/step2-upgrade-v057.test-helpers.ts account/witness.ts acp/answers.ts acp/children.ts acp/client.ts acp/history.ts acp/keeper-bin.ts acp/keeper.fake.ts acp/keeper-process.ts acp/messages.ts acp/question-form.ts acp/questions.ts acp/requests.ts acp/updates.ts address-pc-https-client.test-helpers.ts address-pc.ts adopt-legacy-env.ts agent-catalog-detect.ts agent-catalog-install.ts agent-catalog-routes.ts agent-identity.ts agent-launch.ts agent-name.ts agent-process.ts agents-routes.ts agent-tasks.ts agent-tools/connections.ts agent-tools/guards.ts agent-tools/harnesses.ts agent-tools/hub.ts agent-tools/launch.ts agent-tools/ledger.ts agent-tools/mcp.ts agent-tools/pane-proof.ts agent-tools/pane-test-fixture.ts agent-tools/policy-file.ts agent-tools/replay-agent.fake.ts agent-tools/run-state.ts agent-tools/runs.ts agent-tools/turns.ts agent-tools/view.ts agent-version.ts agy-store.ts agy.ts alert-webhook.ts app-revision.ts approvals/acp.ts approvals/claude.ts approvals/codex-status.ts approvals/codex.ts approvals/extension.ts approvals/hub.ts approvals/omo.ts approvals/omp.ts approvals/pi.ts approvals/relay.ts attach-output.ts auth.ts background-agent.ts background-wait.ts bridge.ts browser-mcp.ts card-waits.ts catalog-sources.ts claude-artifacts.ts claude-code-mode.ts claude-command-history.ts claude-input.ts claude-plan.ts claude-settings-file.ts claude-store.ts claude-subagents.ts claude-task-scan.ts claude-transcript.ts client-connection-log.ts cliproxy.fake.ts cliproxy-routes.ts cliproxy.ts cmd.ts codex-daemon.ts codex-images.ts codex-question.ts codex-queue.ts codex-steering.ts codex.ts collector.ts command-data-send.ts commands.ts completion.ts compress.ts connection-diagnostics.ts conversation-diagnostics.ts conversation-metadata.ts conversation-monitor.ts conversation-search.ts conversation-shared.ts conversation.ts copilot-foreground.ts copilot-store.ts copilot.ts core/composer.ts core/connections.ts core/grok-queue.ts core/grok-screen.fake.ts core/index.ts core/input.ts core/pending.ts core/prompt-watch.ts core/server-core.ts core/socket.ts core/status.fake.ts core/status.ts core/terminal-process.ts core/terminals.ts darwin-process.ts desktop-activity.ts desktop-listener.ts devices.ts devin-session.ts devin.ts dialogs/agy-record.ts dialogs/agy.ts dialogs/claude.ts dialogs/cmd.ts dialogs/codex.ts dialogs/copilot-record.ts dialogs/dsh.ts dialogs/fallback.ts dialogs/gjc-record.ts dialogs/grok-record.ts dialogs/hermes-record.ts dialogs/hermes.ts dialogs/index.ts dialogs/interaction-plan.ts dialogs/letta-record.ts dialogs/letta.ts dialogs/live.ts dialogs/muse-record.ts dialogs/omo.ts dialogs/omp.ts dialogs/opencode.ts dialogs/pi-ask-navigate.ts dialogs/pi-ask-tabs.ts dialogs/pi-ask.ts dialogs/pi-ask-user.ts dialogs/pi-questionnaire.ts dialogs/pi.ts dialogs/record.ts dialogs/registry.ts dialogs/shared.ts dialogs/step-navigate.ts directories.ts directory-entries.ts dispatch-routes.ts dispatch.ts dsh.ts entries.ts file-attributes.ts file-edit.ts file-pool.ts file-routes.ts files.ts file-tasks.ts file-view.ts file-worker.fake.ts file-worker.ts finish-epoch-ledger.ts finishes.ts foreground-job.ts fork-alerts.ts fork.ts gjc-ask.ts gjc-native.ts gjc-runtime.ts gjc-status.ts grok-store.ts grok.ts held-open.ts herdr/client.ts herdr-core/adapter.ts herdr-core/attach-session.ts herdr-core/connection.ts herdr-core/core-env.ts herdr-core/core.fake.ts herdr-core/core-model.ts herdr-core/core-socket.ts herdr-core/discovery.ts herdr-core/errors.ts herdr-core/event-stream.ts herdr-core/hc-api.generated.ts herdr-core/hc-connect.ts herdr-core/install.ts herdr-core/layout-doc.ts herdr-core/layout-ops.ts herdr-core/machine-bridge.ts herdr-core/machine-entry.ts herdr-core/machine-scope.ts herdr-core/pin-label.ts herdr-core/pipe.ts herdr-core/runtime-choice.ts herdr-core/runtime-file.ts herdr-core/runtime.ts herdr-core/seen-label.ts herdr-core/snapshot.ts herdr-core/socket-transport.ts herdr-core/terminal-env.ts herdr-core/worktrees.ts herdr-discovery.ts herdr/line-reader.ts herdr-marker.ts herdr/methods.ts herdr-profile-state.ts herdr-profiles.ts herdr-sidebar.ts herdr/test-session.ts herdr-ui.ts herdr-update.ts herdr/worktree-info.ts hermes-home.ts hermes-input.ts hermes.ts http.ts index.ts input-guard.ts installed-lookup.ts integrations-routes.ts join-notices.ts kimi.ts kiro-terminal.ts kiro.ts lan-https.ts launched-agents.ts legacy-env.ts letta-status.ts letta-store.ts letta.ts line-call.ts lock-boundary.ts machine-api.ts machine-events.ts machine-pairing-events.ts machine-profile.test-helpers.ts machine-profile.ts machine-relay.ts machine-security.ts machines.ts machine-tunnel.fixture.ts main.ts managed.ts memory/entry.ts memory/project-key.ts memory/routes.ts memory/secrets.ts memory/store.ts mirror-input.ts mirror.ts muse-store.ts muse.ts native-binary.ts omo-ask.ts omo-control.ts omo-detached.ts omo-jobs.ts omo-questions.ts omo-records.ts omo-state-dir.ts omo-status.ts omo-tasks.ts omo.ts omp-ask.ts omp-btw.ts omp-input.ts omp-process.ts omp-status.ts omp.ts opencode-native.ts opencode-prompt.ts opencode-service.ts opencode-skill-attach.ts opencode-subagents.ts opencode.ts order-sequence.ts outcome.ts output-window.ts owner-guard.ts pane-context.ts pane-routes.ts paste.ts pc-add-policy.test-helpers.ts pc-install.ts pc-update.ts pending-input.ts pending-requests.ts pi-ask-bridge.ts pi-delivery.ts pi-models.ts pi-questionnaire.ts pi-session-label.ts pi-session-metadata.ts pi-tree.ts pi.ts plan-routes.ts plugin-actions.ts plugin-routes.ts portal.ts powershell.ts preferences.ts preview.ts private-state.ts process-owner.ts process-start.ts profile-marker.ts project-favicon.ts prompt-monitor.ts prompt.ts pty/host.ts pty/session.ts pty/sidecar.ts pull-request.ts push.fake.ts push.ts record-cards.ts record-tail.ts relay/admissions.ts relay/auth-proof.ts relay/client-floor.ts relay/direct-gate.ts relay/direct.ts relay/identity.ts relay/link.ts relay/pair-code.ts relay/pairing-approvals.ts relay/pass.ts relay-pc.ts relay/refused-signin.ts relay/routes.ts relay/service.ts relay/session.ts relay/test-helpers.ts relay/virtual-socket.ts release-notes.ts remote-bundle.ts remote-entry.ts remote-host.ts remote-json.ts remote-move.ts remote-websocket.ts repo-diff.ts repo-log.ts request-log.ts retention-budget.ts runtime/capabilities.ts runtime-move-lock.ts runtime-move-run.ts runtime-move-service.ts runtime-move.ts seen-persistence.ts seen.ts session-history-routes.ts session-history.ts session-plan.fixture.ts session-plan-reader.ts session-plan.ts shell-agent.ts skill-activity.ts skill-ignore.ts skill-invocations/agy.ts skill-invocations/claude.ts skill-invocations/devin.ts skill-invocations/grok.ts skill-invocations/opencode.ts skills/agy.ts skills/claude.ts skills/cmd.ts skills/codex.ts skills/copilot.ts skills/devin.ts skills/gjc.ts skills/grok.ts skills/hermes.ts skills/index.ts skills/letta.ts skills/omo.ts skills/omp.ts skills/opencode.ts skills/pi.ts skills/walk.ts sqlite-snapshot.ts ssh-address.ts ssh-askpass.ts ssh-candidates.fixture.ts ssh-candidates.ts ssh-config.ts ssh-glob.ts ssh-include-dir.ts ssh-include-glob.ts ssh-include.ts ssh-lookup.ts ssh.ts start-screen.ts state-document.ts state-merge.ts static.ts statusline-capture.ts statusline-context.ts statusline-install.ts statusline.ts supervisor.ts system-stats.ts tailnet-nodes.ts tailnet-pcs.ts tailscale.ts tasks-routes.ts telemetry.ts tool-output.ts transcript-reader.ts transcript-records.ts transcript-store.ts transcript-turns.ts update-api.ts updater.ts update-state.ts usage-account-list.ts usage-login-account.ts usage-login-prompt.ts usage-login.ts usage-recorded-gjc.ts usage-recorded-omp.ts usage-recorded-pi.ts usage-recorded.ts usage.ts user-fonts.ts user-home.ts voice.ts watch.ts websocket.test-helpers.ts windows-herdr-start.ts windows-launch.ts windows-processes.ts windows-share.ts workspace-routes.ts
