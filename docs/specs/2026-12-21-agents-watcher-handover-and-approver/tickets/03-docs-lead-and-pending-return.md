# 03 — Help/README: Lead không có brief thì chờ; member có kết quả chờ cha thì không nhận tin

**Status:** done
**Wave:** 01
**Blocked by:** —
**Blocks:** —

Hai lần vấp trên pane thật 21/12/2026 đều là hành vi đúng thiết kế mà chữ chưa nói (README H3, H4).

## Acceptance

- [x] Help `lead` (`team-cli.mjs`): "…without a brief it opens and waits for its first prompt".
- [x] README "Dựng Lead": đoạn "Không có brief thì Lead mở rồi chờ" — cách tránh (`lead … "<brief>"`) và
  cách sửa (`send <lead-id> "<brief>"`).
- [x] README (mục kết quả chờ cha): một câu cho member của team — trong khi kết quả cuối còn xếp hàng
  chờ cha thì không nhận `decision`/`steer`/`inform`, cho tới khi cha nhận được kết quả hoặc
  `send --replace`.
- [x] Không đổi hành vi code.

## Comments

**2026-12-21 — làm trên nhánh `agents-watcher-handover-approver`.**
