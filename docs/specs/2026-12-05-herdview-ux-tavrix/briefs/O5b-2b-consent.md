# O5b-2b — Consent ghi chú: mặc định BẬT ngoài cửa sổ chia sẻ; tắt phải hỏi (D13)

Tiếp nối request `62239cbc` của bạn (O5b-2). Cha đã kiểm và commit kết quả đó là `070e78c8` (HEAD).
Cây sạch trừ `docs/research/2026-12-05-crossdesk/` (không phải của bạn — đừng đụng). Làm tiếp trên cây
này; KHÔNG commit, KHÔNG amend.

Lý do việc này: mặc định TẮT làm ghi chú/đánh giá/phản ứng người dùng đã lưu bị ẩn cho tới khi bật công
tắc (không mất, nhưng biến mất khỏi màn hình). Chủ đã quyết: **mặc định BẬT ở app cá nhân; chỉ RAM ở
cửa sổ chia sẻ** (vẫn giữ mục tiêu riêng tư của D13).

## Việc

1. `src/lib/client/notes-store.ts` + `src/components/insights/NotesTab.tsx`
   - `consentOf`: thiếu pref hoặc `"1"` → BẬT; `"0"` → TẮT. Giá trị "tắt" từ nay là chuỗi `"0"`, không
     còn là chuỗi rỗng.
   - Cửa sổ chia sẻ: luôn RAM, công tắc disabled kèm dòng `insights.notes.shareRam` (đã có — giữ).
   - Không sửa gì ở `plugin/**`, `vendor/**`.
2. Tắt công tắc → KHÔNG xóa ngay. Mở kit `ConfirmDialog` (`data-testid="ins-notes-off-confirm"`):
   tiêu đề kiểu "Xóa ghi chú đã lưu trên thiết bị này?", nội dung nêu đủ ba thứ (ghi chú, đánh giá,
   phản ứng) và nói rõ nội dung vẫn còn trong trang này dưới dạng nháp RAM cho tới khi tải lại.
   Xác nhận → xóa 3 pref (`insights.notes`, `insights.thumbs`, `insights.reactions`) và giữ nội dung
   hiện tại làm nháp RAM (phần giữ nháp đã có). Hủy → công tắc giữ BẬT, không đổi pref.
3. Chuyển nhà ram → prefs (bật lại, hoặc `share` vừa biết rõ từ "chưa biết" sang "không chia sẻ"):
   nháp RAM phải được chuyển vào prefs, không mất im lặng. Viết hàm thuần trong `notes-store.ts`
   (gợi ý `carryOver(draft, stored)` cho cả ba kho). Test: prefs trống + nháp 2 ghi chú → prefs có 2;
   prefs có 3 + nháp 0 → giữ 3; cùng id ở cả hai → nháp thắng.
4. Nit: `herdr.notice.count` đổi thành `{n}` (tiêu đề đã ghi "SSH machines saved in Herdr", chữ
   "saved" bị lặp); bỏ key không dùng `ux.learn.auditError`.
5. Test
   - node: `test/notes-store.test.ts` — ca mặc định bật, `"0"` tắt, carry-over.
   - Firefox: một suite mới `test/ui/insights-notes-firefox.mjs`, đăng ký ở `test/ui/manifest.json`:
     (i) prefs có sẵn 1 ghi chú + 1 thumbs → mở Insights › Notes, không đụng công tắc → thấy đủ;
     (ii) tắt → ConfirmDialog hiện; Hủy → vẫn thấy, công tắc vẫn bật; tắt → Xác nhận → 3 pref rỗng,
     nháp vẫn hiện, dòng `ramOnly` hiện; (iii) bật lại → carry-over vào prefs, tải lại vẫn còn;
     (iv) cửa sổ chia sẻ (xem cách `test/ui/share-firefox.mjs` hoặc `feedback-firefox.mjs` bước D tạo
     cửa sổ có hạn) → công tắc disabled, không có ghi vào prefs.
     Chạy từng suite một, không song song: `s6c-machines` đã flake một lần dưới tải của gate đầy đủ.

## Ràng buộc (giữ nguyên như brief O5b-2)

- Mọi lệnh bash trong phiên của bạn có `timeout` (test ≤ 300 s, build ≤ 300 s, một suite Firefox ≤ 900 s);
  không heredoc dài.
- Chạy trong môi trường sạch:
  `env -i PATH=/home/bom/.nvm/versions/node/v22.23.5/bin:$PATH HOME=/home/bom LANG=C.UTF-8 SHELL=/bin/bash TERM=dumb <lệnh>`.
- Build ra `/tmp`, không bao giờ `herdview/dist`.
- Trả phí: `npm run typecheck` sạch; `node --test "test/*.test.ts"` chỉ 2 fail có sẵn ở HEAD
  (hc-backend-robust "a failed reopen…", s6-rpc-count "a real backend counts…"); suite mới pass;
  `s6c-machines`, `herdr-machines`, `fleet`, `s4-agents` pass.
- Kết thúc bằng đúng một dòng: `CANDIDATE: <đã làm> — <bằng chứng> — <còn thiếu>`.
