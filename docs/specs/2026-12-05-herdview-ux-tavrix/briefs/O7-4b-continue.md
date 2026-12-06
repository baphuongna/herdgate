Tiếp tục request `7ebbe0bd` (**O7-4b** — brief `docs/specs/2026-12-05-herdview-ux-tavrix/briefs/O7-4b-timeline-handoffs.md`, đã ở trong phiên của bạn).

Lần trước dừng sau 41 giây (7 lượt, chỉ đọc file) vì **lỗi billing của provider** (429, "insufficient balance or
quota") — không phải lỗi của bạn. Cha đã đo: chưa dòng code nào được viết, cây sạch trừ brief và
`docs/research/2026-12-05-crossdesk/` (không phải của bạn). Hạn ngạch đã được nạp lại (chủ repo xác nhận).

Làm tiếp O7-4b từ đầu việc, theo đúng brief đã có: đọc lại brief nếu cần; mọi ràng buộc giữ nguyên — **không**
commit/amend/add/checkout/stash; không đụng `plugin/**`, `test/agents-*`, `vendor/**`, `herdview/dist`; env sạch;
mọi lệnh bash có `timeout`; không import vendor pro (D07); một suite Firefox một lúc, build ra `/tmp/o74b/run-*`.

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
