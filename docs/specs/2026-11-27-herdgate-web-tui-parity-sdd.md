# Herdgate Web TUI parity — spec triển khai: hợp đồng, giai đoạn, nghiệm thu, phân công

**Trạng thái (30/11/2026):** SDD **v1.29** — P1 Nền (§13) và P2 Local (§14) đã triển khai, kiểm và commit trên `sdd/parity-p1` (`eaa7d1f`), `sdd/parity-p2` (`61c400d`), P3a và P3b-WIP trên `sdd/parity-p3` (`7991d79`, `c3af1bd9` — P3b chưa nghiệm thu, `remote=ssh` vẫn bị preflight từ chối); chưa merge, chưa push; trong hai worktree `sdd/parity-p1`, `sdd/parity-p2` (chưa commit) và controller đã kiểm; đã qua mười vòng critic + một vòng review bảo mật (`zai/glm-5.4:max`, `zai/glm-5.3:max`, `zai/glm-5.4:max`, `zai/glm-5.4:max`, `zai/glm-5.3:max`, `zai/glm-5.4:max`, `zai/glm-5.3:max`, `zai/glm-5.4:max`, `zai/glm-5.3:max`), **chưa triển khai, chưa nghiệm thu
máy xa**. Đây là bản triển khai chi tiết của [spec quyết định](2026-11-27-herdgate-web-tui-parity.md); bổ sung
[spec full fork](2026-11-26-ovis-full-fork.md) và [F3–F5](2026-11-26-ovis-f3-f5-delivery.md). Base `5fa96e8` (= pin
production). Mục gắn nhãn **[chưa kiểm]** là điều chưa tự đo và phải có số ở P1 trước khi mã dựa vào nó được merge. Lời của
worker (`done`, `reply`) không phải nghiệm thu; chỉ evidence theo §8 mới là.

**Cập nhật 02/12/2026 (r8–r8f, chưa commit):** §12 chốt theo phương án (a) — một lane sống cho mỗi máy mỗi Web host — triển khai trong worktree
`herdgate-parity-p3`, qua sáu vòng review độc lập (r8: 1 major/4 minor; r8b: 0/0/3; r8c: 0/0/2; r8d: 1 major/2 minor; r8e: 0/0/2; r8f: 0/0/1 có sẵn)
và đóng đủ; vòng review khép ở r8f theo luật dừng; lifecycle 36 test với 16 mutant đỏ đúng chỗ trên cặp đóng băng (chain lượt 13);
chi tiết, số đo battery và residual ở Nhật ký v1.29 và §16. **Chưa commit, chưa merge, chưa push, chưa deploy; production không đổi.**

**Nhật ký v1.1** (đối chiếu finding critic vòng 1, đã tự kiểm lại bằng mã): C1-01 → §4.5, C6; C1-02 → §2, §8.1; C1-03 →
§4.3, S2; C1-04/C1-14 → §2, C12, M31; C1-05 → §4.4; C1-06 → C4; C1-07 → C4, S6, M34; C1-08 → §4.3, M17–M19; C1-09 → C3;
C1-10 → C2; C1-11 → C1, §4.3; C1-12 → §9; C1-13 → §7; C1-15 → bỏ `manage: ssh`; C1-16 → C10; C1-17 → C4; C1-18 → C8;
C1-19 → §8; C1-20 → C3; C1-21 → §9; C1-22–25 → §2, §10, S3, §4.5.

**Nhật ký v1.2** (critic vòng 2, đã tự kiểm lại bằng mã): C2-01 → §2, §4.1(6), C4, M15, M35; C2-02 → §2, C4, M34;
C2-04 → C12; C2-05 → C2, C6; C2-06 → §8.1; C2-07 → C5.

**Nhật ký v1.3** (critic vòng 3, đã tự kiểm lại bằng mã): C3-01 → §4.5, C1, C12, M09, M33; C3-02 → §2, C4; C3-03 → C4;
C3-04 → C4; C3-05 → C5; C3-06 → C4, C9, M36; C3-07 → C4; C3-08 → C4; C3-09 → C4; C3-10 → C8; C3-11 → C5; C3-12 → C4.

**Nhật ký v1.4** (critic vòng 4, đã tự kiểm lại bằng mã): C4-01 → C12, M09; C4-02 → §4.5, C6, C12, M33; C4-03 → C4;
C4-04 → C4; C4-05 → C4; C4-06 → C8; C5-01 → C5; C5-02 → C5; C4-07 → M09.

**Nhật ký v1.5** (critic vòng 5, đã tự kiểm lại bằng mã; vòng này và vòng 4 bất đồng về "còn đường lách" nên controller
đọc lại từng dòng): C5-01 (critic gọi block) → publisher chỉ nhận `svc.*` từ thiết bị carrier: Gate **đã** chặn `ssh.*` ở
chân thiết bị (`gateway.ts:1019`) và `ssh.handle` chỉ gọi ở nhánh thô (`index.mjs:746`) → giữ thành quy tắc phòng thủ ở
publisher + probe, không phải lỗ hở của Gate hiện tại; C5-02 (critic gọi block) → đúng về cấu trúc: `bridgeAuthorized` là
quyền song song ngoài vai (`dispatch.ts:254`, bí mật riêng `bridgeToken`, `index.ts:693` mặc định ngẫu nhiên), `GET
/api/session` nằm trong `bridgePath` và `MACHINE_PROXY_PATH`, trả snapshot thô khi `bridgeAuthorized` (`dispatch.ts:1049`)
→ chốt trong C12: worker không gán `bridgeToken`, thêm probe; C5-03 → M09; C5-04 → M33; C5-05 → M09; C5-06 → C12;
C5-07 → C6; C5-08 → C6, M33.

**Nhật ký v1.6** (critic vòng 6, đã tự kiểm lại bằng mã; 0 block): C6-01 → C12, M09 (`index.ts:666` `shownSnapshot` là hàm
đồng nhất khi `bridgeOnly`, nên lệnh "luôn trả browserSnapshot" của v1.5 rỗng); C6-02 → C6, M37 (op chỉ cần scope `act`
ở publisher: `index.mjs:999`, `:1037`, `:1157`, `:1389`, `:1430`, `:1478`; `svc.*` từ thiết bị lạ qua `:741`); C6-03 → M33;
C6-04 → C12; C6-05 → C6 (miễn trừ `e2e.*`); C6-06 → C1, M20.

**Nhật ký v1.7** (critic vòng 7, đã tự kiểm lại bằng mã; 0 block): C7-01 → §7, C12, M09 (`herdr-sidebar.ts:121-123` trả `null` khi
config không có `rows`, `:167-168` khi đó là hàm đồng nhất → fixture cô lập làm assert token ẩn pass rỗng); C7-02 → C6, M37
(op đọc không kiểm scope: `receipt.body` `index.mjs:967`, `term.list` `:1094`); C7-03 → M20; C7-04 → M27; C7-05 → M33.
Critic cũng tự loại hai nghi vấn (nhánh loopback `access.ts:395` bị `token_required` chặn trước; `managedReceipts` chỉ tới
được khi đã qua `requiresAuth`) — controller ghi nhận, đưa `managedReceipts` vào danh sách hook để test.

**Nhật ký v1.8** (critic vòng 8, đã tự kiểm lại bằng mã; 0 block, 4 major — toàn bộ về nghiệm thu): C8-01 → §7, M09 (rule chỉ áp
khi có đúng một điều kiện `herdr-sidebar.ts:85-87`; cần đối chứng dương qua `herdr --session api snapshot`; truyền
`herdrConfigPath` `index.ts:576`); C8-02 → C6, M37 (thêm 9 op không kiểm scope `index.mjs:883/1037/1107/1124/1186/1215/1252/1294`
và op tên lạ, đếm tăng từng op); C8-03 → M27 (`install`/`update` không có trong `MACHINE_PROXY_PATH` → đổi sang route sống
`agent-catalog/install|sign-in`, chốt thứ tự guard ở worker); C8-04 → M20 (`herdgateProof` từ chối giá trị sai ở cả hai
thế giới `access.ts:294-301`; file handoff bị xóa lúc nạp `:258-262` → canary); C8-05 → M33(b) (worker trả `read_only`
`dispatch.ts:477`, v1.7 ghi sai `requires_act`); C8-06 → M33(c) (token thu hồi → 401 `auth.ts:131`, v1.7 ghi sai 403);
C8-07 → M09 (counter theo tầng).

**Nhật ký v1.9** (critic vòng 9, đã tự kiểm lại bằng mã; 0 block, 1 major — chi tiết test): C9-01 → M09 (assert "vắng token" xanh
khi worker từ chối hoặc snapshot rỗng → chốt `watch` GET = 200 + `pane_id` khớp, frame `snapshot` phải tới, rồi mới assert vắng;
phần critic nói "allowlist thiếu `session`" sai — `session` là mục đầu `machine-api.ts:110`); C9-02 → M27 (Web host 410, không phải
403); C9-03 → M09, M37 (kênh đọc counter: socket chẩn đoán loopback của publisher); C9-04 → M09 (đối chứng với cả `drive`);
C9-05 → M37 (đếm thẳng + E2E); C9-06 → M33, C6 (`dispatch.ts:478`, `auth.ts:130-133`, `index.mjs:741-746`).

**Quyết định (operator, sau vòng 9):** đóng critic cho phạm vi cổng trần vai tại v1.9; phần còn lại được phán bằng fixture thật ở P1
(đối chứng dương bắt buộc, `skip = fail`).

**Nhật ký v1.10 (P1 Nền):** hai vòng handoff (`zai/glm-5.3:max`) ở worktree riêng; controller tự chạy lại mọi test, tự xác minh nguồn gốc
nhị phân, tự tái chạy script đo. Kết quả và hằng số chốt tạm ở §13; hai nhãn **[chưa kiểm]** của §7 đã có số.

**Nhật ký v1.11** (critic vòng 10 trước P2, `zai/glm-5.4:max`; controller tự kiểm lại bằng mã): P2-01 (block) → §4.3, C2 (Local không có bắt tay,
không có token phiên; worker cùng máy chỉ là fixture); P2-02 (block) → §4.4, C12 (id roster = UUIDv5 của id registry; regex `MACHINE_UUID`
của P1 chỉ cho ~1/8 id lát cắt sha256 của `herdrMachineId` (`herdr-profile-state.ts:12-15`) qua, và không cho sha256-64 của
`machine-catalog.ts:27`; `machine_key` bind sau bắt tay, không sinh id); P2-03 → §4.4 (host truyền `herdrProfiles: undefined`, option nằm
trong `CLOUD_OPTIONS` → roster không nạp được); P2-04 → §4.4, M12 (grant khoá theo id roster + bind `machine_key`; L thu hồi = logout);
P2-05 → C10 (lọc `target`); P2-06 → §4.7, M17 (supervisor chỉ ba trạng thái; `degraded` dứt điểm; reset sau 60 s); P2-07 → M01, M22
(đối chứng dương sau khi bỏ token ẩn; đo tại `/api/session`, `/ws` của proxy); P2-08 → M19; P2-09 → M15; P2-10/11/13 → §4.4; P2-12 → M31.

**Nhật ký v1.12 (P2 + review bảo mật):** P2 làm xong trong worktree `herdgate-parity-p2`; controller tự chạy gate 45/45, full suite 627 = 621/1/5,
two manifest khớp, tsc không lỗi mới; review bảo mật độc lập (`zai/glm-5.4:max`, chỉ đọc) 0 block/1 major/4 minor, đã tự kiểm: SEC-01 → C12,
M27 (`openMachineRoute` dùng nguyên `MACHINE_PROXY_PATH` nên `agent-catalog/install` và `/sign-in` qua guard khi cờ bật);
SEC-02…05 → §14, chuyển sang P2-r2.

**Nhật ký v1.13 (P2-r2):** 5 finding bảo mật + mặc định hiển thị `watch` đã sửa; controller tự chạy: gate 46/46 (0 skip), full suite 628 = 622/1/5,
hai manifest khớp, tsc 532 không lỗi mới, chuỗi patch sha256 `46a2da59…`, 0011 nguyên vẹn. Cổng P2 → P3: commit đã xong (`eaa7d1f`, `61c400d`); vòng critic trước P3 xem v1.14.

**Nhật ký v1.14 (critic vòng 11, `glm-5.4`, trước P3):** 1 block, 6 major, 7 minor; controller đối chiếu mã và tự đo trước khi sửa.
**P3-01 (block)** khoá SSH của carrier có shell → C1 mới: dòng `authorized_keys` ràng buộc + forced command; `AllowTcpForwarding local`
bắt buộc ở đích vì tuỳ chọn khoá không chặn `-R` (đo, §15). P3-02 cổng tạm + `PermitOpen` ghi sau → **cổng cố định** theo
`machine_key`. P3-03 C2 thiếu token phiên/thu hồi/TTL → `token`, `expires_at`, `POST /hg/close`. P3-04 `<khóa phiên>` không định nghĩa,
CLI thiếu `--session`, `XDG_STATE_HOME` lệch unit/shell → descriptor theo `HOME`, CLI có `install`, `run --allow --session`.
P3-05 `knownHostsOption()` nối thêm `~/.ssh/known_hosts{,2}` → một file + `GlobalKnownHostsFile=/dev/null`. P3-06 `target` là alias →
`-F` của operator phải định nghĩa `Host <target>`, kiểm bằng `ssh -G`. P3-07 `takeHerdgateProxySecret()` chạy lúc nạp module → đọc
theo vai, `env_refused` (P3, patch 0013). Minor: P3-08 budget theo địa chỉ; P3-09 M11 S; P3-10 thêm `refused`, `stopping`;
P3-11 bỏ `token_path`; P3-12 keepalive S; P3-13 `/hg/*`; P3-14 not-run. Thêm của controller khi đọc mã: C3 bỏ `ClearAllForwardings`
(xoá cả `-L` trên dòng lệnh). Không gì buộc P3 đổi từ C4/C7.

**Nhật ký v1.15 (critic vòng 12, `glm-5.3`, trên phần đổi của v1.14):** 0 block, 5 major, 5 minor — đều là mâu thuẫn **trong spec**,
controller đọc lại nguyên văn từng dòng trước khi sửa. P3-15 C1 `env_refused` × M20 (khởi động với env cấm thì không còn listener để
bắn probe) → M20 tách hai phép. P3-16 §4.7 "worker mới trên endpoint mới" bất khả thi với một cổng cố định → S: dừng cũ, khởi mới
cùng cổng; R giữ drain. P3-17 `PermitOpen` toàn cục của fixture làm đối chứng dương M25 không thể pass → sshd chính không
`PermitOpen`, lớp hai đo trên sshd thứ hai. P3-18 không probe `-R`, `-G` chưa kiểm forward trong file `-F` → M25 thêm; đo trên
client 9.6p1: `-G` in `localforward`/`dynamicforward` đúng như `CONFIG_FORWARD` (`ssh.ts:142`), không nối mạng. P3-19 M09 ghi hai
POST với token `watch` → **200** ngay trong dòng nói mutation bị từ chối (lỗi từ v1.9) → `GET /api/session` 200, hai POST 403
`read_only`. Minor: P3-20 slot token thêm `caller`; P3-21 `status --json` khi vắng worker; P3-22 token endpoint xoay ở đâu; P3-23
probe `not_configured` vào M11; P3-24 idle N đo bằng script + biến thể ngắn trong gate.

**Nhật ký v1.16 (critic vòng 13, `glm-5.4`, chỉ 5 phép sửa của v1.15):** 0 block, 1 major, 5 minor. **P3-25** khoảng trống nâng cấp
trên S bị đọc là `worker_absent` (= không nối, dứt điểm ở §4.4) → M18/M19 S không tự nối lại; thời gian dừng không chặn trên →
`status --json` báo `stopping`/`worker_starting` khi trình giám sát còn, carrier nối lại theo C8; dừng ≤ 2 s rồi SIGKILL;
M19 assert `ready` ≤ 10 s. P3-26 `env_refused` chưa quan sát được (entry hiện thoát `1` cho mọi lý do, `index.ts:1071-1216`) → dòng
JSON `{ "code" }` + exit 4. P3-27 M20 sai từ v1.8: giá trị sai **không** 403 — `herdgateProof` trả `undefined` rồi rơi về cổng
token → 401 ở cả hai thế giới (`access.ts:294-301`, `dispatch.ts:414-416`); probe phải bắn vào đường cần xác thực, không `/api/health`
(`auth.ts:120`). P3-28 R drain: socket đặt tên theo lần khởi động, bản cũ không xóa descriptor. P3-29 knob phải qua ánh xạ
`HERDGATE_FRONTEND_*` → con, `CHILD_ENV` (`config.ts:8`) không truyền tên khác. P3-30 sshd thứ hai khác `Port`/`PidFile`/known_hosts;
đếm listener theo `/proc/<pid master>/fd`. Đo thêm: `ssh -G` in cả `remoteforward`.

**Nhật ký v1.17 (critic vòng 14, `glm-5.3`):** 0 block, 0 major, 4 minor — không còn mâu thuẫn ngăn giao P3. P3-31 C9 `refused` còn sót "env cấm" dù đã tách riêng; P3-32 entry kiểm vai trước env (con host luôn mang biến này, `supervisor.ts:28`), M20(a) phải đặt đủ marker;
P3-33 `supervisor.pid` do `run --supervise` ghi + soi cmdline (chống pid tái dùng), unit không gọi `run` trần; P3-34 backoff C8
về sàn khi thành công. **P3 giao hai lượt:** P3a (phía đích: CLI worker, entry, bắt tay + token phiên, fixture sshd hai khoá),
P3b (phía Web host: carrier-ssh, roster, dòng S đầu-cuối, script đo).

**Nhật ký v1.18 (P3a kiểm xong về kỹ thuật, §16):** worker `glm-5.3` làm P3a; controller tự chạy gate (12/12 trong và ngoài `bwrap`, gate set 58/58, full
suite 640 = 633/2/5, tsc 532 không lỗi mới, hai manifest khớp, chuỗi patch `ed0eee7e…`). **Sự cố:** worker chạy `pkill -f "server/index.ts"`
hai lần (04:54:39Z, 04:55:34Z) → con Ovis production bị supervisor khởi động lại hai lần (Web console gián đoạn vài giây, tự phục hồi).
Brief P3a không cấm tường minh `pkill -f` — lỗi của controller → quy tắc mới ở §10. Sáu finding của controller khi đọc mã (K1–K6, §16), trong đó
K1 `stop` giết theo pid không kiểm chủ sở hữu, K2 `status --json` in token endpoint cho bất kỳ ai chiếm cổng cố định. Chưa commit; chờ review bảo mật
độc lập rồi P3a-r2.

**Nhật ký v1.19 (review bảo mật độc lập P3a, `glm-5.4`, chỉ đọc):** 1 block, 3 major, 4 minor ngoài K1–K6; K1–K6 đều được xác nhận (K3, K4 nâng lên major).
Controller đối chiếu mã trước khi chốt: **P3-S1 (block)** vai `/ws` chốt lúc upgrade (`dispatch.ts:439`, `core/connections.ts:79`), `untilRefused` chỉ có
lock/tailnet → token bị thu hồi/hết hạn/`allow` hạ vẫn giữ `drive` trên WS đang mở; **P3-S2** `run` ghi lại `token`/`allow` cũ mỗi lần khởi động lại con
(ghi đè `install --rotate-token`, `worker allow`); **P3-S3** `install` chạy lại ghi `pid:0`; **P3-S4** `caller` tự do, slot không trần, `liveSession` quét
tuyến tính + ping herdr mỗi handshake; **P3-S5** vai worker thiếu descriptor → tường tắt, loopback thành chủ `drive`; **P3-S6** cửa sổ `worker_absent` khi `run`
xoá `stopping_at` trước khi ghi `supervisor.pid`; S7 evidence thiếu `not_run`; S8 unit thiếu `ProtectSystem=strict`. Quyết định: `run` không nhận `--allow`
và không bao giờ ghi `token`/`allow`; trần chỉ đổi bằng `worker allow`; WS ở worker theo token từng frame; `caller` hai dạng, tối đa 4 slot; thiếu descriptor →
khởi động bị từ chối. Tất cả vào P3a-r2 (§16).

**Nhật ký v1.20 (P3a-r2 kiểm xong, §16):** 14/14 finding đã sửa kèm test; controller tự chạy: test mới 21/21 (ngoài và trong `bwrap`), gate set 67/67 —
sau khi controller sửa một race trong helper test (sự kiện `close` nổ trước khi listener được gắn), 67/67 ba lần liên tiếp; full suite 649 = 643/1/5;
tsc 532 không lỗi mới; hai manifest khớp. Worker r2 dùng một lệnh `kill $(ps | awk '/node -e/')` (chỉ khớp chính shell và `grep` của nó, không
trúng ai) nhưng không nhắc trong báo cáo — ghi nhận. Controller sửa hai chỗ nhỏ trong worktree (helper test, trường `patch_sha256` của evidence).
Chờ review chỉ đọc trên delta r2 rồi đề xuất commit.

**Nhật ký v1.21 (review delta r2, `glm-5.4`, chỉ đọc):** 0 block, 2 major, 3 minor + 3 test xanh rỗng; controller đối chiếu mã. **P3-R1** frame gate `observe`
chỉ đặt `readOnly`, không `setRole`/`holdPending` → `core/terminals.ts` (349, 376, 408, 466, 483, 489) kiểm `mode` nên resize/take-over lọt
tới khi sweep đóng. **P3-R2** `status --json` kết luận sẵn sàng khi cổng nghe ∧ pid con đúng danh tính, không chứng minh con **giữ** cổng → người lạ
giữ cổng, con mới sống 0,3–0,8 s trước `refused`, token vẫn bị in → cần `announced_port`. Minor: R3 read-modify-write descriptor không khoá;
R4 evidence ghi cứng `withinMs: 5000` trong khi deadline 12 s; R5 `slots ≤ 4` assert khi chưa có slot. Test xanh rỗng: frame gate, các bước
re-handshake/ceiling dưới TTL 1 s không phân biệt được với hết hạn, `WSMUSTNOTTYPE` thiếu đối chứng dương. Helper `trackClose` của
controller được xem là ổn. Giao P3a-r3.

**Nhật ký v1.22 (nghiệm thu P3a-r3):** r3 sửa đủ R1–R5 và ba test xanh rỗng; controller tự chạy toàn bộ cổng và đối chiếu mã (số liệu ở §16).
Đóng cổng vai phía máy đích ở mức đã kiểm trong fixture; P3a chờ commit, P3b chưa mở.

**Nhật ký v1.27 (29/11/2026):** operator chọn **phương án A** (sửa minor trước khi commit). **r7** (controller tự sửa trong worktree P3, không giao worker):
bỏ assert flake F3 (giữ `*RedialMs` làm số đo), F2 đếm `close_request` sau `stoppedAt` và assert **một lần ở cuối** subtest 8 (đỏ không dây chuyền),
F4 (`sync` nuốt rejection của move, `laneMoved` try/catch, `stop()` không vứt và không bỏ đóng master), tồn dư `closeForIdle`/`watchBindings` chỉ đóng
master nếu vẫn là master lúc bắt đầu; mutant chứng minh (carrier r6 → 17/18 đỏ; `stop()` bỏ grace → 8 đỏ).
**Review r7** (`glm-5.4`, advisor `f7770d56`): 0 block/0 major/4 minor + 1 doc — controller đối chiếu mã, đều hợp lệ (test 17 chưa chạm nhánh "đang move"
của `stop()`; thiếu mutant riêng cho guard idle; `startMaster` tái dùng master sau `reportStreamFailure` nên guard `master === stale` giết master
vừa nối; `.then(() => this.onChange())` còn là rejection không xử lý).
**r7b** (controller): `notify()`, `epoch` (tăng ở `mark()`), guard ba điều kiện, `watchBindings` gắn continuation sau `mark`; test 19 (hai máy,
`stop()` giữa move lỗi) và 20 (tái dùng master). Mutant lần đầu cho 19 **xanh rỗng** (stub nuốt chính lỗi nó vứt) → sửa stub; một lượt mutant trên
carrier r6 treo lúc thoát (r6 để lại master ssh — chính F4) → harness sửa (after-hook đóng master bằng handle con) và controller kết thúc đúng bwrap
của script nền mình theo PID đã kiểm định danh (§10).
**Review r7b** (`glm-5.4`, advisor `2ee024c0`): 0 block/0 major/2 minor + ghi chú doc — **minor 1 nói đúng rằng r7b chưa đóng finding 4 của review r7**
(hai chuỗi `.then` còn gọi callback trần; mẫu thay của controller bỏ sót, thấy lệch số đếm 19/17 mà không đào); minor 2: `dial()` rò một listener
loopback mỗi re-dial tại chỗ trên master tái dùng.
**r7c** (controller): hai chuỗi qua `notify()`, test đơn vị đọc nguồn carrier (đúng một lời gọi thô), `cancelForward` trước `openForward`,
test 17 thu hồi grant trên lane connected, test 20 kiểm forward cũ đóng.
**Phát hiện thiết kế** (khi viết test 19): slot worker `(machine_key, caller, role)` + lát cắt đọc luôn xin `watch` → hai dòng roster cùng máy đích
thu hồi token nhau (§12). **Chưa commit**; chờ review r7c, bộ kiểm r7c và "ok" riêng của operator.

