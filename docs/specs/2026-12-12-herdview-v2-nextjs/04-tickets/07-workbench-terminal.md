# 07: Workbench — terminal, split, tab, pane menu

**What to build:** Màn quan trọng nhất và khó nhất của herdview chạy trên v2: attach pane, gõ, split,
đổi tab, mở menu pane, kéo divider. Không có gì mới — phải **giống hệt** bản đang chạy, kể cả nhịp
gõ và hành vi trên 390px.

**Blocked by:** 05.

**Status:** ready-for-agent

- [ ] Terminal attach, gõ, nhận output; đo độ trễ byte đầu tiên và ghi vào commit
- [ ] Split ngang/dọc, kéo divider, giới hạn kích thước như hiện tại
- [ ] Tab: tạo, đổi, đóng, badge trạng thái
- [ ] Pane menu, tool tab, nút ✕ — giữ nguyên `data-testid`
- [ ] Bàn phím: key bar và phím tắt y như hiện tại, `test/keys.test.ts` xanh
- [ ] Telex gõ tiếng Việt đúng, `test/telex.test.ts` xanh
- [ ] `test/ui/s5-workbench-firefox.mjs`, `terminal-input-firefox.mjs`, `terminal-find-firefox.mjs` xanh trên v2
- [ ] Trên 390×844: bố cục, sheet, key bar không vỡ — chụp ảnh

**Ghi chú:** đây là chỗ một lần nữa dễ tự lừa: `tsc` xanh không chứng minh gõ được. Bằng chứng là
suite trình duyệt + ảnh chụp + số đo độ trễ.
