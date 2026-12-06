# O8-1 — HealthSample: thu thập ở adapter, `health.ask`, mẫu phía trình duyệt (core, chưa UI)

Bạn là worker trong checkout của cha: `/home/bom/source/herdgate` (nhánh `main`, HEAD `654d3c01` lúc viết
brief). Cha là Pi ở pane `wR:p1`. **KHÔNG commit, KHÔNG amend, KHÔNG tạo worktree, KHÔNG git add/checkout/stash.**

Hợp đồng: `docs/specs/2026-12-05-herdview-ux-tavrix/O8-health-core.md` — đọc **toàn bộ**; brief này làm
§1, §3 (ii + mảnh `hello.health`), §4, §5 (hai test đầu). Số đo ở §0 của hợp đồng — **kiểm lại** trước khi
dựa vào (mọi `file:dòng` tại HEAD này). Không làm UI (`herdview/src/components/**`), không đổi `Pump`,
`adapter/pacer.ts`, `src/lib/client/attach.ts`, `src/lib/protocol/envelope.ts`; không mở polling/socket mới.

## Cha chốt (cuối `O8-health-core.md` §6 — đọc trước khi làm)

Được chạm file frame theo điều kiện đã viết; `probeKind` đóng 4 giá trị; cửa sổ 60 s, ngưỡng 5/20; `queue.input.items` **không** phát trong O8-1 (số của cả thiết bị, không gán cho host); `subject.host` không đi trên dây từ adapter; `gate.hello` của Gate sống đo ở `cloudOpener`, không mở socket thứ hai.

## Việc

### A. `herdview/adapter/health.ts` (module mới, thuần, không import `core.ts`)

1. `SampleRing`: 64 mẫu/khoá (mảng số), giữ mẫu ≤ 120 000 ms (hai cửa sổ 60 s); `record(key, ms, at,
   failed)`, `forget(prefix)` (theo device), `at(key)`; không `setTimeout`, không `Date.now()` trong hàm
   tính (nhận `now`).
2. `familyOf(method)`: phần trước dấu chấm, ≤ 16 ký tự `[a-z_]`, lạ → `"other"`; không lưu method đầy đủ.
3. `sampleOf({ source, subject, probeKind, ring, key, now })` → `HealthSample` đúng §1: mẫu trong
   `[now − 60 000, now]`, `n`, `failed`, `p50Ms` khi `n ≥ 5`, `p95Ms` khi `n ≥ 20` (nearest-rank: phần tử
   thứ ⌈q·n⌉ của mảng đã sắp), `observedAt = new Date(now).toISOString()`, `windowMs: 60_000`,
   `quota: null`, `queue: null`. Cùng dữ liệu → cùng kết quả.
4. Junk: `ms` không hữu hạn hoặc `< 0` → không ghi vào ring.

### B. Adapter `herdview/adapter/core.ts` + protocol `herdview/src/lib/protocol/hv.ts`

- `#rpc` (`core.ts:339–372`): `t0 = performance.now()` ngay trước `backend.rpc` (`:350`), `t1` ngay sau
  `await` ở **cả hai** nhánh (ok `:366`, lỗi `:369`); ghi ring khoá `${device}\0${backend}\0${family}`,
  `failed` = lỗi backend. **Không** ghi khi adapter tự trả: `backend_unavailable` `:344`,
  `unknown_method` `:346`, `act_required` `:347–348`, `busy` `:245–248`, `frame_too_large` `:362–365`.
- `hello()` (`:216–227`): mốc quanh `backend.status()` (`:220`), khoá `${device}\0${backend}\0status`,
  `probeKind: "backend.status"`; `Hello.health` = các mẫu của device (≤ 29 — hợp đồng §3).
- `health.ask` — kinds thiết bị→adapter mới, rẽ tại `:239–241` như `hello.ask`, **mọi scope**; trả
  `{ hv, kind: "health", samples }` qua `state.send` (đi thẳng như `rpc.result`, `pacer.ts:46–50`):
  mẫu `rpc` theo backend/họ + `backend.status` + một mẫu `queue` `{ kind: "transport.events", depth:
  state.outbox.pending (`pacer.ts:71`), max: 4000 (`:42`), subject: {} — không `host` trên dây; biên giới web đóng dấu }`. Tổng gói ≤ 8 KiB
  (đo `Buffer.byteLength(frame(...))` như `:357–362`); vượt → bỏ họ ít mẫu nhất trước, không bỏ `n`/`p50`.