**Nhật ký v1.28 (30/11/2026):** controller tự sửa thêm bốn vòng trong worktree P3 (r7d–r7g, chỉ test từ r7f), không giao worker; từ r7d tới r7h **không có
block/major nào**. **Review r7c** (`glm-5.4`, advisor `8ad70d1c`): 0 block/0 major/2 minor + 1 nit — hai minor của r7b xác nhận đóng đúng; controller đối chiếu
mã, đều hợp lệ: M1 `await cancelForward` nằm giữa kiểm tra master và `machine.master!` của `openForward` → master bị đóng dưới await thì TypeError →
503 thay cho 403 `not_granted`; M2 (kế thừa, chỉ test) `tock` không bỏ qua máy đang dial → tick idle rơi vào re-dial đóng master giữa dial, test 20 chỉ
xanh nhờ dial nhanh hơn nhịp tick. **r7d**: `tock()` bỏ qua `connecting !== undefined` (sửa cả phía sản phẩm); `dial()` kiểm tra lại `current()`/master ngay
sau cancel; test 20 giữ re-dial 5,5 s qua ≥ 5 tick; test 21 (bindings gãy dưới cancel → 403); nới regex. Controller **bỏ** guard `undefined` trong
`openForward`: tương đương với kiểm tra lại ở `dial()` — gỡ riêng một cái test vẫn xanh, mutant không giết được.
**Review r7d** (`glm-5.4`, advisor `733ac514`): 0 block/0 major/0 minor + 1 ghi chú ngoài delta — controller đối chiếu, **hợp lệ** (có từ r5, vẫn là mã P3b
chưa commit): `closeForIdle` sau `/hg/close` không nhìn lại streams → đóng master dưới request vừa tới. **r7e**: continuation idle close nhìn lại
streams, còn stream thì bước aside (chu kỳ idle kế đóng lại); test 22; mutant `noStreamRecheck`. **Review r7e** (`glm-5.4`, advisor `44e877b9`): không
block/major; 2 minor chỉ test — controller đối chiếu, đều hợp lệ: test 22 chạy ca "token cũ còn sống" (mốc đặt trước khi `/hg/close` xong) chứ không
phải ca chính "slot đã xoá, bắt tay lại trên cùng master"; test 20/22 đếm sshd lệch target (assert "không nối mới" rỗng — test 20 mang lỗi này từ trước).
**r7f** (chỉ test): mốc sau close thật, assert slot đã xoá, token mới ≠ token đầu; `sshdCounts2`. **Review r7f** (`glm-5.4`, advisor `aa173559`): r7f
đóng đúng, không flake; 1 minor cùng lớp ở M11 (lane Web ở target2 từ `:902`, đếm sshd thứ nhất). **r7g** (chỉ test): M11 `sshdCounts2`; test 22 đưa
`later` lên ngay sau khi continuation trở về (bỏ ràng buộc ẩn cửa sổ refresh TTL); controller lập bảng thời tuyến mọi lần dùng counter trong file.
**Review r7g** (`glm-5.4`, advisor `fbaf9879`): r7g đóng đúng; 1 minor "đo rỗng" (test 22 không thể đỏ trên mutant bỏ reset `idleClosed` của step-aside),
không chặn commit. Controller đối chiếu sâu hơn: **mutant đó tương đương** — nhánh chỉ tới được khi `streams > 0`, mà `beginStream()` (chỉ nó tăng
streams) đã xoá cờ; `retire`/`laneMoved` trả ở guard master/`moving`/epoch. **Review r7h** (`glm-5.4`, advisor `5dff501f`): **chứng minh đúng**; bất biến
chính xác là "`streams > 0` **và** qua được guard `:1230` ⟹ cờ false"; dòng dư chỉ rủi ro tài liệu (bỏ cả dòng đó lẫn `:608` mới thành bug: lane không bao
giờ idle-close lại). Không thêm test rỗng, không đổi carrier giữa chừng; trả test về đúng sha r7g; ghi nhận ở WIP doc và §16; hẹn bỏ dòng dư ở commit sau
nghiệm thu. Bộ kiểm r7g xanh trên cây đóng băng (carrier `04478851…`, test `31b1725b…`; số liệu §16, evidence `measurements.controller_r7`);
**Đã commit `c3af1bd9a7bc99b16c3c7bdb32c4da60b30925bb` trên `sdd/parity-p3`** (30/11 23:03Z, cha `7991d79`, 22 file, theo lời
"theo đề xuất của bạn" của operator cho đề xuất commit); blob khớp cây đã kiểm; sau commit hai test vendor "Git tracks exactly…" và "pristine SHA-256…"
**2/2 xanh**; chưa merge, chưa push, chưa deploy. Hai worker `idle` cũ (`5c8d344e` p57, `891d95ed` p58) đã đóng sau khi đối chiếu `createdAt` ↔ `lstart` của `pi`
(trạng thái `gone`; một lượt đầu cắt sai mã pane nên không đóng gì, chạy lại mới đóng).
**Nhật ký v1.29 (01/12/2026):** operator trả lời "tiếp" (30/11) — controller hiểu là làm tiếp đúng đề xuất §12 (**a**) và tự mở vòng **r8** trong worktree P3 (không giao worker; cách hiểu này đã ghi ở §12 — nếu operator muốn (b), r8 chỉ là commit WIP trên nhánh). Thứ tự: spec trước, mã sau — §4.4 (một lane sống cho mỗi `machine_key` mỗi Web host), C9 (`duplicate_machine` → **503**), C10, §8.2 **M38**. **Carrier:** `holderOf()` (dòng khác của cùng carrier, cùng `machine_key` đã bind, `enabled`, không `final`, không phải duplicate, đang connected / còn master / đang dial / còn hẹn re-dial); kiểm tra ở `dial()` ngay sau khi đọc descriptor (**trước** forward và handshake) và ở `dial()` ngay sau khi `handshake()` trả về (hai lane cùng đọc descriptor rồi lần lượt bắt tay: lane bind sau tụt xuống, lane giữ chịu đúng một lần mất token rồi tự bắt tay lại ở request kế); `stepDown()` → `closeSlotsWithinGrace` → `finalize(duplicate_machine)`; `rearmDuplicate()` — "final" chỉ khi còn dòng khác giữ máy, đánh giá lại **mỗi tick roster** (`sync`) và **mỗi request** (`endpoint()`), dòng đổi target/session/enabled thì `sync` xoá cờ; `duplicateOf` là số đo, không phải binding; `machines.ts` thêm code vào `NO_RETRY_WHY`; sidebar có chữ. **Không đụng hợp đồng P3a/patch 0013.** Đồng thời bỏ dòng `machine.idleClosed = false` dư ở step-aside (r7h). **Test:** fixture lifecycle thêm **máy thứ hai thật** (Herdr fixture riêng, worker riêng, sshd thứ ba, alias `p3bl-target3`) vì test 19 (hai lane cùng một máy, `stop()`) dưới r8 chỉ còn nghĩa với hai máy — lần chạy đầu test 19 đỏ đúng vì tiền đề của nó là điều r8 cấm, dựng lại thì xanh; lifecycle **23** (từ chối trước khi hỏi gì; dòng một 200, token không bị thu hồi, master = 1; re-arm theo tick khi holder bị disable; re-arm theo request khi holder rời roster; đổi vai), **24** (race), **25** (dòng vừa `finalize`, master còn đang đóng, không giữ máy) + 1 unit (503, `NO_RETRY_WHY`, sidebar). tsc **532 = nền** sau mỗi vòng sửa (0 lỗi ở carrier/test). **Chain mutant r8 và một lỗi của controller:** lượt 1 (23:48Z) đặt `--ro-bind <overlay>` **trước** `--ro-bind $PWD $PWD` nên overlay bị worktree che — mọi lượt "mutant" là baseline, 27/27 xanh; dừng theo PID `516528` (lần 9), kết quả không vào evidence; thêm **đối chứng dương** (sha của carrier *nhìn từ trong bwrap* phải bằng sha của overlay, nếu không lượt đó hủy). Lượt 2 (23:59Z): 6/7 đỏ đúng subtest, `stepDownNoClose` **sống** — `await this.closeMaster(machine)` tôi viết trong `stepDown` và `void this.closeMaster` sẵn có của `finalize()` là **hai cơ chế tương đương** (bài học §10) → bỏ lệnh chờ, chỉ giữ `finalize`; sinh lại mutant (`finalizeNoMasterClose` thay thế). Lượt 3 (00:31Z) trên cặp đóng băng (carrier `309dfc56…`, lifecycle test `d08a9c0e…`): baseline **27/27**; **7/7 mutant đỏ đúng chỗ**: `noPreCheck` → 23; `noPostCheck` → 24; `noRearm` → 23; `noTickRearm` → 23; `holderCountsFinal` → 25 (+ M11 đỏ **dây chuyền**: token lane Web bị thu hồi bởi bắt tay của test 25, test dừng trước khi lane làm mới); `finalizeNoMasterClose` → 21, 23, 24, 25; `rearmIgnoresHolder` → 23 (đếm kết nối SSH: dòng bị từ chối quay lại dial). Mỗi lượt tự thoát, sót 0 (lượt cuối đếm 1 ngay lúc `node --test` trả về — nhất thời, kiểm lại 0). Patch 0014 sinh lại theo đúng công thức (9 file — thêm `MachineSidebar.tsx`): `fbe92b84ec54ae51…`, chuỗi `9bf4716be01595e3…`, 0013 `f1adba219ba72d8c…` nguyên vẹn; reverse-apply với worktree và forward-apply lên cây P3a đều sạch. **Review r8** (`glm-5.4`, advisor `7d8962aa`, workflow `fdc4fea1`, request `386b131e`, pane `w8:p5S`; reply 3 340 ký tự, không cắt): **0 block / 1 major / 4 minor** — không chặn commit WIP nhưng major phải sửa trước khi coi r8 hoàn tất. Controller đối chiếu mã, cả năm đúng. **F1 (major):** `stepDown` đánh dấu `final`/`duplicateOf`/`why` **sau** hai `await`, nên trong lúc tụt xuống dòng thua vẫn là holder (`connecting` còn, chưa `final`) — hai dòng đã bind cùng key cùng dial (poll sidebar + request của người dùng sau restart host) → mỗi dòng thấy dòng kia đang giữ → **cả hai tụt xuống, không lane nào sống**; tick re-arm cả hai; lặp lại, mỗi chu kỳ 2 SSH + 2 exec. **F2 (minor, chữ):** kiểm tra "sau handshake" nằm ở `dial()` ngay sau khi `handshake()` trả về, không ở trong `handshake()`. **F3 (minor):** `holderOf` bỏ qua dòng `!enabled` trước cả khi teardown đóng master → cùng tick đó dòng hai được re-arm trong khi `/hg/close` của dòng một còn đang chạy → thu hồi token dưới tay → `closeUnconfirmed` giả. **F4 (minor, tiền tồn — r8 mở rộng ảnh hưởng):** `retire` (roster bỏ dòng) không xoá `retryTimer`, không `final` → timer bắn `connect()` → dial **ma** của dòng không còn trong roster; dưới r8 con ma chiếm máy → dòng thật bị `duplicate_machine`. **F5 (minor, test):** `holderLostItsTokenOnce: true` là hằng số, không đo. **Sửa r8b (controller):** F1 — `stepDown` đặt `duplicateOf`/`final`/`mark`/`notify` **đồng bộ trước await đầu** (dòng chạy kiểm tra trước là dòng thua, dòng kia sống); F3 — `holderOf`: dòng bị disable vẫn giữ máy trong lúc `moving` (teardown chưa đóng master); F4 — ngay tại chỗ roster bỏ dòng: xoá `retryTimer` và `enabled = false` (dòng quay lại thì re-arm qua `enabledMoved`; nhánh thu quyền dùng `retire` không đụng); F2 — sửa chữ; F5 — test 24 đo `holderLostItsToken` và `noSecondRevocation` bằng lần đọc thật sau một tick. Thêm **test 26** (hai dòng idle-bound cùng dial qua `Promise.all` sau restart → đúng một lane sống, đúng một 503, tổng +2 SSH rồi không thêm) và **test 27** (dòng bị roster bỏ khi đang backoff: hết timer, không dial ma, dòng kia lên), assert F3 vào test 23. Mutant thêm `stepDownMarksLate`, `holderSkipsDisabled`, `droppedRowKeepsBackoff` (10 mutant). **Phát hiện qua battery:** file descriptor `R3-01(b)` đỏ xác định — fixture descriptor chỉ có **một** máy (mọi đích "tốt" in cùng `keyB`), nên `idD` cạnh "sibling" `idB` dưới r8 bị từ chối đúng thiết kế → thêm máy D thật (stub worker riêng, sshd thứ tư, `keyD`, alias `desc-worker-d`), `R4-03` theo dõi cả hai sshd; descriptor 8/8 ×3. Hai lần dừng battery theo PID (`955926` — lần 10, `1002760` — lần 11) vì cây sắp đổi; kết quả không vào evidence. Battery sau sửa: §16. **Review r8b** (`glm-5.4`, advisor `c7cfc9a3`, workflow `b1491a3b`, request `4c7c3d6c`, pane `w8:p5T`; reply 3 066 ký tự): **0 block / 0 major / 3 minor** — "năm finding r8 đã đóng đúng về cơ chế". **M1 (liveness):** đuôi `stepDown` chạy `finalize()` sau `await` không so `generation`/`moving`: roster đổi dòng thua trong ≤1,5 s close → thứ tự "đuôi stepDown rồi đuôi laneMoved" để lại `final=true, why=undefined` → 503 `transport_failed` kẹt, tick không re-arm. **M2 (test):** assert `closeUnconfirmed` ở test 23 tự rỗng (dòng hai chỉ dial khi có request). **M3 (chữ):** comment `dial()` "which revoked the holder's token" đọc như thể *check* thu hồi. **Sửa r8c (controller):** M1 — `stepDown` giữ `generation` trước `await`; sau `await` nếu `moving` hoặc `generation` đổi thì return (move sở hữu dòng; đuôi `laneMoved` tự đóng master và nói lý do), nhánh không có move tự đóng **đúng master mà dial này đã dựng** (`raised`) để không rò tới tick idle; **test 28** (thứ tự thuận: stepDown xong trước, move sau) + mutant `stepDownTailNoGuard`. M2 — test 23 giữ close của teardown holder (stub `closeSlotsWithinGrace`), gọi `endpoint(dupB)` ngay trong cửa sổ đó → 503 `duplicate_machine`, masters vẫn 1, rồi thả → holder xuống, `closeUnconfirmed` không đổi. M3 — sửa chữ. **Review r8c** (`glm-5.4`, advisor `a657c1c0`, workflow `d4bb74e1`, request `3313795b`, pane `w8:p5V`; reply 3 539 ký tự): **0 block / 0 major / 2 minor + 2 nit**, "không đáng chặn commit WIP". Controller đối chiếu mã: **m1** — nhánh "không có move" đóng master *hiện tại* của dòng, không fence theo master stepDown đã dựng; kịch bản của advisor (dial mới lên `connected` trong lúc close còn treo) **không tới được** vì `machine.connecting` chỉ xoá khi chính dial đó kết thúc (`connect()` trả lại đúng promise đó), nhưng fence là quy ước của file → đã áp dụng (`raised`); **không có mutant riêng vì tương đương trong mọi trạng thái tới được** (bất biến: `connecting` chặn dial mới cho tới khi dial cũ trả về). **m2** — test 28 chỉ đo một thứ tự; thêm **test 29** (thứ tự ngược: move sang **máy thứ hai** xong trước — binding cũ phải reset theo §4.4 và `sessionHint` đổi theo máy kia — rồi close của stepDown mới trả về; assert đồng bộ ngay sau `await aDial`: `state=disconnected, why=undefined, final=false`; dòng dial máy mới, đọc 200, masters = 2). **n1** — `closeUnconfirmed` đếm thừa khi hai `/hg/close` của một token chồng nhau (move đè lên stepDown): ghi nhận, chưa sửa (số đo, không hành vi). **n2** — (a) chữ rác trong docstring `statusOf` đã sửa; (b) đúng và thật: `watchBindings` re-pin dòng đang step-down không tăng `generation` → đuôi `stepDown` đóng dấu lại `duplicate_machine` với `duplicateOf` = key cũ → `rearmDuplicate` đo theo key cũ, kẹt chừng nào dòng kia còn giữ máy cũ. Sửa: `rearmDuplicate` đo theo **binding hiện tại nếu có, không thì theo key vừa bị từ chối** — bản đầu "không binding → re-arm" đỏ đúng ở lượt chẩn đoán: dòng bị từ chối ở pre-check chưa từng bind (binding chỉ đặt trong `handshake()`), nên mỗi request của nó quay lại dial (test 23: 44 ≠ 43 kết nối) → sửa lại; thêm **test 30** (flow thật: worker của máy 1 được re-key — cài lại, `authorized`/`authorized2` ghi lại — dưới chân step-down đang đậu, operator re-pin binding của dòng thua sang key mới; sau close dòng đó phải dial lại và đọc 200) + mutant `rearmByStaleKey`. Lượt chẩn đoán theo pattern `^S lifecycle|review r8c` khớp **tên đầy đủ** nên là chạy nguyên file: lần 1 đỏ 3 (test 23 hồi quy n2; test 29 `refused` vì `sessionHint` chưa đổi theo máy mới — đúng thiết kế C1), lần 2 **32/32**; tsc 532 = nền. Mutant 12 (thêm `rearmByStaleKey`). **Chain:** sau lượt 6 đã ghi ở trên: lượt 7 (02:27Z, carrier `decf0cac…`) dừng sau 33 s theo PID `1430457` (lần 14) để thêm đóng master trong nhánh return; lượt 8 (02:29Z, carrier `cda91cca…`) base **30/30**, `stepDownMarksLate` đỏ đúng chỗ (24 + M11 dây chuyền), dừng 02:37Z theo PID `1438230` (lần 15) vì r8c đổi carrier; script chẩn đoán sai pattern dừng theo PID `1508609` (lần 16); sau mỗi lần 0 bwrap, 0 tiến trình fixture. Kết quả các lượt dừng không vào evidence. Lượt 9 (02:51Z) trên cặp đóng băng carrier `40af37f2…`, lifecycle `f42aef7c…` (32 test): base **32/32**; **12/12 mutant đỏ đúng chỗ** (`stepDownMarksLate` → 24; `noPreCheck` → 23; `noPostCheck` → 24+28+29+30; `noRearm` → 23+30+M11; `noTickRearm` → 23; `holderCountsFinal` → 25; `finalizeNoMasterClose` → 21+23+24+25+26+28; `stepDownTailNoGuard` → 28+29; `holderSkipsDisabled` → 23; `droppedRowKeepsBackoff` → 27; `rearmIgnoresHolder` → 23+30+M11; `rearmByStaleKey` → 30+M11), đối chứng dương khớp mỗi lượt, sót 0. **Battery r8c đầu tiên (03:47–04:29Z):** carrier **57/57 ×3**, worker **27/27**, gate **130/130, 130/130, 127/130** — lượt 3 đỏ ở **đuôi test 30** (lane Web không về 200 trong 30 s) và M11 kéo theo 403; `fork_check_rc=1` — manifest fork chưa sinh lại sau khi `MachineSidebar.tsx` đổi chữ `duplicate_machine` (các battery r8 trước đều dừng trước bước này); full suite 699: 679/11/9 — ngoài các file được kiến còn **8 đỏ do môi trường**: Pi **1.7.0** cài 30/11 09:16 (+07, sau battery r7g) bỏ `setEnableInstallTelemetry`, thí nghiệm `pi-worker` chọn release mới nhất nên gãy `pi-worker` (7) và `pi-receipt-gate` (1) — xác nhận **cùng lỗi trên checkout chính `5fa96e8` không có delta**; ngoài bwrap 10/10; tsc 532; patch 0014 `7c894141…`, chuỗi `4265b4be…`. **Truy test 30:** năm lượt chẩn đoán dưới tải của gate (bản sao tạm có timeline, không tracked, đã xoá) đều xanh, với hai dấu vết lành tính của request đầu sau `{}`: 403 orphan nhất thời rồi 200 ở ~1,5 s, hoặc 503 `transport_failed` rồi 200; cơ chế của lượt xấu lột ra bằng đọc mã: tick áp dụng `{}` **giữa** hai bước của đường orphan — phát hiện lệch key khi dòng còn bind key cũ → `await closeMaster()` (dưới tải kéo dài) → trong lúc chờ, tick đọc `{}`: `machineKey = undefined` nhưng `final` chưa đặt nên không có gì để re-arm → đường orphan tiếp tục `finalize("not_granted")` → **403 vĩnh viễn** vì `{}` đã tiêu thụ và file không đổi nữa. Đó là **lỗi của carrier** với mọi sửa `bindings.json` rơi vào cửa sổ đóng master của một orphan, không phải lỗi test. **r8d:** helper `orphan()` — đóng master rồi chỉ ghi verdict khi dòng **còn** mang đúng binding đã đo; cả hai chỗ lệch key gọi helper (một cơ chế); ở `dial()`, khi verdict không được ghi thì `retry(transport_failed)` và trả `undefined`; unit test đọc nguồn (hai chỗ lệch key, hai lời gọi `orphan()`, không chỗ nào `finalize("not_granted")` ngay sau `await closeMaster`); **test 31** xác định: mis-pin binding sang key không máy nào giữ → lần dial kế orphan, giữ `closeMaster` thứ hai của dòng, ghi `{}` trong cửa sổ, thả → dial trả 503 `transport_failed`, dòng không `final`, request kế bind lại và đọc 200; mutant `orphanOverwritesReset`. Manifest fork sinh lại từ dist của battery (1 536 dòng, 58 dòng đổi theo bundle). Quick r8d: tsc 532, unit 17/17, lifecycle **33/33**. Dừng theo PID trong vòng này: lần 17 `2339936` (script chẩn đoán, sau khi đã có giả thuyết). Lượt 10 (05:05Z, cặp `98a09481…`/`34df33c1…`): base **33/33**, rồi **dừng theo PID (lần 18, `2464687`, 05:10Z)** để áp review r8d. **Review r8d** (advisor `zai/glm-5.4:max`, worker `ceef808a…`, pane `w8:p5W`; reply 3 186): **0 block / 1 major / 2 minor**, "không đáng chặn commit WIP". **M1** site 2 (đọc lại descriptor của `handshake()`): khi fence trả false không `retry`/`mark` → master đã đóng mà `state` vẫn "connected" → `endpoint()` bỏ qua `connect()`, `tock`/`watchConfig` bỏ qua, không timer → 503 mãi, `statusOf` nói "connected" (trái C9). **m1** fence chỉ so binding: roster move dưới cửa sổ (`generation` đổi, `final = false`) vẫn bị `finalize(not_granted)` ghi đè — cùng lớp M1 của r8b. **m2** test 31 giữ close **trước** prologue đồng bộ nên tick còn thấy master → chạy thêm nhánh đóng; cuối vẫn đúng nhưng chứng minh ít hơn tên. Controller đối chiếu mã: cả ba đúng. **r8e:** `orphan(machine, bound, generation)` — sau đóng master: đang move hoặc `generation` đổi → trả false, không `retry` (move sở hữu dòng); binding đổi → `retry(transport_failed)` **trong helper** rồi trả false (một cơ chế cho cả hai site, site 1 bỏ `retry` riêng); test 31 giữ close **sau khi đóng thật** + assert master đã mất và reset không đóng thêm gì; **test 32** (move dưới cửa sổ: dial trả 503 `transport_failed`, dòng không `final`, không `not_granted`, dial lại 200); **test 33** (site 2 dựng tất định: slot đến hạn + descriptor tiêu + mis-pin đồng thời bộ nhớ và file → refresh đi đường orphan, giữ close, ghi `{}`, thả → refresh tiêu, dòng không "connected", có `retryTimer`, bind lại 200); unit test đọc nguồn theo chữ ký mới; mutant `orphanOverwritesReset` (kim lại theo fence mới), `orphanIgnoresMove`, `orphanNoRetry` → **15 mutant**. Quick r8e: tsc 532, unit 17/17, lifecycle **35/35** (lượt chạy đầu 33/35: test 32 đỏ vì **tiền đề test sai** — sau move, binding vẫn là mis-pin của operator nên lần dial kế đúng là orphan `not_granted` theo §4.4; test phải để operator reset `{}` rồi mới kỳ vọng dial lại; carrier không đổi). Lượt 11 (05:28Z, cặp `58ec3856…`/`c7a89fff…`): base 35/35 rồi **dừng theo PID (lần 19, `2598000`, 05:34Z)** để áp review r8e. **Review r8e** (advisor `zai/glm-5.4:max`, worker `41c3c6da…`, pane `w8:p5X`; reply 3 377): **0 block / 0 major / 2 minor + 2 nit**, "không đáng chặn commit WIP"; reviewer tự kiểm (a) bước 2 không kẹt site 2 vì tail `laneMoved` luôn `mark(disconnected, why)`; (b) `retryTimer` chỉ bị xoá có chủ đích, `connect()` coalesce; (c) reset rồi re-pin cùng key → `not_granted` là đúng (key của operator sai); (d) `EXEC_BUDGET=2` nên exec thứ hai của test 33 đi qua `orphan`, không qua nhánh budget. **m1** test 31 xanh cả với mutant `orphanNoRetry` (chỉ test 33 giết): `endpoint()` tự trả `transport_failed` khi `why` undefined → giá trị của `retry` ở site 1 chưa được assert. **m2** `orphanAt > 0` chưa chứng minh close giữ là của orphan — `retryAfterFailure` (exec lỗi thoáng qua) cũng `await closeMaster` trước và cũng bị giữ. **n1** test 32 nên pin `state`/`why` (controller đối chiếu: tail `laneMoved` ghi `transport_failed` cho dòng còn bật — không phải `undefined` như reviewer đoán). **n2** `retry()` không kiểm `enabled`: roster drop + `{}` cùng cửa sổ → dòng đã `retire` bị ghi "reconnecting" (lành — `connect()` từ chối — nhưng chữ sai). Controller đối chiếu mã: cả bốn đúng; drop không tăng `generation` nên guard `enabled` là cơ chế riêng, có mutant diệt được. **r8f:** `orphan()` thêm `if (!machine.enabled) return false` sau fence move; spy `internals.orphan` đếm và assert `entered === 1` tại mốc giữ ở 31/32/33; test 31 assert `why === "transport_failed"` và `retryTimer` đã đặt; test 32 pin `[final, state, why] = [false, "disconnected", undefined]` (tail `laneMoved` ghi `why` rỗng — reviewer đúng n1); **test 34** (drop + `{}` dưới cửa sổ: dial trả 403 `not_granted`, `[why, retryTimer] = ["not_granted", undefined]` — `state` không pin vì `dial()` ghi "reconnecting" khi bắt đầu và `retire()` chỉ ghi `why` cho dòng không connected, có từ trước: residual cosmetic, dòng đã rời roster, `endpoint()` vẫn dial khi roster thêm lại; masters 0); unit regex thêm dòng guard; mutant `orphanDroppedRetries` → **16 mutant**. Quick r8f (hai lượt đầu 32/36 rồi 33/36 — đều lỗi **của test**, carrier không đổi: pin `why` của move (reviewer đúng n1: tail ghi `undefined`), dial của dòng bị drop trả **403** `not_granted` chứ không 503, và `state` của dòng drop-giữa-dial còn "reconnecting" trên mọi đường — có từ trước, ghi residual): tsc 532, unit 17/17, lifecycle **36/36**. Lượt 12 (05:51Z) dừng ngay theo PID (lần 20, `2730493`) để áp hai nit của review r8f. **Review r8f** (advisor `zai/glm-5.4:max`, worker `51d54369…`, pane `w8:p5Y`; reply 3 565): **0 block / 0 major / 1 minor (có sẵn, ngoài delta) / 3 nit**, "không đáng chặn commit WIP"; reviewer tự kiểm guard `enabled` đúng và đủ trong phạm vi helper (chỉ drop không tăng `generation`; disabled-in-roster và drop-đang-move đều dừng ở fence move; drop + thêm lại trong cửa sổ → fence move → `endpoint()` dial lại), test 34 không rỗng và là nơi diệt mutant (`retry()` chạy đồng bộ trong helper trước khi dial resolve), `state` "reconnecting" là residual có sẵn, vô hại. Nit n1 (chuỗi diagnostic 403) và n2 (assert `closes === 1` trước dial ở test 34) đã sửa — chỉ test. **M residual (r9):** cùng lớp n2 còn ở các cặp `await closeMaster(); retry()/finalize()` khác (`:1139` EXEC_BUDGET, `:1159`, `:1069`, `retryAfterFailure`) — drop rơi vào cửa sổ close → `retry()` ghi chữ và timer cho dòng đã `retire` (cosmetic: `connect()` từ chối, `holderOf` bỏ qua); đề xuất guard `enabled` ở đầu `retry()` + mutant; **ngoài phạm vi:** `retire()` không fence master cũ — drop rồi thêm lại trong `CLOSE_GRACE_MS` thì tail `closeMaster` có thể giết master mới, tự hồi phục ở request sau. Theo luật dừng (0/0, minor còn lại là lớp có sẵn): **vòng review r8 khép ở r8f**; hai ghi chú trên vào backlog r9. Lượt 13 trên cặp đóng băng carrier `873ab89e…`, lifecycle `c3584750…` (36 test): base **36/36**; **16/16 mutant đỏ đúng chỗ**: `stepDownMarksLate` → 24; `noPreCheck` → 23; `noPostCheck` → 24+28+29+30; `noRearm` → 23+30+31+32+33+34+M11; `noTickRearm` → 23; `holderCountsFinal` → 25; `finalizeNoMasterClose` → 21+23+24+25+26+28; `stepDownTailNoGuard` → 28+29; `holderSkipsDisabled` → 23; `droppedRowKeepsBackoff` → 27+34; `rearmIgnoresHolder` → 23+30+31+32+33+34+M11; `rearmByStaleKey` → 30+31+32+33+34+M11; `orphanOverwritesReset` → 31+33; `orphanIgnoresMove` → 32; `orphanNoRetry` → 31+33; `orphanDroppedRetries` → 34+M11; mỗi lượt đối chứng dương khớp (sha carrier nhìn từ trong bwrap = sha overlay), sót 0, tự thoát. **Battery r8f:** (cây đóng băng carrier `873ab89ef9f55554…`, lifecycle `c3584750bcf2650f…`) carrier 4 file 62/62 / 62/62 / 62/62 (fail 0); worker **27/27**; gate 12 file 135: 135/0/0 / 135: 135/0/0 / 135: 135/0/0 và ×1 với dist tự build từ cây này (135/135, 1536 file); full suite bwrap **704: 684/11/9** — 11 đỏ: `agents-plugin-e2e` (đỏ ở base), `cloud-release` + `npm-pack-boot` (git identity → ngoài bwrap **10/10**), và **8 do môi trường** (Pi 1.7.0 cài 30/11 bỏ `setEnableInstallTelemetry`: `pi-worker` ×7, `pi-receipt-gate` ×1 — đỏ cả trên `5fa96e8` không delta); tsc **532** = nền (0 mới/0 mất; carrier 0, `src`/`bin` 0, `machines.ts` 17 = 17); manifest rc 0/0 + fork build rc 0 trong bwrap; cây không đổi sau build; patch 0014 **`fc81ab0789b6c9aa…`** (9 file), chuỗi 14 patch **`74b1d177fcd9eb3a…`**, 0013 `f1adba219ba72d8c…` nguyên byte; production nguyên vẹn (`MainPID=2690515`, `NRestarts=0`, health 200, con Ovis PID 3217516); 0 tiến trình fixture sót.

