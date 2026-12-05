# Phát hành — kiểm tra thứ đang phục vụ, không chỉ tag đã tạo

## 1. Mục tiêu và việc của người vận hành

Từ candidate đã gộp theo dõi một release đến **đúng tarball cài sạch và đúng bytes đang phục vụ**. Chọn release khác không kế thừa dấu kiểm. Registry chưa thấy phiên bản → đang chờ, không tự publish lần hai. Owner phát hành quyết định riêng; verdict accept hoặc push thành công đều không chứng minh đã deploy.

## 2. Hôm nay

- Chẩn đoán: `P0-đích`, `P1-done`.
- `herdview/src/components/git/GitView.tsx:27–33` có Changes/History/Branches/Sync/Worktrees; `herdview/src/components/git/SyncTab.tsx:85–92` xác nhận push có lease. Danh mục giao thức `herdview/src/lib/protocol/git.ts:18–34` không có bump/tag/package/registry/deploy/probe. Thiết kế checklist đọc bằng chứng **cạnh** Git, không biến Sync thành công cụ xuất bản.

## 3. Màn và bề mặt đích

### 3.1 Checklist và chứng từ phát hành
- Tavrix: `components/progress-tracker`
- Kit: `Stepper`, `Row`, `SectionHeader`, `StatusPill`, `Sheet`, `Empty`
- Mới: `ReleaseChecklist`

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

## 4. Bảng trạng thái

| Trạng thái | Checklist và chứng từ phát hành |
|---|---|
| loading | Giữ sáu hàng và ref release; đọc từng nguồn, cho mở chứng từ đã có đúng ref, không đếm mục chưa đọc. |
| empty | Chưa có release liên kết: xem candidate trong Git hoặc nhờ owner cung cấp release ID; không tạo tag. |
| error | Nêu bước, nguồn lỗi, expected/observed; mismatch chặn trạng thái đạt. Registry chưa lan truyền là chờ, có đọc lại, không phải lỗi build. |
| offline | Dấu thời gian lần probe cuối, gỡ nhãn đang phục vụ hiện tại; so bằng chứng đã có nhưng không phát hành lại. |
| readAct | Cả read và act chỉ đọc checklist, không nút publish/deploy/rollback. Quyền xuất bản thuộc owner, ngoài act của pane. |
| expiry | Che chứng từ private; hạn của cửa sổ đang xem không đồng nghĩa deploy hỏng hoặc host mất. |

## 5. Component viết mới

### ReleaseChecklist
- Gốc: `components/progress-tracker` — `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:12–27` có id/label theo bước; `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:51–75` đếm và tự toggle; `herdview/vendor/tavrix/code/components/progress-tracker/index.tsx:113–126` dùng checkbox. Chỉ mượn thứ tự, số bước và nhãn; **không** dùng state done/autoplay/onChange của vendor. Stepper kit loại completion chỉ khi mẫu số có nghĩa, danh sách tĩnh cũng đọc được.
- Props: `release: ReleaseRef`, `records: readonly StepProof[]`, `availability: SourceState`, `onInspect: (step: StepId) => void`, `onReread?: (ref: ReleaseRef) => void`. Không `?` là bắt buộc. StepProof gồm stepId, releaseId, issuer, observedAt, expected/observed digest hoặc ref, outcome; thiếu record khác fail.
- Trạng thái: thiếu nguồn; chưa bắt đầu; đang chờ registry; chứng từ đạt; chứng từ lệch; cần owner; bản cũ
- A11y: ol sáu bước và heading cho chứng từ; nút xem có tên bước + trạng thái, không role checkbox; Enter mở, Esc/Back trả bước; status chỉ thông báo chuyển bước thật
- i18n: `ux.release.title`, `ux.release.bump`, `ux.release.tag`, `ux.release.package`, `ux.release.registry`, `ux.release.deploy`, `ux.release.probe`, `ux.release.wait`, `ux.release.pending`, `ux.release.matched`, `ux.release.owner`, `ux.release.missing`, `ux.release.mismatch`, `ux.release.receipt`, `ux.release.rollback`
- Cỡ và test: 120–180 dòng UI; fixture S1/S2, cùng version khác integrity, tag sai SHA, cài sạch fail/skip, registry tới muộn, 200 nhưng asset sai, rollback chưa probe. Đồng hồ trôi không thể chuyển bước sang đạt.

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

## 7. Phone 390 px

Giữ release ID và trạng thái đầu tiên cần chú ý, được mở bất kỳ bước để so chứng từ. Không buộc vuốt ngang hay checkbox nhỏ; hàng và nút quay về ≥44×44. SHA/digest có text đầy đủ đọc bằng bàn phím; Back trả đúng release/step, không nhảy về release mới nhất.

## 8. Hiệu năng

Lazy checklist sau Git, chỉ tải chứng từ bước đang xem; giới hạn độ dài và không tải tarball vào trình duyệt để băm. Không socket/poll mới; registry chờ dùng refresh có chủ ý, không timer tự điền bước. `prefers-reduced-motion`: bỏ shine/pulse; §4 shell ≤300 KiB nén, INP p75 ≤200 ms, 20 lần mở sheet heap ≤+5 MiB.

## 9. Quyết định cần chủ repo chốt

- D12: Chốt owner/nguồn đọc cho từng bước, quy trình ký duyệt phát hành, gate cài sạch, probe và rollback. Trước khi có nguồn chỉ hiện thiếu chứng từ; không API chạy release từ web.
- D07: Base trực tiếp free; không thêm pipeline SDK/dependency. Chặn ship tài sản pro chưa xử lý notice/quyền dù các bước kỹ thuật khác đạt.

## 10. Cổng nghiệm thu UI

Firefox `share`, `ux-views`, `ux-overlay`, `fit` trong `herdview/test/ui/manifest.json` cộng fixture **mới** cho 6 chứng từ, không nói suite share đã kiểm publish. Cây accessibility không có checkbox/nút thực thi, lý do pending/failed đọc được không cần màu; chữ ≥4,5:1, focus ≥3:1. Ảnh fixture 1440×900, 390×844, zoom 200%, landscape, hai theme; frame-diff khi chuyển Git. Diễn tập install/registry/deploy thực là cổng riêng của owner, không làm ở B.
