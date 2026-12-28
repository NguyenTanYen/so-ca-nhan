// Lớp truy cập dữ liệu: Supabase (thật) hoặc localStorage (xem thử).
(() => {
  const cfg = window.APP_CONFIG || {};
  const demo = !cfg.SUPABASE_URL || !cfg.SUPABASE_KEY;
  const byDate = (a, b) => b.date.localeCompare(a.date);

  function demoStore() {
    const KEY = "tutor-pay-demo";
    let memory = { students: [], sessions: [], expenses: [] };
    try { memory = { ...memory, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
    const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch {} };
    const withAmount = (s) => ({ ...s, amount: Calc.amount(s) });
    return {
      demo: true,
      async students() { return [...memory.students].sort((a, b) => a.name.localeCompare(b.name, "vi")); },
      async sessions(from, to) { return memory.sessions.filter((s) => s.date >= from && s.date < to).sort(byDate).map(withAmount); },
      async expenses(from, to) {
        const key = (x) => `${x.date} ${x.time}`;
        return memory.expenses.filter((x) => x.date >= from && x.date < to).sort((a, b) => key(b).localeCompare(key(a)));
      },
      async save(table, row) {
        const list = memory[table];
        const i = list.findIndex((x) => x.id === row.id);
        if (i >= 0) list[i] = { ...list[i], ...row };
        else list.push({ ...row, id: crypto.randomUUID() });
        persist();
      },
      async remove(table, id) {
        if (table === "students" && memory.sessions.some((s) => s.student_id === id))
          throw new Error("Lớp đã có buổi dạy. Hãy bỏ chọn “Lớp đang dạy” thay vì xóa.");
        memory[table] = memory[table].filter((x) => x.id !== id);
        persist();
      },
      async setPaid(ids, paid) {
        memory.sessions.forEach((s) => { if (ids.includes(s.id)) s.paid = paid; });
        persist();
      },
    };
  }

  function supabaseStore() {
    const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { flowType: "pkce" } });
    const check = ({ data, error }) => {
      if (!error) return data;
      if (error.code === "23503" || error.code === "23001") throw new Error("Lớp đã có buổi dạy. Hãy bỏ chọn “Lớp đang dạy” thay vì xóa.");
      throw new Error(error.message);
    };
    return {
      demo: false,
      async user() { return (await db.auth.getSession()).data.session?.user ?? null; },
      async isOwner() { return check(await db.rpc("is_owner")) === true; },
      async login() { check(await db.auth.signInWithOAuth({ provider: "github", options: { redirectTo: location.origin + location.pathname } })); },
      async logout() { await db.auth.signOut(); },
      async students() { return check(await db.from("students").select("*").order("name")); },
      async sessions(from, to) {
        return check(await db.from("sessions").select("*").gte("date", from).lt("date", to).order("date", { ascending: false }));
      },
      async expenses(from, to) {
        return check(await db.from("expenses").select("*").gte("date", from).lt("date", to)
          .order("date", { ascending: false }).order("time", { ascending: false }));
      },
      async save(table, { id, ...row }) {
        check(id ? await db.from(table).update(row).eq("id", id) : await db.from(table).insert(row));
      },
      async remove(table, id) { check(await db.from(table).delete().eq("id", id)); },
      async setPaid(ids, paid) { check(await db.from("sessions").update({ paid }).in("id", ids)); },
    };
  }

  window.Store = demo ? demoStore() : supabaseStore();
})();
