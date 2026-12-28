// Điền 2 địa chỉ lấy trong Neon Console (mục Auth và Data API).
// Hai địa chỉ này được phép công khai: dữ liệu được bảo vệ bằng Row Level Security.
// TUYỆT ĐỐI không dán chuỗi kết nối postgresql://... (có mật khẩu) vào đây.
window.APP_CONFIG = {
  NEON_AUTH_URL: "https://ep-withered-breeze-bs98zqt2.neonauth.c-7.ap-southeast-1.aws.neon.tech/neondb/auth",
  NEON_DATA_API_URL: "https://ep-withered-breeze-bs98zqt2.apirest.c-7.ap-southeast-1.aws.neon.tech/neondb/rest/v1",
};
