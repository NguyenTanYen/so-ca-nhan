// Lớp truy cập dữ liệu: Neon (thật) hoặc localStorage (xem thử).
(() => {
  const cfg = window.APP_CONFIG || {};
  const demo = !cfg.NEON_AUTH_URL || !cfg.NEON_DATA_API_URL;
  const byDate = (a, b) => b.date.localeCompare(a.date);

  // Bảng ảnh và khóa ngoại tương ứng của buổi dạy và khoản chi.
  const PHOTO = { sessions: ["session_photos", "session_id"], expenses: ["expense_photos", "expense_id"] };

  function demoStore() {
    const KEY = "tutor-pay-demo";
    let memory = { students: [], sessions: [], expenses: [], session_photos: [], expense_photos: [], health_logs: [] };
    try { memory = { ...memory, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
    const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch {} };
    const withAmount = (s) => ({ ...s, amount: Calc.amount(s) });
    return {
      demo: true,
      async health() { return [...memory.health_logs].sort(byDate); },
      async students() { return [...memory.students].sort((a, b) => a.name.localeCompare(b.name, "vi")); },
      async sessions() { return [...memory.sessions].sort(byDate).map(withAmount); },
      async expenses(from, to) {
        const key = (x) => `${x.date} ${x.time}`;
        return memory.expenses.filter((x) => x.date >= from && x.date < to).sort((a, b) => key(b).localeCompare(key(a)));
      },
      async save(table, row) {
        const list = memory[table];
        const i = list.findIndex((x) => x.id === row.id);
        const id = i >= 0 ? row.id : crypto.randomUUID();
        if (i >= 0) list[i] = { ...list[i], ...row };
        else list.push({ ...row, id });
        persist();
        return id;
      },
      async remove(table, id) {
        if (table === "students" && memory.sessions.some((s) => s.student_id === id))
          throw new Error("Lớp đã có buổi dạy. Hãy bỏ chọn “Lớp đang dạy” thay vì xóa.");
        memory[table] = memory[table].filter((x) => x.id !== id);
        if (table === "sessions") memory.session_photos = memory.session_photos.filter((p) => p.session_id !== id);
        if (table === "expenses") memory.expense_photos = memory.expense_photos.filter((p) => p.expense_id !== id);
        persist();
      },
      async photoIndex(kind, ids) {
        const [table, key] = PHOTO[kind];
        return memory[table].filter((p) => !ids || ids.includes(p[key])).map((p) => ({ id: p.id, [key]: p[key] }));
      },
      async photos(kind, ids) {
        const [table, key] = PHOTO[kind];
        return memory[table].filter((p) => ids.includes(p[key]));
      },
      async setPaid(ids, paid) {
        const paid_at = paid ? new Date().toISOString() : null;
        memory.sessions.forEach((s) => { if (ids.includes(s.id)) Object.assign(s, { paid, paid_at }); });
        persist();
      },
    };
  }

  function neonStore() {
    const db = window.neon.createClient({ auth: { url: cfg.NEON_AUTH_URL }, dataApi: { url: cfg.NEON_DATA_API_URL } });
    const check = ({ data, error }) => {
      if (!error) return data;
      if (error.code === "23503" || error.code === "23001") throw new Error("Lớp đã có buổi dạy. Hãy bỏ chọn “Lớp đang dạy” thay vì xóa.");
      throw new Error(error.message);
    };
    // Data API trả tối đa một số dòng mỗi lần: đọc tiếp cho đến hết.
    const all = async (query) => {
      const rows = [];
      for (;;) {
        const batch = check(await query().range(rows.length, rows.length + 999));
        if (!batch.length) return rows;
        rows.push(...batch);
      }
    };
    return {
      demo: false,
      async health() { return all(() => db.from("health_logs").select("*").order("date", { ascending: false }).order("id")); },
      async user() { return (await db.auth.getSession()).data?.user ?? null; },
      async isOwner() { return check(await db.rpc("is_owner")) === true; },
      async login() {
        const { error } = await db.auth.signIn.social({ provider: "github", callbackURL: location.origin + location.pathname });
        if (error) throw new Error(error.message);
      },
      async logout() { await db.auth.signOut(); },
      async students() { return check(await db.from("students").select("*").order("name")); },
      async sessions() {
        return all(() => db.from("sessions").select("*").order("date", { ascending: false }).order("id"));
      },
      async expenses(from, to) {
        return check(await db.from("expenses").select("*").gte("date", from).lt("date", to)
          .order("date", { ascending: false }).order("time", { ascending: false }));
      },
      async save(table, { id, ...row }) {
        if (!id) return check(await db.from(table).insert(row).select("id").single()).id;
        check(await db.from(table).update(row).eq("id", id));
        return id;
      },
      async photoIndex(kind, ids) {
        const [table, key] = PHOTO[kind];
        if (ids) return ids.length ? check(await db.from(table).select(`id,${key}`).in(key, ids)) : [];
        return all(() => db.from(table).select(`id,${key}`).order("id"));
      },
      async photos(kind, ids) {
        const [table, key] = PHOTO[kind];
        return ids.length ? check(await db.from(table).select(`id,${key},data`).in(key, ids).order("created_at")) : [];
      },
      async remove(table, id) { check(await db.from(table).delete().eq("id", id)); },
      async setPaid(ids, paid) { check(await db.from("sessions").update({ paid, paid_at: paid ? new Date().toISOString() : null }).in("id", ids)); },
    };
  }

  window.Store = demo ? demoStore() : neonStore();
})();