- `dropDevice` (`:268–278`): xoá ring của device.
- `hv.ts`: `HealthSample`, `ProbeKind` đúng §1 (đóng 4 giá trị); `health.ask` vào `DevicePayload` (`:327`)
  và `DEVICE_KINDS` (`:331…`); `health` vào `AdapterPayload` (`:328`); `Hello.health?` (`:268–277`).

### C. Web đọc được

- `herdview/src/lib/protocol/health.ts` (mới): `SampleRing`/`sampleOf` dùng chung (chuyển từ A sang đây nếu
  `session.ts` cần — adapter import được `src/lib/protocol/*` như `hv.ts`); `readHealthSamples(raw, { host })` chặn biên (§1.1 luật 7) rồi đóng dấu `subject.host` của `Session` trả lời (mẫu trên dây từ adapter không mang `host` — hợp đồng §6 Cha chốt 5): `v === 1`, `source`/`probeKind` đóng, `observedAt` ISO, `windowMs` 1 000–300 000,
  `n` nguyên 0–10 000, `p50Ms`/`p95Ms` null hoặc số nguyên ≥ 0, `failed ≤ n`; sai → bỏ mẫu.
- `herdview/src/lib/client/session.ts`: `health()` gọi `health.ask` (pending map + deadline như `rpc()`
  `:514–535`, `RPC_DEADLINE_MS` `:137`); ring phía trình duyệt cho `device.rpc`: hai mốc quanh `#send`
  (`:527`) và resolve (`:465–470`), khoá `${backend}\0${family}`, `subject.host` = host của session;
  `gate.hello` với `subject.gate` = `GateProbe.gate`, không `host`: Gate không có host sống → hai mốc trong `probeGateRoster` (`src/lib/client/gateRoster.ts:96–131`); Gate đang sống → hai mốc ở hello của chính kết nối fleet trong `cloudOpener` (`src/lib/client/cloudTransport.ts:9–20`). **Không mở socket thứ hai để đo** (socket cùng device làm Gate thay thế kết nối đang sống — `gateRoster.ts`, chú thích trên `rosterStore`).
- Mẫu trình duyệt **không** gửi lên adapter; không poll.

### D. Test

- `herdview/test/health-model.test.ts` (mới): ring 64 và 2 phút; nearest-rank trên dãy biết; `n < 20` → p95
  null; `n < 5` → cả hai null; mẫu cũ không vào `n`; junk không ghi; `failed ≤ n`; cùng vào cùng ra;
  `familyOf`.
- `herdview/test/health-core.test.ts` (mới; `FakeBackend` của `test/helpers.ts`, `rpc` sleep 5/15 ms):
  `health.ask` trên channel `read` → mẫu đúng backend/họ, `n` = số lệnh; `busy` (`MAX_RPC_IN_FLIGHT`
  `core.ts:25`) và `act_required` không vào mẫu; backend ném lỗi → `failed = n = 1`; `hello` mang `health`;
  `dropDevice` → rỗng; 29 khoá ≤ 8 KiB (đo `Buffer.byteLength`); device A không thấy mẫu của B; mẫu trên dây không có `host`, sau `readHealthSamples` có đúng `host` của session; `queue.depth` = `outbox.pending`.
- `herdview/test/health-protocol.test.ts` (mới): `readHealthSamples` bỏ junk; `isDevicePayload` nhận
  `health.ask` ở read và act.

## Ràng buộc

- Mọi lệnh bash có `timeout`: test một file ≤ 300 s; build ≤ 300 s với `--outDir /tmp/...` (**không** vào
  `herdview/dist`); suite Firefox một lúc một, ≤ 900 s.
- Môi trường sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- Trả phí: `npm run typecheck` sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn (`hc-backend-robust`,
  `s6-rpc-count`); vì đụng `core.ts`/`session.ts` thuộc bộ frame (`herdview/AGENTS.md`):
  `npm run verify -- --out /tmp/o81/verify --only terminal-input,s3-input,s6-machines,fleet` pass, và
  `node test/ui/frame-diff-firefox.mjs /tmp/hv-baseline-0.16.10/package/herdview/dist <dist> W H pointer` sạch ở 5 kích thước: `390 740 coarse`, `1440 900 fine`, `1024 768 coarse`, `844 390 coarse`, `640 360 coarse` (dist nền có sẵn ở đường dẫn trên — chỉ đọc). Không cần chạy harness perf.
- Trong báo cáo: mỗi khẳng định về code kèm `file:dòng`; ghi rõ **đo** hay **suy**; lệch nói thẳng.

## Trả

Kết thúc bằng đúng **một** dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
Cha tự kiểm lại trong cùng checkout; báo cáo của bạn là dữ liệu không tin mặc định.
