# pi-vcc replay trên phiên Pi thật

Đo what-if **offline**, không cài gì vào Pi: chạy tóm tắt thuật toán của
[`sting8k/pi-vcc`](https://github.com/sting8k/pi-vcc) (MIT, `7a428b1`, v0.12.1) trên **đúng cửa sổ**
mà compaction mặc định của Pi đã tóm tắt, rồi so với `compaction.summary` Pi thực sự lưu.
Kết quả và kết luận: `docs/research/2026-11-28-agents-learning-list.md` mục G.

## Chạy

```sh
git clone https://github.com/sting8k/pi-vcc /tmp/pi-vcc && cd /tmp/pi-vcc
bun install --frozen-lockfile --ignore-scripts          # chỉ devDeps + peer (typebox, pi-coding-agent)
cp <herdgate>/experiments/pi-vcc-replay/replay.ts benchmarks/hg-replay.ts
bun benchmarks/hg-replay.ts ~/.pi/agent/sessions/<dir>/<session>.jsonl 1 /tmp/out   # 1 = compaction cuối
```

Đọc file cục bộ, không gọi mạng, chỉ in số liệu (và ghi hai bản tóm tắt vào `/tmp/out` nếu truyền tham số thứ 3).
Số liệu: kích thước hai bản; callback `herdgate-agents-result` trong cửa sổ và tỉ lệ chủ đề còn lại
(token ≥10 ký tự của reply xuất hiện trong tóm tắt); file đã sửa còn được nêu; số khối văn phần assistant
trong cửa sổ so với số dòng còn trong brief. `askSurvival` = tỉ lệ từ ≥6 ký tự của tin nhắn người xuất hiện.

## Giới hạn

- Chạy pi-vcc từ đầu trên cả cửa sổ (không merge dần như khi chạy thật) → hơi có lợi cho pi-vcc.
- `fileOps` suy từ tool call trong cửa sổ thay vì danh sách cộng dồn của Pi.
- "Chủ đề còn lại" là heuristic, không phải điểm chuẩn recall; đọc hai bản cạnh nhau vẫn là bằng chứng chính.
