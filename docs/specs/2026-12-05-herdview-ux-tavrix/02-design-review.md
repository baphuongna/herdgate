# Duyệt/gộp — hai quyết định, hai chủ thể

## 1. Mục tiêu và việc của người vận hành

Theo bằng chứng tới **verdict của cha gốc cho đúng request**, rồi, nếu được phép, sang Git của đúng worktree. Trong fixture, nhận delivery, gửi trả lời chữ và đọc verdict `accept` đều sinh **0 lệnh merge**. Merge là ý định riêng, có xác nhận host/repo, nhánh nguồn và đích, hai SHA, quyền act. Một trong các giá trị đổi → chặn và quay về đối chiếu.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/agents/SubagentDetail.tsx:93–99` vẽ delivery và verdict, có fallback từ report sang request hiện tại của worker; không dùng fallback đó cho request lịch sử. `herdview/src/components/git/BranchesTab.tsx:65–76` có merge theo tên nhánh. `herdview/src/lib/protocol/git.ts:148–157` nhận nhánh/ffOnly, không nhận expected source/target SHA; adapter truyền `call.branch` khi merge (`herdview/adapter/git.ts:135–136`). Chỉ đọc lại từ UI trước click **không** chống được race ở host.

## 3. Màn và bề mặt đích

### 3.1 Trung tâm duyệt và phán quyết theo request
- Tavrix: `components/badge`, `components/review-center`, `components/decision-table`, `components/agent-ledger`, `components/filter-menu`, `components/skeleton`, `components/empty-state`
- Kit: `StatusPill`, `Row`, `SectionHeader`, `Sheet`, `FilterMenu`, `Loading`, `Empty`, `ErrorState`
- Mới: `ReviewQueue`
- Nguồn: `herdview/src/lib/protocol/subagents.ts:68–76,249–282`, `herdview/src/components/agents/SubagentDetail.tsx:93–99`, `plugin/agents/README.md:156–171`.
- Bố cục: `SectionHeader`, `Sheet`
- Điều hướng: `Row`
- Hiển thị: `ReviewQueue`, `StatusPill`, `components/badge`, `components/review-center`, `components/decision-table`, `components/agent-ledger`
- Nhập liệu: `FilterMenu`, `components/filter-menu`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `components/empty-state`, `ErrorState`
- Xác nhận: không cần: đóng hay xem mục tiếp theo không thay phán quyết đã lưu.

```
1440×900                                  390×844
[Queue theo host/R/đã đủ chứng cứ][R]     [Lọc ▾][ID request][Bằng chứng]
[delivery] [verify] [verdict + ghi chú]   [Đã giao tin ≠ đã duyệt]
[Xem worktree đã kiểm]                    [Phán quyết của cha][Xem Git]
```
Ba hàng độc lập: delivery của plugin, verify của runner, verdict của cha. Chỉ đọc verdict ràng buộc được với R; giữ ID và ghi chú, không tính delivery.accepted là accept (`plugin/agents/README.md:156–171`, `plugin/agents/README.md:286–288`). Accept cho xem bước Git nếu có worktree; reject/need evidence trở lại hồ sơ; defer giữ chờ. Chép ref cho cha nếu thiếu, không render nút ra phán quyết kể cả act. `herdview/vendor/tavrix/code/components/badge/index.tsx:36–44` tách kiểu trình bày khỏi dữ liệu; qua StatusPill chỉ truyền nhãn từ bản ghi thật, không lấy tone để suy ra quyết định.

Lát đầu: mở đúng `agents.report{id,requestId}` từ cây, chỉ hiện kết quả của từng record. Không gọi đây là toàn bộ hàng chờ: `agents.list` chỉ có request hiện tại của worker. D11 cần chỉ mục `ReviewSummary{requestRef,asOf,delivery,verdict?,proofRef?,candidateSha?,worktreeRef?,sourceState}` có cursor theo host và nguồn cha; sắp chưa đủ/chờ/đã có verdict, không suy risk hay confidence. Lọc xem là cục bộ; Skip chỉ chuyển focus, không gỡ khỏi queue, không tăng số đã duyệt. D10 cung cấp hàng verify; thiếu manifest/SHA phải hiện lý do trước khi sang xác nhận.

### 3.2 Xác nhận gộp trong Git
- Tavrix: `components/dialog`, `components/approval-gates`, `components/button`, `components/card`
- Kit: `ConfirmDialog`, `Row`, `ErrorState`, `Loading`, `Empty`, `Sheet`, `RowAction`, `StatusPill`
- Mới: —
- Nguồn: `herdview/src/lib/protocol/git.ts:148–157,254–265`, `herdview/adapter/git.ts:135–136`, `herdview/src/components/kit/ConfirmDialog.tsx:26–42`.
- Bố cục: `Sheet`, `components/card`
- Điều hướng: `Row`
- Hiển thị: `components/approval-gates`, `StatusPill`
- Nhập liệu: không cần: repo và hai SHA ghim từ cặp nguồn/đích; đổi thì quay lại chọn, không nhập tự do.
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: `ConfirmDialog`, `components/dialog`, `RowAction`, `components/button`

```
1440×900                                  390×844
[Git · repo/worktree · Đích]              [Repo/worktree · host]
[nguồn S @sha] → [đích T @sha]            [S @sha] ↓ [T @sha]
[diff / dirty / conflict][Hủy][Gộp]       [điều kiện][Hủy] [Gộp nếu đủ]
```
Đường duyệt ghim worktree từ bằng chứng, không fallback repo đầu khi worktree mất. So full SHA candidate với nguồn, đích với HEAD, kiểm repo nằm trong inventory, không xung đột/dirty/detached, đã verify và verdict đúng R. Mặc định đề xuất fast-forward only. Không có contract host kiểm nguyên tử `{repo, targetRef, expectedTargetSha, sourceRef, expectedSourceSha}` cùng act và thực hiện trên đúng commit → **chỉ hiển thị đối chiếu, chuyển cho người có quyền ở CLI**; không dùng RPC theo tên nhánh thay thế. Nếu sau này được duyệt, confirm có nút Hủy nhận focus, giữ mở khi lỗi (`herdview/vendor/tavrix/code/components/dialog/index.tsx:158–170`, `herdview/vendor/tavrix/code/components/dialog/index.tsx:185–192`). Refresh Git sau kết quả; không tự push/publish. Xung đột → xem Changes; hủy merge là ý định khác có xác nhận, không tự rollback.

### 3.3 Diff và xung đột
- Tavrix: `components/inline-diff`, `components/conflict-radar`, `components/commit-trail`, `components/code-block`, `components/tree-view`, `components/separator`
- Kit: `SectionHeader`, `Segmented`, `Sheet`, `Row`, `StatusPill`, `Loading`, `Empty`, `ErrorState`
- Mới: —
- Nguồn: `herdview/src/lib/protocol/git.ts:241–277`, `herdview/src/lib/client/git.ts:66–85`, `herdview/adapter/git.ts:69–102`.
- Bố cục: `Sheet`, `SectionHeader`, `components/separator`
- Điều hướng: `Segmented`, `Row`, `components/tree-view`, `components/commit-trail`
- Hiển thị: `components/inline-diff`, `components/conflict-radar`, `components/code-block`, `StatusPill`
- Nhập liệu: `Segmented`
- Phản hồi: `Loading`, `Empty`, `ErrorState`
- Xác nhận: không cần: Diff chỉ đọc; sửa hoặc hủy merge thuộc Git và guard riêng.

```
1440×900                                     390×844
[repo / SHA / loại diff][file lỗi][patch]   [đích][Xung đột | Patch]
[conflicted từ status][truncated]           [file → patch wrap / xem nguyên]
```
Đổi loại nguồn bằng tab: **Working tree / staged** từ `git.diff` vs **Commit** từ `git.show`. Giữ label nguồn, selected SHA, HEAD quan sát và cap, không mô tả patch một commit là toàn bộ so sánh candidate. Đối chiếu full diff base→candidate chỉ khi nguồn D11 cung cấp `DiffProof{repo,baseSha,candidateSha,kind,patchRef,truncated}`; không có thì CTA gộp vẫn khóa. Mượn InlineDiff khi có cặp old/new xác định ở một hunk nhỏ; hơn 2 000 ký tự mỗi phía hiển thị plain patch đã cap, không chạy diff token quy mô repo (`herdview/vendor/tavrix/code/components/inline-diff/index.tsx:15–23,72–84`). `conflicted/merging` là nguồn thật cho nhóm xung đột; từ `herdview/vendor/tavrix/code/components/conflict-radar/index.tsx:780–797` chỉ lấy bố cục file/lý do, không “Resolve” từ object local. Khi chưa merge, cùng sửa file không chứng minh conflict; khi `truncated` không khẳng định sạch. Không dùng iframe HTML của diff.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Xem preflight và xác nhận gộp cần nhãn tách biệt. | Chỉ lộ CTA ghi khi adapter có guard D11. |
| icon-button | không | 2 | Merge không được rút thành nút hình khó đọc tác động. | CTA có chữ và tiêu điểm Hủy. |
| tooltip | không | 2 | Hai SHA và nhánh cần xem trước, không giấu trong hover. | Văn bản đầy đủ trong confirm. |
| kbd | không | 2 | Không dùng phím tắt Approve trong cửa web. | Enter chỉ tác động control focus; mặc định Hủy. |
| separator | dùng | 3 | Status và patch từ hai nguồn đọc khác nhau. | Chia nhóm trực quan, heading nêu loại nguồn. |
| skeleton | dùng | 1 | Đổi request phải bỏ verdict cũ mà không làm nhảy danh sách. | Loading theo request/ref. |
| spinner | không | 2 | Timeout sau gửi không nên spinner vô hạn hoặc retry. | Nêu chưa rõ và hướng đọc status. |
| empty-state | dùng | 1 | Không có verdict đúng R khác với reject/defer. | Một đường mở bằng chứng/cha gốc. |
| card | dùng | 2 | Hiển thị preflight cho hai SHA rõ, không click cả thẻ. | Vỏ tĩnh, confirm chỉ qua CTA. |
| badge | dùng | 1 | Delivery/verify/verdict có nguồn và nghĩa khác nhau. | Ba label, không màu đơn độc. |
| dialog | dùng | 2 | Gộp có tác động khó đảo, cần focus an toàn. | Guard host kiểm lại; reject giữ dialog nếu còn hợp lệ. |
| popover | không | 2 | SHA phải thấy đủ trước thao tác, không thao tác từ popover che diff. | ConfirmDialog có ảnh hưởng bằng chữ. |
| dropdown-menu | không | 1 | Giấu verdict thật trong menu tạo cảm giác có quyền ra verdict. | Hàng trạng thái đọc được. |
| context-menu | không | 3 | Mở patch không để lộ Resolve/Merge ở click phải. | Action đọc riêng, luôn thấy đích. |
| switch | không | 2 | Không toggle bỏ guard hay đổi fast-forward ngay trước confirm. | Policy cố định do owner chọn. |
| checkbox | không | 1 | Không multi-select duyệt hộ cha. | Mỗi hàng chính xác một request. |
| avatar | không | 1 | Người ra verdict phải đúng nguồn, ảnh không chứng minh actor. | ID/role và nguồn trên hàng. |
| stepper-form | không | 2 | Chạy hết bước form không chứng minh chạy preflight/merge. | Checklist chỉ đọc, confirm riêng. |
| agent-cursors | không | 3 | Accept suggestion local không làm sạch conflict thật. | Patch read-only và conflict từ status. |
| agent-ledger | dùng | 1 | Có verdict đọc đúng R và mốc worker/nguồn. | Chỉ mượn hàng evidence/source; bỏ Undo và không gán event rời cho R. |
| agent-overlap-map | không | 3 | Không có phạm vi file được cấp cho nhiều worker từ Git hiện tại. | Chỉ liệt kê file Git báo conflicted. |
| approval-gates | điều chỉnh | 2 | Verify/cha/SHA có ba điều kiện, demo không kiểm nguyên tử. | D11: MergePreflight{requestRef,proofHash,sourceSha,targetSha,canMerge,reason}; không gắn onDecide. |
| conflict-radar | dùng | 3 | Git có `conflicted`/`merging` và path thật. | Nhóm path có xung đột, không tự suy user hoặc gọi Resolve. |
| decision-card | không | 2 | Câu hỏi reply không có đủ repo/ref/SHA để xác nhận. | ConfirmDialog với preflight, không chip nhanh. |
| decision-table | điều chỉnh | 1 | Runner có suite nhưng cần ràng buộc rule/summary đúng R. | D10: VerifyProof hàng tiêu chí {id,sourceRef,outcome,reason}; không tuần hoàn tình huống mẫu. |
| parallel-attempts | không | 1 | Không có dòng so sánh đầy đủ SHA/hash cho nhiều lần. | Chọn riêng từng ref; picked không approve. |
| repo-map | không | 3 | Không cần bản đồ file ngoài danh sách conflict/scope của repo. | Tree chỉ path Git báo. |
| review-center | điều chỉnh | 1 | Hiện chỉ ra từng report, chưa có queue đầy đủ theo ref. | D11: ReviewSummary cursor theo host, source read-only; skip không ghi và không onDecide/Undo. |
| approval-card | không | 2 | Promise demo duyệt không mô hình race giữa hai nhánh. | Guard D11 và AlertDialog kit. |
| run-controls | không | 2 | Retry/kích chạy không có giữa stale SHA và merge. | Đọc lại SHA, không replay. |
| comments-panel | không | 1 | Chưa có thread review bền và định danh quyền. | Hiện note từ verdict, ghi chú thiết bị ở Học. |
| commit-trail | dùng | 3 | `git.log` có refs/full hash để mở commit cụ thể. | Mượn trail theo SHA, bỏ timeline tự chạy. |
| inline-diff | dùng | 3 | Git có patch thật để tô từ trong hunk nhỏ. | Read-only, cặp old/new xác nhận, cap và fallback plain text. |
| diff-timeline | không | 3 | Đã có luồng evidence theo request, không cần timeline demo thứ hai ở merge. | Giữ hai loại nguồn Diff rõ nhãn. |
| decision-inbox | không | 1 | Gỡ thẻ sau timer dễ làm mất request chưa có verdict. | Skip chỉ chuyển mục, không biến đổi queue. |
| filter-menu | dùng | 1 | Trạng thái đúng bản ghi và bộ lọc host có dữ liệu thật. | Chỉ filter các record đã đọc, không tính tổng giả. |
| tree-view | dùng | 3 | Nhóm staged/working/conflict từ Git thật. | Mở file đúng nguồn, không multi-edit. |
| code-block | dùng | 3 | Hunk lớn/truncated cần text để đọc và copy. | Không lấy nội dung bị cắt làm bằng chứng sạch. |

## 4. Bảng trạng thái

| Trạng thái | Trung tâm duyệt và phán quyết theo request | Xác nhận gộp trong Git | Diff và xung đột |
|---|---|---|---|
| loading | Giữ ref đang xem, không gắn verdict của R trước. | Giữ chỗ cho hai SHA; thiếu HEAD không có CTA gộp. | Giữ path/loại nguồn, không giữ patch repo cũ. |
| empty | Chưa có verdict: mở bằng chứng/chuyển ref cho cha, không mặc định defer. | Worktree/nhánh mất: chọn lại từ request, không đoán repo. | Không có xung đột sau kiểm khác chưa kiểm; worktree sạch không suy content review đạt. |
| error | Verdict không khớp request: đọc lại nguồn cha; không gộp. | Mismatch/dirty/conflict: expected/actual; timeout xem status, không retry. | Nêu loại diff lỗi, cap và lý do; có thể đọc lại đúng file, không Resolve. |
| offline | Bản verdict có mốc cuối; không coi SHA còn đúng. | Tháo confirm, không queue khi reconnect. | Cho xem patch cache với giờ, không tô trạng thái hiện tại. |
| readAct | Hai scope chỉ xem verdict đúng ref; act không thành cha. | read chỉ xem; act có Gộp khi đủ bằng chứng và guard; thiếu thì CLI. | Cả hai xem patch; sửa file/abort là luồng Git khác và guard riêng. |
| expiry | Che nội dung, không đổi verdict. | Hủy confirm chưa gửi; không phát lại sau mở cửa sổ. | Xoá patch riêng ngoài quyền và đóng sheet. |

## 5. Component viết mới

Dùng lại EvidencePanel của [Lấy bằng chứng](02-design-evidence.md), StatusPill và ConfirmDialog. Controller giữ tuple của request + hai ref đầy đủ, không gọi handler ghi từ render/effect hoặc khi thay đổi verdict. Test click đôi trong cùng tick; nhánh nguồn dịch trong khoảng giữa confirm và thao tác host; nếu host không có guard thì spy phải thấy 0 RPC ghi.

### ReviewQueue
- Gốc: `components/review-center` — `herdview/vendor/tavrix/code/components/review-center/index.tsx:430–455,508–529` tách lọc/chọn/skip nhưng decide cập nhật local trước callback. Không nhập bộ đếm, risk mẫu, undo, edit hoặc approve local.
- Gốc: `components/decision-table` — `herdview/vendor/tavrix/code/components/decision-table/index.tsx:1110–1140` bố trí tiêu chí, request và kết quả; chỉ mượn bố cục, không import vòng tự chuyển tình huống.
- Props: `host: HostId`, `rows: readonly ReviewSummary[]`, `sourceState: SourceState`, `selection: RequestRef | null`, `onOpen: (ref: RequestRef) => void`, `onNext?: () => void`. Required nếu không `?`; selection không tự đổi khi nguồn refresh.
- Trạng thái: thiếu nguồn index; đang đọc; cần chứng cứ; có verdict; stale; ref biến mất
- A11y: heading nhóm, nút hàng có request ID và trạng thái chữ; chuyển mục không lấy focus trong IME, Esc trả hàng, không nút Approve; announce kết quả lọc không liên tục
- i18n: `ux.review.queue`, `ux.review.queuePartial`, `ux.review.diffSource`, `ux.review.conflict`, `ux.review.pending`
- Cỡ và test: 100–160 dòng UI; filter view không thay verdict, phán quyết trùng tên khác R, skip không gỡ khỏi queue, stale full SHA không cho gộp.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.review.delivered | Cha đã nhận tin; đây không phải phán quyết. | Parent received the message; this is not a verdict. |
| ux.review.pending | Chưa có phán quyết cho request {id} | No verdict for request {id} yet |
| ux.review.parent | Phán quyết của cha: {decision} | Parent verdict: {decision} |
| ux.review.accept | Chấp nhận | Accept |
| ux.review.reject | Từ chối | Reject |
| ux.review.need | Cần bằng chứng | Need evidence |
| ux.review.defer | Hoãn | Defer |
| ux.review.inspect | Xem worktree đã kiểm | Inspect verified worktree |
| ux.review.fromTo | Gộp {source} vào {target} | Merge {source} into {target} |
| ux.review.changed | SHA đã đổi: cần kiểm lại bằng chứng. | SHA changed: verify the evidence again. |
| ux.review.manual | Host chưa hỗ trợ gộp khóa theo SHA. Chuyển cho người duyệt Git. | This host cannot guard a merge by SHA. Hand off to the Git reviewer. |
| ux.review.noPush | Thao tác này không push hoặc phát hành. | This does not push or publish. |
| ux.review.queue | Yêu cầu cần đối chiếu | Requests to review |
| ux.review.queuePartial | Chỉ hiện những request đã đọc. | Showing loaded requests only. |
| ux.review.diffSource | Loại bản khác biệt: {source} | Diff source: {source} |
| ux.review.conflict | Git báo xung đột tại {path} | Git reports a conflict at {path} |

Dùng mã verdict chuẩn của cha cùng bản dịch mô tả (`accept`: chấp nhận, `reject`: từ chối, `need evidence`: cần bằng chứng, `defer`: hoãn); không dịch thành hành động web. Dùng nhãn Hủy/Gộp của kit/Git cho dialog.

## 7. Phone 390 px

Chi tiết một cột, không truncate hai SHA trong xác nhận; cuộn phần thân chứ không che nút Hủy. Tác vụ mặc định xem/hoãn, không gộp bằng gesture. Mỗi control 44×44; Enter trên focus mặc định chỉ Hủy, Esc/Back trả nguồn. Read không có nút ghi, kể cả ngoài màn hình đọc qua SR.

## 8. Hiệu năng

Lazy Git và diff khi mở; tra status hai nhánh một lần trên intent, không socket/poll mới. `prefers-reduced-motion` không spin/flash cho phán quyết. §4 mở sheet INP p75 ≤200 ms; không format diff lớn ở shell, cap theo protocol và báo bị cắt.

## 9. Quyết định cần chủ repo chốt

- D09: Chỉ cha gốc ra verdict; accept mở bước đối chiếu, không kích hoạt thao tác Git.
- D11: Cần core cho danh sách ReviewSummary từ plugin, DiffProof và guard SHA nguyên tử khi gộp; trước đó xem từng R và CLI. Chốt fast-forward, dirty và cách làm với Merge hiện có ở Branches để không có đường vòng từ màn này. Không tự đổi Git protocol.
- D10: Cần core trả VerifyProof từng tiêu chí đủ provenance để bảng review không tự chấm theo input tự do.
- D07: `components/review-center`, `components/decision-table`, `components/agent-ledger`, `components/approval-gates`, `components/inline-diff`, `components/conflict-radar`, `components/commit-trail` là căn cứ pro; cần quyền hoặc bản thay đọc độc lập. Không dependency mới; không thay frame terminal.

## 10. Cổng nghiệm thu UI

Firefox `decision-card`, `fleet`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json`; thêm backend Git/Agents **giả** đếm mutation qua delivery, accept, stale SHA, hủy, timeout. Kiểm cây accessibility read/act, focus Hủy, đọc đủ repo/nhánh/SHA bằng bàn phím. Ảnh fixture 1440×900, 390×844, landscape, 200%, hai theme; chữ ≥4,5:1/focus ≥3:1, frame-diff khi về pane. Không dùng repo sản phẩm để thử merge.
