# Resume `f59aba50` — giai đoạn A đã nghiệm thu; chạy tiếp: tin FINDINGS của A rồi giai đoạn B

Chủ repo (05/12, 16:05): "hãy cho agent đó chạy tiếp session đó".

## Trạng thái (Cha đã làm lúc 15:55–16:05)
- Ba file `01-catalog-audit.md`, `01-catalog-audit.json`, `01-check.mjs` của bạn đã được Cha nghiệm thu và
  commit `57f056d4`: `01-check.mjs` PASS 268/268; cổng riêng của Cha khớp 773 citation export và 13/13 mục
  đọc. **Không sửa lại ba file này**, trừ khi bạn tìm thấy lỗi thật — khi đó ghi vào
  `01-catalog-audit.corrections.md` (mục, lỗi, bằng chứng `file:dòng`) và nêu trong tin cuối.
- Bạn dừng vì `usage_limit` nên chưa gửi tin `FINDINGS` cuối của giai đoạn A. File tạm của bạn (`.rows-*`,
  `.audit-*.cjs`, `.audit-*.json`) đã được Cha dời ra khỏi repo (render lại bằng chúng cho văn bản khác với
  bản đã nhận); bản sao ở `/tmp/hv-gate/worker-scratch/` nếu cần. Không tạo lại file tạm trong repo.

## Việc của lượt này
1. **Phần còn thiếu của brief A**: ghi `01-catalog-audit.findings.md` (≤ 1 500 chữ): số liệu; **10 phát hiện
   quan trọng cho thiết kế** (component mạnh; component chỉ demo, gãy; dependency phải thêm; cạm bẫy ngữ
   nghĩa như `agent-inbox` Approve ≠ verdict của cha); những file chưa đọc hết (>400 dòng) đã xử lý ra sao;
   phạm vi ghi.
2. **Giai đoạn B — thiết kế**, theo đúng `docs/specs/2026-12-05-herdview-ux-tavrix/briefs/B-design.md` (đọc
   đủ brief đó: 12 file thiết kế, `02-design-map.json`, `02-check.mjs`, ràng buộc, cổng). Thứ tự:
   `02-design-shell.md` trước (nhãn Đích, các mục P0/P1), rồi 11 vùng theo thứ tự Kết nối → Tìm → Đọc → Hành
   động → Tạo → Giao → Lấy bằng chứng → Duyệt/gộp → Phát hành → Vận hành → Học. Ghi file sau mỗi vùng.
3. Ràng buộc như brief A và B: chỉ ghi trong `docs/specs/2026-12-05-herdview-ux-tavrix/`; không commit;
   không sửa code, kit, `vendor/`; không build/install; không đụng server/Herdr/pane; không mạng.

## Trả lời cuối (một tin nhắn, `FINDINGS` ở dòng đầu)
Theo mục "Trả lời cuối" của brief B, thêm một đoạn "Giai đoạn A": cải chính bản kiểm kê (nếu có) và đường
dẫn tới `01-catalog-audit.findings.md`. Ước lượng 2–4 giờ.
