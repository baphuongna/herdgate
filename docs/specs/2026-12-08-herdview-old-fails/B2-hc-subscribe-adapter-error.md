# B2 — `HcBackend.subscribe` trả `AdapterError` như `rpc` và `openAttach` (lỗi có mã, đọc được ở thiết bị)

## Đo thật đã làm bởi Cha [Đ] (08/12, `herdview/` tại `9e5b3539`)

- `adapter/hc-backend.ts`: `rpc` bọc lỗi của hc — `:115` `throw error instanceof HcError ? new AdapterError(error.kind, error.message) : error;`
  và `openAttach` cũng vậy (`:279`). `subscribe` (`:119`) **không bọc**: sau 6 lần thử ném `HcError` trần (`:182` "the events stream
  ended while opening", và lỗi của `#openSubscription`).
- `adapter/core.ts:426 #publicError`: chỉ `AdapterError` mới được nói với thiết bị (`{ code, message }`); lỗi khác → thiết bị đọc
  `backend_error` + thông điệp chung, còn lý do thật (`unavailable`, "herdr-core is down") chỉ vào log cục bộ (`:427`). Với `subscribe`
  (`core.ts:415–417`) thiết bị nhận `subscribe_failed { message: <thông điệp chung> }`.
- `test/hc-backend-robust.test.ts:199` (D1) đang assert đúng cái sai: `error instanceof HcError && error.kind === "unavailable"`.

## Việc (một lượt một việc; viết file trước rồi kiểm; cuối mỗi bước một dòng `STATUS`)

1. **Luật.** `HcBackend.subscribe` từ chối bằng `AdapterError(code = HcError.kind, message = HcError.message)` khi lỗi gốc là `HcError`;
   lỗi khác (`TypeError`, lỗi hệ thống) giữ nguyên như `rpc` đang làm. Không đổi `HcError`/`connection.ts`, không đổi `core.ts`
   (nếu thấy buộc phải đổi `core.ts`: dừng, ghi `STATUS` nêu lý do). Kiểm: không thông điệp nào do chính `hc-backend.ts` tạo ra chứa
   đường dẫn tuyệt đối, biến môi trường hay token (so với các chuỗi literal trong file; thông điệp từ hc giữ nguyên như `rpc`).
2. **Test.** Sửa `hc-backend-robust.test.ts` (D1): hai test "first open refused" và "reopen" assert `AdapterError` với `code`, không còn
   `instanceof HcError`. Thêm **một test ở mức core** (qua `core.ts`/bridge như các test hiện có dùng fixture hc): herdr-core giả chết →
   thiết bị nhận đúng một `subscribe_failed` có `message` là thông điệp của `AdapterError` (không phải thông điệp chung
   `BACKEND_ERROR_MESSAGE`), rồi reopen được. Giữ luật D1: CLOSE không gửi cùng tick với reply (xem comment ở đầu file đó).
3. **Tài liệu.** Một đoạn ≤ 6 dòng trong `herdview/AGENTS.md` nơi đang nói về lỗi backend (tìm anchor "AdapterError" hoặc "backend_error";
   nếu chưa có mục nào thì thêm vào mục lỗi/near `subscribe_failed`): ba đường `rpc`/`openAttach`/`subscribe` cùng một luật.
4. **Chạy.** `node --test test/hc-backend-robust.test.ts test/s6-rpc-count.test.ts test/core.test.ts` + toàn bộ unit `npm test` trong
   `herdview/` (env sạch, dưới) — ghi số trước/sau. Baseline Cha tại `9e5b3539`: `herdview-unit` **1104 = 1103 / 0 fail / 1 skip**.

## Bằng chứng trong reply (FINDINGS)

`file:dòng` mỗi mục; số test ba file trước/sau và toàn bộ unit; **mutant ≥ 4, mỗi mutant một `not ok`** (do Cha hoặc cậu chạy, ghi lệnh):
(M1) bỏ dòng bọc ở `subscribe`; (M2) bọc nhưng `code` cố định `"backend_error"`; (M3) bọc nhưng đổi `message` sang thông điệp chung;
(M4) bỏ dòng bọc ở `openAttach` (`:279`) — phải có test sẵn chết, nếu không thì thêm. **Chưa kiểm** nói thẳng.
Một dòng `CANDIDATE commit <file>…` cuối.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree **trong kho gốc**; chỉ ghi trong `herdview/adapter/hc-backend.ts`,
`herdview/test/hc-backend-robust.test.ts` (và một file test core nếu cần), `herdview/AGENTS.md`. **Không đụng** `herdview/adapter/core.ts`,
`herdview/adapter/hc/**`, `herdview/scripts/**`, `herdview/vite.config.ts`, `herdview/test/verify-runner.test.ts`,
`herdview/src/components/release/**`, `herdview/src/lib/protocol/release.ts` (worker khác đang sửa). Không build vào `herdview/dist`.
Thư mục tạm ngoài repo. Mọi lệnh bash có `timeout`; env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb timeout <N> <lệnh>`.
Một suite nặng một lúc. Một lượt một việc; nếu lượt sắp hết chỗ, để lại `STATUS` cuối lượt: đã xong gì, đang làm gì, lệnh kế tiếp.
Reply bằng tiếng Việt, số đo đánh dấu [Đ], đề xuất [T].
