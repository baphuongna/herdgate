# 04 — Khe `setsid`: một tiến trình tách khỏi cây agent trông như chủ dự án

**Status:** ready-for-human
**Wave:** —
**Blocked by:** —
**Blocks:** —

Từ `../advisor-report.md` M7 (Advisor `9f787507`, cha đối chiếu `plugin/agents/server/identity.mjs:71,90`) và R3
của `docs/specs/2026-12-15-herdgate-teams/05-risks.md`.

## Cơ chế

`resolveCaller` đi ngược `ppid`; gặp `stat.pid === 1 || stat.ppid === 0` thì `complete = true` và — nếu chưa gặp
tiến trình agent nào — kết luận `{ kind: "owner" }` (`identity.mjs:90,101-103`). Đây là thiết kế đã ghi trong
`docs/specs/2026-12-15-herdgate-teams/02-design.md` §3 ("đi tới init mà không gặp tiến trình agent nào thì là chủ
dự án"). Hệ quả: một tiến trình **do agent sinh ra nhưng đã tách khỏi cây** (`setsid`, double-fork, `nohup … &`
trong shell mới, systemd-run) có `ppid = 1` → được coi là chủ dự án, và mọi lệnh lớp `confirm`/`privileged`
chạy như chủ dự án (`team.mjs:55-70`).

Đây là khe ở **tầng OS**, không phải lỗi logic — nhưng nó làm phẳng đúng ranh giới mà `approvals` dựng lên, và
trên máy này agent chạy cùng uid với chủ dự án (`plugin/agents/README.md` §"Ba vai": "không phải OS sandbox").

## Điều cần quyết (chưa phải để sửa)

1. **Có tái hiện được không** (Advisor chưa chạy thử, chỉ suy luận): trong một pane agent,
   `setsid -f node bin/herdgate.mjs agents config get approvals` → ghi lại `actor.kind` mà CLI báo (lệnh đọc, an
   toàn, không đổi state) — hoặc test in-process: `resolveCaller({pid: 2, readStat: bảng giả
   {2:[1,"node"],1:[0,"systemd"]}, members: [một member agent]})`.
2. **Có đáng chặn không**: chặn được bằng cách nào trong `identity.mjs` mà không phá các trường hợp thật —
   (a) coi "reparented sang pid 1 **sau khi** đã đi qua một agent" là `unknown`, (b) ghi `session`/`sid` và kiểm
   nó, (c) không chặn, ghi nhận là khe chấp nhận được vì agent cùng uid vốn đã có mọi quyền của chủ dự án.
   Lưu ý: (a) có thể làm hỏng các tiến trình hợp lệ chạy dài (watcher detached — `watcher.mjs:57-104` — cũng
   `ppid = 1`; nó chỉ cần lock, không cần danh tính, nhưng phải kiểm trước khi đổi luật).
3. **Có ảnh hưởng `approvals: auto` không**: không — dưới `auto` mọi lệnh từ agent pane vốn đã chạy; khe này chỉ
   có nghĩa nếu chủ dự án **bật lại** `owner` (quyết định hiện tại: giữ `auto`, `../README.md` §4.1). Nên đây là
   điều kiện mở lại quyết định đó.

## Acceptance (đề xuất)

- [x] Kết quả thí nghiệm `setsid` (hoặc test in-process) được ghi: `owner` / `unknown` / `refused`. → `owner`, xem Comments 22/12 chiều.
- [ ] Một quyết định bằng văn bản: chặn (kèm cách, sau khi kiểm tác động lên `watcher` và worker detached),
      hoặc chấp nhận khe và ghi lý do vào `docs/specs/2026-12-15-herdgate-teams/02-design.md` §3 + `05-risks.md`.
- [ ] Nếu chặn: test trong `test/agents-identity.test.ts` (file đã có test cho owner/unrecorded ở dòng 39-44).

## Comments

- Không phải việc gấp: dưới `auto` nó không đổi hành vi nào; chỉ thành rủi ro thật khi `approvals` quay về `owner`.
- Liên quan: `../advisor-report.md` M7 + §"Việc đáng làm" mục 2; R3 `05-risks.md`;
  `docs/specs/2026-12-15-herdgate-teams/02-design.md` §3.

- 2026-12-22 chiều — thí nghiệm in-process chạy rồi (`resolveCaller` thuần, bảng `/proc` giả, không đụng registry):
  chain của member `node(600) < pi(500)` → **member**; chain của chủ `node(1100) < bash(1000) < herdr-core(3000) < systemd --user(2000) < 1` → **owner**.
  Một `node herdgate agents …` do `setsid -f` sinh ra, mồ côi về `systemd --user` (đo sống trên máy này: `$PPID` của process `setsid -f` là pid 1811, `comm` = `systemd`, **không** phải pid 1) → chain `700 < 2000 < 1` → **owner**. Không có subreaper (`800 < 1`) → **owner**.
  Hai biên đo được: (C) một *binary agent* tách khỏi cây (`pi`, ppid 1, không có record) → **unknown** (`unrecorded_agent`) — an toàn; (D) tiến trình mồ côi **khẳng định** `HERDGATE_MEMBER=m1` → **refused** (`unproven_claim`). Khe chỉ mở theo một chiều: để *thành chủ*, không thể *làm thành viên*.
  `AGENT_COMMANDS` không có `node`/`herdgate`, nên chính CLI tách khỏi cây là thứ đi tới init mà không gặp agent nào. Còn lại là quyết định (mục 2) — `ready-for-human`. Ghi chú cho người quyết: lựa chọn (a) trong mục 2 ("reparented *sau khi* đã đi qua một agent") không khớp cơ chế — cây bị cắt *ngay dưới* agent nên bước đi không bao giờ gặp agent; thứ phân biệt được là "cha là subreaper/init" (`ppid === 1`, hoặc `comm === "systemd"` không phải cha của herdr-core), và watcher detached (`watcher.mjs`, cùng ppid = subreaper) **không** đi qua `resolveCaller` — nó chỉ giữ lock — nên không bị ảnh hưởng nếu chọn chặn theo dấu hiệu đó (kiểm tra: `grep -n resolveCaller watcher.mjs` → 0).
