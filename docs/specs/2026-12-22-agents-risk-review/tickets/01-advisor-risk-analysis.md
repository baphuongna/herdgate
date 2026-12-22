# 01 — Advisor phân tích rủi ro Herdgate Agents/Teams (chủ dự án tự tạo)

**Status:** done
**Wave:** 1
**Blocked by:** —
**Blocks:** —

## Hôm nay, đo 2026-12-22 [Đ] (`../README.md` §1–2)

Pi cha gửi `herdgate agents advisor …` lúc 11:52 và bị từ chối: `herdgate` trên PATH là một CLI giả do một
agent khác ghi lúc 11:46 (`../evidence/stub-herdgate-shim.txt`); không worker nào mở. Chủ dự án chọn tự tạo
agent. Trước đó, trên máy này: root suite 1.152/1.173 pass (3 lỗi do WIP mods), 17 test tích hợp thật
Herdr↔Pi bị skip, Teams bật với `approvals: auto` (F5).

## Việc

Tạo **một** worker phân tích rủi ro Agents/Teams từ brief `../brief-advisor.md`, theo một phương án ở
`../README.md` §4 (A — Advisor chỉ đọc, khuyến nghị; B — Lead của Teams với `../charter-lead.md`; panel).
Model **chưa chốt**: không truyền `--model` thì theo profile `advisor` trong `agents.json` (hiện
`zai/glm-5.3` + `max`); chốt thì truyền `--model <provider/id> --thinking <lvl>` và ghi vào Comments.

## Acceptance

- [x] stub `~/.local/bin/herdgate` đã gỡ — agent mods tự dọn lúc 12:44:58 +07 (không còn `herdgate` nào trên PATH)
- [x] đã quyết định về `approvals` — **giữ `auto` cho tới khi chủ dự án báo mở lại** (`../README.md` §4.1)
- [x] worker tạo (phương án A) với profile `advisor` (`zai/glm-5.3`, `max`); `id-8` = **`5c8a8ec0`**
- [x] đã chạy test tích hợp thật (khác việc của ticket nhưng cùng mục F1): 32/32 pass — `../evidence/C-integration-tests.txt`
- [x] reply: dòng đầu `FINDINGS`; top 5–8 rủi ro, mỗi cái có `path:line`, nhãn `verified`/`unverified`, tình
      trạng so với `docs/specs/2026-12-15-herdgate-teams/05-risks.md` — lần 2 (`9f787507`) 26.180 byte, phán quyết +
      đối chiếu tại `../advisor-report.md`
- [x] mỗi claim `verified` mà phán quyết dựa vào đã được đối chiếu tại nguồn; phần chưa kiểm được ghi rõ — bảng
      đối chiếu ở `../advisor-report.md` (1 trích dẫn phụ lệch chỗ: M1 `team-cli.mjs:59-60` → đúng là `team.mjs:62-63`)
- [x] một dòng `verdict` đã ghi; worker đã `retire` — `accept/need evidence/defer` 14:08:25, `retire` → `closed`
      (cả hai worker: `5c8a8ec0` và `9f787507`)

## Comments

- 2026-12-22 chiều — Pi `wR:p5Y` đối chiếu README với code + registry (chỉ đọc), ghi vào `../README.md` các
  chỗ *sửa*: F1 (test tích hợp cô lập + fixture, không tốn quota; có lệnh chạy), F5 (`auto` do **delegate** duyệt
  lúc 00:08:09, không phải owner/`auto`), 4.1 (**quyết định: giữ `auto` đến khi chủ dự án báo mở lại** — không
  hàng chờ, agent làm ngay, row vẫn ghi; bỏ khuyến nghị bật `owner`), 4.3 (4 mâu thuẫn
  `charter-lead.md`), 4.4 (`agents.json` đã có — bỏ shim khi stub còn), 4.5/§5 (callback
  4.000 ký tự, `retire` chỉ cha gốc). Model bỏ ghim theo quyết định của chủ dự án.
- **4.0 done:** stub `~/.local/bin/herdgate` do agent mods tự dọn lúc 12:44:58 +07; `type -a herdgate` → not found.
- **Test tích hợp đã chạy:** 6 file (32 test) với `TEST_HERDR_BIN`/`TEST_PI_BIN` → **32 pass, 0 fail, 0 skip,
  122 s**; log `/tmp/hg-integration.log`, ghi lại ở `../evidence/C-integration-tests.txt`.
- **Worker đã mở (phương án A):** `workflow 2d338fce`, worker **`5c8a8ec0`**, `advisor`, pane `wR:t2P/wR:p5Z`,
  model `zai/glm-5.3` max (profile `advisor`, không `--model`). Giao từ Pi `wR:p5Y` nên callback về hội thoại đó.
  Reply, phán quyết và `retire` sẽ ghi tiếp dưới mục này.
- **Kết quả lần 1 — THẤT BẠI, không có nội dung:** `provider_error` lớp `billing`, `429 insufficient balance or
  quota; lifts at 2026-12-22T15:04:24Z`. Bằng chứng: report `…/reports/5c8a8ec0…/b670b5ce….json` (`phase:
  settled`, `outcome: null`); transcript 6 entry — chỉ system + user (brief) + assistant **rỗng 0 ký tự**,
  `stopReason: error`. Model chưa chạy lượt nào → `ls` hiện `settled · return accepted` là **lifecycle, không
  phải thành công** (đúng cảnh báo trong §5).
- `verdict 5c8a8ec0` = **need evidence** (đã ghi vào report, 13:51:52); `retire 5c8a8ec0` → `closed`. Ticket chờ
  mở lại khi hết mốc quota: giao lại cùng brief với model khác (`--model <id>`), kiểm quota trước bằng một lượt rẻ.
- **Chưa kiểm:** key của provider nào đang cạn (biến môi trường của phiên này không có `ZAI*` — key nằm trong
  `~/.pi/agent/models.json`, không đọc/in); không thử model khác để xác nhận provider khác còn quota.
- **Lần 2 — THÀNH CÔNG:** worker `9f787507` (`chiase/deepseek-v4.1-flash`, max, pane `wR:t2Q/wR:p50`), reply
  26.180 byte (callback cắt ở 4.000), `FINDINGS`, top 8 rủi ro mới (M1–M8) + đối chiếu 23 rủi ro R1–R23 của
  `05-risks.md`. Phán quyết cha: **accept phần phát hiện / need evidence 3 chỗ / defer phần khuyến nghị chính sách**
  (chủ dự án đã quyết giữ `auto`). Bảng đối chiếu tại nguồn + giới hạn: `../advisor-report.md`. `retire` → `closed`.
  Việc còn lại nêu ở `../advisor-report.md` §"Việc đáng làm": e2e Teams (M5), khe detach (M7), ticket 11.
