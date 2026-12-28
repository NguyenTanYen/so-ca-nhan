// Thu nhỏ và nén ảnh ngay trên máy trước khi lưu, để không tốn dung lượng gói miễn phí.
window.Photo = {
  async compress(file) {
    let image;
    try { image = await createImageBitmap(file); }
    catch { throw new Error("Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG."); }
    const canvas = document.createElement("canvas");
    for (let side = 1280; side >= 480; side -= 160) {
      const scale = Math.min(1, side / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.72);
      if (data.length <= 400000) return data;
    }
    throw new Error("Ảnh quá lớn, không nén được.");
  },
};
