# 08: Agents — roster, timeline, subagent tree, evidence

**What to build:** Màn Agents chạy trên v2 với lane filter, subagent tree, timeline bấm được, và
các sheet evidence/review/release. Đây là màn dùng nhiều kit nhất và là màn có nhiều suite nhất.

**Blocked by:** 05.

**Status:** ready-for-agent

- [ ] Roster + lane filter + đếm, `data-testid` giữ nguyên
- [ ] Subagent tree, chọn node, xem chi tiết
- [ ] Timeline bấm được, nhảy đúng mốc
- [ ] Sheet: evidence, review request, release record, diff proof
- [ ] `test/ui/s4-agents-firefox.mjs`, `evidence-firefox.mjs`, `review-queue-firefox.mjs`, `release-firefox.mjs`, `decision-card-firefox.mjs` xanh trên v2
- [ ] 1440×900 + 390×844, mỗi trạng thái một ảnh

**Ghi chú:** 5 suite này là nhóm nhạy cảm với tải (đã ghi trong DEV-LOOP). Chạy lại từng cái một
trước khi kết luận đỏ.
