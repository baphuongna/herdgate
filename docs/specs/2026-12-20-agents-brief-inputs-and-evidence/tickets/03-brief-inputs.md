# 03 — Brief của Peer có `inputs`: file trên `int` đọc trước

**Status:** done
**Wave:** 03
**Blocked by:** —
**Blocks:** — (01 sửa cùng hai role card)

Hôm nay brief = role card (code) + trích kho T (code) + free text của Lead, trần **12 KiB** (`this@5d495468:plugin/agents/server/control.mjs:46`; spec 04 §2 nói 2k token).
Card gợi ý `"<brief: goal, files, done when>"` nhưng `scope` là file *được sửa*, `contracts` là hợp đồng chung *đọc mà không đổi* — không có
chỗ nào liệt kê file *nên đọc trước*. Peer tự mò → context phình, và đúng các lỗi MAST ghi nhận (01-research: lặp bước, bỏ qua input).

Học từ ICM: *hợp đồng L2 có mục Inputs: đường dẫn chính xác, tách working/reference* — "the control point of the whole system". Và T14
của herdgate ("prompt chỉ dùng cho phán đoán thật sự"): phần có cấu trúc của brief do code dựng, Lead chỉ còn phán đoán.

## Acceptance

- [x] `handoff … [--inputs <path>]` nhiều lần; `teamStart` mang `inputs`; cột `inputs` của `team_tasks` (DDL + additive `COLUMNS`, DB cũ
  lên cột khi mở); `putTask`/`decodeTask`/`Task` đều có.
- [x] Code kiểm: path tương đối với repo, không `/`, không `.`/`..`, không glob, không rỗng; trùng thì gộp; **phải có trên `int`** (cây mà
  nhánh Peer bắt đầu) khi Lead có repo — nếu không: từ chối, không ghi gì, không tạo nhánh. Không có repo (test thuần registry) thì bỏ qua
  bước kiểm tồn tại, như `contracts`.
- [x] `briefFor` ghi block `Inputs (read these first, before exploring; the brief may name more):` giữa Contracts và Test; **text của Lead
  vẫn là phần cuối** brief. Không có `--inputs` thì không có block.
- [x] Task bị giữ bởi `--after` giữ `inputs`; brief khi được release có block đó (đường `team.release`).
- [x] Cả hai role card của Lead nói `--inputs` và gợi ý dùng nó.
- [x] **v1 không inject nội dung**, không có "Do NOT load" (README T1).
- [x] Test (`test/agents-team-cli.test.ts`): block ở đúng chỗ, text Lead cuối cùng, lưu đúng, chuẩn hoá `./src/` ≡ `src`; 5 lớp từ chối
  với không ghi gì; không block khi không có cờ; task `--after` release có block, trùng gộp; DB cũ không cột → mở ra có cột, hàng cũ đọc
  `[]`, hàng mới round-trip.
- [x] `npm run check` sạch; `node --test test/agents-team-cli.test.ts` xanh.

## Follow-up (không chặn merge)

- So turns/task và tokens/task trước/sau trên ~10 task. **Là một lệnh** từ 21/12: `herdgate agents tasks --usage` — in inputs,
  turns, tokens mỗi task; so nhóm có `inputs` với nhóm không. Không khác biệt → bỏ cờ (learning list F4; README Q2).

## Out of scope

- Inject excerpt có trần vào brief (v2): xem README T1.
- Hiển thị `inputs` trong `herdgate agents tasks`: chưa cần cho v1.

## Comments

**2026-12-20 — làm trên nhánh `agents-brief-inputs-and-evidence`, closing commit `2e9319b0`.** Lệnh đã chạy: `npm run check` sạch; `node --test test/agents-team-cli.test.ts` → 49/49 pass (45 cũ + 4 mới); `npm test` toàn suite → xem README. Closing commit ghi ở README của spec.
