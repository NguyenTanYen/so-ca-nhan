// Công thức tính tiền. Phải khớp cột "amount" trong supabase/schema.sql.
window.Calc = {
  amount({ mode, rate, minutes, extra }) {
    const base = mode === "hour" ? Math.round((rate * minutes) / 60) : rate;
    return base + (extra || 0);
  },
};
