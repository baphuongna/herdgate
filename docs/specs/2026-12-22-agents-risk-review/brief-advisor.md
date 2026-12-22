# Advisor — phân tích rủi ro Herdgate Agents / Teams (CHỈ ĐỌC)

Viết lúc 2026-12-22 (giờ địa phương) bởi Pi cha tại `/home/bom/source/herdgate`. Mọi claim dưới đây chỉ
đúng tại thời điểm đó: kiểm lại state (HEAD, file còn tồn tại, số dòng) trước khi dựa vào.

## Câu hỏi (một)

Với code Herdgate Agents + Teams đúng tại commit `f33736a3` (v0.23.2): (a) trong các rủi ro đã ghi ở
`docs/specs/2026-12-15-herdgate-teams/05-risks.md`, cái nào ĐÃ được code xử lý, cái nào CHƯA; (b) có rủi ro
nào khác không nằm trong tài liệu đó không? Xếp hạng top 5–8 rủi ro hiện hữu theo khả năng × tác động, mỗi
cái kèm bằng chứng.

## Hiện trạng & phạm vi

- Repo `/home/bom/source/herdgate`, branch `main`, HEAD `f33736a3` = `origin/main` = `v0.23.2`. Working tree
  đang dirty ở `herdapp/**` và `mods.manifest.json` (một agent khác đang làm, chưa commit) — không đụng, không
  tính vào phân tích.
- Code: `plugin/agents/` (13.789 dòng `.mjs`: `server/control.mjs` 3.247, `tables.mjs` 708, `team-cli.mjs` 684,
  `team-flow.mjs` 571, `transcript.mjs` 531, `memory.mjs` 494, `bus.mjs` 444). Thư viện chung
  `plugin/server/common.mjs`. Tài liệu: `plugin/agents/README.md`; `GLOSSARY.md` mục "The teams feature";
  `docs/specs/2026-12-15-herdgate-teams/` (01-research, 02-design, 03-roles-exchange, 04-memory, 05-risks);
  `docs/specs/2026-12-21-agents-watcher-handover-and-approver/`; `docs/specs/2026-12-22-agents-cleanup/`.
  Quy tắc vận hành: `.agents/skills/herdr/SKILL.md`.
- Test: `test/agents-*.test.ts` (30 file) trong root suite.

## Bằng chứng cha đã đo — tự kiểm lại, đừng tin nguyên văn

Số đo đầy đủ: `docs/specs/2026-12-22-agents-risk-review/evidence/measurements.txt`.

1. Root suite trên working tree: 1.173 test — 1.152 pass, 3 fail, 18 skipped. Ba lỗi đều ở `test/mods.test.ts`
   và `test/windows-cli.test.ts` (do WIP mods của agent khác) — ngoài phạm vi.
2. 18 test bị skip: 4 cần `TEST_HERDR_BIN` + `TEST_PI_BIN` (+ tmux), 9 chỉ cần `TEST_PI_BIN` (`pi-worker`),
   4 chỉ cần `TEST_HERDR_BIN`, 1 cần `FIREFOX_BIN`. Cả Herdr+Pi chạy cô lập (HOME/XDG/socket riêng) với fixture
   provider [Đ: `test/agents-plugin-e2e.test.ts:72-74`, `test/pi-pipeline.test.ts:37-53`] — không tốn quota,
   không chạm Herdr đang chạy; chưa ai chạy. `teams.json → test_commands.agents` cũng không set hai biến này.
3. Teams tickets `09-charter-close`, `10-gc-gone-members-branches`, `11-tests-leak-serve` vẫn ghi
   `**Status:** needs-triage`, dù `git log` cho thấy charter-close/gc đã làm trong agents-cleanup
   (`bc3f7935`, `349452ac`).
4. Lịch sử worker của pane cha: 7 handoff đã đóng bằng `chiase/deepseek-v4.1-flash`, đều "settled · return accepted".
5. **Sự cố có thật, 2026-12-22 11:46 +07**: một agent Pi (đang làm mod `herdgate-status`) ghi một CLI giả vào
   `~/.local/bin/herdgate` để demo mod: `--version` → `0.0.0-review`, `agents ls` → 7 worker bịa, mọi lệnh
   khác exit 1. Đó là `herdgate` duy nhất trên PATH; chưa được dọn lúc viết brief. Nội dung và nguồn gốc:
   `docs/specs/2026-12-22-agents-risk-review/evidence/stub-herdgate-shim.txt`. Hệ quả cho em: **không tin
   output của `herdgate` trên PATH**; đọc code và registry, không chạy CLI.
