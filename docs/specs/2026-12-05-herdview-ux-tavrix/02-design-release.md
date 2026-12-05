# Phát hành — kiểm tra thứ đang phục vụ, không chỉ tag đã tạo

## 1. Mục tiêu và việc của người vận hành

Từ candidate đã gộp theo dõi một release đến **đúng tarball cài sạch và đúng bytes đang phục vụ**. Chọn release khác không kế thừa dấu kiểm. Registry chưa thấy phiên bản → đang chờ, không tự publish lần hai. Owner phát hành quyết định riêng; verdict accept hoặc push thành công đều không chứng minh đã deploy.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/git/GitView.tsx:27–33` có Changes/History/Branches/Sync/Worktrees; `herdview/src/components/git/SyncTab.tsx:85–92` xác nhận push có lease. Danh mục giao thức `herdview/src/lib/protocol/git.ts:18–34` không có bump/tag/package/registry/deploy/probe. Thiết kế checklist đọc bằng chứng **cạnh** Git, không biến Sync thành công cụ xuất bản.

## 3. Màn và bề mặt đích

### 3.1 Checklist và chứng từ phát hành
- Tavrix: `components/progress-tracker`, `components/critical-path`, `components/card`, `components/spinner`, `components/badge`, `components/empty-state`
- Kit: `Stepper`, `Row`, `SectionHeader`, `StatusPill`, `Sheet`, `Spinner`, `Loading`, `Empty`, `ErrorState`
- Mới: `ReleaseChecklist`
- Nguồn: `herdview/src/lib/protocol/git.ts:18–34`, `herdview/scripts/verify.mjs:402–417`, `herdview/src/components/git/GitView.tsx:27–33`.
- Bố cục: `SectionHeader`, `Sheet`, `components/card`
- Điều hướng: `Stepper`, `Row`
- Hiển thị: `ReleaseChecklist`, `components/progress-tracker`, `components/critical-path`
- Nhập liệu: không cần: checklist được chiếu từ bằng chứng nguồn, không tick tay để thay kết quả.
- Phản hồi: `Loading`, `Spinner`, `components/spinner`, `Empty`, `components/empty-state`, `ErrorState`, `StatusPill`, `components/badge`
- Xác nhận: không cần: owner duyệt phát hành ngoài màn chỉ đọc này; không publish/deploy.

```
1440×900                                     390×844
[Git · H/repo][releaseId · version · SHA]    [Release ID ▾][SHA + trạng thái]
[1 Bump  2 Tag  3 Package][chứng từ bước]    [bước chưa đủ chứng từ đầu tiên]
[4 Registry  5 Deploy  6 Probe][mốc/nguồn]   [6 hàng] → [sheet chứng từ / quay về]
```
Một hồ sơ `{hostId,repoId,releaseId,version,commit}`; chỉ hiển thị trạng thái lấy từ người phát hành/runner/registry/probe đã định danh. Nút trên hàng **xem chứng từ**, không phải checkbox. Mỗi bước giữ nguồn, thời điểm và giá trị mong đợi/quan sát:

1. **Bump:** version trong manifest/lock tại commit đã chốt; không lấy working copy hiện tại.
2. **Tag:** tag giải về đúng commit release, sai SHA chặn bước sau.
3. **Package:** digest/integrity của tarball và kết quả **cài chính tarball đó trong môi trường sạch**, kèm suite bắt buộc và lý do skip. Build pass không đủ.
4. **Registry:** đọc đúng tên gói + version + integrity, phân biệt chưa lan truyền, lỗi quyền và digest sai; “kiểm lại” chỉ đọc, không republish.
5. **Deploy:** đối chiếu artifact, môi trường, nhận dạng tiến trình/nhóm sẽ restart và phê duyệt của owner. Nếu không chứng minh đúng nhóm, dừng bên ngoài web. Ghi release tốt trước đó làm mốc rollback.
6. **Probe:** so hash bytes thực phục vụ với manifest của artifact, kiểm đích/origin, phiên bản và deadline cửa sổ nếu là bản share. HTTP 200 không phải bằng chứng khớp. Nếu lệch, hiện release tốt cuối + chỉ dẫn chuyển owner; không tự restart/rollback. Một rollback phải có record và probe mới.

Chưa có nguồn đã lọc: hiển thị các **yêu cầu** chứng từ ở trạng thái thiếu nguồn; không bộ đếm giả, check tay hay data từ Lab. Registry/host riêng chỉ được đọc qua hợp đồng đã duyệt, không cho người dùng nhập URL tùy ý để server probe.

### 3.2 Lịch sử phát hành
- Tavrix: `components/commit-trail`, `components/plan-vs-actual`, `components/pagination`, `components/date-picker`, `components/skeleton`, `components/button`
- Kit: `SectionHeader`, `Row`, `RowAction`, `DayField`, `Sheet`, `Loading`, `Empty`, `ErrorState`, `StatusPill`
- Mới: `ReleaseHistory`
- Nguồn: `herdview/src/lib/protocol/git.ts:267–277`, `herdview/adapter/git.ts:87–96`, `herdview/src/components/git/HistoryTab.tsx:53–69`.
- Bố cục: `SectionHeader`, `Sheet`
- Điều hướng: `RowAction`, `components/button`, `components/pagination`
- Hiển thị: `ReleaseHistory`, `components/commit-trail`, `components/plan-vs-actual`, `StatusPill`, `Row`
- Nhập liệu: `DayField`, `components/date-picker`
- Phản hồi: `Loading`, `components/skeleton`, `Empty`, `ErrorState`
- Xác nhận: không cần: xem chứng từ theo ID không thay phiên bản đang phục vụ.

```
1440×900                                     390×844
[H/repo][Ngày · môi trường][lịch sử]        [repo][Ngày ▾]
[tag/SHA | version/digest | probe | lúc]    [release/tag · lần probe]
[hàng → checklist đúng ID; kế hoạch cạnh]   [→ chứng từ · không nút chạy]
```
Lát đầu hiện refs/tag đã thấy trong `git.log` và SHA, nhãn **mốc Git**, không tuyên bố registry hay deploy. Phân trang `git.log` theo repo đã ghim; đọc lại `git.status.head` lúc lật trang. Nếu ref/HEAD đổi, đặt lại offset và thông báo làm mới, không ghép hai snapshot. Không có tổng thì Prev/Next, lọc ngày rõ giới hạn trang. D12 thêm `ReleaseRecord{releaseId,repoRef,version,tag,commit,artifactDigest,environment,plannedAt?,recordedAt,proofRefs[],rollbackOf?}` đọc theo cursor/ID. Mỗi hàng là một release/environment, nhiều deploy cùng SHA vẫn là lần khác. Planned/observed là hai timestamp khác nhau; thiếu plannedAt thì không đếm trễ. Đánh dấu bản gần nhất probe khớp **theo môi trường và thời điểm**, đừng thay đổi record của rollback gốc. Chọn một hàng mở checklist bằng releaseId chính xác; refs Git không có ID mở commit, không tự gắn sang release gần nhất.

### Rà catalog

| ID Tavrix | Quyết định | Màn | Lý do của vùng | Cách dùng / thay thế |
|---|---|---|---|---|
| button | dùng | 2 | Nút xem release hoặc commit không chạy phát hành. | Verb Xem chứng từ, giữ đúng releaseId. |
| icon-button | không | 2 | Biểu tượng quay lại dễ bị hiểu là rollback. | Link có chữ, không nút chạy. |
| tooltip | không | 1 | Digest và nguồn phải đọc từ mốc, không giấu qua hover. | Sheet có text đủ. |
| kbd | không | 1 | Người vận hành không có phím tắt publish. | Điều hướng Tab/Enter. |
| separator | không | 2 | Lịch sử có heading nguồn/môi trường rõ rồi. | Không dành chiều ngang phone cho lane giả. |
| skeleton | dùng | 2 | Phân trang khi repo đã biết cần giữ chỗ danh sách. | Không hiện release trước ở repo khác. |
| spinner | dùng | 1 | Chỉ trong lần đọc chứng từ thật, không phải mọi phút registry pending. | Nhãn nguồn và mốc chờ sau response. |
| empty-state | dùng | 1 | Chưa có release phải dẫn về Git hoặc owner, không tạo tag. | EmptyState và một lối điều hướng. |
| card | dùng | 1 | Mỗi bước có nguồn/time/expected/observed. | Vỏ dễ scan, không checkbox ảo. |
| badge | dùng | 1 | Pending registry, mismatch và chưa có nguồn khác tone. | Văn bản, không đoán bản active. |
| dialog | không | 1 | Checklist không thực thi deploy/publish để cần xác nhận. | Sheet đọc chứng từ. |
| popover | không | 2 | So digest/history không nên đọc qua hộp hover nhỏ. | Chi tiết rộng/phone sheet. |
| dropdown-menu | không | 2 | Không có action tác động đằng sau menu release. | Chỉ có lọc, mở và quay lại. |
| context-menu | không | 2 | Click phải không phải kênh public/rollback an toàn. | Không show action write từ lịch sử. |
| switch | không | 1 | Deploy active không bật tắt từ trạng thái của UI. | Probe read-only theo đích. |
| checkbox | không | 1 | Người đọc không thể tick thay runner cài sạch/probe. | Kiểm trạng thái từ chứng từ, không có checkbox “pass”. |
| avatar | không | 2 | Actor phát hành cần nguồn/ủy quyền, hình không chứng minh. | Hiện issuer đã lọc. |
| critical-path | điều chỉnh | 1 | Có sáu phụ thuộc thực nhưng demo hard-code release và kéo span. | D12: StepProof{dependsOn[],stepId,releaseId,outcome,observedAt}; không kéo hoặc tự tick. |
| plan-vs-actual | điều chỉnh | 2 | Thiếu plannedAt/observed theo môi trường, không suy lịch từ tag. | D12: ReleaseRecord với plannedAt nullable, recordedAt và proofRefs; thấy cả lệch nhỏ. |
| scheduled-runs | không | 2 | Không có kế hoạch runner/lịch chính thức để xếp slot. | Ghi mốc kế hoạch nếu có, không tạo hay autoRun. |
| agent-plan | không | 1 | Callback retry/run step không thuộc checklist đọc. | Chỉ chuyển cho owner ngoài web. |
| commit-trail | dùng | 2 | Lịch sử Git có commit/tag từ repo thật. | Mượn nhóm mốc theo full SHA; ghi chưa phải release. |
| progress-tracker | điều chỉnh | 1 | Lộ trình sáu bước có thật nhưng kết quả không có CRUD đọc hiện tại. | D12: ReleaseProof ràng buộc bước và artifact; Stepper chỉ đếm proof khớp. |
| empty-calendar | không | 2 | Không có lịch hẹn release, tranh Join không phải control. | Empty nêu vì sao lịch sử thiếu. |
| pagination | dùng | 2 | Git log đọc theo skip/limit mà không biết tổng. | Mượn Prev/Next; sau này thay bằng cursor release. |
| date-picker | dùng | 2 | Mốc commit có `at`, lọc phần đã nạp được. | Locale/múi giờ rõ và không suy datetime deploy. |

## 4. Bảng trạng thái

| Trạng thái | Checklist và chứng từ phát hành | Lịch sử phát hành |
|---|---|---|
| loading | Giữ sáu hàng và ref release; mở chứng từ đã có đúng ref, không đếm mục chưa đọc. | Giữ repo/môi trường và filter, không hiện record đang phục vụ từ repo cũ. |
| empty | Chưa có release liên kết: xem candidate trong Git hoặc nhờ owner cung cấp ID; không tạo tag. | Nếu không có nguồn release, phân biệt mốc Git và lịch sử chưa cung cấp; cho xem log. |
| error | Nêu bước/expected/observed; registry chưa lan truyền là chờ, không phải lỗi build. | Cursor sai/nguồn mất: đọc lại đúng phạm vi, giữ hàng lỗi không thay bằng latest. |
| offline | Dấu thời gian probe cuối; gỡ nhãn đang phục vụ hiện tại. | Bản đã quan sát có mốc; không gọi record hồi trước là live. |
| readAct | Hai scope chỉ đọc, không publish/deploy/rollback; quyền thuộc owner. | Chỉ xem mở chứng từ hay commit cho cả hai, không checkout tự động. |
| expiry | Che chứng từ private; hết cửa sổ không đồng nghĩa deploy hỏng. | Xóa dữ liệu thuộc cửa sổ, giữ lịch sử thật ở nguồn. |

## 5. Component viết mới

### ReleaseChecklist
- Gốc: `components/critical-path` — `herdview/vendor/tavrix/code/components/critical-path/index.tsx:1672–1684` cho thấy bước phụ thuộc vẽ theo lane/span, nhưng wrapper gắn title/lane/hint cố định. Chỉ mượn cảnh báo bước sau bị chặn, không dùng drag/chỉnh lịch hay demo.
- Gốc: `components/progress-tracker` — `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:12–27` có id/label theo bước; `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:51–75` đếm và tự toggle; `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:113–126` dùng checkbox. Chỉ mượn thứ tự, số bước và nhãn; **không** dùng state done/autoplay/onChange của vendor. Stepper kit loại completion chỉ khi mẫu số có nghĩa, danh sách tĩnh cũng đọc được.
- Props: `release: ReleaseRef`, `records: readonly StepProof[]`, `availability: SourceState`, `onInspect: (step: StepId) => void`, `onReread?: (ref: ReleaseRef) => void`. Không `?` là bắt buộc. StepProof gồm stepId, releaseId, issuer, observedAt, expected/observed digest hoặc ref, outcome; thiếu record khác fail.
- Trạng thái: thiếu nguồn; chưa bắt đầu; đang chờ registry; chứng từ đạt; chứng từ lệch; cần owner; bản cũ
- A11y: ol sáu bước và heading cho chứng từ; nút xem có tên bước + trạng thái, không role checkbox; Enter mở, Esc/Back trả bước; status chỉ thông báo chuyển bước thật
- i18n: `ux.release.title`, `ux.release.bump`, `ux.release.tag`, `ux.release.package`, `ux.release.registry`, `ux.release.deploy`, `ux.release.probe`, `ux.release.wait`, `ux.release.pending`, `ux.release.matched`, `ux.release.owner`, `ux.release.missing`, `ux.release.mismatch`, `ux.release.receipt`, `ux.release.rollback`
- Cỡ và test: 120–180 dòng UI; fixture S1/S2, cùng version khác integrity, tag sai SHA, cài sạch fail/skip, registry tới muộn, 200 nhưng asset sai, rollback chưa probe. Đồng hồ trôi không thể chuyển bước sang đạt.

### ReleaseHistory
- Gốc: `components/commit-trail` — `herdview/vendor/tavrix/code/components/commit-trail/index.tsx:1236–1250,1292–1293` đổi commit theo timer, không nhận trang lịch sử. Chỉ mượn bố cục SHA/nguồn theo mốc; không autoplay hay làm mất selection đang xem.
- Gốc: `components/plan-vs-actual` — `herdview/vendor/tavrix/code/components/plan-vs-actual/index.tsx:510–518` có delta bị giấu dưới ngưỡng. Chỉ mượn cặp kế hoạch/thực tế, không che lệch liên quan hạn/triển khai và không giả plannedAt.
- Props: `repo: GitRef`, `records: ReleasePage`, `gitTags: readonly GitTagRef[]`, `sourceState: SourceState`, `onOpen: (ref: ReleaseOrCommitRef) => void`, `onNext?: () => void`. Required nếu không `?`. Hai loại ref phân biệt, không ánh xạ tự động tag sang release.
- Trạng thái: đang nạp; chỉ có Git; có chứng từ; chờ probe; rollback đã ghi; lỗi nguồn; bản cũ
- A11y: thời điểm và môi trường bằng text; heading bảng và list phone tương đương, không dựa trên đường nối màu; Back trả về đúng hàng và bộ lọc
- i18n: `ux.release.history`, `ux.release.gitOnly`, `ux.release.probedAt`, `ux.release.planAt`, `ux.release.rollbackOf`
- Cỡ và test: 100–150 dòng UI; tag có nhưng chưa publish, cùng version khác artifact, hai môi trường, rollback có record mà chưa probe và ref R2 về muộn khi xem R1.

## 6. Copy vi/en

| Khoá | vi | en |
|---|---|---|
| ux.release.title | Bằng chứng phát hành {version} | Release evidence for {version} |
| ux.release.bump | Chốt phiên bản | Pin version |
| ux.release.tag | Đối chiếu tag | Match tag |
| ux.release.package | Kiểm gói cài sạch | Verify clean tarball install |
| ux.release.registry | Đối chiếu registry | Check registry |
| ux.release.deploy | Đối chiếu triển khai | Check deployment |
| ux.release.probe | Kiểm bytes đang phục vụ | Probe served bytes |
| ux.release.wait | Đang chờ registry thấy phiên bản này. | Waiting for this version to appear in the registry. |
| ux.release.pending | Chưa bắt đầu bước này | This step has not started |
| ux.release.matched | Chứng từ khớp tại {time} | Proof matched at {time} |
| ux.release.owner | Cần người chịu trách nhiệm phát hành | Release owner required |
| ux.release.missing | Chưa có chứng từ cho bước này. | No proof for this step yet. |
| ux.release.mismatch | Không khớp: cần {expected}, nhận {observed}. | Mismatch: expected {expected}, observed {observed}. |
| ux.release.receipt | Xem chứng từ: {step} | View proof: {step} |
| ux.release.rollback | Chuyển owner xem xét quay về {release}. | Ask the owner to review rollback to {release}. |
| ux.release.history | Lịch sử phát hành | Release history |
| ux.release.gitOnly | Mốc Git, chưa xác nhận phát hành | Git event; release not confirmed |
| ux.release.probedAt | Lần probe khớp cuối ở {env}: {time} | Last matching probe in {env}: {time} |
| ux.release.planAt | Mốc kế hoạch: {time} | Planned time: {time} |
| ux.release.rollbackOf | Bản quay lui của {release} | Rollback of {release} |

## 7. Phone 390 px

Giữ release ID và trạng thái đầu tiên cần chú ý, được mở bất kỳ bước để so chứng từ. Không buộc vuốt ngang hay checkbox nhỏ; hàng và nút quay về ≥44×44. SHA/digest có text đầy đủ đọc bằng bàn phím; Back trả đúng release/step, không nhảy về release mới nhất.

## 8. Hiệu năng

Lazy checklist sau Git, chỉ tải chứng từ bước đang xem; giới hạn độ dài và không tải tarball vào trình duyệt để băm. Không socket/poll mới; registry chờ dùng refresh có chủ ý, không timer tự điền bước. `prefers-reduced-motion`: bỏ shine/pulse; §4 shell ≤300 KiB nén, INP p75 ≤200 ms, 20 lần mở sheet heap ≤+5 MiB.

## 9. Quyết định cần chủ repo chốt

- D12: Cần core xác nhận chứng từ ReleaseRecord/ReleaseProof theo releaseId/commit/digest/env từ runner, registry, owner và probe; chốt retention/cursor, cài sạch và rollback có probe mới. Trước đó chỉ hiện mốc Git và thiếu chứng từ, không API chạy release từ web.
- D07: `components/critical-path`, `components/commit-trail`, `components/plan-vs-actual` là căn cứ pro, chỉ làm bố cục nếu có quyền hoặc viết độc lập. Không thêm pipeline SDK/dependency và không ship pro chưa xử lý notice/quyền.

## 10. Cổng nghiệm thu UI

Firefox `share`, `ux-views`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json` cộng fixture **mới** cho 6 chứng từ, không nói suite share đã kiểm publish. Cây accessibility không có checkbox/nút thực thi, lý do pending/failed đọc được không cần màu; chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, zoom 200%, landscape, hai theme; frame-diff khi chuyển Git. Diễn tập install/registry/deploy thực là cổng riêng của owner, không làm ở B.
