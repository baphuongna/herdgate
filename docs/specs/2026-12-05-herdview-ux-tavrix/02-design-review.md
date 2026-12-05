# Duyệt/gộp — hai quyết định, hai chủ thể

## 1. Mục tiêu và việc của người vận hành

Theo bằng chứng tới **verdict của cha gốc cho đúng request**, rồi, nếu được phép, sang Git của đúng worktree. Trong fixture, nhận delivery, gửi trả lời chữ và đọc verdict `accept` đều sinh **0 lệnh merge**. Merge là ý định riêng, có xác nhận host/repo, nhánh nguồn và đích, hai SHA, quyền act. Một trong các giá trị đổi → chặn và quay về đối chiếu.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/agents/SubagentDetail.tsx:93–99` vẽ delivery và verdict, có fallback từ report sang request hiện tại của worker; không dùng fallback đó cho request lịch sử. `herdview/src/components/git/BranchesTab.tsx:65–76` có merge theo tên nhánh. `herdview/src/lib/protocol/git.ts:148–157` nhận nhánh/ffOnly, không nhận expected source/target SHA; adapter truyền `call.branch` khi merge (`herdview/adapter/git.ts:135–136`). Chỉ đọc lại từ UI trước click **không** chống được race ở host.

## 3. Màn và bề mặt đích

### 3.1 Phán quyết theo request
- Tavrix: `components/badge`
- Kit: `StatusPill`, `Row`, `SectionHeader`, `Sheet`
- Mới: —

```
1440×900                                  390×844
[H / workflow / worker / R] [bằng chứng]  [ID request][Bằng chứng]
[delivery] [verify] [verdict + ghi chú]   [Đã giao tin ≠ đã duyệt]
[Xem worktree đã kiểm]                    [Phán quyết của cha][Xem Git]
```
Ba hàng độc lập: delivery của plugin, verify của runner, verdict của cha. Chỉ đọc verdict ràng buộc được với R; giữ ID và ghi chú, không tính delivery.accepted là accept (`plugin/agents/README.md:156–171`, `plugin/agents/README.md:286–288`). Accept cho xem bước Git nếu có worktree; reject/need evidence trở lại hồ sơ; defer giữ chờ. Chép ref cho cha nếu thiếu, không render nút ra phán quyết kể cả act. `herdview/vendor/tavrix/code/components/badge/index.tsx:36–44` tách kiểu trình bày khỏi dữ liệu; qua StatusPill chỉ truyền nhãn từ bản ghi thật, không lấy tone để suy ra quyết định.

### 3.2 Kiểm tra gộp trong Git
- Tavrix: `components/dialog`
- Kit: `ConfirmDialog`, `Row`, `ErrorState`, `Sheet`
- Mới: —

```
1440×900                                  390×844
[Git · repo/worktree · Đích]              [Repo/worktree · host]
[nguồn S @sha] → [đích T @sha]            [S @sha] ↓ [T @sha]
[diff / dirty / conflict][Hủy][Gộp]       [điều kiện][Hủy] [Gộp nếu đủ]
```
Đường duyệt ghim worktree từ bằng chứng, không fallback repo đầu khi worktree mất. So full SHA candidate với nguồn, đích với HEAD, kiểm repo nằm trong inventory, không xung đột/dirty/detached, đã verify và verdict đúng R. Mặc định đề xuất fast-forward only. Không có contract host kiểm nguyên tử `{repo, targetRef, expectedTargetSha, sourceRef, expectedSourceSha}` cùng act và thực hiện trên đúng commit → **chỉ hiển thị đối chiếu, chuyển cho người có quyền ở CLI**; không dùng RPC theo tên nhánh thay thế. Nếu sau này được duyệt, confirm có nút Hủy nhận focus, giữ mở khi lỗi (`herdview/vendor/tavrix/code/components/dialog/index.tsx:158–170`, `herdview/vendor/tavrix/code/components/dialog/index.tsx:185–192`). Refresh Git sau kết quả; không tự push/publish. Xung đột → xem Changes; hủy merge là ý định khác có xác nhận, không tự rollback.

## 4. Bảng trạng thái

| Trạng thái | Phán quyết theo request | Kiểm tra gộp trong Git |
|---|---|---|
| loading | Giữ ref đang xem, chưa gắn verdict của R trước; mở lại chứng cứ khi sẵn sàng. | Giữ chỗ cho hai SHA và diff; chưa có HEAD không có CTA gộp. |
| empty | Chưa có phán quyết: trở lại bằng chứng/chuyển ref cho cha; không mặc định defer hay accept. | Worktree/nhánh mất hoặc không có candidate: giải thích; chọn lại từ request, không đoán repo. |
| error | Không đối chiếu được request của verdict: ghi rõ, đọc lại nguồn cha; không mở đường gộp. | Mismatch/dirty/conflict: hiển thị giá trị mong đợi và giá trị thật; đọc lại diff. Timeout sau submit: xem status/log, không retry write. |
| offline | Bản verdict có mốc cuối; xem bản cũ, không coi HEAD còn đúng. | Giữ preview đánh dấu cũ; tháo confirm và khóa mutation, không queue khi reconnect. |
| readAct | Hai scope được xem verdict đã lọc; không scope nào đại diện cha gốc. | read chỉ xem Git. act chỉ có Gộp khi đủ bằng chứng **và** host hỗ trợ guard; thiếu thì chuyển giao thủ công. |
| expiry | Che nội dung và chuyển banner của cửa sổ; trạng thái cha không đổi. | Hủy confirm chưa gửi, không phát lại nếu đã bấm; không gắn “merge failed” cho lỗi cửa sổ. |

## 5. Component viết mới

Không. Dùng lại EvidencePanel của [Lấy bằng chứng](02-design-evidence.md), StatusPill và ConfirmDialog. Controller giữ tuple của request + hai ref đầy đủ, không gọi handler ghi từ render/effect hoặc khi thay đổi verdict. Test click đôi trong cùng tick; nhánh nguồn dịch trong khoảng giữa confirm và thao tác host; nếu host không có guard thì spy phải thấy 0 RPC ghi.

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

Dùng mã verdict chuẩn của cha cùng bản dịch mô tả (`accept`: chấp nhận, `reject`: từ chối, `need evidence`: cần bằng chứng, `defer`: hoãn); không dịch thành hành động web. Dùng nhãn Hủy/Gộp của kit/Git cho dialog.

## 7. Phone 390 px

Chi tiết một cột, không truncate hai SHA trong xác nhận; cuộn phần thân chứ không che nút Hủy. Tác vụ mặc định xem/hoãn, không gộp bằng gesture. Mỗi control 44×44; Enter trên focus mặc định chỉ Hủy, Esc/Back trả nguồn. Read không có nút ghi, kể cả ngoài màn hình đọc qua SR.

## 8. Hiệu năng

Lazy Git và diff khi mở; tra status hai nhánh một lần trên intent, không socket/poll mới. `prefers-reduced-motion` không spin/flash cho phán quyết. §4 mở sheet INP p75 ≤200 ms; không format diff lớn ở shell, cap theo protocol và báo bị cắt.

## 9. Quyết định cần chủ repo chốt

- D09: Chỉ cha gốc ra verdict; accept mở bước đối chiếu, không kích hoạt thao tác Git.
- D11: Chốt fail-closed/CLI cho đường gộp theo evidence tới khi có guard SHA nguyên tử ở host; chốt fast-forward, dirty và cách làm với Merge hiện có ở Branches để không có đường vòng từ màn này. Không tự đổi Git protocol.
- D07: Căn cứ trực tiếp free, không dependency mới; không thay frame terminal.

## 10. Cổng nghiệm thu UI

Firefox `decision-card`, `fleet`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json`; thêm backend Git/Agents **giả** đếm mutation qua delivery, accept, stale SHA, hủy, timeout. Kiểm cây accessibility read/act, focus Hủy, đọc đủ repo/nhánh/SHA bằng bàn phím. Ảnh fixture 1440×900, 390×844, landscape, 200%, hai theme; chữ ≥4,5:1/focus ≥3:1, frame-diff khi về pane. Không dùng repo sản phẩm để thử merge.
