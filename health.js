// Tab Sức khỏe: hồ sơ, lịch tập 3 tuần, cân nặng và nhật ký ăn uống.
// Mọi số calo là ước tính; ứng dụng không đặt mục tiêu thấp hơn mức chuyển hóa cơ bản.
(() => {
  const $ = (s) => document.querySelector(s);
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const day = (s) => new Date(`${s}T00:00:00`);
  const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
  const between = (a, b) => Math.round((day(b) - day(a)) / 86400000);
  const num = (v) => Number(String(v).replace(",", "."));
  const vi = (v, digits = 1) => Number(v).toLocaleString("vi-VN", { maximumFractionDigits: digits });
  const short = (s) => day(s).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });

  // Giá trị ước lượng cho một khẩu phần thường gặp: [tên, kcal, gam đạm]
  const FOODS = [
    ["Granola, 40 g", 190, 4],
    ["Sữa chua không đường, 1 hũ", 65, 4],
    ["Chuối, 1 quả", 105, 1],
    ["Táo, 1 quả", 80, 0],
    ["Hạt, 30 g", 180, 5],
    ["Sữa tươi không đường, 180 ml", 110, 6],
    ["Trứng luộc, 1 quả", 75, 6],
    ["Ức gà, 100 g", 165, 31],
    ["Cá nạc, 100 g", 120, 22],
    ["Thịt heo nạc, 100 g", 180, 26],
    ["Đậu hũ, 100 g", 80, 8],
    ["Cơm trắng, 1 chén", 200, 4],
    ["Khoai lang luộc, 150 g", 135, 2],
    ["Rau luộc, 1 đĩa", 50, 3],
    ["Canh rau, 1 chén", 50, 2],
    ["Dầu ăn, 1 muỗng canh", 90, 0],
    ["Phở bò, 1 tô", 450, 25],
    ["Bún bò, 1 tô", 550, 28],
    ["Cơm tấm sườn, 1 dĩa", 650, 28],
    ["Bánh mì thịt, 1 ổ", 450, 18],
    ["Mì gói, 1 gói", 350, 7],
    ["Gà rán, 1 miếng", 300, 18],
    ["Nước ngọt, 1 lon", 140, 0],
    ["Trà sữa trân châu, 1 ly", 450, 5],
  ];


  function numbers(profile, weight, today) {
    if (!profile || !weight) return null;
    const birth = day(profile.birth), now = day(today);
    let age = now.getFullYear() - birth.getFullYear();
    if (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate())) age--;
    const bmi = weight / (profile.height / 100) ** 2;
    const bmr = 10 * weight + 6.25 * profile.height - 5 * age + (profile.sex === "m" ? 5 : -161);
    const tdee = bmr * profile.activity;
    const noDeficit = profile.condition || age < 18 || bmi < 18.5;
    const minimum = Math.max(bmr, profile.sex === "m" ? 1500 : 1200);
    const round = (v) => Math.round(v / 50) * 50;
    return { age, bmi, noDeficit, minimum: round(minimum), target: round(noDeficit ? tdee : Math.max(tdee - 500, minimum)) };
  }

  function workout(date, start) {
    const week = Math.max(0, Math.floor(between(start, date) / 7));
    const weekday = day(date).getDay();
    if (weekday === 4) return null;
    if (weekday === 2 || weekday === 6) return { title: "Sức mạnh 20 phút", detail: `${["1–2", "2", "2–3"][Math.min(week, 2)]} hiệp: đứng lên ngồi xuống với ghế, chống đẩy vào tường, nâng hông, plank chống gối` };
    return { title: ["Đi bộ 25 phút", "Đi bộ nhanh 35 phút", "Đi bộ xen chạy chậm 35–40 phút"][Math.min(week, 2)],
      detail: week < 2 ? "Vừa sức: nói được cả câu nhưng không hát nổi" : "Đi 3 phút, chạy chậm 1 phút, lặp lại. Đau gối thì chỉ đi bộ" };
  }

  let logs = [], ctx, chosen = "";
  const of = (kind) => logs.filter((x) => x.kind === kind);
  const profileRow = () => of("profile")[0];
  const weights = () => of("weight").sort((a, b) => a.date.localeCompare(b.date));

  function render(list, error) {
    logs = list;
    const today = ctx.today(), esc = ctx.esc;
    chosen ||= today;
    const row = profileRow(), profile = row?.data, ws = weights(), last = ws.at(-1);
    const n = numbers(profile, last?.data.kg, today);
    const meals = of("food").filter((x) => x.date === chosen);
    const kcal = meals.reduce((t, x) => t + Number(x.data.kcal), 0), protein = meals.reduce((t, x) => t + Number(x.data.protein || 0), 0);
    const stat = (label, value, css = "") => `<div class="card stat ${css}"><span>${label}</span><b>${value}</b></div>`;
    $("#stats").innerHTML =
      stat("Cân nặng", last ? `${vi(last.data.kg)} kg` : "—", "main") + stat("BMI", n ? vi(n.bmi) : "—") +
      stat("Gợi ý mỗi ngày", n ? `≈ ${vi(n.target, 0)} kcal` : "—") + stat(`Đã ăn ${chosen === today ? "hôm nay" : short(chosen)}`, `${vi(kcal, 0)} kcal`);

    $("#health-error").textContent = error ? `Chưa tải được dữ liệu sức khỏe: ${error}` : "";
    $("#health-note").textContent = !profile ? "Điền hồ sơ ở cuối trang để xem lịch tập và mức calo gợi ý."
      : n?.noDeficit ? "Không đặt mức ăn giảm cân cho hồ sơ này. Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng."
      : "Nhịp giảm an toàn khoảng 0,5–1 kg mỗi tuần. Số calo chỉ là ước tính.";

    // Lịch tập 7 ngày, bắt đầu từ hôm nay hoặc ngày bắt đầu lịch
    const start = profile?.start ?? today, from = start > today ? start : today;
    const done = new Map(of("workout").map((x) => [x.date, x.id]));
    $("#plan").innerHTML = !profile ? `<p class="empty">Chưa có hồ sơ.</p>` : `<ul class="list">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => {
      const w = workout(date, start);
      return `<li class="item"><div class="info"><b>${short(date)}${date === today ? " (hôm nay)" : ""}: ${w ? w.title : "Nghỉ"}</b>${w ? `<small>${w.detail}</small>` : ""}</div>
        ${w && date <= today ? `<button class="btn tiny ${done.has(date) ? "primary" : "ghost"}" data-workout="${date}">${done.has(date) ? "Đã tập ✓" : "Đánh dấu"}</button>` : ""}</li>`;
    }).join("")}</ul><p class="muted">Đã tập ${done.size} buổi. Đi chậm 5 phút đầu và 5 phút cuối. Đau ngực, choáng hoặc khó thở bất thường thì dừng và đi khám.</p>
    ${profile.myopia ? `<p class="banner">Bạn cận nặng: tránh nâng tạ nặng phải nín thở, cúi đầu thấp lâu và môn có va chạm. Chớp sáng, nhiều đốm đen mới hoặc màn che trong mắt là dấu hiệu cần đi cấp cứu mắt ngay.</p>` : ""}`;

    // Cân nặng: biểu đồ đường và cảnh báo giảm quá nhanh
    const base = last && [...ws].reverse().find((x) => between(x.date, last.date) >= 7);
    const rate = base ? ((base.data.kg - last.data.kg) / between(base.date, last.date)) * 7 : 0;
    let chart = "";
    if (ws.length > 1) {
      const kg = ws.map((x) => x.data.kg), lo = Math.min(...kg), span = Math.max(...kg) - lo || 1, total = between(ws[0].date, last.date) || 1;
      const points = ws.map((x) => `${(between(ws[0].date, x.date) / total) * 300},${70 - ((x.data.kg - lo) / span) * 60}`).join(" ");
      chart = `<svg viewBox="-4 0 308 80" class="chart" role="img" aria-label="Biểu đồ cân nặng"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>`;
    }
    $("#weights").innerHTML = (rate > 1 ? `<p class="banner">Bạn đang giảm khoảng ${vi(rate)} kg mỗi tuần, nhanh hơn mức an toàn. Hãy ăn thêm và hỏi bác sĩ nếu thấy mệt.</p>` : "") + chart +
      (ws.length ? `<ul class="list">${[...ws].reverse().slice(0, 6).map((x) => `<li class="item"><div class="info">${short(x.date)}</div><span class="money">${vi(x.data.kg)} kg</span><button class="btn tiny ghost" data-remove-health="${esc(x.id)}">Xóa</button></li>`).join("")}</ul>` : `<p class="empty">Chưa ghi cân nặng.</p>`);

    $("#meals").innerHTML = (meals.length ? `<ul class="list">${meals.map((x) => `<li class="item"><div class="info">${esc(x.data.name)}<small>${vi(x.data.protein || 0)} g đạm</small></div><span class="money">${vi(x.data.kcal, 0)} kcal</span><button class="btn tiny ghost" data-remove-health="${esc(x.id)}">Xóa</button></li>`).join("")}</ul>
      <p class="muted">Tổng ${vi(kcal, 0)} kcal, ${vi(protein)} g đạm.</p>` : `<p class="empty">Ngày này chưa ghi món nào.</p>`) +
      (n && meals.length && kcal < n.minimum ? `<p class="banner">Mới ghi ${vi(kcal, 0)} kcal, thấp hơn mức tối thiểu khoảng ${vi(n.minimum, 0)} kcal. Đừng bỏ bữa: ăn đủ cơm, đạm và rau.</p>` : "");

    const f = $("#form-profile");
    if (profile && !f.dataset.touched) {
      for (const key of ["sex", "birth", "height", "activity", "start"]) f.elements[key].value = profile[key];
      f.elements.condition.checked = profile.condition;
      f.elements.myopia.checked = profile.myopia;
    }
    if (!f.elements.start.value) f.elements.start.value = today;
    for (const sel of ["#form-weight", "#form-food"]) {
      const input = $(sel).elements.date;
      input.max = today;
      if (!input.value) input.value = today;
    }
  }

  function init(context) {
    ctx = context;
    const { guard, toast, reload, today } = ctx;
    const save = async (kind, date, data, id) => { await Store.save("health_logs", { ...(id ? { id } : {}), kind, date, data }); };
    const food = $("#form-food");
    food.elements.preset.innerHTML = `<option value="">Tự nhập</option>${FOODS.map((x, i) => `<option value="${i}">${x[0]}</option>`).join("")}`;
    food.elements.preset.onchange = () => {
      const item = FOODS[food.elements.preset.value];
      if (!item || food.elements.preset.value === "") return;
      [food.elements.name.value, food.elements.kcal.value, food.elements.protein.value] = item;
    };
    food.elements.date.onchange = guard(async () => { chosen = food.elements.date.value || today(); await reload(); });
    food.onsubmit = guard(async (e) => {
      e.preventDefault();
      const name = food.elements.name.value.trim(), kcal = num(food.elements.kcal.value), protein = num(food.elements.protein.value || 0);
      if (!name || !(kcal >= 0 && kcal <= 5000) || !(protein >= 0 && protein <= 500)) throw new Error("Kiểm tra lại tên món, kcal và đạm.");
      await save("food", food.elements.date.value, { name, kcal, protein });
      for (const key of ["preset", "name", "kcal", "protein"]) food.elements[key].value = "";
      await reload();
    });
    const weight = $("#form-weight");
    weight.onsubmit = guard(async (e) => {
      e.preventDefault();
      const kg = num(weight.elements.kg.value), date = weight.elements.date.value;
      if (!(kg >= 30 && kg <= 300)) throw new Error("Cân nặng phải từ 30 đến 300 kg.");
      await save("weight", date, { kg }, of("weight").find((x) => x.date === date)?.id);
      weight.elements.kg.value = "";
      await reload();
    });
    const profile = $("#form-profile");
    profile.oninput = () => { profile.dataset.touched = "1"; };
    profile.onsubmit = guard(async (e) => {
      e.preventDefault();
      const v = profile.elements;
      const data = { sex: v.sex.value, birth: v.birth.value, height: num(v.height.value), activity: Number(v.activity.value), start: v.start.value, condition: v.condition.checked, myopia: v.myopia.checked };
      if (!data.birth || !(data.height >= 100 && data.height <= 250)) throw new Error("Kiểm tra lại ngày sinh và chiều cao (cm).");
      await save("profile", today(), data, profileRow()?.id);
      delete profile.dataset.touched;
      await reload();
      toast("Đã lưu hồ sơ");
    });
    $("#health").addEventListener("click", guard(async (e) => {
      const b = e.target.closest("button");
      const { workout: date, removeHealth } = b?.dataset ?? {};
      if (date) {
        b.disabled = true;
        const existing = of("workout").find((x) => x.date === date);
        if (existing) await Store.remove("health_logs", existing.id);
        else await save("workout", date, {});
        await reload();
      } else if (removeHealth) {
        if (!(await ctx.ask("Xóa mục này?"))) return;
        await Store.remove("health_logs", removeHealth);
        await reload();
      }
    }));
  }

  window.Health = { init, render, numbers, workout };
})();