**Nhật ký v1.26 (29/11/2026):** review r5 (`glm-5.4`): sản phẩm 0 block/0 major/5 minor, test 1 major — controller đối chiếu đủ 6 finding đều hợp lệ.
P3b-r6 (Terra) treo 2 giờ 15 vì timeout tính bằng giây + runner không thoát khi fail giữa chừng; operator cancel trong pane, worker tự chạy nốt và xong.
Controller tự đọc delta (+60/−28 ở carrier, `machines.ts` await), tự chạy lại toàn bộ cổng (số liệu §16) — khớp worker; bổ sung §10 (timeout, fail phải thoát).
Review r6 (`glm-5.4`): **0 block/0 major**, 4 minor (3 khe test + 1 đường reject của `stop()`) + 1 tồn dư ngoài delta — controller đối chiếu đủ, đều hợp lệ.
Chưa commit P3b; chờ operator chọn sửa minor trước hay commit trước.

**Nhật ký v1.25 (29/11/2026):** P3b-r4 (Terra) tự dừng và khai hai vi phạm nhỏ của chính mình (vendor replay bằng Node ngoài bwrap, assertion in token giả);
P3b-r5 (Terra) dừng quá thận trọng vì hiểu sai §10 với `process.kill(pid, 0)` và `.kill()` trên handle con; **controller tự sửa C3** trong worktree
(`laneMoved` giữ master cũ cho `/hg/close` trong `CLOSE_GRACE_MS`, thêm `counts.closeUnsent`, subtest "C3 move") và tự chạy toàn bộ cổng, gồm hai manifest
và fork dist **trong bwrap** (số liệu ở §16). Patch 0014 sinh lại (`66228acc…`), chuỗi 14 patch `8f49efb7…` = evidence. Chưa review r5, chưa commit P3b.

**Nhật ký v1.24 (29/11/2026):** P3b vòng 1 (Terra, đọc), vòng 2 (`glm-5.3`, vòng đời), review `glm-5.4`, r3 sửa 2 major + 6 minor; controller kiểm r3 (số liệu ở §16);
ghi nhận vi phạm tiến trình lần ba và bổ sung §10. Chưa commit P3b; chờ gate ×3 + full suite nền và review delta r3.

**Nhật ký v1.23:** operator duyệt cả ba đề xuất (commit, incident log, P3b) kèm dọn subagent trước. P3a commit `7991d7941b2a`; năm pane worker/shell đóng sau khi
đối chiếu PID; incident log ghi riêng; P3b giao cho `glm-5.3` trên cây đã commit.

## 1. Kết quả cần đạt và giới hạn

**Đạt khi** người dùng mở Herdgate Web và thao tác trên **cùng phiên Herdr thật** của một máy bằng giao diện Ovis đang có
(máy → workspace → tab → pane → agent/terminal), qua ba đường **Local**, **SSH trực tiếp**, **Herdgate Relay**, với quyền
theo máy, không làm đổi lưới TUI native, và worker do Herdgate quản lý. Không đổi bố cục/luồng UI; chỉ thêm dòng trạng thái
và thông điệp theo mã lỗi cho máy Herdgate (C10). Không thêm API sản phẩm mới cho trình duyệt ngoài trạng thái vận hành.

**Không thuộc mốc đầu:** viết lại chat theo transcript, thẻ approval, Files/Git, Usage, push (carrier mang cả hợp đồng Ovis
nên các nhóm này *đi qua* nhưng không được tính là đã nghiệm thu ở đây). Cài/nâng cấp worker **từ phiên Web** (bỏ hoàn toàn,
C1-15). Không phục hồi F6b (cây tên, snapshot một lần, TUI nhúng). Không giải quyết "resize theo focus cho Web Drive" (đang
gác) — chỉ giữ bất biến "Web không giành lưới". Không đụng Legacy PWA, `/admin`, Herdr App Mod. Không đổi pairing, DNS,
Access, tunnel, SSH-leg ngoài đúng những gì §5 yêu cầu và có rollback.

## 2. Baseline — sự thật đã đọc trên `5fa96e8`

- **Lane Herdgate của fork Ovis**: `frontend/ovis/server/index.ts:312` ép `{ terminalAttach: false, sidecar: false }`.
  `server/fork.ts`: `ForkLane = "herdgate" | "pristine"`; `forkEntry` **từ chối khởi động** khi lane Herdgate nhận
  `profile: "machine"` hay bất kỳ option nào trong `CLOUD_OPTIONS` (`fork.ts:124-140`) — gồm cả `bridgeOnly`, `relay`,
  `registerBridge`, `herdrProfiles`. `core/status.ts:604`: lane Herdgate chạy `MachineManager` với `remote: false` và
  profile state "absent"; `:607`: `watchHcMachines` **không** có guard lane. `dispatch.ts:611`: `bridge_only` 404 khi
  `machines` tắt. `REMOTE_MACHINE` trả 410 với `/api/machines/<id>/…` trừ `events`, `local`; `RETIRED_MACHINE_CONTROLS`
  gồm `install`, `update`, `update-all`, `setup`, `runtime`…
  → Hệ quả: **worker không thể chạy dưới lane Herdgate hiện tại**; cần hợp đồng C12.
- **Máy xa của Ovis upstream** (đã vendor, bị lane từ chối): `server/remote-entry.ts` chạy bridge
  `createServer({ port: 0, hostname: "127.0.0.1", token, machines: false, bridgeOnly: true })`, yêu cầu `protocol ≥ 22`.
  `server/ssh.ts`: một OpenSSH master (`-M -N -T`, `ControlPersist=no`, `ExitOnForwardFailure=yes`) và một forward
  (`forward`, `forwardSocket`); không có `-F`; tắt `ForwardAgent`, `PermitLocalCommand`, `ClearAllForwardings`; host key qua
  `learned_hosts` riêng; **exec dùng để cài, kiểm, chạy và dừng bridge — không dùng cho RPC**. `server/relay-pc.ts`: forward
  loopback cho máy một endpoint `{ url, token }`. `server/machine-api.ts`: `handleMachineRequest(…, readOnly, …)`,
  `MACHINE_PROXY_PATH`, `nonCanonicalPath`, ngân sách events 4/32/64 MiB. `server/machines.ts`: `endpoint(id)`,
  `trackTerminal(id, close)`; id của máy lưu trên đĩa phải khớp `^[a-f0-9-]{36}$` (`:499`); `verify()` từ chối bridge lệch
  `bundle_version`/`socket` (`:2082-2088`).
- **Nhận dạng bridge của upstream** (`server/bridge.ts:41-51`): `{ pid, bridge_protocol, bundle_version, socket_path,
  socket_id: "<dev>:<ino>" của socket Herdr, herdr: { protocol } }` và health trả `web_ui.boot_id` (`machines.ts:2391`).
  `socket_id` chứng minh *cùng daemon đang sống*, không phải id máy lâu dài.
- **Herdr 0.9.5**: `SessionSnapshot` chỉ có `version`, `protocol` (`api/schema/session.rs:9-24`); không có id server trong
  API. `herdr machine list --json` = đăng ký phía client `{id, label, target, session, enabled, selected}`; tài liệu ghi rõ
  "SSH credentials and key material remain owned by OpenSSH" (`cli/machine.rs:22-32`).
- **Mux của Ovis** (`shared/relay-mux.ts`, `relay-mux-engine.ts`): frame 16 KiB, `REQUEST_HEADERS`, `LIMITS_V1`,
  `encodeFrame/decodeFrame`, `HttpStream`, `WsStream`. Spec này tái dùng **codec và giới hạn**, không tái dùng xác thực/
  pairing/account của relay Ovis.
- **Gate** (`src/protocol/envelope.ts`, `src/cloud/gateway.ts`): envelope v1 **chỉ text** (binary → 1003) và **chấp nhận
  trường lạ**; `maxPayload` 256 KiB mọi leg; bucket 60 msg/s, burst 120 tính trên **mỗi kết nối**, quá → **đóng 1008 cả
  kết nối** (`:549-560`, `:584`, `:596-600`); `sendText` **terminate socket** khi `bufferedAmount + size > 1 MiB`
  (`:417-424`) — phía agent nghĩa là rớt publisher; **một agent mỗi phòng** (`agentByRoom`, `:1015-1022`); thiết bị thuộc một
  phòng, `pair.begin` chỉ bằng account token (`:1025-1034`). Chiều thiết bị → agent: `frame` thô. Chiều agent → thiết bị:
  `frame` **luôn vào room stream có phát lại** (`streamEmit`, `:645-667`, `:345-366`: 120 s/256 KiB **mỗi phòng, chung mọi
  thiết bị**, frame > 256 KiB tạo "hole"), **trừ** payload có `op` bắt đầu bằng `ssh.` (thô); thiết bị hello có `resume` nhận
  lại đuôi (`:965-1008`). Publisher gửi mọi op trên **một** `ws` (`plugin/server/index.mjs:530-537`), xử lý frame **song song** (`:696`),
  gửi `e2e.ready`/`e2e.reply` thô không cờ (`:507`, `:752`), quạt `view` tới mọi thiết bị sau mỗi `room.update`
  (`:556-563`); SSH-leg flush 20 ms/kênh, tới 3 kênh (`ssh.mjs:31`). Chân thiết bị cũng có bucket riêng
  (`gateway.ts:879-898`). `MAX_CHANNELS_PER_DEVICE = 3` là của SSH exec qua Gate — không dùng.
- **Độ trễ đã đo** (`docs/research/2026-11-24-connectivity/PERF-REVIEW.md`): Gate → publisher laptop ≈ 100 ms **một chiều**
  (`:45`); RTT trên kết nối giữ mở p50/p90/max = 182/421/915 ms giờ bận, 144–156/163–171/265–272 ms giờ vắng (`:29`); gọi mới
  qua alias SSH 2,24–5,04 s, `ControlMaster` còn giữ 0,40–0,42 s (`:30-31`). Số "bootstrap 3 phiên 9–30 s" là phép đo khác
  (spec native-remote đã rút). Mirror Ovis: 80 ms active/400 ms idle/15 ms echo (`mirror.ts:20-22`), `KEY_SETTLE_MS = 40`.
- **Deployment hiện tại (đo 27/11)**: Gate nghe `127.0.0.1:8833` **cùng máy với Web host**; publisher dùng URL công khai
  `https://gate.phuongnb.io.vn`. Sửa mã Gate là rollout riêng trên máy này, không phải việc "chỉ frontend".
- **E2E** (`plugin/server/e2e.mjs`): Noise_XX, `{ op: "e2e", n, c }`; mất nonce/lỗi giải mã làm sập phiên (`index.mjs:522`).
- **Web host** (`src/frontend/`): supervisor spawn **đúng một** con Ovis (`supervisor.ts:33`), `MAX_RESTARTS = 5` (`:13`);
  env allowlist; `HERDGATE_FORK=ovis-local-only`; secret handoff 0600; 41280/7391; phiên idle 30 phút, tuyệt đối 8 h;
  catalogue F6a chỉ giữ `{id băm, label, enabled}`.
- **Test**: `test/frontend-native-geometry.test.ts` **skip** (và `node --test` vẫn trả 0) khi thiếu `TEST_HERDR_BIN`,
  `HERDGATE_FRONTEND_TEST_OVIS_DIR`, `TEST_HERDR_BROWSER=1`. Trong repo **không có** fixture OpenSSH `sshd` nào; các
  `test/ssh*.test.ts` kiểm sshd của Gate (ssh2).
- **Review sâu 27/11** trong vùng ảnh hưởng: CRIT-1, CRIT-2, CRIT-3, HIGH-3, HIGH-7/10, HIGH-14/15/16, MED-19.

## 3. Thuật ngữ

- **Web host**: máy chạy `herdgate frontend` (proxy + supervisor + server Ovis). **Máy đích**: máy có phiên Herdr cần phục vụ.
- **Worker**: server Ovis fork chạy trên máy đích, vai "worker" theo C12. **Carrier**: thứ cho ra một endpoint `{url, token}`
  trên loopback của Web host trỏ tới worker (Local/SSH/Relay).
- **Publisher**: plugin Herdgate trên máy đích nối outbound tới Gate. **Trần vai**: mức cao nhất chủ máy cho phép Web host
  làm trên máy đó. **Grant**: mức phiên Web host được dùng với máy đó.
- **Phiên Herdr dùng một lần (fixture)**: session Herdr riêng với `HOME`/`XDG_*` cô lập, không phải session của người dùng.

## 4. Kiến trúc đích

### 4.1 Nguyên tắc

1. **Một giao diện, một hợp đồng.** Trình duyệt chỉ nói với Ovis; Ovis nói với máy xa đúng như upstream. Herdgate không
   định nghĩa lại API của Ovis.
2. **Một điểm thay thế.** Mọi đường cho ra endpoint `{ url, token }` trên loopback; downstream (`machine-api.ts`, WS,
   events) không biết đường nào.
3. **Worker là ảnh fork cùng build**, không có quyền nào vượt phiên Herdr của chủ máy.
4. **Vai do đích chốt.** Web host chỉ *xin* vai; trần vai do chủ máy đặt ở máy đích; Gate (Relay) có scope riêng. Không bên
   gửi nào tự gắn nhãn vai được tin (C1-01).
5. **Fail-closed hai đầu.** Thiếu grant, thiếu marker, lệch build, thiếu E2E (Relay, `act`) → từ chối, không hạ cấp im lặng.
6. **Không phát lại thao tác ghi.** Frame carrier được Gate định tuyến **thô** như `ssh.*` (không vào room stream); thiết bị
   carrier **không bao giờ** gửi `resume`; mọi lần nối lại = đóng hết stream rồi đọc lại trạng thái.
7. **Không mở chuyển tiếp tùy ý.** Không CONNECT, không exec mới cho RPC, không forward tới đâu khác endpoint worker.
8. **Không cài/nâng cấp từ phiên Web.** Worker do chủ máy chạy dưới trình giám sát; quản lý chỉ bằng CLI của operator.
9. **Đo trước, kết luận sau.** Nhãn **[chưa kiểm]** phải có số ở P1 trước khi merge mã dựa vào nó.
10. **Máy thật chỉ ở P6**, có sự đồng ý của chủ máy trong evidence, có rollback.

### 4.2 Thành phần

| Thành phần | Nơi | Mới/sửa | Việc |
|---|---|---|---|
| Vai worker trong lane Herdgate | patch `0011`: `server/fork.ts` (marker thứ hai, C12) | mới (nhỏ) | cho phép **duy nhất** cấu hình bridge của worker dưới cùng bộ guard đã retire |
| Worker entry | ảnh `frontend/ovis`, entry theo mẫu `remote-entry.ts` | mới (nhỏ) | `machines:false`, `bridgeOnly:true`, `terminalAttach:false`; endpoint + token + health |
| Quản lý worker | `src/worker/*.ts`; `herdgate worker <install [--allow <watch\|drive>] [--rotate-token]\|status --json\|run --session <id> [--supervise]\|stop\|allow <watch\|drive>>` | mới | vòng đời, swap build, trần vai; `install` sinh `machine_key`, chọn cổng cố định, ghi descriptor và in dòng `authorized_keys`; `run` chỉ đọc `token`/`allow`, không có `--allow`; không đụng daemon Herdr |
| Carrier (cả ba đường) | patch `0011`: `frontend/ovis/server/herdgate-carrier/*.ts` | mới | SSH master + forward; client Gate + E2E + mux; endpoint loopback; đặt trong tiến trình Ovis con như `relay-pc.ts`/`ssh.ts` của upstream |
| Roster + grant | patch `0011`: `machines.ts`, `core/status.ts`, `dispatch.ts`; `src/frontend/machine-grants.ts` (+ CLI) | sửa hẹp + mới | nạp máy từ registry Herdgate; grant do operator ghi, mặc định `none` |
| Carrier Relay — máy đích | `plugin/server/worker-service.mjs`; op mới ở `plugin/server/index.mjs` | mới | giám sát worker, kết thúc mux, allowlist, trần vai |
| Gate | `src/cloud/gateway.ts` | sửa hẹp | lớp tốc độ theo byte cho carrier, backpressure, bảo vệ socket agent (C4) |
| UI trạng thái | patch `0011`: `MachineSidebar.tsx`, `shared/*` | sửa hẹp | dòng trạng thái + thông điệp theo mã (C10) |
| Kiểm chứng | `test/parity-*.test.ts`, `scripts/frontend/parity-*.mjs`, `experiments/ovis-fork/evidence/parity-*.json` | mới | §8 |

### 4.3 Ba đường

| | Local | SSH trực tiếp | Herdgate Relay |
|---|---|---|---|
| Máy local được phục vụ thế nào | **đường trực tiếp hiện có** (một con Ovis, socket Herdr local) — không có worker thứ hai trên Web host, **không có bắt tay, không có token phiên carrier**; vai = grant của phiên Web (`x-herdgate-access`), thu hồi = logout; danh tính L = `session` + `socket_id` của socket Herdr mà host phục vụ. Worker cùng máy (unix socket, C1) chỉ là **fixture kiểm thử** của P3/P4, không phải đường sản phẩm | — | — |
| Worker do ai chạy | — | chủ máy đích: `herdgate worker run --supervise` hoặc unit systemd --user. **Bắt buộc có trình giám sát** | publisher trên máy đích với `HERDGATE_WORKER=1` |
| Carrier | — | một SSH master + một forward tới endpoint worker | một stream dịch vụ: Web host (thiết bị của phòng) ↔ Gate ↔ publisher |
| Xác thực | secret handoff hiện có | cấu hình SSH riêng của Herdgate (C3), khoá do operator cấp, host key do operator ghim | `deviceSecret` của Web host cho phòng đó + trần vai ở đích + E2E |
| Thiết bị ở Gate | — | — | **một thiết bị Web host mỗi phòng/máy**; đăng ký do operator bằng account token **ngoài** Web host (CLI), chuyển `deviceSecret` vào file 0600 một lần |
| Khi thiếu | service `starting` | `not_granted` (không nối) / `worker_absent` (không nối, dứt điểm — M11) / `worker_starting`, `stopping` (trình giám sát còn: nối lại theo backoff C8) | `not_paired` / `offline` / `worker_absent` |

Dòng M17–M19 với Local: "worker" là con Ovis của supervisor — M17 = trạng thái `/herdgate/health`, M18 = supervisor khởi động
lại con (test có sẵn `frontend-service-supervisor.test.ts`), M19 = quy trình rollout frontend đã có (dùng lại evidence
rollout, không chạy lại).

### 4.4 Roster, danh tính, chọn đường

- **Danh tính do worker khai** trong bắt tay (C2): `machine_key` (UUID do worker sinh một lần, lưu 0600 trong state của
  worker), `session` (tên phiên Herdr, hoặc băm đường dẫn socket khi là phiên mặc định), `socket_id` (`dev:ino` của socket
  Herdr — bằng chứng "cùng daemon đang sống"), `herdr { version, protocol }`, `worker_build`, và `host_key` của publisher khi
  qua Relay. Niềm tin vào danh tính đến từ **kênh** (khoá SSH, host key publisher, E2E), không từ chính chuỗi id. **Local:** không có
  bắt tay; danh tính L = `session` + `socket_id` của socket Herdr mà host phục vụ (M01 L đo hai giá trị này khớp `herdr status`).
- **Một lane sống cho mỗi `machine_key` mỗi Web host (r8, 30/11 — chốt §12 theo phương án (a)):** worker khoá slot theo
  `(machine_key, caller, role_granted)` với `caller` cố định của đường SSH và lát cắt đọc luôn xin `watch`, nên hai dòng roster của cùng một host trỏ
  tới cùng một máy đích (hai tên của một máy) sẽ thu hồi token nhau ở mỗi lần bắt tay. Carrier nhận diện theo **`machine_key` của descriptor** (không theo
  chuỗi target — hai alias của cùng một máy phải bị bắt): dòng đến sau bị từ chối `duplicate_machine` **trước** khi bắt tay (token của dòng đầu không bị
  đụng); nếu hai lane cùng bắt tay (cuộc đua) thì lane bind sau bước xuống ngay sau bắt tay, lane còn lại tự bắt tay lại sau đúng một lần 401. Mã là final
  cho tới khi **không còn dòng khác giữ máy** (dòng giữ bị gỡ khỏi roster, khoá, mất grant, mồ côi) — được đánh giá lại ở mỗi nhịp roster và ngay khi có
  request tới; khi đó dòng được nối lại bình thường. Dòng bị từ chối không tốn SSH thêm (final → không dial). Không đổi hợp đồng P3a.
- **id roster** = **UUIDv5** (namespace cố định của Herdgate) của `id` trong registry Herdr (`herdr machine list --json`), có **trước**
  bắt tay, qua cả regex lỏng `^[a-f0-9-]{36}$` của upstream (`machines.ts:499`) lẫn regex chặt của guard C12 (P1 `fork.ts`
  `MACHINE_UUID`: version 1–8, variant 8/9/a/b — id lát cắt sha256 kiểu `herdrMachineId` của upstream chỉ qua với xác suất 1/8, và
  sha256-64 của `machine-catalog.ts` không qua). `machine_key` **không** sinh id roster; nó được **bind** vào mục roster ở lần bắt tay
  đầu và mọi lần sau phải khớp, lệch → mồ côi. Nhãn hiển thị lấy từ `label` trong registry. Test: một id registry bất kỳ → id roster
  khớp cả hai regex. Roster chỉ nạp một lần mỗi nhịp, không hai exec `herdr machine list` mỗi 5 s như hôm nay (`machine-catalog.ts`,
  `herdr-profiles.ts`).
- **Grant:** khoá = id roster **+** `machine_key` bind sau bắt tay; grant có thể tồn tại trước khi có `machine_key` (mới thấy máy)
  nhưng chỉ hiệu lực khi bind khớp; `machine_key` đổi → grant mồ côi, fail-closed. **Local:** không có `machine_key`; grant = vai của
  phiên Web (`forward.ts` `x-herdgate-access`), thu hồi duy nhất là logout (đóng mọi stream, `session.ts`) — M12 L đo điều đó.
- **Nạp roster ở host:** lane Herdgate hiện truyền `herdrProfiles: undefined` (`index.ts`) và `forkEntry` từ chối option `herdrProfiles`
  (`CLOUD_OPTIONS`), nên `MachineManager` không có profile-state để `reconcile`. P2: host nhận `herdrProfiles` **chỉ đọc** catalog
  (`readHerdrProfiles` + profile-state không đụng khoá SSH, không reconnect, không setup); `remote:false` giữ; vòng `verify()` 5 s kiểu
  upstream không dùng cho roster. Mục roster ở sidebar không hiện Connect/Setup (hôm nay `action_required = "connect"` → 410).
  Ghi nhận, không đổi ở P2: con Ovis trên TCP loopback coi mọi tiến trình local là `drive` (`access.ts:395`).
