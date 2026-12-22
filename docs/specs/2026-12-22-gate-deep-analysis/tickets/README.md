# Tickets — Gate phân tích sâu (2026-12-22)

Sinh từ [`../README.md`](../README.md) sau vòng đo thứ hai (E1–E5). Số trong ngoặc là mục finding.

| # | Tiêu đề | Finding | Mức | Status | Wave | Blocked by |
|---|---|---|---|---|---|---|
| [01](01-auth-failures-strike-the-device-not-the-address.md) | Sai auth tính cho device, không tính cho địa chỉ | G1 | Cao | ready-for-agent | 1 | — |
| [02](02-the-gate-backup-leaves-the-machine.md) | Backup của gate rời khỏi máy này | G2 | Cao | ready-for-human | 1 | — |
| [03](03-the-unit-the-ddns-and-the-host-match-what-runs.md) | Unit, DDNS và host khớp với cái đang chạy | G7 | Thấp | ready-for-human | 1 | — |
| [04](04-account-token-compare-and-the-library-header-default.md) | Account token constant-time + header mặc định | G3, G11 | Thấp | ready-for-agent | 1 | — |
| [05](05-sockets-before-hello-are-capped.md) | Socket chưa hello bị trần | G6 | Thấp | ready-for-agent | 2 | — |
| [06](06-an-unknown-pairing-code-is-counted.md) | Tra một pairing code lạ bị đếm | G10 | Thấp | ready-for-agent | 2 | — |
| [07](07-the-gate-says-going-away.md) | Gate tắt thì nói "going away" | G12 | Thấp | ready-for-agent | 2 | — |
| [08](08-a-block-can-be-seen-and-lifted.md) | Một block được thấy và gỡ được | G1 | Cao | ready-for-agent | 3 | 01 |
| [09](09-the-review-gets-a-home-and-b2-b4-a-spec.md) | Bản review 19/12 có chỗ ở, B2–B4 có spec | G8 | Thông tin | needs-info | 3 | — |
| [10](10-trusted-proxy-defaults-on-behind-a-tunnel.md) | `trustedProxy` mặc định khi đứng sau tunnel | G8 | Thấp | ready-for-agent | 3 | — |
| [11](11-edge-and-bridge-only-when-hardened.md) | Edge và bridge chỉ còn khi đã củng cố | G5 | Thấp | needs-info | 3 | 09 |

## Frontier hôm nay

Wave 1: **04** (nhỏ nhất, hai dòng) → **01** (lớn nhất, đã có script tái hiện). **02** và **03** cần chủ dự án
trên máy nhà. Wave 2: 05, 06, 07. Wave 3: 08 (sau 01), 10. **09** chờ chủ dự án trả lời bản review 19/12 ở
đâu; **11** chờ 09.

## Quy ước

Như [`docs/agents/issue-tracker.md`](../../../agents/issue-tracker.md): claim = đặt `**Status:** claimed` và
commit trước khi làm; đóng = `**Status:** done` + `## Comments` ghi commit, lệnh đã chạy và kết quả. Code đi
nhánh tích hợp `gate-deep-analysis`, chỉ merge vào `main` khi chủ dự án cho phép.
