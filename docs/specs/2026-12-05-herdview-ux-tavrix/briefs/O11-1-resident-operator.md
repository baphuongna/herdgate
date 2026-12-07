# O11-1 — Cửa sổ Herdview công khai thường trú (operator resident) + deploy `--resident`

Worker Pi mới, checkout `/home/bom/source/herdgate`, nhánh `main`, HEAD từ commit của brief này (cây sạch).
Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O11-resident-operator-core.md` — đọc **toàn bộ** trước. Mã:
`herdview/server/operator.ts` (`:43` createOperator, `:47–48` lifetime ≤ 2 h, `:60` sessions Set, `:127` cookie,
`:145` `/__operator/session`, `:169` timer), `herdview/server/operator-main.ts` (`:22` đọc `EXPIRES_AT`, `:29–32`
thoát lúc hết), `herdview/scripts/deploy.mjs` (`:24–32` cửa sổ, `:47` plan), `herdview/src/lib/client/session-expiry.ts`,
`herdview/test/{operator,operator-credentials,deploy}.test.ts`, `herdview/test/ui/feedback-firefox.mjs`,
`herdview/AGENTS.md:149–156`, `DEPLOY.md` (mục "Sign-in keys on the phone, and pairing by phone").

## Việc

1. `operator.ts`: `expiresAt: number | null` + `now?: () => number` (tiêm được); `null` = resident theo §1:
   phiên `Map<khoá, { loginAt, lastSeen }>`, idle 12 h, absolute 30 d, cập nhật `lastSeen` mỗi request hợp lệ,
   quét theo request + timer 60 s `unref`, cookie `Max-Age` 30 ngày, `/__operator/session` dạng resident,
   logout/LRU 8 phiên/thu hồi bridge như cũ. Chế độ cũ: **không đổi hành vi**, test cũ xanh nguyên.
2. `operator-main.ts`: đọc `HERDVIEW_OPERATOR_RESIDENT`; `RESIDENT=1` cùng `EXPIRES_AT` → lỗi nêu rõ; thiếu cả
   hai → lỗi nêu rõ; resident không đặt timer thoát.
3. `deploy.mjs --resident [--checkout <dir> --sha <sha>]`: unit `Restart=always`, `RestartSec=3`; `window` =
   `resident`; từ chối `checkout` dưới `/tmp` ở chế độ resident; ghi `share/pinned` = sha; **không** in
   `Environment=`. Test trong `deploy.test.ts`.
4. Tài liệu: `herdview/AGENTS.md` (sửa dòng "≤ 2 h" thành hai chế độ) và `DEPLOY.md` (đoạn "Resident window": khi
   dùng, rủi ro, idle 12 h/absolute 30 d, tắt bằng `systemctl --user disable --now herdview-operator.service`,
   kiểm bằng `node ~/.local/share/herdview-operator/smoke-public.mjs`).
5. Test `herdview/test/operator-resident.test.ts` theo §3.1 (dùng `now` tiêm, không chờ thật): idle 13 h → 401;
   request mỗi 11 h → hợp lệ sau 29 ngày; 30 ngày → 401; session JSON; logout; đỉnh 8 phiên; `RESIDENT` +
   `EXPIRES_AT` → từ chối ở `operator-main` (tách hàm đọc env thuần để test được).

## Bằng chứng trong reply (FINDINGS)

- Mỗi mục: file:dòng; test mới (số); unit herdview tổng so với nền 1037 = 1034 / 2 cũ (#204, #615) / 1 skip;
  suite `feedback` (banner hết hạn) exit; `deploy.test.ts` số test.
- Mutant ≥ 8 theo §3.4, mỗi mutant một dòng `not ok`/exit ≠ 0 (ghi mutant nào, test nào bắt).
- Chưa kiểm gì; lệch hợp đồng nêu rõ. **Không** bật dịch vụ, không `systemctl`, không đụng `~/.cloudflared/`,
  `~/.local/share/herdview-operator/`, Gate đang chạy.

## Ràng buộc

Không commit/add/stash/checkout/clean/worktree; không đụng `herdview/dist`; không sửa `src/cloud/**`,
`plugin/**`, `bin/**`; không mở cổng mới. Mọi lệnh bash có `timeout`; test trong env sạch:
`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:/usr/bin:/bin HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash
TERM=dumb timeout <N> <lệnh>` (trong `herdview/`: `node --test test/<file>.test.ts`; suite Firefox cần thêm
`HV_HERDR_BIN=/home/bom/.local/bin/herdr HV_HC_BIN=/home/bom/.local/bin/herdr-core`). Một lượt một việc; lượt
sắp hết chỗ thì để lại `STATUS` cuối lượt. Reply tiếng Việt, [Đ]/[T].