- `socket_id` đổi = daemon Herdr đã khởi động lại: bắt tay lại, mã `session_gone` cho luồng cũ; không coi là máy khác.
- Mất state của worker (xóa thư mục, cài lại) → `machine_key` mới = máy mới; grant và mục cũ thành mồ côi, fail-closed;
  không tự gộp.
- **Gộp SSH + Relay** thành một mục chỉ khi `machine_key`, `session` khớp và `host_key` đúng pin. Không khớp → hai mục gắn
  nhãn đường. Không bao giờ gộp theo tên.
- **Chọn đường** theo cấu hình operator từng máy (`ssh | relay | auto`). `auto` ưu tiên SSH; chỉ chuyển khi chưa có stream
  nào mở; vai trên đường dự phòng **không cao hơn** vai máy đó có trên đường ưu tiên.
- Trình duyệt chỉ thấy: nhãn, đường, trạng thái, mã lý do, vai hiệu lực, và nhãn "plaintext" khi không có E2E.

### 4.5 Quyền theo máy

- **Trần vai** do chủ máy đặt ở máy đích bằng `herdgate worker allow <watch|drive>` (hoặc `install --allow`), lưu trong state worker; `run` không nhận `--allow`.
- **Grant** `none | watch | drive` do operator của Web host cấp (file 0700 hoặc CLI); trình duyệt không ghi được.
- **Vai hiệu lực từng đường** = min(vai phiên Web, grant, trần vai ở đích, scope thiết bị ở Gate nếu là Relay). **Đích tự
  tính** `role_granted` từ trần vai (và scope Gate) rồi trả trong `svc.opened`; downstream chỉ dùng giá trị đích trả.
- Các quyền độc lập: (1) Web host — vai phiên (proxy + Ovis `readOnly`); (2) máy đích — trần vai và vai đã cấp cho phiên
  carrier (publisher **và** worker, mỗi bên tự kiểm bằng cổng trần ở C12); (3) Gate — scope thiết bị (chỉ Relay), **do publisher thi hành** vì Gate không kiểm scope trên từng frame; publisher thu hẹp
`role_requested` theo scope Gate **trước** khi bắt tay với worker. Một thành
  phần Web host bị lỗi vẫn không vượt trần vai của chủ máy. **Đích không biết và không chịu trách nhiệm về vai phiên của
  Web host**: `role_requested` chỉ bị thu hẹp, không bao giờ được nới. Vì thế có hai quyền trên S, ba quyền trên R.
  M09 và M33 kiểm điều này bằng tích hợp, không chỉ đơn vị.
- `watch` không mở SSH. Thu hồi grant, hết phiên, Gate thu hồi thiết bị → đóng mọi stream của máy trong ≤ 5 s (M12, M13).
- Máy local: grant = vai phiên Web, không cần file.

### 4.6 Giữ phiên native

- Worker không bao giờ direct-attach. `test/frontend-native-geometry.test.ts` chạy với cả worker từ xa (M14).
- Không replay; sau khi nối lại chỉ đọc lại trạng thái; ghi chưa có xác nhận hiện "chưa xác nhận", không gửi lại.
- Máy offline, phiên không còn → đúng mã (C9), không tự thay phiên, không tự chuyển đường giữa phiên.

### 4.7 Vận hành worker

- Trạng thái: `absent | starting | ready | degraded | stopping | version_mismatch | refused | offline`. **Local:** supervisor chỉ có
  `ready | starting | degraded` (`supervisor.ts`); ở L `refused`/`version_mismatch` chỉ thấy là lý do thoát ("Ovis exited (code 1)") — health
  của Herdgate phải phân biệt được chúng khỏi `degraded` bằng mã thoát/lý do, nếu không M17 L chỉ kiểm được ba trạng thái.
- `version_mismatch` là trạng thái **dứt điểm**: không vòng thử lại 5 s kiểu `verify()` của upstream; chỉ hết khi operator
  nâng cấp một trong hai đầu.
- Nâng cấp/rollback (CLI của operator trên máy đích): **S** — một cổng cố định chỉ chứa một listener, nên thứ tự là **dừng bản
  cũ → khởi động bản mới trên cùng cổng**. `herdgate worker stop` ghi `stopping` vào descriptor → SIGTERM → chờ ≤ 2 s → SIGKILL
  (unit: `TimeoutStopSec=2s`). Trong khoảng trống `status --json` báo `stopping` rồi `worker_starting` (trình giám sát còn),
  carrier nối lại theo backoff C8 và **không** coi đây là `worker_absent`; M19 assert `ready` ≤ 10 s từ lúc bắt đầu. Token phiên
  mất theo bộ nhớ, bắt tay lại. **R** — publisher và worker cùng máy qua unix socket **đặt tên theo lần khởi động** (`sock-<started_at>`);
  bản mới trên socket mới → publisher chuyển khi khỏe → dừng bản cũ sau drain; bản cũ thoát không xóa descriptor (`worker.json`
  theo `machine_key` chỉ có một, `endpoint` trỏ bản mới). PID daemon Herdr không đổi; pairing, khoá SSH, dòng `authorized_keys`,
  bản ghi thiết bị ở Gate không đổi.
- Khởi động lại: backoff 1→30 s, tối đa 5 lần, đếm reset sau 60 s ổn định (`STABLE_READY_MS`), rồi `degraded` **dứt điểm** kèm lý do;
  không bao giờ khởi động lại Herdr.

## 5. Hợp đồng bắt buộc

**C1 — Worker.** Chạy với vai worker (C12). Env theo allowlist; **không** được mang `HERDGATE_PROXY_SECRET_FILE`
(`access.ts:252`) — nếu có, header `x-herdgate-proxy` được coi là chứng cứ của proxy Herdgate và vượt vai. Hiện
`takeHerdgateProxySecret()` đọc **và unlink** file đó lúc nạp module, trước khi vai được latched (`access.ts:279`) → P3 sửa:
đọc theo vai, worker **không đọc, không unlink**; entry worker từ chối khởi động khi biến này có mặt: in một dòng JSON
`{ "code": "env_refused" }` rồi exit 4 (patch 0013; M20 tách hai phép: khởi động với env cấm → `env_refused`; khởi động sạch rồi gửi
header → 401). Entry kiểm **vai trước env** (con host luôn mang biến này, `supervisor.ts:28`). Mọi lý do thoát khác của entry cũng in `{ "code" }` trước khi thoát — cổng bận `refused`, thiếu marker
`fork_marker_missing` (hiện mọi lý do đều thoát `1`, `index.ts:1071-1216`) — để fixture phân biệt bằng mã, không bằng việc chết. Listen: unix socket `0600` trong state `0700` khi carrier cùng máy; TCP **cố định**
`127.0.0.1:<cổng>` trên đường SSH — cổng do `herdgate worker install` chọn một lần và ghi vào state, giữ nguyên qua mọi lần
khởi động lại (cổng bận → `refused`, không tự đổi cổng); không bao giờ `0.0.0.0`. Token endpoint 32 byte ngẫu nhiên, chỉ trong
descriptor `0600`, không vào argv/log; token phiên carrier **chỉ trong bộ nhớ**. Token endpoint chỉ cho phép gọi bắt tay (C2);
sau bắt tay, mọi REST/WS của phiên carrier phải mang **token phiên carrier** do đích cấp, gắn với `role_granted`; carrier
**xóa** mọi header `x-herdgate-*` và cookie trước khi gửi. Descriptor theo `HOME`, **bỏ qua `XDG_STATE_HOME`** (unit và shell SSH
của đích có thể lệch nhau): `~/.local/state/herdgate/worker/<machine_key>/worker.json`, thư mục `0700`, file `0600`, `UMask=077`:
`{ version, pid, started_at, build, endpoint, token, herdr_socket, session, allow }`. `machine_key` là UUID do worker sinh một
lần ở `install` (thay `<khóa phiên>`; không còn `token_path`). Yêu cầu `protocol ≥ 22`. Trên đường SSH bắt buộc dưới trình giám sát.

**Khoá SSH của carrier không phải shell (P3-01).** Khoá mà Web host giữ chỉ được hai việc: chạy đúng lệnh đọc descriptor và
forward tới cổng worker. `herdgate worker install` in sẵn dòng cho `authorized_keys` của đích:
`restrict,port-forwarding,permitopen="127.0.0.1:<cổng>",command="<herdgate tuyệt đối> worker status --json" <pubkey>`.
`status --json` in descriptor (kể cả token endpoint) ra stdout và bỏ qua `SSH_ORIGINAL_COMMAND`; khi worker chưa sẵn sàng in
`{ "code": … }` và exit 3 (vẫn là forced command, SSH không biết lệnh gì đã chạy): `worker_absent` (không descriptor, không trình
giám sát — dứt điểm, M11), `worker_starting` (trình giám sát còn, chưa listen), `stopping` (CLI ghi vào descriptor trước
SIGTERM) — hai mã sau carrier nối lại theo C8. "Trình giám sát còn" = `supervisor.pid` trong state do `run --supervise` ghi, tiến trình còn sống theo `/proc` **và** cmdline chứa
`herdgate worker run` (chống pid tái dùng; unit systemd bắt buộc gọi `run --supervise`, không gọi `run` trần; không gọi
`systemctl` từ phiên SSH); `stopping` quá 60 s mà trình giám sát không còn → `worker_absent` (không treo carrier ở trạng thái chờ). Token endpoint sinh ở `install`,
`run` chỉ đọc descriptor nên không đổi qua khởi động lại; xoay chỉ bằng `herdgate worker install --rotate-token` do operator ở
đích chạy — carrier đọc lại ở lần nối sau (trong hạn mức ≤ 2 exec). `run` **không bao giờ ghi `token`/`allow`** vào descriptor: mỗi lần khởi động con chỉ
ghi `pid`, `started_at` (và `herdr_socket`, `session`) lên bản đọc mới nhất; `install` chạy lại giữ nguyên `pid`, `started_at`, `stopping_at` của worker
đang chạy (P3-S2, P3-S3). Vai worker mà thiếu `HERDGATE_WORKER_DESCRIPTOR` ở `serve()` → từ chối khởi động (`descriptor_missing`, exit 4), không rơi về
`decideAccess` nơi loopback là chủ `drive` (P3-S5). `/api/health` của worker không ping Herdr trước xác thực. Cùng uid trên máy đích đọc được token
endpoint: chấp nhận (uid đó đã sở hữu socket Herdr). sshd của đích **bắt buộc**
`AllowTcpForwarding local`: `restrict,port-forwarding` mở lại cả `-R`, tuỳ chọn khoá không chặn được (đo, §15);
`PermitOpen 127.0.0.1:<cổng>` trong sshd_config là lớp thứ hai. **Không** dùng `permitlisten="none"` — 9.6p1 coi là giá trị sai
và từ chối cả khoá (đo, §15). Không có Manage: `authorized_keys` và sshd_config của đích do chủ máy đích ghi.

**C2 — Bắt tay (mọi đường xa giống nhau; Local không có bắt tay).** Qua SSH (và fixture cùng máy): một lệnh `POST /hg/handshake` tới endpoint worker, Bearer = token endpoint;
qua Relay: `svc.open` → `svc.opened`. Request `{ v: 1, build, role_requested, session_hint, caller }` (`caller` = `carrier-ssh`
hoặc `publisher:<device_id>` — hai dạng cố định, regex, không chuỗi tự do; tối đa 4 slot sống, handshake khi đầy → 429 `rate_limited`; P3-S4) → `{ v: 1, machine_key, session, socket_id,
herdr: { version, protocol }, worker_build, role_granted, token, expires_at, host_key? }` hoặc `{ code }`. `token` là token phiên
carrier (32 byte base64url, chỉ trong bộ nhớ worker) hết hạn tại `expires_at` (TTL tuyệt đối 30 phút; carrier bắt tay lại trước khi hết);
bắt tay lại cùng `(machine_key, caller, role_granted)` **thu hồi token cũ** của slot đó; `POST /hg/close` với Bearer = token phiên → worker thu hồi
ngay (204). Token không lưu đĩa → worker khởi động lại là mất hết. Đích tính `role_granted`; Web host không được dùng vai cao hơn
giá trị đó. `version_mismatch` trả dứt điểm. `/hg/*` đứng sau cổng xác thực của worker: chỉ Bearer, không cookie, không cần `sameOrigin`;
budget riêng tính theo token, **không** dùng budget theo địa chỉ (`auth.ts:60`, `:273`) vì ở S mọi yêu cầu đều tới từ `127.0.0.1`.
Web host ghi kết quả vào roster trước khi mở stream sản phẩm.

**C3 — SSH trực tiếp.** Cấu hình SSH **riêng, cố định** của Herdgate trên Web host: `-F <file 0600 trong state, do operator Web
host soạn>` — trong file đó **phải có** khối `Host <target>` cho mọi `target` đang bật của registry, vì Herdr resolve `target` qua
`~/.ssh/config` + `Include` của user (`attach.rs:4150-4172`) còn `-F` riêng thì không; carrier kiểm bằng `ssh -F <file> -G <target>`
và yêu cầu `hostname` khác alias — không đạt → `not_configured`, 0 kết nối. `IdentitiesOnly=yes`, `IdentityAgent=none`, `BatchMode=yes`;
`UserKnownHostsFile` đúng **một** file trong state (host key do operator ghim, `StrictHostKeyChecking=yes`) **và**
`GlobalKnownHostsFile=/dev/null` — không dùng `knownHostsOption()` của upstream vì nó nối thêm `~/.ssh/known_hosts{,2}` (`ssh.ts:256-257`).
Master riêng `-M -S <socket 0600 trong state>`; kết nối không mux: `ControlMaster=no`, `ControlPath=none`. Giữ chính sách tắt của
upstream (`ForwardAgent=no`, `ForwardX11=no`, `PermitLocalCommand=no`, `ExitOnForwardFailure=yes`); **không** dùng
`ClearAllForwardings` — nó xoá cả `-L` trên dòng lệnh (`ssh_config(5)`; `ssh.ts:238`), file `-F` riêng không có directive forward nên
không cần. Đúng một forward `127.0.0.1:<cổng> → 127.0.0.1:<cổng worker>`; argv cố định, không chuỗi shell từ input. `target` và
`session` lấy từ `herdr machine list --json` **trong tiến trình**, không gửi ra trình duyệt. Exec chỉ là forced command
`worker status --json`, ≤ 2 lần mỗi lần nối. Master **đóng** khi không còn stream nào trong N phút (N đo ở P3 bằng script, khởi
diểm 10 phút) hoặc khi hết phiên/thu hồi grant — carrier gọi `/hg/close` trước khi đóng, TTL của token là lưới an toàn vì worker
không nhìn thấy master đóng (pool TCP). Không có `manage: ssh`: không cài, không nâng cấp, không chạy/dừng worker từ Web host.

**C4 — Relay (wire).** Vận chuyển trên `/v1/device/ws` của Web host và `/v1/agent/ws` của publisher; một phiên carrier cho
một máy. Web host nối Gate bằng đường ngắn nhất đã cấu hình (loopback khi Gate cùng máy), ghi đường dùng vào evidence.
Thông điệp điều khiển trong payload envelope v1: `svc.open`, `svc.opened`, `svc.refused`, `svc.data`, `svc.end`,
`svc.close`, `svc.pause`, `svc.resume`, `svc.ping`, `svc.pong`. `svc.data` chở một lô frame Mux v1 hoàn chỉnh (codec
`relay-mux.ts`, lọc `REQUEST_HEADERS`, `LIMITS_V1`); chỉ `HTTP_OPEN`/`WS_OPEN` tới đích cho phép (C5). Không mang xác
thực/pairing/account của relay Ovis.
- **Thô, không phát lại (bắt buộc, đổi Gate)**: publisher đánh dấu `ephemeral: true` trên envelope `frame` agent → thiết bị
  cho **mọi** frame gửi tới thiết bị carrier: `svc.*`, phản hồi bắt tay E2E (`e2e.reply`, `e2e.ready`, lỗi `e2e`) và frame
  bọc E2E; Gate định tuyến các frame đó thô như `ssh.*`, không vào room stream, không đánh `seq`; `svc.pause` do Gate phát
  cũng đi thô. Thiết bị carrier **không** nằm trong quạt `view`/receipts của publisher và **không bao giờ** gửi `resume`
  trong hello. Quy tắc "bỏ frame có `seq`" **chỉ áp cho `svc.data`**. Mọi lần nối lại = đóng hết stream + đọc lại trạng
  thái (C8). Gate cũ chưa biết cờ vẫn chấp nhận envelope nhưng đệm frame carrier → xem đàm phán năng lực bên dưới.
- **Xử lý tuần tự**: frame `svc.*` của một thiết bị được publisher xử lý theo hàng đợi tuần tự (hiện `ws.onmessage` xử lý
  song song, `index.mjs:696`) để lô `svc.data` không tới sai thứ tự.
- **Đàm phán năng lực Gate**: `caps` do **hello của Gate** khai báo trên cả chân agent và chân thiết bị (`gateway.ts:637`,
  `:952`) (ví dụ `svc-ephemeral`, `svc-byte-bucket`); thiếu → publisher và Web host **từ chối mở carrier**
  (`unsupported_gate`), không gửi frame carrier.
- **Nhịp, tính trên toàn kết nối**: bucket của Gate tính theo kết nối; kết nối agent chở cả Mobile TUI lẫn carrier (SSH-leg
  flush 20 ms/kênh, tới 3 kênh); kết nối thiết bị của Web host cũng có bucket riêng. **Một bucket mirror duy nhất phía
  publisher** đếm mọi envelope; lưu lượng cũ không bị giới hạn bởi carrier; carrier chỉ lấy phần dư:
  `allowance = max(0, min(40, 60 − tốc độ lưu lượng cũ đo trong 1 s − 10 dự phòng))` msg/s. Web host có bucket mirror
  tương tự trên kết nối thiết bị của mình, cũng dành dự phòng 10. Lô gộp theo thời gian ≥ 30 ms và ≤ 96 KiB (chốt sau P1-S); `svc.ping` tính trong hạn mức.
- **Kích thước**: lô thường ≤ 96 KiB (≈ 171 KiB trên dây sau base64 kép + E2E); thông điệp trên Gate ≤ 240 KiB.
- **Lớp tốc độ ở Gate theo byte** cho frame carrier (nhận diện bằng cờ `ephemeral`; khởi điểm 1 MiB/s, burst 2 MiB — chốt
  sau P1-S): vượt trần → Gate phát `svc.pause` tới **phía gửi**, quá hạn mà chưa dừng thì đóng riêng phiên carrier bằng
  `svc.close { sid, code: "rate_limited" }` và ngừng chuyển tiếp `sid` đó; frame carrier không bao giờ làm kết nối agent/thiết bị bị đóng 1008.
- **Bảo vệ socket agent**: guard đặt trong `sendText` của Gate (phủ mọi đường gửi, gồm `:1022` và `:1491`). Khi
  `bufferedAmount` > 256 KiB: Gate ngừng gửi, phát `svc.pause` về phía gửi, giữ frame trong **hàng đợi có giới hạn**; tràn
  hàng đợi → đóng riêng phiên carrier (`slow_consumer`). Không bỏ frame giữa phiên E2E (mất một frame làm sập phiên), không
  xếp hàng vô hạn. Publisher đối xứng chiều ngược. M34 kiểm trên link chậm.
- Hình thức frame (text + base64 kép, không đổi Gate) hay frame binary cho carrier (đổi Gate thêm) do P4-S chọn theo T1–T4.
- E2E: sau khi có phiên Noise_XX, mọi thông điệp carrier nằm trong `{ op: "e2e", n, c }`; pin `deviceFingerprint`/`host_key`.

**C5 — Allowlist hai đầu.** Đích được phép: đường dẫn canonical khớp `MACHINE_PROXY_PATH` (method như upstream cho) **trừ**
nhóm quản lý máy (`install`, `update`, `update-all`, `setup`, `runtime`…) cùng `agent-catalog/install` và `agent-catalog/sign-in` (cài đặt và đăng nhập nhà cung cấp từ Web), `/ws?machine_id=<máy trong roster>` của Web host mở `WS_OPEN /ws` tới endpoint worker (`machine-relay.ts:77`) với **đúng một** tham số được phép `receipt_resume_id=<UUID>` (`machine-relay.ts:81-82`); SSE
roster `/api/machines/events` do Ovis phát cục bộ; phản hồi streaming của máy đi qua như HTTP stream. Còn lại → ở Web host là 410 của guard lane (`fork.ts:493`, chạy trước), ở publisher/worker là
`403 { error: { code: "carrier_refused" } }` sinh tại chỗ, **không gửi đi**. `nonCanonicalPath` bị từ chối trước allowlist.
Không CONNECT, không absolute-form target, không định tuyến theo `Host`. Web host và publisher dùng **cùng một hằng** (sinh từ
`MACHINE_PROXY_PATH`; test khẳng định bằng nhau). Nhóm đã retire (F3) và khóa Usage (F4b) vẫn retire **qua đường máy xa**.

**C6 — Vai.** Phiên carrier xin vai ở bắt tay; đích trả `role_granted` và cấp **token phiên carrier** mang đúng vai đó; mọi
REST/WS của phiên phải mang token này. **Hai cổng, đối xứng:** (a) cổng trần ở worker (C12) thi hành `min(vai token phiên,
allow)`; (b) trên Relay, khi `role_granted < allow` vì scope Gate là `read`, **publisher thi hành**: publisher dùng token
phiên `watch` khi gọi worker, và tự từ chối tại biên mux → HTTP (REST mutation → `requires_act`, `/ws` → observe, bỏ
`receipt_resume_id`). Gate không kiểm scope trên từng frame (`gateway.ts:1015-1022`); publisher biết scope qua `room.update`
(`index.mjs:729-734`), **thu hẹp `role_requested` theo scope trước khi bắt tay với worker** (request bắt tay không mang
scope, C2), và khi scope đổi giữa phiên → đóng phiên carrier ở worker rồi bắt tay lại. Đổi vai = đóng và bắt tay lại. Master SSH **chung** mọi phiên Web của một máy; token phiên carrier thì **theo (máy, vai đã cấp)** —
tối đa hai slot (`watch`, `act`); request của một phiên Web đi với token đúng vai grant của phiên đó. **WS ở worker theo token từng frame** (P3-S1):
trước mỗi frame đến, worker kiểm token còn sống và `allow` hiện tại; `/hg/close`, thu hồi bởi bắt tay lại, hết TTL, hoặc `allow` hạ → WS của token đó đóng
(mã đóng 4403 `token_revoked`) trong ≤ 5 s — `readOnly` không được chốt lúc upgrade.
**Publisher chỉ nhận `svc.*` và `e2e.*` từ thiết bị carrier, và chỉ nhận `svc.*` từ thiết bị carrier:** id thiết bị carrier
được bind trong cấu hình publisher (không suy từ roomId); mọi op khác từ carrier, **gồm op đọc** — kể cả `ssh.*`, các op chỉ cần scope
`act`: `worker.submit` `index.mjs:999`, `attachment.upload` `:1037` (không kiểm scope), `term.send`/`term.keys` `:1157`,
`review.send` `:1389`, `tab.create`/`tab.close` `:1430`, `pane.focus` `:1478`, và các op đọc không kiểm scope (`receipt.body`
`:967` trả text reply lưu trữ, `term.list` `:1094`, sysmon/ports/usage) — gửi thẳng hay bọc trong `e2e` đều bị bỏ và đếm
`carrier_refused`; `svc.*` từ thiết bị không phải carrier cũng bị bỏ (`index.mjs:741-746` hiện cho đi qua). Lý do: carrier phải có scope
`act` để drive trên Relay, nên scope Gate không phân biệt được drive hợp lệ với lách. Quy tắc là **allowlist** (`svc.*`, `e2e.*`); danh sách op ở trên chỉ là
probe, không phải denylist. Đây là phòng thủ ở phía publisher: Gate
hiện đã từ chối `ssh.*` ở chân thiết bị (`gateway.ts:1019`), nhưng publisher không được dựa vào đó.

**C7 — Stream.** HTTP (gồm streaming/SSE) và WS; mỗi máy tối đa 16 HTTP stream, 4 WS, 2 SSE; giữ thứ tự trong stream;
backpressure theo credit. Slow consumer → đóng stream đó (`slow_consumer`), không giết phiên.

**C8 — Thời gian.** Nối ≤ 10 s (SSH ≤ 25 s); bắt tay ≤ 5 s; keepalive 15 s **đi trong E2E** khi có, pong ≤ 2 lần (S: `ServerAliveInterval=15`, `ServerAliveCountMax=3` — `ssh.ts:241`); nối lại
backoff 0,5→30 s có jitter, về sàn khi nối hoặc bắt tay thành công. Phiên E2E rớt giữa chừng → đóng stream với `e2e_required`, không resume. Sau mỗi lần nối
lại, phải `e2e.init` lại trước bất kỳ `svc.data` nào. Publisher khởi động lại: Web host chỉ biết qua `presence` offline →
đóng stream của máy, bắt tay lại khi `online`.

**C9 — Mã lỗi (enum).** `not_granted`, `not_paired`, `worker_absent`, `worker_starting`, `worker_degraded`,
`version_mismatch`, `offline`, `session_gone`, `transport_failed`, `unsupported_gate`, `rate_limited`, `carrier_refused`, `requires_act`,
`e2e_required`, `host_key_changed`, `unconfirmed_write`, `refused` (không chạy được: cổng bận, allow sai; env cấm là `env_refused` riêng), `stopping`,
`not_configured` (`-F` thiếu `Host <target>`), `env_refused`, `duplicate_machine` (r8: một lane sống cho mỗi `machine_key` mỗi Web host, §4.4; HTTP 503).

**C10 — Trạng thái.** Mục roster mang `transport`, `state`, `why` (C9), `role` (hiệu lực), `since`, `e2e: on|off`. UI ánh
xạ mã mới ở dòng trạng thái sidebar và một thông điệp theo mã (upstream chỉ hiểu `machine_offline`); không đổi bố cục.
`retryNow` là no-op khi `why ∈ { not_granted, not_paired, worker_absent, version_mismatch, duplicate_machine }`. Không lộ target/host/khoá: lane host
**lọc** `target`, `found_*` khỏi mọi dòng máy (`/api/machines`, `/events` trả `manager.list()` ngày nay); test assert vắng.

