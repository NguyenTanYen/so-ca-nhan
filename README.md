# Sổ lương gia sư và chi tiêu cá nhân

HTML/CSS/JS thuần (không cần build) + Neon gói Free (đăng nhập GitHub, PostgreSQL, Data API, RLS).

## Xem thử
Mở `index.html`. Khi `config.js` còn trống, web chạy chế độ xem thử (dữ liệu lưu ở trình duyệt).

## Cách dùng
1. Thêm lớp: tên lớp và tiền 1 buổi.
2. Bấm vào lớp, chọn ngày, ghi nội dung (không bắt buộc), bấm “Ghi buổi”.
3. Lương tính theo đợt (không theo tháng): khi nhận tiền, bấm “Đã nhận lương” để chốt đợt; buổi sau tính sang đợt mới.
   Ảnh minh chứng: chọn khi ghi buổi hoặc bấm “Sửa” ở buổi đã ghi (tối đa 4 ảnh, tự nén).
   Gửi phụ huynh: mở lớp, bấm “Phiếu gửi phụ huynh”, rồi “In / Lưu PDF”.
4. Tab **Chi tiêu**: nhập ngày, giờ, số tiền, nội dung và hình thức trả; có thể chụp hoặc chọn ảnh hóa đơn.

## Đưa lên mạng
1. GitHub Pages: Settings > Pages > Deploy from a branch > `main` / `(root)`.
2. Neon: tạo project (gói Free), bật **Auth** và **Data API**.
3. Auth: bật đăng nhập GitHub (dùng GitHub OAuth App của bạn, Client Secret chỉ dán vào Neon),
   thêm `https://nguyentanyen.github.io` vào trusted domains.
4. SQL Editor: chạy `database.sql`.
5. Điền Auth URL và Data API URL vào `config.js`.

Tab Sức khỏe: nếu database đã có từ trước, chạy đoạn `health_logs` ở cuối `database.sql`.

### Vercel (giữ đăng nhập trên iPhone)
Import repo vào Vercel (preset Other, không cần build) và thêm địa chỉ `https://<tên>.vercel.app` vào trusted domains.
`api/auth.mjs` chuyển tiếp đăng nhập sang Neon Auth để cookie phiên thuộc cùng tên miền. Địa chỉ Neon Auth nằm ở `config.js` và `api/auth.mjs`, đổi thì sửa cả hai.

## Kiểm tra sau khi triển khai
- Đăng nhập bằng tài khoản của bạn trên máy tính **và điện thoại**, thêm thử dữ liệu, tải lại trang.
- Đăng nhập bằng tài khoản GitHub khác: phải báo "không có quyền".

## Công thức
- Theo buổi: `đơn giá + phụ cấp/khấu trừ`
- Theo giờ: `làm tròn(đơn giá × số phút / 60) + phụ cấp/khấu trừ`

## Lưu ý
- Trang và mã nguồn là công khai; dữ liệu được RLS bảo vệ.
- Nên xuất CSV định kỳ để sao lưu (CSV không chứa ảnh).
- Nếu database đã tạo từ trước, chạy phần `session_photos` ở cuối `database.sql` (nếu chưa có) và lệnh
  `alter table public.sessions add column paid_at timestamptz;`, và phần `expense_photos`.
