# 09: Insights, Git, Files, Settings

**What to build:** Bốn màn còn lại chạy trên v2, cùng `data-testid`, cùng bố cục. Insights là màn
đầu tiên thử RSC theo Q2b (server vẽ khung, client lo dữ liệu sống).

**Blocked by:** 05, và Q2 phải có câu trả lời.

**Status:** ready-for-agent

- [ ] Insights: Trends + Lab + Milestones, "Worth a look"; khung vẽ từ server, dữ liệu sống từ client
- [ ] Git: changes, branches, worktrees, history; `ChangeStat` + `CommitList` từ kit
- [ ] Files: crumbs + filter + sort, mở file, xem source
- [ ] Settings: các section, toast lưu một lần, dialog đồng bộ
- [ ] `test/ui/insights-trends-firefox.mjs`, `explorer-activity-firefox.mjs`, `s8-shell-firefox.mjs` xanh trên v2
- [ ] Đo: Insights có RSC khung vs không RSC — thời điểm thấy chữ đầu tiên, ghi số vào commit
- [ ] 1440×900 + 390×844 cho cả bốn màn

## Ma trận hành vi

Q4 đã bỏ UI cũ, nên mỗi hành vi phải được **đo lại** chứ không phải chép lại. Các dòng của ticket này trong `07-behaviour-matrix.md`: `insights-trends`, `insights-milestones`, `insights-notes`.

- [ ] Mỗi suite đó chuyển `ok`, kèm ảnh chụp + lệnh chạy lại được ghi trong commit
- [ ] Suite nào không làm được thì đổi thành `bỏ: <lý do cụ thể>` — không im lặng bỏ qua

**Ghi chú:** nếu RSC khung không nhanh hơn đo được, ghi lại và **bỏ RSC** — đừng giữ kiến trúc chỉ
vì nó có trong spec. Q2b là đề xuất, không phải giáo điều.