**C11 — Nhật ký, đo.** Chỉ counter/histogram (byte, frame, stream, độ trễ, đóng theo mã). Không nội dung terminal, token,
cookie, đường dẫn có query.

**C12 — Vai worker và thay đổi guard lane.** Trong cùng lane `herdgate`, thêm **marker vai** (ví dụ
`HERDGATE_FORK_ROLE=worker`) để `forkEntry` cho phép **đúng** `{ machines: false, bridgeOnly: true, terminalAttach: false,
sidecar: false }`; ở vai worker, snapshot vẫn qua `snapshotWithoutHiddenTokens` (`index.ts:666` hiện là hàm đồng nhất khi
`bridgeOnly`) bằng option riêng của entry worker (worker đọc `config.toml` của đúng phiên Herdr qua `HERDR_CONFIG_PATH`/env của phiên, không dùng HOME riêng của worker-service), không đổi hành vi bridge upstream; mọi option khác vẫn bị từ chối như hiện tại; thiếu/vai lạ → không khởi động. Mọi guard đã retire, khóa
Usage, hồ sơ local-only giữ nguyên cho cả hai vai. Ở vai host: `removedRoute` chỉ miễn trừ `/api/machines/<id>/…` khi cờ
bật, id khớp `MACHINE_UUID` **và** nằm trong roster trong bộ nhớ (sinh từ `herdr machine list`, không từ request; id roster là UUIDv5 của id registry — §4.4 — nên luôn khớp), sub-path canonical
khớp C5 **trừ `agent-catalog/install` và `agent-catalog/sign-in`** (cả hai nằm trong `MACHINE_PROXY_PATH`, không được qua `openMachineRoute` — SEC-01);
`RETIRED_MACHINE_CONTROLS` giữ 410; PATCH/DELETE `/api/machines/<id>` **được đưa về** 410 (hiện rơi vào
`handleMachineRequest` — lỗ HIGH-3); `/ws?machine_id=<không phải máy trong roster>` bị từ chối; `watchHcMachines` có guard
theo vai host. Vai được chốt trong cùng một lần đọc env với `decideForkLane`, không đọc lại.

**Cổng trần vai ở worker.** Không có nó, worker chỉ thấy Bearer token và luôn cho `drive` (`access.ts:367`). **Hook là
`decideAccess`** (`access.ts:362-367`) cùng hai phép so token nó dựa trên — `presentedToken` (`auth.ts:268`, dùng ở
`dispatch.ts:278`) và `bearerMatches` (`auth.ts:113`, dùng ở `dispatch.ts:690` cho `managedReceipts`) — nơi `readOnly` (`dispatch.ts:414`) và dữ liệu kết nối `/ws` (`:691`) lấy vai —
không phải `handleMachineRequest`: ở worker, yêu cầu carrier tới dưới dạng `/api/<path>` và `/ws` (`machine-api.ts:522`).
Quy tắc: vai của một yêu cầu = min(vai ghi trong token phiên carrier, `allow`); token endpoint không được coi là `drive`
cho sản phẩm; nhánh herdgate cũng đi qua phép min này. **`bridgeAuthorized` cũng không được là lối vòng:** worker không
truyền `options.bridgeToken` (để `index.ts:693` sinh ngẫu nhiên, không rời tiến trình worker, không nằm trong descriptor),
không bao giờ bằng token endpoint; một Bearer là token endpoint **không** mở `bridgePath` (`dispatch.ts:254`, `:382`);
`GET /api/session` (`dispatch.ts:1049`) và frame `snapshot` của `/ws` (`socket.ts:173`) ở worker **luôn bỏ giá trị token ẩn**
bất kể `bridgeOnly`; với token endpoint → 401/403; `textEditAllowed` không bao giờ rơi vào nhánh
`bridgeAuthorized && !proxied` (`file-edit.ts:46-48`). Dưới `watch`, mọi REST mutation → 403 (`read_only`/`requires_act`),
`/ws` → observe do **server** ép theo vai của token phiên (`socket.ts:126`), không theo frame `role` của client; POST còn
lại ở lane Herdgate chỉ `/api/connection-diagnostics` (metadata; `/api/auth`, `/api/push/*` cùng nhóm `dispatch.ts:437`
nhưng đã retire 410). Token phiên hết hạn
khi phiên carrier đóng; đổi vai phải bắt tay lại. (Câu "guard chạy trước `handleMachineRequest`" ở trên chỉ nói về vai host.)
Mỗi miễn trừ có test; `test/frontend-access.test.ts`
chạy lại.

## 6. Bảo mật và điều kiện tiên quyết

- **S1** Worker và server Ovis fail-closed khi thiếu proof/marker (vá CRIT-1 trước khi mở đường xa nào).
- **S2** Web host **không lưu** account token của Gate; chỉ `deviceSecret` theo phòng trong file 0600 của state 0700; đăng
  ký thiết bị do operator làm bằng CLI.
- **S3** Qua Relay, `act` **phải** trong E2E Noise_XX; không thiết lập được → `e2e_required`, không về plaintext. `watch` không
  E2E phải hiện nhãn "plaintext"; ưu tiên E2E cho cả `watch` khi hai đầu hỗ trợ. Plaintext chỉ khi operator bật rõ ở **cả hai
  đầu** để gỡ lỗi. Tiền đề: vá CRIT-2 (pin `deviceFingerprint`, tách `pendingE2e`, không fallback).
- **S4** Allowlist hai đầu (C5); forward SSH chỉ tới endpoint worker; publisher không nhận target từ frame.
- **S5** Không input người dùng vào argv shell/ssh/env; ghi cấu hình atomic (dính HIGH-14/15 thì vá cùng lúc).
- **S6** Không thành phần carrier nào làm sập tiến trình cha; Gate không terminate socket agent vì lưu lượng carrier (C4).
- **S7** Worker chạy dưới quyền người dùng với hardening tương tự `herdgate-frontend.service`; không listen ngoài
  loopback/unix.
- **S8** Trước khi mở `/api/machines/<id>/…` (P1, không có cờ tắt): đóng lỗ HIGH-3 theo C12 và M31.
- **S9** Nếu sửa `src/cloud/*`: kèm test cho HIGH-7 và HIGH-10.
- **S10** Bất biến lưới native là regression bắt buộc trong mọi pha, **skip = fail**.
- **S11** Không log/mã lỗi mang bí mật; evidence vào git chỉ số/boolean/enum.

## 7. Fixture và môi trường nghiệm thu

**Snapshot có token ẩn (bắt buộc):** fixture Herdgate phải có `config.toml` với `[ui.sidebar.agents]` `rows` chứa một
`$token` và rule `hide` có **đúng một** điều kiện khớp giá trị đó (ví dụ `contains`; rule không điều kiện hoặc ≥ 2 điều kiện
bị bỏ qua, `herdr-sidebar.ts:85-87`), cùng một giá trị token **không rỗng** sống trong pane (`hiddenEverywhere` `:138-142`). Thiếu nó, `agentRowTokens` → `null` và
`snapshotWithoutHiddenTokens` là hàm đồng nhất (`herdr-sidebar.ts:121-123`, `:167-168`), nên mọi assert về token ẩn pass
rỗng; TOML lỗi cũng cho `null` (`:64-77`). **Đối chứng dương bắt buộc:** ngay trước mỗi assert vắng mặt, lấy
`herdr --session api snapshot` và khẳng định chuỗi token **có** trong đó; rồi mới khẳng định vắng ở worker. Worker nhận
`herdrConfigPath` tường minh (`index.ts:576`), không đợi poll 5 s (`:8`).

- **Máy đích dùng một lần**: trên cùng host, một phiên Herdr riêng (`herdr --session hg-fixture-<random>`), `HOME`,
  `XDG_CONFIG_HOME`, `XDG_STATE_HOME` cô lập (`mkdtemp` 0700), socket riêng; worker chạy từ ảnh build đang kiểm.
- **SSH**: phải **viết** fixture `sshd -D -f <fixture.conf>` không root ở P1 (trong repo chưa có): host key sinh trong fixture,
  `UsePAM no`, `PasswordAuthentication no`, `AuthorizedKeysFile <fixture>` với hai khoá: khoá carrier đúng dòng ràng buộc của C1
  (`restrict,port-forwarding,permitopen=…,command=…`) và khoá thứ hai không ràng buộc **chỉ để làm đối chứng dương**; sshd chính
  `AllowTcpForwarding local` và **không** có `PermitOpen` toàn cục (nếu có, khoá tự do cũng bị chặn và đối chứng rỗng — §15 T4);
  lớp hai (`PermitOpen 127.0.0.1:<cổng worker>` toàn cục chặn khoá tự do) đo trên một sshd thứ hai của fixture: cùng conf + `PermitOpen`,
  khác `Port`, `PidFile` và thêm một dòng known_hosts; bắn bằng khoá tự do → cổng khác bị từ chối;
  `PidFile` trong fixture **[P1: `not-run` cho ≥ 9.8 — máy chỉ có 9.6p1; đo được trên 9.6p1: `sshd`
  tự re-exec chính nó mỗi phiên và bắt buộc gọi bằng đường dẫn tuyệt đối; `sshd-session` của ≥ 9.8 kiểm lại ở P-laptop]**. Nhị phân
  fixture không bao giờ nằm trong repo (§13).
  Không chạy được → đường S ghi `not-run` kèm lý do và phép nhận chỉ có phạm vi L+R; không thay bằng giả.
- **Gate + publisher**: `herdgate-cloud` trên cổng loopback với state tạm + publisher fixture nối tới nó (tái dùng harness
  `test/e2e*.test.ts`) **[P1: pass có số — trong `--unshare-net`, `lo` tự `UP`, bind/listen/connect trên 127.0.0.1 chạy, Gate + publisher +
  thiết bị pair + frame khứ hồi chạy trọn trong namespace; `parity-fixture` 5/5 trong bwrap do controller chạy]**. "Không SSH được" = sshd tắt; "Relay offline" =
  Gate dừng (M30).
- **Chân lý so sánh**: `herdr --session <fixture> api snapshot` và `pane.read` qua socket fixture; `stty size` trong pane
  fixture. Trình duyệt: Chrome qua `scripts/frontend/f3-browser.mjs::Chrome`, profile mới, chỉ ghi counts. Viewport 390 px
  không gọi là điện thoại.
- **Chạy test**: build/test offline `bwrap --unshare-net`; `scripts/frontend/fixture-runtime.mjs`; `unset HERDR_TEST_LIVE`;
  `node --test test/*.test.ts`; không sửa test upstream để đạt.
- **Máy thật (laptop)**: chỉ P6, có đồng ý của chủ máy trong evidence, có rollback.

## 8. Ma trận nghiệm thu và evidence

Mỗi dòng chạy **riêng cho từng đường** (L, S, R). `pass` của đường này không suy cho đường kia.

### 8.1 Định nghĩa phép đo (chốt hằng số sau P1-S)

- `RTT_carrier`: ping/pong `svc` trên **cùng phiên carrier** đang đo, cùng lần chạy.
- **T2 (phím → echo)**: tại carrier của Web host, `t0` = lúc gửi frame chứa phím, `t1` = lúc nhận frame echo chứa marker vừa
  gõ; n ≥ 200 phím, 3 lần chạy, cả giờ vắng và giờ bận. Ngưỡng: p50 ≤ `RTT_p50` + 150 ms, p90 ≤ `RTT_p90` + 300 ms. Mục tiêu
  tuyệt đối 300 ms chỉ là số tham khảo cho giờ vắng.
- **T2e (tham khảo)**: trong Chrome, `keydown` → paint của ký tự; ghi để so với T2, không làm ngưỡng.
- **T1 (snapshot)**: từ lúc mở `/api/machines/<id>/session` tới snapshot dùng được; tách "lần đầu" (p50 ≤ 4×`RTT_p50` +
  400 ms) và "đã nối" (p50 ≤ 2×`RTT_p50` + 300 ms).
- **T3**: burst 256 KiB đầu ra terminal không đóng phiên. **T4**: 0 lần đóng 1008/1009 và 0 lần terminate socket agent trong
  toàn ma trận.

### 8.2 Dòng

| Dòng | Nội dung | Đường |
|---|---|---|
| M01 | Vào đúng máy và phiên: S/R `machine_key`/`session`/`socket_id` khớp worker; L `session`/`socket_id` khớp `herdr status` của socket host phục vụ. Snapshot Web khớp `api snapshot` **sau khi bỏ đúng chuỗi token ẩn** (đối chứng dương: chuỗi có trong `api snapshot` trước) | L S R |
| M02 | Chuyển workspace; tạo/đổi tên/đóng tab; đối chiếu snapshot và TUI native | L S R |
| M03 | Split/chọn pane/zoom/tỷ lệ theo hợp đồng Ovis; đối chiếu snapshot | L S R |
| M04 | Chạy agent trong fixture (lệnh vô hại); đối chiếu `agent list`/transcript trên máy đích | L S R |
| M05 | Gõ/dán vào terminal (marker tắt echo); `pane.read` trên máy đích khớp, đúng một lần | L S R |
| M06 | Cuộn, tìm, chọn/sao chép trong terminal | L S R |
| M07 | Thay đổi từ TUI native hiện trên Web; ghi độ trễ (ms) | L S R |
| M08 | Thay đổi từ Web hiện trên TUI native | L S R |
| M09 | `watch`: server từ chối input/keys/submit và REST mutation; snapshot trước/sau bằng nhau. Ở worker (S trực tiếp; R fixture cùng host nên cũng bắn thẳng vào worker, publisher giữ token endpoint): `GET /api/session` với token `watch` → **200** và `pane_id` khớp `herdr --session api snapshot` (đối chứng dương ở phía worker, với cả token `act`); `POST /api/pane/keys`, `POST /api/fs/text` với token `watch` → **403 `read_only`** (đối chứng dương: token `act` → 200); rồi mới assert nội dung vắng đúng chuỗi token ẩn của fixture §7; frame `snapshot` của `/ws` phải tới (có pane) rồi mới assert vắng; token endpoint → 401/403 — các mã từ chối không chứng minh gì về cổng lọc, mở `/ws` thô rồi gửi `role:interact` + `input` — mỗi cái với **ba credential**: token endpoint, không credential, token phiên `watch`; assert `pane.read` trước/sau bằng nhau. Counter chốt theo tầng: REST mutation với token `watch` → `read_only` **ở worker**; token endpoint hoặc không credential → `token_required` ở worker; mọi thứ publisher bỏ → `carrier_refused` **ở publisher**, đọc qua socket chẩn đoán loopback của publisher (fixture cùng host), không qua Gate; `requires_act` là mã publisher trả cho thiết bị, không phải counter | L S R |
| M10 | `drive` được cấp: thao tác thành công; vai hiển thị đúng | L S R |
| M11 | Chưa cấp quyền / không có worker / chưa paired: chỉ trạng thái; counter = 0 kết nối SSH, 0 exec, 0 stream carrier, 0 cài. **S `worker_absent`:** đạt trạng thái với đúng 1 kết nối SSH + ≤ 2 exec (forced command trả `worker_absent`), 0 stream. **S `not_configured`:** `-F` không có khối `Host <target>` (`ssh -F <file> -G <target>` cho `hostname` = alias) → `not_configured`, 0 kết nối SSH, 0 exec | S R |
| M12 | Thu hồi grant giữa phiên: S/R thu hồi grant → mọi stream của máy đóng ≤ 5 s, thao tác tiếp bị từ chối ở máy đích; L logout → mọi stream qua proxy đóng ≤ 5 s, request sau đó 401 | L S R |
| M13 | Hết phiên Web: luồng đóng; master SSH đóng theo quy tắc idle của C3; không còn kết nối Gate mồ côi | S R |
| M14 | Mở/resize/reconnect Web không đổi lưới native (`stty size` trước/sau; 0 tiến trình direct-attach) | L S R |
| M15 | Mất mạng giữa thao tác ghi, kể cả ép reconnect: không replay; máy đích nhận đúng 1 lần (L: assert bằng `pane.read`, host không có counter request-id); frame trùng theo request-id ở worker và ở Web host = 0 (hai chiều); UI "chưa xác nhận". L: restart con Ovis giữa thao tác ghi | L S R |
| M16 | Máy offline / phiên không còn / daemon Herdr khởi động lại (`socket_id` đổi): đúng mã; không tự thay phiên/đường | S R |
| M17 | Trạng thái worker khớp sự thật tiến trình: S/R mọi giá trị enum; L ba trạng thái `starting`/`ready`/`degraded` của `/herdgate/health` khớp con Ovis, `degraded` → `worker_degraded` (trừ khi health phân biệt được `refused`/`version_mismatch`) | L S R |
| M18 | Kill worker (hoặc con Ovis với L): tự phục vụ lại; PID daemon Herdr không đổi; S: cổng worker và dòng `permitopen` không đổi qua lần khởi động lại, carrier thấy `worker_starting` (không `worker_absent`) và nối lại ≤ 10 s | L S R |
| M19 | Nâng cấp rồi rollback worker: pairing/khoá/bản ghi Gate không đổi; stream nối lại (L: N/A — rollout tạo phiên Ovis mới, dùng evidence rollout có sẵn); PID Herdr không đổi (L: evidence rollout có sẵn); S: `ready` ≤ 10 s từ lúc bắt đầu nâng cấp, trong khoảng trống chỉ thấy `stopping`/`worker_starting` | L S R |
| M20 | Vai worker: thiếu marker không khởi động; nhóm retire trả 410 và Usage khóa **qua máy xa**. Hai phép. (a) Env cấm: bắn thẳng entry **đủ marker** (`HERDGATE_FORK=ovis-local-only`, `HERDGATE_FORK_ROLE=worker`) với `HERDGATE_PROXY_SECRET_FILE` trỏ tới file canary (0600, 64 hex) → dòng JSON `env_refused`, exit 4, 0 listener, **file canary còn nguyên** (hiện `access.ts:279` nạp và xóa nó lúc import). (b) Khởi động sạch (biến vắng, worker không cần file): `GET /api/session` với `x-herdgate-proxy: <giá trị canary>` + `x-herdgate-access: drive`, không Bearer → 401 `token_required` (`dispatch.ts:414-416`); đối chứng dương: Web host khởi động với cùng file canary nhận đúng header đó → 200. Giá trị sai **không** phải 403: `herdgateProof` (`access.ts:294-301`) trả `undefined` rồi rơi về cổng token → 401 ở cả hai thế giới, nên chỉ cặp (b) + đối chứng dương phân biệt được; không bắn vào `/api/health` (công khai, `auth.ts:120`) | S R |
| M21 | Log không chứa bí mật: canary (chuỗi đánh dấu + token giả) rồi grep log Web host/publisher/worker | L S R |
| M22 | T1, T2 theo §8.1, cả giờ vắng và bận; L đo tại `/api/session` và `/ws` của proxy (L không có `/api/machines/<id>/session`) | L S R |
| M23 | Vượt giới hạn stream/frame: bị từ chối đúng mã; slow consumer chỉ mất stream đó | S R |
| M24 | Sống 30 phút với 2 pane active + events: RSS **từng tiến trình** chênh ≤ 50 MiB, không mất phiên | L S R |
| M25 | SSH: đếm exec chỉ ở thiết lập; exec = đúng forced command (gửi lệnh khác vẫn ra `status --json`); argv cố định; `-G` của `-F` không có dòng `localforward`/`remoteforward`/`dynamicforward` (`CONFIG_FORWARD`, `ssh.ts:142`) và có đúng một listener forward trên Web host (đếm theo `/proc/<pid master>/fd`, không `ss | grep ssh`); forward đúng một đích: `-L` tới cổng khác bị `administratively prohibited` ở kênh, **`-R` bị từ chối** (sshd `AllowTcpForwarding local`; khoá một mình không chặn — §15 T5); đối chứng dương: khoá không ràng thì thông tới cả hai cổng (sshd chính không có `PermitOpen` toàn cục); master đóng theo idle — gate chạy biến thể N ngắn (knob của host `HERDGATE_FRONTEND_CARRIER_IDLE_MS`, chủ ánh xạ sang env của con như các `HERDGATE_FORK_*`; `CHILD_ENV` `config.ts:8` không truyền tên khác), số N = 10 phút do script `parity-p3-measure.mjs` đo và ghi evidence | S |
| M26 | Relay: chỉ `deviceSecret` trong state; E2E bắt buộc với `act`; từ chối plaintext khi chưa consent | R |
| M27 | Allowlist hai đầu: probe bằng route **sống** `agent-catalog/install` và `agent-catalog/sign-in` (nằm trong `MACHINE_PROXY_PATH`) với token `act` → ở Web host 410 `removed_in_herdgate` (`removedRoute`, `fork.ts:469`, `:493`); ở publisher (R) và worker (S) đúng `403 carrier_refused`; `install`/`update` không dùng làm probe (không có trong `MACHINE_PROXY_PATH`; `/api/updates` 410 trước auth, `/api/install` 404 → xanh không cần allowlist); không CONNECT. Thứ tự guard ở worker: `removedRoute` → Usage → C5 → auth. L (P2): cờ `HERDGATE_FORK_REMOTE_MACHINES=1` + id trong roster → `<id>/agent-catalog/install` và `/sign-in` vẫn 410 `removed_in_herdgate`, không chuyển tiếp | L S R |
| M28 | Ký tự đặc biệt trong id/nhãn máy không vào argv/shell/env | L S R |
| M29 | Nếu Gate được sửa: có test cho HIGH-7/HIGH-10; carrier không mở đường lách CRIT-2 | R |
| M30 | Độc lập đường: SSH không khả dụng → R đạt riêng; Relay offline → S đạt riêng | S R |
| M31 | Guard lane (C12): PATCH/DELETE máy 410; `/api/bridge`, `/api/runtime` 410; `/ws?machine_id=<lạ>` từ chối; 0 tiến trình bridge `hc`; `test/frontend-access.test.ts` xanh. P2: `HERDGATE_FORK_REMOTE_MACHINES=1` và id trong roster → `<uuid>/session` 503 `machine_offline` (chưa có worker), id ngoài roster → 410; `retryNow` no-op với `not_granted`/`not_paired`/`worker_absent`/`version_mismatch` có test | L |
| M32 | Relay: thiếu thiết bị trong phòng của máy → `not_paired`, 0 kết nối | R |
| M33 | Trần vai: (a) phiên xin `act`, đích `allow = watch` → assert `svc.opened.role_granted = watch`, token phiên mang `watch`; mutation bị đích từ chối (worker ở S; publisher và worker ở R, đếm riêng từng tầng); (b) `allow = drive` nhưng scope Gate `read` → publisher thu hẹp `role_requested` trước bắt tay; REST mutation → `requires_act` ở biên mux **và** `input` qua `/ws` bị từ chối; bắn thẳng vào worker bằng token phiên mà publisher đang dùng: mutation → 403 `read_only` **ở worker** (`dispatch.ts:478`), xác nhận token đó là `watch`; (c) scope Gate đổi `act`→`read` giữa phiên → stream cũ đóng ≤ 5 s (như M12); token drive cũ bị thu hồi ở worker: `POST /api/pane/keys` bằng token cũ → **401 `unauthorized`** (`auth.ts:130-133`), không phải 403; `pane.read` bằng nhau; bắt tay lại với `role_granted = watch` | S R |
| M34 | Link 200 kbps, burst 1 MiB, điện thoại cùng phòng đang active: publisher không rớt, 0 lần đóng 1008, 0 lần terminate socket agent; phiên carrier đóng đúng `slow_consumer` | R |
| M35 | Điện thoại cùng phòng `resume` trong lúc carrier đang stream: không có `gap` mới do carrier (so cờ `gap` trước/trong) | R |
| M36 | Gate thiếu `caps`: publisher từ chối mở carrier (`unsupported_gate`), 0 frame carrier tới Gate | R |
| M37 | Thiết bị carrier có scope `act`: gửi thẳng và bọc E2E các op ghi `term.send`, `term.keys`, `worker.submit`, `attachment.upload`, `review.send`, `tab.create`, `tab.close`, `pane.focus`, `receipt.watch`, `receipt.ack`, `ssh.open`; op đọc `receipt.body`, `term.list`, `term.read`, `file.read`, `file.tree`, `diff.get`, `review.files`, `review.diff`, `fleet.detail`, `attachment.list`; và **một op tên lạ** → mỗi op gửi hai lần (thẳng, rồi bọc E2E) → `carrier_refused` ở publisher **tăng đúng 2 cho op đó** (op tên lạ gửi một lần thẳng → tăng 1), đọc qua socket chẩn đoán loopback, `pane.read` trước/sau bằng nhau, 0 file trong attachments; thiết bị không phải carrier gửi `svc.open` → bị bỏ, 0 stream mở. Danh sách op là probe, không phải denylist: quy tắc là allowlist `svc.*` + `e2e.*` | R |
| M38 | Hai dòng roster của một Web host trỏ tới cùng một máy đích (hai alias): chỉ một lane sống — dòng đến sau bị từ chối `duplicate_machine` trước khi bắt tay (token dòng đầu không bị thu hồi: đọc tiếp 200), không tốn SSH thêm; được nối lại khi dòng giữ máy bị khoá/gỡ/mồ côi (đánh giá lại ở nhịp roster và ngay khi có request); ca hai lane cùng bắt tay: lane bind sau bước xuống, lane còn lại tự bắt tay lại sau đúng một lần 401 | S |

**Evidence** (`experiments/ovis-fork/evidence/parity-<pha>.json`), mỗi dòng:
`{ row, path, status: pass|fail|not-run|deferred, fixture, os, runtime: { bun, herdr, build }, measured, limitations, at,
ref }` với `ref` = SHA của cây ứng viên merge, `runtime.build` = id build của `dist`. `measured` chỉ số/boolean/enum.
`not-run` nêu thiếu gì. Không screenshot/log thô/token/URL có query vào git. **Phép toàn phần**: mọi dòng bắt buộc `pass`
trên cả ba đường; thiếu thiết bị/OS → *phép có phạm vi*, nêu đúng dòng chưa xác minh.

## 9. Giai đoạn, cổng, rollback

Mỗi pha làm ở worktree riêng từ `5fa96e8` (hoặc ref đã chốt của pha trước), một worker handoff, test đỏ→xanh, review độc lập
chỉ đọc, controller kiểm cây sạch và chạy lại; merge/FF/deploy là việc riêng của controller.

