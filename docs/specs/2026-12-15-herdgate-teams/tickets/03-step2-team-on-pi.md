# 03 · step2-team-on-pi

**Status:** ready-for-agent · **Wave:** 03 · **Blocked by:** 02 · **Blocks:** 04, 05

Bước 2: team trên Pi, sau cờ `teams.enabled` (03, 02 §5, §7, §9, §10; 04 lớp T, R, L).

## Acceptance

- [ ] Vai Lead/Peer, ma trận quyền 03 §3.2, bề mặt lệnh 02 §9, `<state>/teams.json` có hash (02 §10).
- [ ] Bus: nhãn lượt và định tuyến (03 §3.1, kể cả luật lượt trả lời), ưu tiên/chống bỏ đói/miễn trần (03 §3.4), `delivered_unproven`.
- [ ] `ask`/`answer` với đồ thị chờ, hạn tính từ lúc giao, báo bậc trên (03 §3.3); `steer`/`control` (03 §3.5); `resolve`.
- [ ] Hiến chương, brief, `scope`, cổng kiểm (merge-tree + test từ state dir), merge do code làm vào `team/<lead>/int`, `integrate`, nhánh `work`/`t/<task>` (02 §7).
- [ ] Git hook Peer theo worktree (02 §7.3); `info/exclude` `.herdgate/`.
- [ ] Mồ côi và người giữ hộ (02 §6); bảng team (03 §5); bộ nhớ T, R, L (04).
- [ ] Test theo luật cho từng cơ chế; cờ tắt thì hành vi cũ không đổi.

## Comments
