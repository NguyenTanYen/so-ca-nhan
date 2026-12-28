# Sổ lương gia sư và chi tiêu cá nhân

HTML/CSS/JS thuần (không cần build) + Supabase (đăng nhập GitHub, PostgreSQL, RLS).

## Xem thử
Mở `index.html`. Khi `config.js` còn trống, web chạy chế độ xem thử (dữ liệu lưu ở trình duyệt).

## Cách dùng
1. Thêm lớp: tên lớp và tiền 1 buổi.
2. Bấm vào lớp, chọn ngày, ghi nội dung (không bắt buộc), bấm “Ghi buổi”.
3. Khi nhận tiền, bấm “Đã thu đủ”.
4. Tab **Chi tiêu**: nhập ngày, giờ, số tiền, nội dung và hình thức trả.

## Đưa lên mạng
1. **GitHub**: tạo repo (GitHub Free cần repo public để dùng Pages), tải toàn bộ file trong thư mục này lên.
   Vào Settings > Pages > Deploy from a branch > `main` / `(root)`.
   Ghi lại URL dạng `https://<username>.github.io/<repo>/`.
2. **Supabase**: tạo project mới. Vào Authentication > Sign In / Providers > GitHub, bật và copy **Callback URL**.
3. **GitHub OAuth App**: GitHub > Settings > Developer settings > OAuth Apps > New.
   - Homepage URL: URL GitHub Pages
   - Authorization callback URL: Callback URL ở bước 2
   Dán Client ID và Client Secret **vào Supabase**, không đưa vào mã nguồn.
4. **Supabase** > Authentication > URL Configuration: đặt Site URL và Redirect URLs là URL GitHub Pages.
5. Mở `supabase/schema.sql`, kiểm tra GitHub ID trong hàm `is_owner()`
   (đã điền sẵn), rồi chạy trong SQL Editor.
6. Điền `SUPABASE_URL` và publishable key vào `config.js`, commit.

## Kiểm tra sau khi triển khai
- Đăng nhập bằng tài khoản của bạn: thêm lớp, ghi buổi dạy, tải lại trang vẫn còn.
- Đăng nhập bằng tài khoản GitHub khác (cửa sổ ẩn danh): phải báo "không có quyền".

## Công thức
- Theo buổi: `đơn giá + phụ cấp/khấu trừ`
- Theo giờ: `làm tròn(đơn giá × số phút / 60) + phụ cấp/khấu trừ`

## Lưu ý
- Trang và mã nguồn là công khai; dữ liệu được RLS bảo vệ. Người lạ vẫn có thể bấm đăng nhập và tạo tài khoản
  trong project Supabase, nhưng không đọc hay ghi được dữ liệu.
- Project Supabase gói Free có thể bị tạm dừng khi lâu không dùng; vào Dashboard để khôi phục.
- Nên xuất CSV định kỳ để sao lưu.