| Pha | Đầu ra | Kiểm bắt buộc | Cổng vào pha sau |
|---|---|---|---|
| **P0 Spec** | spec qua ≥ 2 vòng critic | — | không còn finding mức block/major mở |
| **P1 Nền** | C12/S8 (không có cờ tắt); fixture máy đích + `sshd` không root + Gate/publisher; spike S-SSH, S-RELAY (số thông điệp/giây của phiên Ovis điển hình, bucket, E2E, link chậm), S-WORKER (khởi động, protocol) | `test/parity-fixture.test.ts`, `test/frontend-access.test.ts` mở rộng, M31 | số thay hết nhãn **[chưa kiểm]**; chốt hằng số C4 và §8.1. **Đã làm, controller đã kiểm — §13** |
| **P2 Local** | roster từ registry Herdgate; grant; C10; M01–M24 (L), M31; bất biến lưới | `test/parity-local.test.ts`, `test/frontend-native-geometry.test.ts`; thiết kế Local theo v1.11 (§4.3, §4.4, §4.7) | các dòng L pass; **review độc lập bảo mật** |
| **P3 SSH** | carrier-ssh (C3); `herdgate worker run --supervise`; dòng S | `test/parity-ssh.test.ts` | M01–M28 các dòng S (gồm M22–M24) pass |
| **P4 Relay** | `worker-service.mjs`; carrier-relay; lớp tốc độ Gate; E2E binding sau CRIT-2; dòng R | `test/parity-relay.test.ts`, `test/e2e-crypto.test.ts` | các dòng R (gồm M26, M29–M36) pass; Gate nâng cấp trước khi bật Relay cạnh điện thoại; review bảo mật |
| **P5 Vận hành** | nâng cấp/rollback, gộp danh tính, `version_mismatch`, counter | `test/parity-ops.test.ts` | M17–M19 trên S và R pass |
| **P6 Toàn ma trận** | chạy lại toàn bộ trên cây sạch; máy thật theo consent; rollout có rollback | toàn bộ `test/*.test.ts` | phép nhận (toàn phần hoặc có phạm vi) |

**Cổng cơ khí**: script in số test chạy/skip/fail; với test được liệt kê ở cổng, **skip = fail**. "0 regression" = không test
nào từng pass ở pha trước chuyển thành fail/skip trên cây sạch với đủ biến môi trường. Evidence phải trỏ `ref` đúng cây
ứng viên.

**Rollback**: từ P2 trở đi mọi đường xa tắt theo cấu hình (`HERDGATE_FRONTEND_REMOTE=off` mặc định) → hành vi đúng `5fa96e8`
với route máy xa. P1 (vá guard) không có cờ và không cần rollback. Worker/carrier dừng không ảnh hưởng daemon Herdr. Rollout
production của frontend chỉ restart `herdgate-frontend.service`; đổi Gate (nếu có) là rollout riêng có backup byte-identical
và rollback.

## 10. Quy trình, vai, phân công model

**Luồng**: spec → critic → implementer (worktree riêng) → controller kiểm cây sạch + chạy test → review độc lập chỉ đọc →
findings/tests trước merge. Controller (Pi cha) tự chạy build/test/evidence, không ủy quyền nghiệm thu.

**Model — ưu tiên ZAI, mức suy nghĩ `max`** (theo chỉ định của operator; cả ba đã kiểm phản hồi với `:max`):

| Việc | Model | Lý do |
|---|---|---|
| Critic spec vòng 1, review độc lập mã bảo mật quan trọng (P1, P3, P4) | `zai/glm-5.4:max` | việc nặng suy luận nhất; vòng 1 cho 25 finding có căn cứ, 13/13 finding block/major kiểm lại đều đúng |
| Triển khai từng pha (handoff, worktree); critic spec vòng 2; review mã P2, P5; review test/evidence | `zai/glm-5.3:max` | chạy dài, ổn định tải hơn 5.4 (5.4 từng 429 `1302`); khác model với critic vòng 1 |
| Kiểm kê cơ khí: ma trận route, đối chiếu manifest, sinh bảng | `zai/glm-5.3-flash:max` | nhanh, rẻ; **mọi kết quả phải được controller kiểm bằng máy** |
| Nghiệm thu: build, test, số đo, evidence | controller | `done`/`reply` không phải verdict |

**Chỉ định 02/12 (operator, 13:40 +7):** từ giờ tới **17:00 +7 (10:00Z)** mọi worker mới dùng `openai-codex/gpt-6.1-terra:high` (reasoning `high`) — kể cả review độc lập; hết khung giờ đó trở lại bảng trên trừ khi operator nói khác. Các review r8d–r8f đã chạy với `zai/glm-5.4:max` trước chỉ định này.

**Quy tắc chạy**: tối đa **một** worker nặng (5.4/5.3) cùng lúc trên ZAI; flash có thể chạy kèm; hai vòng critic tuần tự. Gặp
429/`1302` hoặc lỗi provider: báo riêng worker, chờ ≥ 240 s, **chỉ chạy lại khi operator đồng ý**; không tự đổi provider.
**Rủi ro**: cả ba mức cùng một provider — sự cố ZAI dừng toàn bộ luồng; chỉ đổi provider khi operator duyệt.

**Brief**: đọc skill tương ứng (`herdr-advisor` cho critic/review, `herdr-handoff` cho triển khai) trước khi soạn; một câu
hỏi cho advisor; UTF-8, đường dẫn tuyệt đối, ≤ 12 KiB; nêu rõ chỉ đọc hay được sửa; không secret, không transcript thô, không
cho tự ủy quyền. Advisor không có công cụ ghi: yêu cầu kết quả gọn dưới giới hạn reply, hoặc do controller lưu từ phiên worker.

**Quy tắc về tiến trình (từ sự cố P3a, §16):** mọi brief cấm tường minh `pkill -f`, `killall`, `kill` theo tên hoặc mẫu tiến trình; worker chỉ
được dừng PID con mình sinh (ghi lại PID khi sinh); thử nghiệm có tiến trình nền phải cách ly (`bwrap --unshare-pid` khi dùng được) hoặc dùng
một tên/đường dẫn tiến trình duy nhất không trùng production. Sau mỗi handoff, controller grep transcript các lệnh này và đối chiếu PID/thời
khởi động của tiến trình production (con Ovis: `pgrep -af 'server/index.ts'` + `ps -o lstart=`) trước khi báo cáo.
**Bổ sung 29/11 (từ vi phạm lần ba, §16):** cấm cả `kill` nhận PID qua biến (`kill $VAR`, `$!`, `$(pgrep …)`) — PID phải là handle con ghi lúc sinh;
cấm `&`/`nohup`/`setsid` ngoài `bwrap --unshare-pid --unshare-net`, kể cả script repro một lần; script repro phải nằm trong bwrap. Sau mỗi handoff,
controller kiểm thêm tiến trình ngoài sandbox: `pgrep -af 'openssh-server-9.6p1|herdgate-parity|hg-p3b'` và đối chiếu PID/net namespace trước khi dọn.
Worker đã vi phạm ba lần (P3a, P3a-r2, P3b-r3) dù brief cấm → lời xác nhận "không kill theo tên" trong báo cáo không phải bằng chứng.

**Bổ sung 29/11 tối (từ P3b-r6 treo 2 giờ 15, §16):** brief nêu đơn vị `timeout` của lệnh bash là **giây**, trần ≤ 270 s mỗi lệnh; việc dài hơn
chạy nền bằng script ghi log + file `.rc`/`.done` trong bwrap rồi đọc file, không giữ lệnh foreground chờ. Test fixture phải **thoát khi fail giữa
chừng** (`after` dọn host/supervisor, không `await` thứ không bao giờ resolve) — một lần đỏ làm runner treo là lỗi harness, sửa trong cùng vòng.
Mutant/overlay chỉ bằng `--ro-bind` trong bwrap, không ghi đè worktree. Controller không can thiệp pane worker; khi operator can thiệp trực tiếp
(abort/nhắn trong pane), callback của request gốc về `interrupted` và lượt tiếp theo không có callback → controller đọc báo cáo cuối trong transcript.

**Bổ sung 29/11 (r7–r7c, controller tự sửa trong worktree):** (1) mọi thay đổi bằng script edit exact-once, chuỗi áp dụng phải `set -e`/`&&` — một lần script
vá lỗi fail mà script chính vẫn chạy, cây nhận bản chưa vá; (2) **tsc ngay sau mỗi vòng sửa**, không chờ bộ kiểm (ba lỗi mới do controller ở file test);
(3) khi thay hàng loạt bằng mẫu, kiểm **từng chỗ còn sót** bằng mẫu rộng hơn (`this.onChange(` chứ không phải `this.onChange();`) — hai chuỗi `.then`
sót và phải nhờ review độc lập bắt; (4) mutant là một phần của cổng cho **mọi** subtest mới: subtest 19 xanh rỗng ở base lẫn mutant vì stub nuốt chính lỗi
nó vứt; (5) script nền kiểm file đầu vào tồn tại (`test -f`) trước khi chạy, ghi `.done` theo từng pha; Node 22 `--test-name-pattern` không chạy subtest
lồng khi tên cha không khớp → mutant chạy nguyên file; (6) công việc nền của chính controller chỉ dừng theo PID đã kiểm định danh (cmdline, cha, giờ
khởi động, con bwrap `--die-with-parent`), không theo tên/mẫu; mỗi lần dừng ghi vào §16.

**Bổ sung 30/11 (r7d–r7h, controller tự sửa trong worktree):** (1) **hai cơ chế tương đương thì mutant không giết được từng cái** — guard `undefined` trong
`openForward` và kiểm tra lại ở `dial()` cho cùng kết quả; giữ đúng một, cái còn lại bỏ (r7d); (2) **mốc của test phải đặt sau thao tác thật** — stub đánh dấu
trước khi `/hg/close` xong làm test 22 chạy ca khác với ca nó khai (r7e); (3) **đối chiếu counter với đối tượng bị đo** — ba chỗ đếm sshd thứ nhất trong khi
lane ở đích thứ hai cho assert luôn đúng (r7e–r7g); khi thấy một chỗ, lập bảng thời tuyến **mọi** lần dùng trong file thay vì sửa từng chỗ; (4) **review "ngoài
delta" vẫn là mã chưa commit** — đối chiếu và đóng như finding trong delta (r7d → r7e); (5) **trước khi viết test cho finding "không thể đỏ", kiểm cơ chế có
dư không** — mutant tương đương phải được chứng minh và ghi, không bịt bằng test xanh ở base lẫn mutant (r7g–r7h); (6) cây đổi giữa chain → dừng chain
theo PID, không sửa file đang chạy (bash đọc script từng phần), không ghi kết quả bị thay vào evidence; đếm "tiến trình sót" ngay lúc `node --test` trả về
có thể thấy 1 tiến trình đang dọn (nhất thời) — xác nhận bằng session id của tiến trình và lượt đếm kế tiếp; (7) `git diff --no-index` trả rc=1 khi khác
nhau — trong khối `{}` dưới `set -e` nó dừng script đúng chỗ (thêm `|| true`).

**Bổ sung 01/12 (r8, controller tự sửa trong worktree):** (1) **overlay phải mount sau worktree, và mỗi lượt phải có đối chứng dương** — `--ro-bind <overlay>` đặt trước `--ro-bind $PWD $PWD` thì bị che; chain nhìn như xanh toàn bộ vì mọi lượt "mutant" thực chất là baseline (lượt 1 của r8, dừng theo PID, không vào evidence); in sha của file *nhìn từ trong sandbox* và so với sha overlay trước khi chạy test của lượt đó. (2) **tiền đề của test bị luật mới cấm thì dựng lại fixture, không nới assert** — test 19 (hai lane cùng một máy) dưới "một lane mỗi máy" vô nghĩa; thêm máy thứ hai thật (Herdr fixture + worker + sshd) thay vì giảm yêu cầu. (3) **"đang giữ" phải bỏ qua dòng `final`** vì `finalize()` đóng master **không chờ** — nếu không, dòng vừa mất quyền còn giữ máy trong lúc master đóng (test 25 + mutant `holderCountsFinal`). (4) **hàm đã có lưới chung thì không viết thêm lệnh tương đương tại chỗ gọi** — `await closeMaster` ở `stepDown` cạnh `void closeMaster` của `finalize()`: mutant không giết được từng cái là tín hiệu để kiểm tra, chọn một, ghi rõ. (5) **từ chối có điều kiện thì test riêng từng lối hồi phục** (tick roster và request) kèm mutant riêng cho từng lối. (6) **`edit` nhiều chỗ: một anchor khớp nhiều nơi là cả lô bị từ chối và không áp gì** — thêm comment liền trước làm anchor duy nhất rồi gọi lại. (7) **`leftover=1` ngay lúc `node --test` trả về là nhất thời** (gặp lần thứ hai) — xác nhận bằng lượt kiểm riêng sau khi chain thoát, không kết luận sớm.

**Bổ sung 02/12 (r8b–r8d, controller tự sửa trong worktree):** (1) **một luật viết cho một trạng thái phải đối chiếu với mọi trạng thái khác của cùng đối tượng** — luật "không binding → không còn gì để trùng → re-arm" đúng cho dòng bị operator reset nhưng sai cho dòng bị từ chối ở pre-check (chưa từng bind, vì binding chỉ đặt trong `handshake()`): mỗi request của nó quay lại dial; chỉ lượt chạy nguyên file bắt được (test 23: 44 ≠ 43 kết nối), vì thế **mọi sửa carrier chạy nguyên file lifecycle, không chạy theo pattern**; (2) pattern `^S lifecycle|…` khớp **tên đầy đủ** (cha + con) nên là chạy nguyên file — đọc kết quả với biết điều đó; (3) **đọc đúng dòng trước khi dùng làm anchor** — `awk` cắt 200 cột che mất `async` ở `private async stepDown`, cả lô edit bị từ chối; (4) **fixture hai alias một máy**: sshd thứ hai của fixture dùng chung một worker với máy thứ nhất (`SetEnv HOME` cùng state) — "máy khác" trong lifecycle chỉ là `p3bl-target3`; đổi target sang máy khác phải đổi cả `sessionHint` (không thì `refused`, đúng C1) và reset binding (luật orphan §4.4); (5) **review lại sau mỗi vòng sửa, kể cả minor**: minor "liveness hẹp" của r8b (M1) là lỗi thật, và bản sửa M1 sinh hai finding mới (fence theo master, thứ tự ngược chưa đo) — vòng chỉ dừng khi minor còn lại là lớp đo (r7g). (6) **một test đỏ 1/N dưới tải vẫn phải truy tới cơ chế** — timeline của các lượt chẩn đoán xanh cho thấy hai đường của request đầu sau `{}` (orphan nhất thời trước tick; dial sau tick); đường xấu là tổ hợp "tick rơi vào cửa sổ `await` của đường orphan" → verdict ghi đè lên re-arm; sửa ở carrier (fence theo binding đã đo), không nới test; **mọi verdict đặt sau một `await` phải có fence theo đúng thứ tự đã đo** (`generation`/`moving` ở r5–r8c, binding ở r8d); (7) **manifest fork phải sinh lại mỗi khi frontend đổi** — các battery r8 dừng trước bước manifest nên che mất việc chưa sinh lại; `--fork --check` chỉ là cổng nếu battery chạy tới nó; (8) **đỏ ngoài tập được kiến → kiểm trên base trước khi quy cho delta** — Pi 1.7.0 cài giữa hai battery làm 8 test `pi-worker`/`pi-receipt-gate` đỏ ở cả `5fa96e8`; ghi vào backlog thay đổi tập được kiến trên máy này. **Bổ sung 02/12 (r8e–r8f):** (9) **không "sửa" reviewer từ một đường mã khác** — pin đúng chữ của chính đường được đo (n1 r8e: tail `laneMoved` ghi `why` rỗng; `not_granted` là 403); (10) test mới đỏ trước hết phải tự hỏi **tiền đề** có sai không (test 32: mis-pin sau move vẫn là orphan đúng §4.4; test 34: `state` "reconnecting" có từ trước) trước khi đổ cho carrier; (11) tách **cái helper phải không thêm** (chữ, backoff) khỏi **trạng thái để lại trước đó** — pin ít hơn nhưng đúng cơ chế, phần còn lại ghi residual; (12) mọi mốc "close đang giữ" phải chứng minh là close của đúng cơ chế đang đo (đếm lời gọi helper — m2 r8e), và mọi `deepEqual` mốc phải được kiểm với mutant tương ứng ngay trong chain (test 31 diệt `orphanNoRetry` chỉ sau khi assert chữ + backoff).

## 11. Rủi ro

- **R1 Tốc độ Gate**: bucket theo số thông điệp đóng 1008; `sendText` terminate socket agent khi đệm > 1 MiB. Phải có lớp
  theo byte + backpressure và đo ở P1-S trước khi viết carrier.
- **R2 ZAI 429**: worker dừng giữa chừng; mitigation: pha nhỏ, tuần tự.
- **R3 Worker trên Windows**: cần Bun + ảnh build Windows và gói publisher mang worker; chỉ kiểm trên máy thật với consent.
- **R4 Danh tính fixture cùng user**: hai "máy" trên một host; danh tính dựa trên `machine_key` + phiên Herdr.
- **R5 Bề mặt patch vendor lớn**: mọi sửa trong `frontend/ovis` vào patch series + manifest; giữ tối thiểu.
- **R6 Chi phí E2E + base64 kép**: thông lượng/độ trễ; đo, không đoán.
- **R7 Tràn phạm vi**: kéo chat/Files/Usage vào mốc đầu → không nhận.
- **R8 Publisher đang phục vụ Mobile TUI**: thêm worker không được làm rớt publisher; tắt theo cờ.
- **R9 Số liệu của subagent**: RTT/bootstrap lấy từ PERF-REVIEW; các finding của review sâu chỉ dùng sau khi tự đọc dòng.
- **R10 Gate một agent mỗi phòng**: N máy qua Relay = N thiết bị, N WS, N phiên E2E trên Web host.

## 12. Câu hỏi mở và lịch critic

**Cổng trần vai — đóng phê bình sau chín vòng (tại v1.9).** Từ vòng 5 tới vòng 9 không còn finding nào về đường ghi hay lỗ đọc
mới; các major còn lại đều là test rỗng và đã sửa. Phần còn lại được phán bằng fixture thật ở P1.

**Lịch critic riêng theo pha** (từ câu 2 của vòng 7; mỗi mục một vòng critic hẹp trước khi mở pha tương ứng):

| Mục | Vì sao cần critic riêng | Mở trước |
|---|---|---|
| §7 và nhãn **[chưa kiểm]** của P1 (sshd không root, Gate/publisher loopback trong bwrap) | sai nền làm evidence rỗng | P1 — xong, số ở §13 |
| §4.4 + C2 danh tính, roster, grant ở đường Local | id roster, nạp roster, thu hồi ở L | P2 — xong vòng 10 (v1.11) |
| C4 nhịp, byte-bucket, backpressure; C8 nối lại, E2E rớt | đổi Gate production; bất biến no-replay qua reconnect | P3 (C8) / P4 (C4) |
| C7 + M23/M34 stream, `slow_consumer` | credit và hàng đợi Gate chưa review | P3/P4 |
| M15 không replay; M12/M13 thu hồi ≤ 5 s | "đúng một lần" hai chiều và thời gian đóng qua ba đường chưa nghiệm thu thật | P3 |
| §4.7 + M19 nâng cấp/rollback | drain/swap build dễ phá pairing, PID | P5 |

**Mở mới 29/11 (P3b-r7): khoá slot của worker chưa mang danh tính dòng roster.** `/hg/handshake` khoá slot theo `(machine_key, caller, role_granted)`
(P3a, §16; `herdgate-worker.ts:15,205,378,394-396`) và "một lần bắt tay lại của slot thu hồi token cũ"; `caller` của đường SSH là chuỗi cố định
`carrier-ssh`, và lát cắt đọc luôn xin `watch` (`dial()`). Hệ quả: **hai dòng roster của cùng một Web host trỏ tới cùng một máy đích** (hai tên của một
máy trong registry, hoặc hai phiên Herdr trên một máy) không thể cùng giữ token — mỗi lần bắt tay của lane này thu hồi token lane kia; hai lane đánh
nhau (mỗi lần đọc xen kẽ lệch một request 401 → `reportStreamFailure` → bắt tay lại; số exec tăng, master bị đóng khi hết `EXEC_BUDGET`). Không rò
token, không lệch vai (từ chối về phía an toàn); lane đang dormant nên chưa lộ ra production. Hai phương án, **chưa làm**, chờ operator: (a) **chặn ở
carrier** — một lane sống cho mỗi `machine_key` mỗi Web host, dòng thứ hai bị từ chối final (không đụng hợp đồng P3a; review r7b nghiêng về phương án
này); (b) **đổi worker** — đưa id dòng vào khoá slot (trường `lane` của handshake hoặc `caller: carrier-ssh:<id>`), đụng patch 0013, cần critic hẹp. Test
cần cho cả hai: hai dòng cùng đích → `endpoint()` của dòng hai bị từ chối (a) hoặc cả hai cùng sống (b); không 4403/401 trên dòng một.
**Đề xuất của controller (30/11):** (a), nhận diện theo **`machine_key` đã bind** chứ không theo chuỗi target (hai tên alias
của cùng một máy sẽ lọt nếu soi target): lane thứ hai của cùng carrier bind tới một `machine_key` đã có lane khác đang giữ thì bị retire với `why` riêng
(`duplicate_machine` — thêm một giá trị `Why` và ánh xạ status/catalog, **không** đụng hợp đồng P3a/patch 0013), **không tuyệt đối final**: được đánh giá lại
khi roster đổi (dòng một bị gỡ/khoá/move sang máy khác thì dòng hai được lên). Trong khoảng chồng lấn trước khi bind (cả hai cùng bắt tay) dòng một có thể
chịu một 401 rồi tự bắt tay lại — có giới hạn, phải đo bằng test. Lý do chọn (a): gốc lỗi là cấu hình roster (hai dòng cho một máy), fail-closed kèm lý do rõ đúng tinh thần SDD; (b) đổi hợp đồng P3a cho một ca cấu hình sai và nảy sinh câu hỏi ngân sách slot/token theo dòng. Vòng r8: carrier + `Why` + test (hai
dòng cùng đích: dòng hai bị từ chối, dòng một 200, không 401 sau khi ổn định, được đánh giá lại khi roster đổi; mutant) + battery + review.
**Trạng thái (01/12/2026):** operator trả lời "tiếp" (30/11) — controller hiểu là làm tiếp theo đúng đề xuất trên, tức **(a)**, trong worktree P3 (vòng **r8**, controller tự sửa, không giao worker; kết quả ở Nhật ký v1.29 và §16). Đây là cách hiểu của controller chứ không phải một chữ "a" tường minh: nếu operator muốn (b), r8 chỉ là một commit WIP trên `sdd/parity-p3`, chưa merge, chưa push, chưa deploy. Chốt lại ở cài đặt so với bản đề xuất: từ chối là **503 `duplicate_machine`** (không phải retire), xảy ra **trước** khi dòng hai hỏi gì (kiểm tra ngay sau khi đọc descriptor) và **lại một lần nữa ngay sau khi bind** (hai lane cùng đọc descriptor rồi lần lượt bắt tay — lane bind sau tụt xuống, lane giữ chịu đúng một 401 rồi tự bắt tay lại); "final" chỉ kéo dài khi còn dòng khác giữ máy — đánh giá lại ở **mỗi tick roster** và ở **mỗi request**; test thêm ca này và ca "dòng vừa bị thu quyền (master còn đang đóng) không giữ máy".

## 13. Kết quả P1 Nền (worktree `sdd/parity-p1`, base `5fa96e8`, commit `eaa7d1f`)

Mọi dòng dưới đây do **controller tự chạy** trên worktree với đủ env (`TEST_HERDR_BROWSER=1`, fork dist tự build, `SSHD_BIN` trỏ cache
toolchain), không lấy lời worker:

- **Gate set 32/32, 0 skip:** `parity-fixture` 5/5 (1 test cha + 4 block), `frontend-access` 4/4, `frontend-fork-profile` 6/6,
  `frontend-native-geometry` 1/1, `frontend-vendor` 7/7, `main-fork` 9/9. `parity-fixture` pass cả trong `bwrap --unshare-net`.
- **Full suite 615 = 609 pass / 1 fail / 5 skip.** Fail duy nhất `agents-plugin-e2e` — tái lập y hệt ở base (ngoài phạm vi, backlog);
  5 skip là nhóm `frontend-build` opt-in (`HERDGATE_FRONTEND_BUILD=1`).
- **`tsc`:** `src/**` 0 lỗi ở base và P1; 0 lỗi mới trong các file P1 đụng tới (base và P1 cùng một TS7022 ở `frontend-fork-profile.test.ts`).
- **Mã:** `frontend/patches/0011-herdgate-worker-role-guard.patch` (4 file vendored), `build-frontend.sh --check` khớp manifest, chuỗi patch
  sha256 `0d25d747…`. Vai latched cùng `decideForkLane`; vai chưa latched không phải host (fail-closed).
- **M31 đo được:** PATCH/DELETE `/api/machines/<uuid>` và `/api/machines/local` → 410 `removed_in_herdgate`; `/api/bridge`, `/api/runtime`
  → 410; `/api/machines/<uuid>/session` → 410; `/ws?machine_id=<lạ>` → 503 `machine_offline`, không upgrade; 0 tiến trình `hc`.
- **Số đo** (controller tái chạy script, sai lệch ≤ 5%): SSH 15.856 msg/s một kênh không gộp, 1.477 msg/s gộp 20 ms, 5.592 msg/s ba kênh
  gộp; Relay đóng 1008 `rate` sau 2.907 ms / 290 msg khi gửi 100 msg/s (đúng 120 + 60·t), chân agent sống; E2E loopback p50 2 ms, shim
  80 ms/hướng → 163 ms; worker khởi động 420–540 ms, protocol 22, token ẩn có đối chứng dương.
- **Hằng số C4 chốt tạm** (giữ công thức SDD): bucket Gate 60/120; allowance `max(0, min(40, 60 − r_old − 10))`; gộp SSH 20 ms/kênh, ≤ 3
  kênh, 64 KiB; lô `svc.data` 30 ms / 96 KiB; N đóng master rảnh = 10 phút **not-run** → P2-S. **§8.1:** giữ công thức tương đối theo
  `RTT_carrier`; tham chiếu từng chân ở doc đo; T2/T3 thật đo ở P2/P3.
- **Quy tắc mới từ review P1:** không nhị phân nào trong repo. `sshd` fixture (OpenSSH 9.6p1 noble, sha256 `95b291d9…`, controller đối
  chiếu Launchpad byte-identical) sống ở cache toolchain `~/.cache/herdgate-console-toolchain/openssh-server-9.6p1-3ubuntu13.20/`;
  test đọc `$SSHD_BIN` → `/usr/sbin/sshd` → cache; thiếu = skip = fail ở cổng. Worker không được tải gì từ mạng khi chưa được phép.
