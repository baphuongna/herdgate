# 03 — Báo cáo vùng MACHINES + INSIGHTS

Worker `c07843df` (`chiase/deepseek-v4.1-flash`, thinking max), nhánh `hv-ui-fleet`, bốn commit `6ecbbad5`, `e5567c78`,
`bee147f6`, `c60a4cd3`. Worker không viết được file này (phiên bị nén hai lần, trả lời về dạng tóm tắt rồi dạng
`FINDINGS`), nên **cha ghi báo cáo này từ câu trả lời của worker và từ kiểm của cha**. Merge vào `main`: `ece348b9`
(xung đột duy nhất là barrel `kit/index.ts` — giữ cả hai dòng).

## Đã làm
1. **Pair/Connect là một danh mục** — học `screens/integrations/index.tsx:29–36`: tab Tất cả / Đã nối / Khả dụng, ô tìm,
   một hàng cho mỗi lần ghép (`ConnectionDialog.tsx`, `machines/HerdrMachinesSection.tsx`, `machines/SavedPairings.tsx`,
   `lib/client/machine-directories.ts` + `test/machine-directories.test.ts`). Stepper của luồng ghép giữ nguyên.
2. **Thẻ fleet = Stat Card của catalog** (`kit/StatCard.tsx`, prop `variant: "plain" | "catalog"`, mặc định `plain` y như
   trước). Worker đổi mặc định trước, rồi **đo ra thẻ của Trends co từ 4 dòng nhãn xuống 1 dòng** (vùng ghim O9-6b) →
   sửa lại: chỉ Machines chọn `variant="catalog"`; `test/kit-recipes.test.ts` giữ hai tầng.
3. **Insights › "Worth a look"** (`kit/WorthALook.tsx`, `lib/client/insights-worth.ts`, `test/insights-worth.test.ts`) —
   học `screens/agent-usage/index.tsx:905–1003`: một hàng cho mỗi việc cần người — pane Herdr không khôi phục được
   (`critical`), pane đang chờ trả lời (`warning`), máy không online (`warning` khi nó tự báo đi vắng, `note` khi không
   báo gì), thông báo của backend (`note`); `critical > warning > note`, mới nhất trước; Milestones dùng chung một
   comparator (`insights-worth.ts:81`) — trước đó thứ tự trên Milestones là `critical, warning, warning, critical`, đo lại
   `critical, critical, warning, warning`. Overview lọc bỏ nguồn `waiting` vì panel Decisions đã có.
4. **Lỗi và rỗng dùng kit** `ErrorState`/`Empty` ở Machines và Insights. Hai điểm đo của suite đổi kèm lý do tại chỗ
   (`test/ui/herdr-machines-firefox.mjs:120,126`): role `status → alert` cho lần đọc hỏng, và một regex nối bằng dấu
   hai tách thành hai assertion (vẫn đòi trang nêu lần đọc hỏng **và** lý do của bridge); `s6-machines-firefox.mjs` đọc
   số từ thẻ mới và thêm một assertion (`data-command` của hàng).

## Số liệu
| Ai | Trên tree | Kết quả |
|---|---|---|
| worker | `c60a4cd3` | tsc 0; unit 1294 = 1293/0/1; i18n 1985 = 1985; suite đơn lẻ xanh; **không chạy verify đầy đủ** (tự ghi rõ) |
| cha | merge `ece348b9` | tsc 0; unit **1310 = 1309/0/1**; i18n **2000 = 2000**; verify đầy đủ (`--concurrency 2`, tải 18): 41 / 2 — `decision-card` (ngưỡng 200 ms, đo 231 ms) và `s6-explorer-move` ("p1 is selected again"); chạy riêng qua verify: **cả hai pass**; A/B đứng riêng ngoài runner cùng lúc: tree của lead và tree merge đều pass × 2 |

Verify riêng của nhánh `c60a4cd3` dưới tải 37: 32 / 11 — toàn "Firefox BiDi did not start", ngưỡng 210–273 ms,
"19 mẫu trong 60 s" (cần ≥ 20), DOM timeout → tải, không dùng làm bằng chứng.

## Ảnh (cha mở; worker không xem được ảnh — mọi kết luận hình dạng của nó là đo DOM)
`shots/fleet-machines-{before,after}-{1440x900,390x844}.png`, `shots/fleet-insights-{overview,activity,milestones}-…png`.
Machines 1440 sau merge: thẻ label-trước theo catalog **và** "Open Workbench ⋯ ↑ ↓" một dòng (sửa của lead cộng vào).
Machines 390: ba thẻ cuộn ngang như trước, chỉ đổi thứ tự nhãn/số. Activity 390: khối "Worth a look" với nút Open 44 px.

## Để lại / việc mở
- Ghim giữ nguyên: D07 (`FleetHealth.tsx` chữ-trước), O9-6b (Trends).
- **Việc cha thấy trên ảnh, chưa sửa**: Activity liệt kê **cùng một pane hai lần** — một hàng "đang chờ trả lời" và một
  thông báo "… is waiting" của chính pane đó → cần khử trùng theo pane (dành cho lượt đồng bộ cuối).
- Tương phản của các mặt `ErrorState` khi ở trên màn chưa đo (cần socket Herdr thật); dựa vào suite xanh.
- Worker chép 14 ảnh vào checkout của cha (ngoài worktree) — cha giữ 10, bỏ 4.
