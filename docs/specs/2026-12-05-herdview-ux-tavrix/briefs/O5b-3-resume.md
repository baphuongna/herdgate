# O5b-3 tiếp tục — bị cắt lúc 02:08:31 bởi lỗi billing của nhà cung cấp (không phải lỗi của em)

Trạng thái (06/12 06:55): Cha **chưa nghiệm thu gì**. Trong checkout vẫn nguyên chỉnh sửa chưa commit của
em — 26 file: `AGENTS.md`, `App.tsx`, `AgentsView.tsx`, `kit/HostMenu.tsx`, `terminal/KeyBar.tsx`,
`terminal/PaneToolbar.tsx`, `s7-prefs.ts`, `i18n.ts`, `phone-compact.css`, `s8.css` và 16 suite Firefox
(`git diff --stat`: +536/−166). HEAD vẫn là `32680e9d`. `docs/research/2026-12-05-crossdesk/` không phải
của em. Tài sản của em ở `/tmp/hv-o5b3/` (build-*, framediff-*, suites-*) vẫn còn.

Lúc đứt, em đang sửa selector theo nhãn trong các suite (`s0-quick-wins`, `ux-frame`, `s2-reading`,
`terminal-input`…). Hãy:

1. **Trước khi làm tiếp:** đọc lại diff của chính em (`git diff` từng file), không nhớ theo cảm giác. Ghi
   trong trả lời những gì đã xong / đang dở của từng mục brief (1, 1b, 2, 3, 4).
2. Làm nốt theo thứ tự cũ: 2 → 3 → 4 → 1b → 1. Rồi `npm run typecheck`;
   `node --test "test/*.test.ts"` (chỉ 2 fail có sẵn ở HEAD: `hc-backend-robust`, `s6-rpc-count`);
   **từng suite Firefox một, không song song**; frame-diff mọi cỡ với `/tmp/hv-baseline/package/herdview/dist`.
3. Trả lời cuối đúng mẫu ở cuối brief gốc (`briefs/O5b-3-phone-frame.md`): thay đổi đang có (file:dòng);
   số đo trước/sau (header, thân pane, phím, số chạm); frame-diff từng cỡ; ảnh; kết quả test; câu hỏi;
   `git status --short`. `CANDIDATE` ở dòng đầu.

Ràng buộc giữ nguyên: mọi lệnh bash có `timeout` (test/build ≤ 300 s, một suite Firefox ≤ 900 s), không
heredoc dài; env sạch (`env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom
LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb`); build ra `/tmp`; **không commit**; chỉ sửa các file được phép
của brief gốc.