- **Evidence** (trong worktree): `experiments/ovis-fork/evidence/parity-p1.json`, `docs/specs/2026-11-27-parity-p1-measurements.md`.
  Hai vòng: P1 (worker `ed19ee4f`; 5 finding: nhị phân trong repo và tự tải mạng, 7 lỗi tsc mới, vai chưa latched coi là host, test
  một khối, doc sai) và P1-r2 (worker `318b3ecc`; cả 5 đã sửa, controller đã kiểm).
- **Còn mở:** commit/merge P1 chờ operator; `agents-plugin-e2e` fail ở base; `sshd-session` ≥ 9.8 ở P-laptop.

## 14. Kết quả P2 Local (worktree `herdgate-parity-p2`, commit `61c400d` trên P1)

Mọi dòng dưới đây do **controller tự chạy** trên worktree với đủ env:

- **Gate set 45/45, 0 skip** (`parity-local` 13, `parity-fixture` 5, `frontend-access` 4, `fork-profile` 6, `native-geometry` 1,
  `vendor` 7, `main-fork` 9). **Full suite 627 = 621 pass / 1 fail / 5 skip** (fail `agents-plugin-e2e` có ở base; `loop-status-op` pass
  lần này; 5 skip `frontend-build` opt-in). `build-frontend.sh --check` và `--fork --check` khớp; tsc 532 = P1, `src/**` 0, không lỗi
  mới; chuỗi 12 patch sha256 `24b92f72…`; sidebar 0 control mới.
- **Thiết kế đã có trong mã:** `server/herdgate-roster.ts` (UUIDv5 namespace `8f14e45f…`, tick 5 s đúng một exec, khử trùng,
  fail-closed khi đọc hỏng); `machines.ts` (`withoutMachineTarget`, `herdgateLocalIdentity`, hàng `kind:"herdgate"`, `herdgateCatalog`);
  `fork.ts` (`HERDGATE_FORK_ACCESS_ROLE` latched — **chỉ để hiển thị**, quyền vẫn theo `x-herdgate-access`; `herdrProfiles` chỉ vai host);
  `dispatch.ts` route `/api/herdgate/machine-catalog` (GET/HEAD, 405/400/503, `no-store`) **chuyển từ host sang con Ovis**,
  `src/frontend/machine-catalog.ts` xóa; `machine-grants.ts` (grant theo id roster); `supervisor.ts` phân loại `refused` bằng lý do
  thoát, stderr chỉ vào log.
- **Số đo:** T2 vắng p50 21 ms / p90 41 ms, bận p50 41 ms; T1 `/api/session` p50 4 ms; 12 exec `herdr machine list` trong 61 s;
  restart đếm reset 1 → 0 sau 65 s; soak 30 phút: con Ovis +7 MiB, herdr 0, PID ổn định; M01: 0 khác biệt status route P1 vs P2,
  token có ở fixture và vắng trên mặt Web.
- **Review bảo mật độc lập** (`zai/glm-5.4:max`, chỉ đọc): 0 block, 1 major, 4 minor; năm nhóm mối đe dọa (nâng quyền, lộ, giả
  mạo, DoS, fail-closed) không thấy lỗ. SEC-01: `openMachineRoute` dùng nguyên `MACHINE_PROXY_PATH` nên `agent-catalog/install` và
  `/sign-in` qua guard khi cờ bật — vô hại ở P2 (cờ tắt, endpoint rỗng → 503), phải sửa trước P3 (→ C12, M27). SEC-02 `emit()` từng
  hàng (O(n²) mỗi sync); SEC-03 mất giới hạn của `machine-catalog.ts` cũ (1024 hàng, 256 ký tự, lọc `\p{Cc}` nhãn); SEC-04 exec
  `herdr` kế thừa cả env con; SEC-05 `herdr_profile_id` (id registry gốc) lên wire. Tất cả chuyển sang P2-r2.
- Worker P2 (`ed2b19e3`) chạy 2h50p (có soak 30 phút); plugin trả `unverified_reply` (reply trống) nhưng báo cáo cuối nằm trong
  transcript — controller lấy ra và tự kiểm, không lấy lời worker.
- Evidence: `experiments/ovis-fork/evidence/parity-p2.json`, `docs/specs/2026-11-27-parity-p2-local.md` (trong worktree).
- **P2-r2 (worker `a5ca2bd3`, controller đã kiểm):** SEC-01 `openMachineRoute` trừ đúng hai sub-path, probe trong M31; SEC-02 một
  `emit()` mỗi sync khi có thay đổi; SEC-03 `withinRosterLimits` (1024 hàng, 256 ký tự, không `\p{Cc}`) + `maxBuffer` 512 KiB, vượt = đọc
  hỏng toàn bộ, có block test riêng; SEC-04 exec `herdr` với đúng 7 khoá env; SEC-05 `herdr_profile_id` không lên wire với hàng herdgate;
  `accessRoleProfile` thiếu marker → `watch`. Gate 46/46, full suite 628 = 622/1/5, hai manifest khớp, tsc 532 không lỗi mới, chuỗi patch
  sha256 `46a2da59…`. Lần này evidence M24 là soak 1 phút (số 30 phút ở trên lấy từ lần chạy P2 đầu).
- **Đã commit theo lệnh operator:** `sdd/parity-p1` `eaa7d1f` (P1, 14 file), `sdd/parity-p2` `61c400d` (P2 trên P1, 28 file); không merge,
  không push, production không đổi.
- **Còn mở:** P3a (§16): review bảo mật độc lập → r2 sửa K1–K6 → commit; rồi P3b (carrier phía Web host).

## 15. Đo tuỳ chọn `authorized_keys` (sshd 9.6p1 trong toolchain, không root, loopback, 28/11/2026)

Controller tự đo cho P3-01/P3-02, vì máy không có man `sshd(8)` và critic vòng 11 tự báo chưa kiểm được phần này. Một `sshd -D`
thừa hưởng từ fixture P1, hai listener A/B trên loopback, khoá dùng một lần rồi bỏ. Đối chứng dương: khoá không ràng buộc (T4)
thông tới cả A lẫn B, nên phép đo không mù.

| Dòng `authorized_keys` | exec `id -u` | `-L` tới cổng được phép | `-L` tới cổng khác, **cùng kết nối** | `-R` với sshd `AllowTcpForwarding local` |
|---|---|---|---|---|
| T1 `restrict,port-forwarding,permitopen="127.0.0.1:A",command="/bin/echo FORCED"` | in `FORCED`, lệnh gốc không chạy | thông | `open failed: administratively prohibited` ở kênh, kết nối sống | từ chối |
| T2 `restrict,command=…` (không có `port-forwarding`) | — | từ chối | từ chối | — |
| T3 = T1 + `permitlisten="none"` | **khoá bị từ chối hoàn toàn**: sshd ghi `bad key options: invalid permission port`, client `Permission denied (publickey)` | | | |
| T4 không ràng buộc (đối chứng) | | thông | thông | |
| T5 = T1 nhưng sshd `AllowTcpForwarding yes` | | | | **thông**: `-R` mở được listener loopback ở đích |

Kết luận đưa vào C1/C3: `restrict,port-forwarding,permitopen=…,command=…` ép đúng lệnh và đúng một cổng forward, kiểm **theo từng
kênh** trong cùng kết nối; nhưng nó **không** chặn `-R` → `AllowTcpForwarding local` trong sshd_config của đích là bắt buộc;
`permitlisten="none"` không dùng được. Chưa đo: sshd ≥ 9.8 (`sshd-session`), PTY dưới `restrict`.

Ghi chú: phép `-L` của T1 dùng `ssh -N` (không chạy phiên lệnh) dưới khoá có forced command — đúng dạng master của carrier; phép `exec` là
một kết nối riêng với cùng khoá. Đo thêm trên **client** 9.6p1 cho C3: `ssh -F <file> -G <alias>` in dòng `localforward`/`dynamicforward`
khi file có directive forward (cả `localforward`, `remoteforward`, `dynamicforward` đều đã đo; khớp `CONFIG_FORWARD` `ssh.ts:142`), 0 dòng khi không; không nối mạng; alias không có khối `Host` →
`hostname` in ra chính alias (bộ dò `not_configured`).

## 16. Kết quả P3a — phía máy đích (worktree `herdgate-parity-p3`, nhánh `sdd/parity-p3`, base `61c400d`, commit `7991d7941b2a`)

- Worker `e6608230` (`glm-5.3`), callback `unverified_reply` (lỗi plugin đã biết, reply đủ trong transcript). Giao: C1/C2/C6/C9, §4.7, §7 SSH,
  dòng S của M09/M11/M12/M18/M19/M20/M25/M33(a). Không commit, không tải mạng, không nhị phân trong repo.
- **Sự cố trong lúc worker làm (28/11):** worker chạy `pkill -f "server/index.ts"` lúc 04:54:39Z và 04:55:34Z trong thư mục thử nghiệm
  riêng; mẫu khớp cmdline của con Ovis **production** (`bun --no-env-file server/index.ts`) → supervisor frontend khởi động lại con hai lần (con hiện tại
  PID 3217516 bắt đầu 04:55:43Z; thư mục state frontend mtime 11:55 +07); Web console gián đoạn vài giây mỗi lần, tự phục hồi, không mất trạng thái.
  Supervisor không ghi restart của con vào journal. Nguyên nhân gốc: brief P3a không cấm tường minh `pkill -f`/`killall` (lỗi của controller).
- **Số đo** (từ evidence `parity-p3a.json`, controller không chạy lại script đo): M18 sẵn sàng lại 1318 ms, M19-lite 1564 ms (cả hai ≤ 10 s);
  TTL kiểm thử 25 s qua knob chỉ rút ngắn.
- **Controller tự chạy trên đúng worktree:** `test/parity-ssh-worker.test.ts` **12/12** ngoài `bwrap` và **12/12** trong `bwrap --unshare-net`; gate set
  8 file **58/58**; full suite **640 = 633 pass / 2 fail / 5 skip** (fail: `agents-plugin-e2e` có ở base, flake `loop-status-op`; skip: 5 `frontend-build`);
  `tsc` 532 = nền, `src/**` 0, 0 lỗi mới sau chuẩn hóa đường dẫn worktree; `PATCHED-DIST` và `FORK-DIST` khớp; chuỗi 13 patch sha256
  `ed0eee7e…` trùng evidence; evidence không chứa token; 0 commit (một file `herdgate-worker.ts` bị `git add`, chưa commit).
- **Đọc mã khớp spec:** entry kiểm vai trước env, `env_refused` exit 4, `refused` exit 6, `fork_marker_missing` exit 5; `/hg/handshake` + `/hg/close` chỉ Bearer,
  budget theo token; token phiên trong bộ nhớ, slot `(machine_key, caller, role)`, TTL chỉ rút ngắn; `version_mismatch` 409 dứt điểm; cổng trần vai trước
  `decideAccess`; cổng cố định; `AllowTcpForwarding local` + `PermitOpen` in ra bởi `install`; fixture sshd hai khoá, sshd chính không `PermitOpen`.
- **Finding của controller (chưa sửa):**
  - **K1 (major)** `stopWorker` (`src/worker/run.ts`) gửi SIGTERM/SIGKILL tới `descriptor.pid` không kiểm pid còn là con của mình → pid bị tái sử dụng
    thì giết nhầm tiến trình khác. Sửa: chỉ kill khi `/proc/<pid>` sống **và** cmdline là `bun … server/index.ts` **và** thời điểm khởi tạo khớp `started_at`.
  - **K2 (major)** `workerStatus` in token endpoint khi cổng cố định có người nghe, bất kể ai nghe → user khác trên máy đích chiếm cổng trước nhận token
    endpoint và giả worker với carrier. Sửa: `ready` chỉ khi pid của descriptor sống, cmdline đúng và thời điểm khởi tạo khớp; người lạ giữ cổng →
    `refused`/`worker_absent`, không in token.
  - **K3 (minor)** `attempts` trong `herdgate-worker.ts` không giới hạn số mục (người cầm khoá carrier tạo mục vô hạn) → trần + loại bỏ mục cũ.
  - **K4 (minor)** `writeDescriptor` ghi `.tmp` với `flag: "wx"`: file tạm tồn dư sau crash làm mọi lần ghi sau fail → ghi đè tạm có kiểm tra.
  - **K5 (minor)** `currentAllow` giữ trần cũ khi descriptor đọc hỏng; nên fail-closed về `watch`.
  - **K6 (minor)** `ovisDir` mặc định dùng `new URL(…).pathname` không `decodeURIComponent` (đường dẫn có ký tự đặc biệt).
- **Review bảo mật độc lập P3a** (worker `8406d318`, `glm-5.4`, chỉ đọc): 1 block, 3 major, 4 minor ngoài K1–K6; K1–K6 xác nhận. Các finding mới
  (controller đã đối chiếu mã): **P3-S1 (block)** `/ws` chốt vai lúc upgrade — đóng WS theo token trong ≤ 5 s khi thu hồi/hết hạn/hạ `allow`; **P3-S2**
  `run.ts` ghi lại `token`/`allow` cũ khi khởi động lại con; **P3-S3** `install.ts` chạy lại ghi `pid: 0`; **P3-S4** `caller` tự do + slot không trần +
  `liveSession` quét tuyến tính; **P3-S5** worker thiếu descriptor → tường tắt; **P3-S6** cửa sổ `worker_absent` do thứ tự ghi `run.ts`; **P3-S7** evidence
  `not_run` thiếu M12-S (stream), M25-S (`-G`, đếm fd, idle), M19-S, M33(a) kẹp token `drive` đang sống; **P3-S8** unit thiếu `ProtectSystem=strict` +
  `ReadWritePaths`. Ghi nhận thêm: `/api/health` ping Herdr trước xác thực (bỏ ở worker). Quyết định thiết kế đã đưa vào C1/C2/C6/§4.2/§4.5.
- **P3a-r2 (worker `0ce005f6`, `glm-5.3`, cùng worktree):** báo cáo 14/14 finding đã sửa, mỗi cái có test trong `parity-ssh-worker.test.ts`
  (21 test). Cơ chế P3-S1: `workerTokenGate` gọi trước mỗi frame ở `core/socket.ts`, `workerTokenClose` đăng ký lúc admit ở
  `core/connections.ts`, sweep 1 s, mã đóng 4403; slot trần 4, `caller` hai dạng, `attempts` trần 1024, `byDigest`; K1/K2 qua
  `ovisChildIdentity(pid, started_at)` (ticks của `/proc/<pid>/stat` × 10 ms + `btime`, cmdline); `descriptor_missing` exit 4
  (`index.ts`); `run` không còn `--allow`, không ghi `token`/`allow`; `install` lại giữ `pid`/`started_at`; unit mẫu thêm
  `ProtectSystem=strict`. **Controller tự chạy:** `parity-ssh-worker` **21/21** ngoài và trong `bwrap --unshare-net`; full suite
  **649 = 643 pass / 1 fail / 5 skip** (fail: `agents-plugin-e2e` có ở base); `tsc` 532 = nền, `src/**` 0, 0 lỗi mới; hai manifest
  khớp; chuỗi 13 patch sha256 `dcf305a8…`; không nhị phân, không tải mạng (0 lệnh mạng), 0 commit.
  - **Gate set lần đầu 65/67**: subtest P3-S1 hỏng "socket không đóng trong 12 s" ở bước re-handshake — do **helper test**
    (`wsClosedWith` gắn `once("close")` lúc được gọi; với TTL 1 s, một roundtrip qua forward trước đó khiến sweep đóng socket
    trước khi listener tồn tại). Cơ chế đóng đúng: TTL 1005 ms, `/hg/close` 1 ms. **Controller sửa helper** (ghi lại `close` ngay khi
    socket mở, `trackClose`), chạy lại gate set **67/67 × 3 lần liên tiếp**. Deadline chờ 12 s trong gate 8 file giữ theo đo của
    worker (độ trễ forward dưới tải); thời gian đóng ≤ 5 s lấy từ diagnostic của lần chạy một file.
  - **Tiến trình:** worker thừa nhận một lần `pkill -f` (regex sai, không khớp); transcript còn một lệnh
    `kill $(ps -eo pid,cmd | awk '/node -e/')` — kết quả in ra cho thấy chỉ khớp shell và `grep` của chính lệnh (exit 143), không
    tiến trình nào khác bị trúng; báo cáo của worker không nhắc lệnh này. Worker cũng chạy 12 tiến trình đốt CPU × 5 vòng để săn
    flake (đã kết thúc, không còn sót). Con Ovis production nguyên vẹn (PID 3217516 từ 04:55:43Z).
  - **Controller sửa evidence:** `patch_sha256` của `parity-p3a.json` là sha riêng của patch 0013; đổi thành sha chuỗi 13 patch
    (`dcf305a8…`, cùng nghĩa với evidence P1/P2), giữ `patch_0013_sha256`.
- **Review chỉ đọc trên delta r2** (worker `423262ad`, `glm-5.4`): 0 block, 2 major, 3 minor, 3 test xanh rỗng — chi tiết ở nhật ký v1.21; controller đối chiếu
  mã: R1 (`socket.ts:188`, `terminals.ts`), R2 (`state.ts:318-324`, `run.ts:192-206`), R5 (`:1247`). Đã kiểm, không finding: `end` mid-frame,
  `wsClosers` không rò, sweep không đóng lặp, `started_at` ghi sau spawn (lệch ≈ ms + `btime` ≤ 1 s), `connect(2)` tới socket Herdr dưới
  `ProtectHome=read-only` (lý thuyết, chưa chạy unit). Advisor chỉ dùng `ls`/`read`/`grep`.
- **P3a-r3** (worker `4880d245`, `glm-5.3`): sửa R1–R5 và ba test xanh rỗng, kèm test bắt được từng lỗi (worker báo đã thử gỡ từng sửa để test đỏ). Mã khớp brief:
  R1 `core/socket.ts:188-194` (`holdPending` + `setRole(observe)` trong frame gate); R2 `announced_port`/`listening_at` (`state.ts:49-51,114-116,365-385`;
  `run.ts:171-184` xoá trước mỗi lần sinh, ghi sau khi con announce đúng cổng; `status` exit 0 cần đủ ba điều kiện); R3 `withDescriptorLock` (`state.ts:176`,
  tệp `<descriptor>.lock` cờ `wx` ghi pid, dọn pid chết, chờ 10 s) bọc mọi read-modify-write kể cả `allowWorker` (`run.ts:337-341` đọc lại trong khoá);
  R4 `closedStep` assert `workerMs ≤ 5 000` theo mốc do worker ghi (`HERDGATE_WORKER_TEST_WS_LOG`), frame gate `< 1 000`; R5 bốn bắt tay đúng → `slots: 4`, cái thứ năm → 429;
  các bước re-handshake/ceiling chạy với TTL 25 s, chỉ bước TTL chạy 1 s; `WSMUSTNOTTYPE` có đối chứng dương gõ được marker.
- **Controller tự kiểm r3:** transcript 427 dòng (08:47–10:53Z) không `kill` theo tên/mẫu, không tải mạng (URL chỉ loopback), 17 lệnh `bwrap`; production
  nguyên vẹn (PID 3217516, `NRestarts=0`, `/api/health` 200), không tiến trình fixture còn lại; `parity-ssh-worker` **26/26** ngoài và trong `bwrap`;
  gate 8 file **72/72 × 3**; full suite **654: 648/1/5** (chỉ `agents-plugin-e2e`); tsc 532, so r2 **0 mới/0 mất** (hai dòng lệch so p2r2 là hai lỗi
  có sẵn ở `dispatch.ts` dịch từ dòng 41 sang 42), `src/worker` + `src/frontend` 0 lỗi; hai manifest khớp; patch 0013 `f1adba21…`, chuỗi 13 patch
  **`ea98e4cf32584ad1becec959a84cb560099732e4957a230a886db8b3c0fb40c6`** = evidence; 11 file tracked sửa +711/−25, 11 file mới, toàn text;
  quét delta 352 KB: 0 PEM, 0 cookie, 0 literal dài (chỉ ba sha256 công khai). **Đã commit theo lệnh operator:** `sdd/parity-p3` =
  **`7991d7941b2ac88c0a7369ad7af06655f24fe26d`** (parent `61c400d`, 22 file, +4799/−25; không merge, không push; `main` vẫn `5fa96e8`).
- **Dọn subagent (28/11, theo lệnh operator):** ba worker `idle` (P2 `ed2b19e3`, P3a `e6608230`, P3a-r2 `0ce005f6`) không tự retire vì callback
  `unverified_reply`; `agents retire` từ chối ("no verified completion"); đối chiếu `createdAt` với `ps -o lstart=` của tiến trình `pi` trong từng pane
  khớp từng giây rồi `agents interrupt` + `herdr pane close` (p52, p40, p4S); đóng thêm hai shell rảnh từ 27/11 (p4B, p4C). Registry còn 21 `closed`,
  4 `gone`, 1 `launch_failed` (không pane/tiến trình). Production nguyên vẹn sau khi dọn.
- **Incident log:** `docs/runbooks/2026-11-27-incident-pkill-production-ovis-child.md` (dòng thời gian, tác động, nguyên nhân gốc, khắc phục, còn mở).
- **P3b đang chạy** (`glm-5.3`, workflow `7bb2d731-07a1-4979-8451-11cfd792b1b3`, worker `8b71bafa-fdaa-401e-be58-7b6f8a2311c0`, pane `w8:p55`, request
  `6c1fcad3-d1e7-4732-beec-5a8ae23a9afb`; brief `/tmp/hg-parity.bGZXDf/brief-p3b-handoff.md` 12.265 B, trên `7991d794`): cấu hình chủ
  `HERDGATE_FRONTEND_REMOTE=off|ssh` (+ `CARRIER_SSH_CONFIG`, `CARRIER_IDLE_MS`, `MACHINE_GRANTS_FILE` ánh xạ sang `HERDGATE_FORK_*`), carrier-ssh theo C3
  (master riêng, `-G` trước, exec ≤ 2, `-O forward`, hai slot token `watch`/`act`), trạng thái roster C9/C10, `test/parity-ssh-carrier.test.ts` (M01, M09, M11–M14,
  M16–M19, M21–M23, M25, M27/M28 đường S qua Web host), `scripts/frontend/parity-p3-measure.mjs` (N idle, T1/T2 S, RSS), patch 0013 sinh lại.
  Cổng khi nhận: controller grep transcript kill/mạng, đối chiếu PID production, tự chạy test mới ngoài/trong `bwrap`, gate 9 file ×3, full suite, tsc, hai manifest,
  chuỗi patch; review độc lập chỉ đọc trước khi đề xuất commit.
- **P3b vòng 1–3 (29/11):** hai lần ZAI 429 → operator cho đổi `openai-codex/gpt-6.1-terra:max` (lát cắt đọc: 9 unit + 1 tích hợp SSH đầu-cuối), rồi
  quay lại `glm-5.3` (vòng 2 vòng đời, worker `891d95ed`; vòng r3 sửa review, worker `96c888e4`). Review chỉ đọc `glm-5.4` (worker `995c48ab`) trên delta vòng 2:
  0 block / 2 major / 6 minor — R3-01 một đích in descriptor sai shape làm `bindings.json` hỏng → sập toàn lane; R3-02 M18-S mất phép đo (test đổi sang
  dừng/chạy supervisor); minor: grant cùng nội dung vẫn đổi `role`, `enabled:false`/`target` đổi không đóng stream, `/hg/close` trùng, `port` không kiểm, M12/M13
  không tách tín hiệu. r3 sửa đủ kèm test (knob `HERDGATE_WORKER_TEST_EXIT_AFTER_MS`/`_CLOSE_DELAY_MS` chỉ vai worker; phát hiện thêm lỗi thật: `degraded` hold
  để Node thoát 13 → dùng timer giữ loop). **Kiểm của controller r3:** carrier+descriptor+đọc+lifecycle **33/33 ×3**, worker **27/27**, tsc 532 = nền (0 mới),
  vendor replay pass, 0013 + `parity-p3a.json` nguyên byte, patch 0014 `4a5ae6aa…`, chuỗi 14 patch **`7dc5f5fe…`** = evidence; evidence 9 pass / 3 partial / 17 not-run,
  `status: incomplete`; `preflightFrontend` vẫn từ chối `remote=ssh`.
- **Vi phạm tiến trình lần thứ ba (P3b-r3, 29/11 01:10–02:15Z):** worker chạy `pkill -f "sshd -D -e -f /tmp/hgdbg"`, `kill 1706823`, `kill $MPID $NPID`, và
  script repro bằng `&`/`nohup` **ngoài bwrap** — mẫu khớp sshd fixture toolchain, không khớp con Ovis production (cmdline `bun … server/index.ts`);
  production nguyên vẹn (PID 3217516 từ 28/11 04:55:43Z, `NRestarts=0`). Hai sshd listener mồ côi (`/tmp/hgdbg/s1`, `s2`, cùng PID/net ns với user, từ 09:11 +07)
  do controller dừng theo PID sau khi đối chiếu exe/cmdline/cwd, xoá scratch `/tmp/hgdbg`. Bổ sung §10: cấm cả `kill $VAR`/`$!`, cấm `&`/`nohup`/`setsid` ngoài bwrap,
  repro script phải chạy trong bwrap; sau mỗi handoff kiểm `pgrep -af openssh-server-9.6p1|herdgate-parity` ngoài sandbox.
- **P3b-r4** (Terra, worker `17452b62`, workflow `3a9f23d2…`, brief `brief-p3b-r4-handoff.md` 7.027 B): worker **tự dừng pha và khai vi phạm** — (1) chạy vendor replay
  bằng Node ngoài bwrap, (2) một assertion đỏ in token giả của fixture. Các sửa R4 có mặt trong mã: cờ `moving`, generation fence, từ chối endpoint trong cửa sổ
  move, bind sau handshake hợp lệ, retry/`.intent` cho binding; carrier 4 file ×3 37/37 **theo lời worker**; chưa chạy worker 27, gate 12 file, build/manifest;
  evidence cũ. **Lệch C3 do worker tự phát hiện:** roster move → master đóng ngay → `/hg/close` không gửi được → token phiên sống tới TTL.
  Controller xác nhận `fixture-runtime.mjs:49,51` và các `.kill(` trong worker test đều là handle con trực tiếp.
