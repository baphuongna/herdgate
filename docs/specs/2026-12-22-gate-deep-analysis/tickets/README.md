# Tickets — Gate phân tích sâu (2026-12-22)

Sinh từ [`../README.md`](../README.md) sau vòng đo thứ hai (E1–E5). Số trong ngoặc là mục finding.

| # | Tiêu đề | Finding | Mức | Status | Wave | Blocked by |
|---|---|---|---|---|---|---|
| [01](01-auth-failures-strike-the-device-not-the-address.md) | Sai auth tính cho device, không tính cho địa chỉ | G1 | Cao | done | 1 | — |
| [02](02-the-gate-backup-leaves-the-machine.md) | Backup của gate rời khỏi máy này | G2 | Cao | ready-for-human | 1 | — |
| [03](03-the-unit-the-ddns-and-the-host-match-what-runs.md) | Unit, DDNS và host khớp với cái đang chạy | G7 | Thấp | done | 1 | — |
| [04](04-account-token-compare-and-the-library-header-default.md) | Account token constant-time + header mặc định | G3, G11 | Thấp | done | 1 | — |
| [05](05-sockets-before-hello-are-capped.md) | Socket chưa hello bị trần | G6 | Thấp | done | 2 | — |
| [06](06-an-unknown-pairing-code-is-counted.md) | Tra một pairing code lạ bị đếm | G10 | Thấp | done | 2 | — |
| [07](07-the-gate-says-going-away.md) | Gate tắt thì nói "going away" | G12 | Thấp | done | 2 | — |
| [08](08-a-block-can-be-seen-and-lifted.md) | Một block được thấy và gỡ được | G1 | Cao | done | 3 | 01 |
| [09](09-the-review-gets-a-home-and-b2-b4-a-spec.md) | Bản review 19/12 có chỗ ở, B2–B4 có spec | G8 | Thông tin | done | 3 | — |
| [10](10-trusted-proxy-defaults-on-behind-a-tunnel.md) | `trustedProxy` mặc định khi đứng sau tunnel | G8 | Thấp | done | 3 | — |
| [11](11-edge-and-bridge-only-when-hardened.md) | Edge và bridge chỉ còn khi đã củng cố | G5 | Thấp | wontfix | 3 | — |

## Trạng thái 2026-12-22 chiều (cuối ngày)

**Done:** 01, 03–10. **Còn của chủ dự án:** 02 (chọn nơi chứa backup + một lệnh bật push; phần diễn tập và
runbook đã làm). 11 → `wontfix` 23/12 (chủ dự án: đã có app SSH native qua edge trên VPS, nhưng VPS đã hết hạn;
"tạm đóng" — chưa retire, chưa củng cố; cùng trạng thái cho
`../../2026-12-22-gate-identity/tickets/05-…`). **19:04 22/12 gate máy nhà chạy 0.23.3** (bản patch = `v0.23.2` + 10
commit của spec này, cắt từ tag vì `main` đã ở 0.24.0 chưa phát hành — `docs/runbooks/gate-migration.md` §5);
ba dòng journal cho 03(b), 07, 10 đã kiểm, các ô đã tick. **08:01 23/12 gate chạy 0.23.4** (cắt thẳng từ `main`
sau khi 0.23.3 được duyệt; phần gate trùng byte 0.23.3 — `herdgate-cloud-0.23.4/runtime/` chỉ khác
`herdgate-host.zip` ở `plugin/agents/`). Đo lại trên bản đang chạy 23/12 sáng: giấu `pin.conf` → ExecStart vẫn 0.23.4
(3/3); 0.23.3 tắt bằng `code=1001 reason="going away"` sau 12,9 giờ; không có `HERDGATE_SSH_HOST` trong tiến trình;
`trusted proxy header: CF-Connecting-IP (env)`; host key không đổi; 0 dòng lỗi. Spec kế tiếp: [`2026-12-22-gate-identity`](../../2026-12-22-gate-identity/README.md); bản review
19/12: [`2026-12-22-gate-security-review`](../../2026-12-22-gate-security-review/README.md).

## Quy ước

Như [`docs/agents/issue-tracker.md`](../../../agents/issue-tracker.md): claim = đặt `**Status:** claimed` và
commit trước khi làm; đóng = `**Status:** done` + `## Comments` ghi commit, lệnh đã chạy và kết quả. Code đi
nhánh tích hợp `gate-deep-analysis`, chỉ merge vào `main` khi chủ dự án cho phép.