6. **Cấu hình Teams trên máy này** (`agents config get`, chỉ đọc): `enabled: true`, **`approvals: auto`**.
   `approvals --all` cho thấy `config set approvals auto` do phiên agent `legacy:01a29418…` chạy ngày
   2026-12-21 trong một thí nghiệm ("evidence that approvals auto runs a privileged command from an agent
   pane at once") và để nguyên; có các dòng `merge-main` / `handoff` ở trạng thái `executed` với người gọi
   `unknown:unrecorded_agent`. Theo README (§"Duyệt và lệnh của chủ dự án"), với `auto` mọi lệnh đặc quyền từ
   pane agent chạy ngay (`decided_via: auto`). *Đo lại chiều 12/22:* row `9efe4537` (`config set approvals auto`)
   có **`decided_via: delegate`**, 2026-12-22 00:08:09 — một Pi giữ approver grant duyệt, không phải owner ở
   shell; hành động auto-duyệt chạy danh tính owner (`team-cli.mjs:223`); `critical_paths: []`.

## Giả định của cha — cần phản biện

- A1: "Vùng rủi ro nhất của herdgate là Agents/Teams, chủ yếu vì đường tích hợp thật Herdr↔Pi không được
  chạy trong suite mặc định."
- A2: "Worktree và Space không phải sandbox; reply của worker là dữ liệu không tin cậy 'theo quy ước' (Pi
  trình nó như lượt user), không phải theo role — bề mặt prompt-injection thật nhưng chấp nhận được."
- A3: "Approval chỉ chạy sau khi owner xác nhận qua kênh agent không với tới; watcher lock có timed expiry;
  `gc --yes` chỉ dọn checkout sạch — đủ an toàn." (Mục 6 ở trên mâu thuẫn với vế đầu trên máy này.)
- A4: "Sự cố ở mục 5 là lỗi quy trình của một agent, không phải lỗi sản phẩm: Agents/Teams không cần — và
  không nên — chặn agent ghi ra ngoài checkout của nó."
- A5: "Với `approvals: auto`, một worker vai chỉ đọc (Advisor) vẫn không thể chạy lệnh đặc quyền qua công cụ
  `herdgate_*` — code giữ theo danh tính/role, không chỉ theo cổng duyệt."

## Trục phân tích

1. Biên tin cậy & bảo mật: injection qua reply/transcript/report của worker; ai `send`/`keys`/`close` được
   worker nào (ràng buộc theo pane cha ra sao); worktree/Space; approvals và `approver grant`; `--yes`;
   `snap restore`; `.agents/attach`; `.agents/skills`; `approvals: auto` và danh tính `unknown`.
2. Đúng đắn của state: registry, receipt, handoff packaging, generation check, watcher lock (hết hạn, worker
   mồ côi), gc xóa checkout, auto-retire 3 phút, giới hạn pane, `teams.json` đổi tay.
3. Lỗ hổng test: nếu chạy, các test bị skip sẽ bắt được lỗi gì; test nào chỉ assert trên source text; hành vi
   nào không có test.
4. Vận hành: parent chết, worker mồ côi, hết hạn model, `request_too_long`/`blocked_too_long`; Teams đang bật
   — rủi ro gì thêm (các điểm `[CHƯA KIỂM]` trong README).
5. Bảo trì: `control.mjs` 3.247 dòng ảnh hưởng thế nào đến khả năng sửa an toàn.

## Ràng buộc

- CHỈ ĐỌC. Không sửa/tạo file trong repo; không git write (commit/stash/checkout/reset/worktree); không chạy
  `herdgate agents …` hay công cụ `herdgate_*` để thay đổi bất cứ thứ gì; không spawn agent; không cài gì.
- Không in credential: `~/.pi/agent/models.json` chứa API key — không đọc in ra; `herdgate.env`,
  `herdgate-state.json` cũng vậy.
- Advisor chỉ có tool `read, grep, find, ls`: không chạy được lệnh, vậy `verified` nghĩa là đã đọc tại
  `path:line`. Nếu em được chạy với shell (Lead/Handoff): chỉ `rg`, `git log/show/diff/blame`, và TỪNG file
  `test/agents-*.test.ts` đơn lẻ (< 2 phút); không `npm test` trọn bộ (12 phút).
- Ước lượng: ~14k dòng code + 3 spec; mục tiêu trả lời trong ≤ 30 phút, ≤ ~60 tool call. Không kịp thì trả
  những gì đã kiểm và nêu rõ phần chưa làm.

## Định dạng trả lời

- Dòng 1: `FINDINGS` (hoặc `BLOCKED` / `QUESTION` nếu không làm được).
- Tiếng Việt, thuật ngữ kỹ thuật giữ tiếng Anh. Top 5–8 rủi ro, mỗi cái: tên · trục · khả năng (thấp/vừa/cao)
  · tác động (thấp/vừa/cao) · bằng chứng `path:line` (trích ≤ 3 dòng) · tình trạng so với `05-risks.md` (đã
  xử lý / chưa xử lý / mới) · cách xác nhận · mitigation đề xuất (không sửa code).
- Mỗi claim gắn nhãn `verified` (đã đọc tại `path:line`) hoặc `unverified` (suy luận).
- Cuối: "Giới hạn" (chưa đọc gì, chưa chạy gì) và "Mở lại quyết định": điều kiện nào làm cha nên đổi đánh
  giá A1–A5.