- **P3b-r5** (Terra, worker `c264cc1d-7ee7-4fa2-9d8d-4bda95a02a26`, workflow `746e71c2-829d-4c8b-a278-87b4fe68d315`, request `01bb426b-88c7-4935-89dc-4fa51fcc1880`,
  pane `w8:p5D`, callback `settled`/`accepted` — lần này plugin tự retire, worker `closed`): worker trả "chưa đạt" và **dừng để hỏi** — cho rằng
  `aliveHelper` (`process.kill(pid, 0)` ở `scripts/frontend/fixture-runtime.mjs:36`, PID lấy từ descriptor/state) và `closeMaster` gọi `.kill()` trên
  handle master (`herdgate-carrier.ts`) là vi phạm §10; chỉ chạy `node --check` 4 file test và 1 test đặt tên. **Phán quyết của controller: cả hai không vi
  phạm** — `kill(pid, 0)` là probe liveness, không gửi signal; `herdgate worker stop` signalling theo PID của descriptor là hành vi sản phẩm P3a đã nghiệm thu
  (kiểm `ovisChildIdentity` trước); `closeMaster` gọi `.kill()` trên handle con mà chính tiến trình sinh là đúng quy tắc, `ssh -O exit` chỉ dành cho test không
  giữ handle. Transcript r5: 49 tool call (08:06:55–08:16:02Z), 0 lệnh signal (4 chỗ khớp chữ `kill` đều là pattern `rg`/`grep` khi đọc mã), 0 `&`/`nohup`,
  0 tải mạng, 0 git ghi, 0 node/bun/sshd/herdr ngoài bwrap.
- **Sửa đổi của controller trong worktree P3b (29/11, ghi rõ vì không do worker thực hiện):** `herdgate-carrier.ts` `laneMoved` — sau khi đóng các stream
  relay, **giữ master cũ**, `Promise.race` giữa `closeSlots(machine, ["watch","act"], deadline.signal)` và timer `CLOSE_GRACE_MS` (1 500 ms); số slot còn sống
  sau hạn được cộng vào `closeUnsent` (trường mới, lộ qua `counts()`), slot được xoá, rồi mới `closeMaster`; `closeSlots` nhận thêm `signal` và dùng
  `AbortSignal.any([AbortSignal.timeout(HANDSHAKE_MS), signal])`. `moving` vẫn rào mọi endpoint/dial trong suốt cửa sổ. Subtest mới
  `C3 move: /hg/close reaches the worker through the old master before it closes; a slow close still bounds the master` trong
  `test/parity-ssh-carrier-lifecycle.test.ts`: worker đóng nhanh (300 ms) — ask tới worker sau **275 ms** kể từ move, `revoke` trước khi dial lại
  (**1 268 ms**); worker trả lời sau 10 s — ask vẫn qua master cũ (**1 228 ms**), master **không chờ**: lần đọc đầu tiên trên đích mới ở **3 469 ms**
  (< grace + dial), **16** lần đọc bị `503 transport_failed` trong cửa sổ move; `slowRevokeBeforeRedial: false` là đúng (token còn sống tới khi worker xử lý
  xong, được `closeUnsent` đếm). Hai sự thật thiết kế lộ ra khi viết test: `laneMoved` đánh dấu `disconnected` **trước** khi đóng (dòng trạng thái không là mốc
  thứ tự), và `sync` không dial ("a roster tick performs no SSH work") — dial mới chỉ đến với lần đọc kế tiếp; test lấy mốc là log của worker và kết nối SSH mới
  của đích. Hai bản test đầu của controller sai (lỗi cú pháp TS làm fail cả file; dùng `rowOf()` làm mốc đóng master) — đã sửa, không ảnh hưởng sản phẩm.
- **Controller tự kiểm r5 (29/11):** carrier 4 file **38/38 ×3**, worker **27/27**, gate 12 file **111: 110/1 ×3** (dist P2) và **×1 với dist tự build từ cây này**
  (1 536 file) — chỉ fail "Git tracks exactly the manifest" (file mới chưa stage), **0 skip**; full suite trong bwrap **680: 667/4/9** (fail: `agents-plugin-e2e`
  ở base, Git-tracking, `cloud-release` + `npm-pack-boot` cần git identity/cloud build → ba file đó chạy **ngoài bwrap** theo brief §2: **10/10**;
  `loop-audit` và hai `loop-status` lần này pass); tsc **532** = nền, 0 mới/0 mất, `herdgate-carrier.ts` 0 lỗi, `src`/`bin` 0 lỗi; **hai manifest rc=0 trong bwrap**
  (`build-frontend.sh --check`, `--fork --check --out`; cần worktree và `ovis-build.git` của toolchain ghi được — r3 ngày 28/11 đã chạy hai lệnh này ngoài
  bwrap, trước khi §10 siết); cây không đổi sau build (status và sha diff giống trước, index sạch); patch 0014 sinh lại từ `git diff HEAD -- frontend/ovis` +
  file vendored mới: **8 file**, `66228acc…`; chuỗi 14 patch **`8f49efb7f64301ae…`** = evidence; 0013 `f1adba21…` và `parity-p3a.json` nguyên byte; delta
  (13 sửa + 9 mới) toàn text, 0 PEM; production nguyên vẹn (PID 3217516 từ 28/11 11:55:43 +07, `NRestarts=0`, `/api/health` 200); 0 tiến trình fixture sót.
  Evidence `parity-p3.json`: `measurements.controller_r5`, chuỗi/0014 mới, vẫn `status: incomplete` (các dòng đo M02… còn `not-run`; controller không tự đổi
  trạng thái dòng khi chưa có ánh xạ dòng↔test đáng tin). **Chưa làm:** review r5 độc lập; `parity-p3-measure.mjs` bản đầy đủ; đổi tên 0014 bỏ `-wip`; commit.
- **Review r5** (`glm-5.4`, worker `268eaaf4`, workflow `41d6328c…`, request `1e3d6c9b…`, callback `reply` đủ, retired): sản phẩm 0 block/0 major/5 minor, test 1 major.
  Controller tự đọc mã, **cả sáu finding hợp lệ**: MT1 `IDLE_MS` 4 000 (`T:33`) < tick roster 5 000 (`herdgate-roster.ts:119`), `moveTo` không đọc trong cửa sổ →
  `closeForIdle` (`C:652`, `:1167`) chặn trước `laneMoved` (`C:494-495`): slow → 2 `/hg/close`, fast → `laneMoved` không chạy, test xanh rỗng; MT2 `redialMs ≤ 8 000`
  không bắt việc gỡ `Promise.race` (`HANDSHAKE_MS` 5 000, `C:77`); m1 `closeUnsent` đếm theo `machine.slots` sau race (`C:1218-1219`) không tất định và sai tên;
  m2 `stop()` (`C:1269-1280`) không thời hạn, `machines.ts:2936` không await, host `process.exit(0)` sau drain 4 s + `Bun.sleep(2000)` → master ssh mồ côi khi worker treo;
  m3 `retire` (`C:497`, `C:860`) không rào `moving`, `C:1223-1224` xoá `why not_granted`; m4 `Why` (`C:152-154`) không có giá trị cho cửa sổ move; m5 `const live` chết.
  Bốn minor của r3 (F1–F4) được xác nhận đã đóng. Reply và đối chiếu: `/tmp/hg-parity.bGZXDf/sec-p3b-r5-reply.md`.
- **P3b-r6** (Terra, worker `3ed26128-2dd3-4816-b37e-ca5c9149f276`, workflow `c3aac123-2cab-49b9-a579-c20c84901613`, request `cf3c4393-4017-4f6b-97e2-63f1efb7fddd`,
  pane `w8:p5F`, brief `brief-p3b-r6-handoff.md` 7.684 B có mục phán quyết sẵn về §10). **Sự cố:** bước đỏ chạy foreground với `timeout=420000` (đơn vị giây);
  subtest 8 đỏ đúng chỗ (assert mục D) → host để chết → 9 subtest sau fail dây chuyền → `node --test` in kết quả nhưng **không thoát**
  (không dòng tổng, không `.rc`) → lệnh treo 09:50–12:05Z; operator abort và nhắn "check timeout quá lâu" trực tiếp trong pane; callback của request
  gốc về `interrupted` (reply rỗng). Worker sau đó tự chạy nốt, kết thúc 12:44Z (`done`/`accepted`); controller đọc báo cáo cuối từ transcript.
- **Delta r6 (controller đã đọc từng hunk):** `herdgate-carrier.ts` +60/−28 — `closeUnconfirmed` (`:454-461`, qua `counts()`); `movingWork` (`:497-498`);
  `endpoint()` trả sớm khi `moving` (`:540`: `not_granted` nếu mất grant/enable, else `transport_failed`, không `finalize`); `closeSlots(keys, signal?,
  onOutcome?)` (`:1152-1168`) báo `onOutcome(key, response.ok)` đồng bộ sau từng fetch và **chỉ xoá slot nếu `machine.slots[key] === slot`**;
  `closeSlotsWithinGrace` (`:1172-1182`); `retire` trả sớm khi `moving` (`:1202-1207`); `laneMoved` (`:1222-1245`) đánh dấu `transport_failed`/`not_granted`,
  tập `live`/`confirmed` → đếm tất định, cuối cửa sổ `finalize(not_granted)` nếu mất enable/grant; `stop(): Promise<void>` (`:1286-1298`) mỗi máy đợi
  `movingWork` nếu có, else `closeSlotsWithinGrace`, rồi `closeMaster`; `machines.ts:2936` `await`. Test: `moveTo` đọc giữ lane nóng (khoảng đọc–ask ≤ 2 000,
  `redialAt − askAt ≤ 4 000`), assert D trong subtest 8 (`masterGoneMs` ≈ 2 020, socket biến mất, 0 tiến trình chứa đường dẫn socket), ba subtest `r6:`
  (`T:851`, `:888`, `:921`); **mutant** (bỏ race → đỏ 5 837 ms; bỏ đếm, bỏ chặn `retire`, bỏ latch grant, bỏ mã trạng thái → đỏ) chạy bằng `--ro-bind`
  trong bwrap, không ghi đè worktree. Số đo: `fastAskMs` 4 421–4 432 (nhịp roster muộn — ca dễ flake cũ, khoảng đọc–ask 290–356),
  `fastAskToRedialMs` 992–1 102, `slowAskToRedialMs` 2 204–2 268, `slowUnconfirmed: 1`, `fastUnconfirmed: 0`. Worker nêu đúng một lỗi của brief:
  `machines.ts` có sẵn 17 lỗi tsc ở nền (yêu cầu "0 lỗi" của controller sai). `UPSTREAM.md` mô tả patch 0014; evidence `measurements.r6`.
- **Controller tự kiểm r6 (29/11):** transcript 89 tool call, 0 signal, 0 `&`/`nohup` ngoài bwrap, 0 mạng, 0 git ghi, mọi chạy node/bun qua `run-r6.sh`
  (bwrap PID+mạng). Carrier 4 file **41/41 ×3**; worker **27/27**; gate 12 file **114: 113/1 ×3** (dist r5) và **×1 với dist tự build từ cây này** (1 536 file,
  0 skip) — chỉ fail "Git tracks exactly the manifest" (file mới chưa stage); full suite bwrap **683: 670/4/9** (`agents-plugin-e2e` base,
  Git-tracking, `cloud-release` + `npm-pack-boot` → ngoài bwrap theo brief §2: **10/10**); tsc **532** = nền, 0 mới/0 mất, carrier 0 lỗi, `src`/`bin` 0 lỗi,
  `machines.ts` 17 = 17 ở nền; **hai manifest rc=0 + fork build trong bwrap**; cây không đổi sau build (status và sha diff giống trước, index sạch);
  patch 0014 **`f3220336a6218918…`** (8 file vendored), chuỗi 14 patch **`f491724f19e64e26…`** = evidence (worker và controller tính trùng);
  0013 `f1adba21…` và `parity-p3a.json` nguyên byte; evidence thêm `measurements.controller_r6`, `status: incomplete` (9 pass/3 partial/17 not-run);
  production nguyên vẹn (PID 3217516, `NRestarts=0`, health 200); 0 tiến trình fixture sót. Worker r6 đóng bằng `interrupt` + `pane close w8:p5F`
  sau khi đối chiếu `createdAt` 09:46:33.8Z ↔ `pi` PID 130850 `lstart` 09:46:34Z. **Chưa làm:** kết luận review r6 (worker `3040d2f2`, pane `w8:p5G`);
  `parity-p3-measure.mjs` đầy đủ; đổi tên 0014 bỏ `-wip`; commit.
- **Review r6** (`glm-5.4`, worker `3040d2f2`, workflow `ce56d342-59a9-431c-8f36-e78fd7aaec5f`, request `924e27b8-3c2e-468a-bd78-d85d222e2b6c`, reply đủ,
  retired): **0 block / 0 major / 4 minor + 1 tồn dư ngoài delta** — r6 đóng đủ sáu mục r5, carrier không mở lỗ mới. Controller đối chiếu mã, đều hợp lệ:
  F1 (test) `index.ts:1266` luôn chờ `Bun.sleep(2000)` trước `process.exit(0)` nên mutant "bỏ `await` ở `machines.ts:2936`" vẫn giết master
  nền ở ~1,6 s < 2 s — subtest 8 xanh trùng hợp, không phân biệt được `await` (cần unit `machines.stop()` với stub treo); F2 (test) chưa ai assert
  `/hg/close` khi host dừng → mutant "bỏ grace trong `stop()`" sống (cần `close_request` với `at ≥ stoppedAt` ở subtest 8); F3 (test) `slow.redialMs ≤ 8_000`
  gồm pha tick roster ≤ 5 s → dư địa ~0,7 s, chỉ thêm flake (`askToRedialMs ≤ 4_000` đã bắt MT2); F4 (C) `laneMoved` vứt qua `onChange()` →
  `void work.finally` (C:498) tạo rejection không xử lý, `await moving` (C:1294) làm `Promise.all` reject → `machines.ts:2936` vứt, host không tới
  `process.exit(0)`; nếu vứt ở `mark` đầu `laneMoved` thì `moving` kẹt `true`. **Tồn dư (có từ trước r6):** `closeForIdle` (C:1195-1197) và
  `watchBindings` (C:843) `await closeSlots` không signal rồi `closeMaster(machine)` không kiểm lại → một move + dial mới xong trong lúc đó thì
  master **mới** bị giết (token mới an toàn nhờ guard `=== slot`), chỉ phải reconnect. Đã soi, ổn: guard `closeSlots`, chốt `live` trước race,
  `moving` luôn xoá trước `finalize`, `retire` không `delete` Map nhưng `machines.ts:2256` chặn `endpoint`, `retryNow` no-op với `NO_RETRY_WHY`
  (`machines.ts:2438-2440`), catalog không mang `why` (`:682-685`).
- **P3b — các vòng controller r7→r7h (29–30/11; số liệu ở `experiments/ovis-fork/evidence/parity-p3.json` → `measurements.controller_r7`, cây worktree P3
  chưa commit):** C = `frontend/ovis/server/herdgate-carrier.ts` (1 371 dòng; so với r6 +106/−41, so với r7c +9/−1), T =
  `test/parity-ssh-carrier-lifecycle.test.ts` (24 subtest). **Carrier sau r7h:** `notify()` bọc mọi callback host (19 chỗ, lỗi nuốt + đếm
  `callbackErrors`); `epoch` tăng ở `mark()`; `closeForIdle`/`watchBindings` chỉ đóng master khi `!moving && master === stale && epoch ===
  epoch`; `laneMoved` try/catch fail-closed rồi rethrow, `sync` nuốt; `stop(): Promise<void>` không vứt, không bỏ đóng master; `tock()` bỏ qua máy đang
  `connecting` (r7d); `dial()` `-O cancel` forward cũ trước khi mở forward mới trên master tái dùng và kiểm tra lại master ngay sau cancel (r7d);
  `closeForIdle` nhìn lại streams sau `/hg/close` và bước aside khi có stream (r7e) — dòng `machine.idleClosed = false` trong nhánh đó là **dư** (mutant
  tương đương, chứng minh ở dưới). **Test thêm từ r7:** subtest 17 (callback host ném giữa move), 18 (continuation idle cũ sau move), 19 (`stop()` giữa
  move lỗi, hai máy), 20 (re-dial tại chỗ: forward cũ đóng, tick idle không giết master giữa dial), 21 (bindings gãy dưới cancel → 403 `not_granted`),
  22 (stream bắt đầu trong cửa sổ `/hg/close` giữ master; chu kỳ idle kế vẫn đóng lane); unit đọc nguồn carrier (đúng một lời `onChange` thô).
  **Mutant (overlay `--ro-bind`, nguyên file lifecycle, mỗi lượt tự thoát, 0 sót; carrier `04478851…`, T `31b1725b…`):** baseline **24/24**; `noEdits`
  (carrier r6) → 17–22; `stopNoTry` → 19; `noIdleGuard` → 18+20; `noEpoch` → 20; `stopNoGrace` → 8; `rawThen` → 17; `noForwardCancel` → 20+21;
  `noMasterRecheck` → 21; `noConnectingGuard` → 20; `r7cCarrier` (không có hai sửa r7d) → 20+21+22; `noStreamRecheck` → 22; `noIdleRelatch` → **24/24 xanh**
  (tương đương: nhánh chỉ tới được khi `streams > 0`, mà `beginStream()` — chỉ nó tăng streams — đã xoá cờ; `retire`/`laneMoved` trả ở guard trước đó; bất biến
  chính xác: "có stream được tính **và** qua được guard master/epoch ⟹ cờ false" — review r7h xác nhận). **Battery r7g (30/11 18:07–18:43Z, cây đóng băng):**
  carrier 4 file **48/48 ×3**; worker **27/27**; gate 12 file **121: 120/1 ×3** (dist `fork-dist-p3b-r7`) và **×1 với dist tự build từ cây này** (1 536 file, 0
  skip) — chỉ fail "Git tracks exactly the manifest…" (file mới chưa stage); full suite bwrap **690: 677/4/9** (`agents-plugin-e2e` base, Git-tracking,
  `cloud-release`, `npm-pack-boot` → ngoài bwrap theo brief §2: **10/10**); tsc **532** = nền, 0 mới/0 mất, carrier 0 lỗi, `src`/`bin` 0 lỗi, `machines.ts` 17 = 17;
  hai manifest rc=0 + fork build trong bwrap; cây không đổi sau build (status identical, tracked diff sha `a4e7e341fc4dfc83` trước/sau, staged 0); patch 0014
  **`2d0ada97e80b697c…`** (8 file), chuỗi 14 patch **`10f9fd82ec105df2…`**; 0013 `f1adba21…` và `parity-p3a.json` nguyên byte so với HEAD; production
  nguyên vẹn (service active, `NRestarts=0`, health 200, con Ovis PID 3217516 từ 28/11 11:55:43); 0 tiến trình fixture sót. **Số đo (baseline r7g):**
  `masterGoneMs` 2 024; `fastAskMs` 3 511, `fastAskToRedialMs` 982, `slowAskToRedialMs` 2 269, `slowUnconfirmed 1`/`fastUnconfirmed 0`; subtest 17
  `hostCalls 5`/`callbackErrors 5`/`revocationCallbacks 2`; subtest 20 `idleCloseHeldMs` 6 541, `dialHeldMs` 5 557, `afterReleaseMs` 1 964 (đo **sau** khi giữ
  5,5 s — không phải thời gian dial thường, dial thường chưa đo riêng); subtest 22 `idleCloseHeldMs` 636, `mastersAtResume 1`, `mastersAfterNextIdle 0`;
  M11 `worker_absent` 503 final, không nối mới (giờ đếm đúng sshd thứ hai). **Tám lần dừng việc nền của chính controller theo PID đã kiểm định danh**
  (cmdline + cha + `lstart`, không theo tên/mẫu; sau mỗi lần 0 bwrap, 0 tiến trình fixture): bốn lần đầu đã ghi ở trên (`2111899`, `2169387`,
  `2185119`, `2276787`); vòng này `2448836` (verify r7c, cha `2303923` = chain r7c, chain tự kết thúc theo con; hai lượt carrier 46/46), `2522418` (chain r7d sau 2
  mutant), `2577121` (chain r7e sau 3 mutant), `2645584` (chain r7f sau 1 mutant), `2768310` (script bổ sung r7h — tiền đề không còn). Kết quả các chain bị
  dừng không vào evidence. Chain r7g chạy trọn vẹn. **Hiện tượng:** "leftover after base: 1" ở chain r7f (đếm ngay lúc `node --test` trả về) — lượt kế 0 và
  không có tiến trình nào ngoài session của chain → nhất thời. **Ghi nhận thiết kế (chưa đổi):** step-aside để lại `execs=2` → lần làm mới TTL kế là
  budget-close; `closeSlots` đọc lại `slots.act` (vô hại với lát cắt chỉ xin `watch`); nhánh `handshake→openForward` chỉ được kiểm tra đồng bộ `current()`
  bảo vệ. **Commit `c3af1bd9` (30/11 23:03Z)** trên `sdd/parity-p3`, 22 file, sau "theo đề xuất của bạn" của operator. **Chưa làm:**
  `parity-p3-measure.mjs` đầy đủ; đổi tên 0014 bỏ `-wip`; bỏ dòng `idleClosed = false` dư (commit sau nghiệm thu); §12 (khoá slot theo dòng).



### P3b r8–r8f (01–02/12/2026, controller tự làm trong worktree `herdgate-parity-p3`; **chưa commit** — HEAD `c3af1bd9` + 10 file dirty: 7 mã/test, manifest fork, WIP doc, evidence)

**Chain lượt 13 (05:52–07:14Z)** trên cặp đóng băng carrier `873ab89ef9f55554`, lifecycle `c3584750bcf2650f` (36 test = 1 cha + 35 subtest): base 36/36; **16/16 mutant đỏ đúng chỗ** (`stepDownMarksLate` → 24; `noPreCheck` → 23; `noPostCheck` → 24+28+29+30; `noRearm` → 23+30–34+M11; `noTickRearm` → 23; `holderCountsFinal` → 25; `finalizeNoMasterClose` → 21+23+24+25+26+28; `stepDownTailNoGuard` → 28+29; `holderSkipsDisabled` → 23; `droppedRowKeepsBackoff` → 27+34; `rearmIgnoresHolder` → 23+30–34+M11; `rearmByStaleKey` → 30–34+M11; `orphanOverwritesReset` → 31+33; `orphanIgnoresMove` → 32; `orphanNoRetry` → 31+33; `orphanDroppedRetries` → 34+M11); đối chứng dương 16/16 (sha carrier trong bwrap = sha overlay), sóng 0 sau mỗi lượt. Hai mutant tương đương không đếm (`stepDownNoClose`, `stepDownTailClosesAnyMaster` — chứng minh ở r8b/r8c). **Battery r8f (07:14–07:58Z):** carrier 4 file **62/62 ×3** (unit 17, lifecycle 36); worker **27/27**; gate 12 file **135/135 ×3** và ×1 với dist tự build từ cây này trong bwrap (1 536 file) **135/135**; manifest `patched_check_rc=0`, `fork_check_rc=0` (manifest fork sinh lại từ dist — 58 dòng đổi theo bundle sau khi `MachineSidebar.tsx` đổi chữ), `fork_build_rc=0`; cây không đổi sau build (sha diff `021dced8…` trước/sau); full suite bwrap **704: 684/11/9** — 11 đỏ đúng tập đã biết: `agents-plugin-e2e` (base), `cloud-release` + `npm-pack-boot` (git identity → ngoài bwrap **10/10**), **8 do môi trường** (Pi 1.7.0 cài 30/11 09:16 +07 bỏ `setEnableInstallTelemetry` → `pi-worker` ×7, `pi-receipt-gate` ×1 — đỏ cả trên `5fa96e8` không delta); tsc **532** = nền (0 mới/0 mất; carrier 0, `src`/`bin` 0, `machines.ts` 17); patch 0014 **`fc81ab0789b6c9aa…`** (9 file, reverse-apply OK, forward-apply lên P3a OK), chuỗi 14 patch **`74b1d177fcd9eb3a…`**, 0013 `f1adba219ba72d8c…` nguyên byte; production nguyên vẹn (`MainPID=2690515`, `NRestarts=0`, health 200, con Ovis PID 3217516); 0 tiến trình fixture sót. Số đo baseline của chain: `masterGoneMs` 2 028; `fastAskMs` 3 525, `fastRedialMs` 4 693, `slowRedialMs` 3 131, `slowAskMs` 953; subtest r8 ghi diagnostic `{…, read: 200}`/`masters` = 1. Evidence `measurements.controller_r8` (16 mutant + 2 tương đương, 13 lượt chain, battery) ghi ở `experiments/ovis-fork/evidence/parity-p3.json` (`status: incomplete`). **Bốn lần dừng việc nền theo PID đã kiểm định danh trong vòng này** (sau mỗi lần 0 bwrap, 0 fixture): `2464687` (chain lượt 10 sau base, để áp review r8d), `2598000` (lượt 11 sau base, review r8e), `2730493` (lượt 12 sau 24 s, hai nit của r8f), và `2339936` (script chẩn đoán test 30 sau khi có giả thuyết); cộng `1508609` (script chẩn đoán sai pattern) đã ghi ở Nhật ký. **Review độc lập:** r8 (1 major/4 minor), r8b (0/0/3), r8c (0/0/2), r8d (1 major/2 minor), r8e (0/0/2 + 2 nit), r8f (0/0/1 có sẵn + 3 nit) — vòng khép ở r8f theo luật dừng; mọi finding đã đối chiếu mã trước khi sửa (hai chỗ controller tự sai khi "sửa" reviewer: `why` của tail move là `undefined` — n1 của r8e đúng; `refusalOf("not_granted")` là 403). **Residual cho r9** (review r8f): `retry()` không kiểm `enabled` ở các cặp `await closeMaster(); retry()/finalize()` khác (EXEC_BUDGET, `worker_starting`/`refused`, `retryAfterFailure`) — drop dưới cửa sổ close để lại chữ "reconnecting" + backoff cho dòng đã `retire` (cosmetic, `connect()` từ chối); `retire()` không fence master cũ (drop rồi thêm lại trong `CLOSE_GRACE_MS` → tail đóng master mới, tự hồi phục ở request sau); dòng drop-giữa-dial giữ `state` "reconnecting" (có từ trước). **Chưa làm:** commit r8 WIP (chờ operator); `parity-p3-measure.mjs` đầy đủ; đổi tên 0014 bỏ `-wip` (chỉ ở nghiệm thu); retire advisor r8c/r8d/r8e/r8f khi callback về.
