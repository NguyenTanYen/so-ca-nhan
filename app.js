(() => {
  const $ = (s) => document.querySelector(s);
  const vnd = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const today = () => { const d = new Date(); return `${ym(d)}-${pad(d.getDate())}`; };
  const shiftMonth = (value, delta) => { const [y, m] = value.split("-").map(Number); return ym(new Date(y, m - 1 + delta, 1)); };
  const sum = (list, key) => list.reduce((t, x) => t + Number(x[key]), 0);
  const hours = (min) => (min / 60).toLocaleString("vi-VN", { maximumFractionDigits: 2 });

  // Ô tiền hiển thị dấu chấm ngăn hàng nghìn (66.000); money() đổi lại thành số.
  const money = (value) => {
    const text = String(value ?? "").trim(), digits = text.replace(/\D/g, "");
    return digits ? (text.startsWith("-") ? -1 : 1) * Number(digits) : 0;
  };
  const moneyText = (value) => {
    const text = String(value ?? "").trim(), digits = text.replace(/\D/g, "");
    return (text.startsWith("-") ? "-" : "") + (digits ? Number(digits).toLocaleString("vi-VN") : "");
  };
  // Chạy ở pha capture để các trình xử lý khác đọc được giá trị đã định dạng.
  document.addEventListener("input", (e) => {
    const input = e.target;
    if (!input.matches?.("[data-money]")) return;
    const after = input.value.slice(input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
    input.value = moneyText(input.value);
    // Giữ con trỏ đúng chỗ khi sửa ở giữa số
    let pos = input.value.length;
    for (let seen = 0; seen < after && pos > 0; pos--) if (/\d/.test(input.value[pos - 1])) seen++;
    input.setSelectionRange(pos, pos);
  }, true);

  let health = [], healthError = "", students = [], sessions = [], expenses = [], photoIndex = [], receipts = [], userName = "", month = ym(new Date()), ticket = 0;
  const student = (id) => students.find((s) => s.id === id);

  function toast(message) {
    const t = $("#toast");
    t.textContent = message;
    t.classList.add("show");
    clearTimeout(t.timer);
    t.timer = setTimeout(() => t.classList.remove("show"), 3500);
  }
  const ask = (message) => new Promise((resolve) => {
    const d = $("#dlg-confirm");
    $("#confirm-text").textContent = message;
    d.returnValue = "";
    d.addEventListener("close", () => resolve(d.returnValue === "yes"), { once: true });
    d.showModal();
  });
  const guard = (fn) => async (...args) => {
    try { await fn(...args); } catch (e) { toast(e.message || "Có lỗi xảy ra"); }
  };

  async function reload() {
    const mine = ++ticket; // bỏ kết quả cũ khi đổi tháng liên tục
    const range = [`${month}-01`, `${shiftMonth(month, 1)}-01`];
    const [st, ss, ex, pi, rc] = await Promise.all([Store.students(), Store.sessions(), Store.expenses(...range), Store.photoIndex("sessions"), Store.photoIndex("expenses")]);
    // Lỗi ở tab Sức khỏe không được làm hỏng phần lương và chi tiêu.
    const hl = await Store.health().then((rows) => { healthError = ""; return rows; }, (e) => { healthError = e.message; return health; });
    if (mine !== ticket) return;
    health = hl; students = st; sessions = ss; expenses = ex; photoIndex = pi; receipts = rc;
    render();
  }

  const currentId = () => (location.hash.startsWith("#lop-") ? location.hash.slice(5) : null);
  const sessionsOf = (id) => sessions.filter((s) => s.student_id === id);

  const spendingTab = () => location.hash === "#chi-tieu";

  function render() {
    $("#month").value = month;
    const spend = spendingTab();
    const healthy = location.hash === "#suc-khoe";
    $("#tab-teach").setAttribute("aria-current", spend || healthy ? "false" : "page");
    $("#tab-health").setAttribute("aria-current", healthy ? "page" : "false");
    $("#health").hidden = !healthy;
    $(".month-bar").hidden = healthy;
    $("#tab-spend").setAttribute("aria-current", spend ? "page" : "false");
    $("#spending").hidden = !spend;
    for (const sel of ["#prev", "#month", "#next"]) $(sel).hidden = !spend; // dạy học tính theo đợt, không theo tháng
    if (healthy) {
      $("#overview").hidden = $("#detail").hidden = $("#class-head").hidden = true;
      return Health.render(health, healthError);
    }
    if (spend) {
      $("#overview").hidden = $("#detail").hidden = $("#class-head").hidden = $("#btn-student").hidden = true;
      return renderSpending();
    }
    const cls = student(currentId());
    const list = cls ? sessionsOf(cls.id) : sessions;
    const unpaid = list.filter((s) => !s.paid);
    const stat = (label, value, css = "") => `<div class="card stat ${css}"><span>${label}</span><b>${value}</b></div>`;
    // Lần nhận lương gần nhất: tất cả buổi cùng mốc paid_at mới nhất.
    const lastKey = list.reduce((k, s) => (s.paid && s.paid_at > k ? s.paid_at : k), "");
    const last = list.filter((s) => s.paid && lastKey && s.paid_at === lastKey);
    const span = unpaid.length ? spanText(unpaid.map((s) => s.date)) : "—";
    $("#stats").innerHTML =
      stat(cls ? "Lương đợt này" : "Còn phải thu", vnd.format(sum(unpaid, "amount")), "main") +
      stat("Số buổi đợt này", unpaid.length) +
      stat("Đợt này (từ – đến)", span) +
      stat(lastKey ? `Nhận gần nhất ${new Date(lastKey).toLocaleDateString("vi-VN")}` : "Nhận gần nhất", lastKey ? vnd.format(sum(last, "amount")) : "—");
    $("#overview").hidden = !!cls;
    $("#btn-student").hidden = !!cls;
    $("#detail").hidden = $("#class-head").hidden = !cls;
    cls ? renderClass(cls, list) : renderOverview();
  }

  function renderSpending() {
    const total = sum(expenses, "amount");
    const stat = (label, value, css = "") => `<div class="card stat ${css}"><span>${label}</span><b>${value}</b></div>`;
    const days = new Map(), methods = new Map();
    for (const x of expenses) {
      if (!days.has(x.date)) days.set(x.date, []);
      days.get(x.date).push(x);
      methods.set(x.method, (methods.get(x.method) || 0) + Number(x.amount));
    }
    $("#stats").innerHTML =
      stat("Tổng chi tháng", vnd.format(total), "main") +
      stat("Chi hôm nay", month === ym(new Date()) ? vnd.format(sum(days.get(today()) || [], "amount")) : "—") +
      stat("Trung bình ngày có chi", vnd.format(days.size ? Math.round(total / days.size) : 0)) +
      stat("Số khoản chi", expenses.length);

    $("#by-method").innerHTML = methods.size ? `<ul class="list">${[...methods].sort((a, b) => b[1] - a[1]).map(([name, value]) => `
      <li class="item">
        <div class="info">${esc(name)}<div class="bar"><i style="width:${(value / total) * 100}%"></i></div></div>
        <span class="money">${vnd.format(value)}</span>
      </li>`).join("")}</ul>` : `<p class="empty">Chưa có dữ liệu.</p>`;

    $("#expenses").innerHTML = days.size ? [...days].map(([date, list]) => `
      <div class="day-head"><span>${new Date(`${date}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit" })}</span><span>${vnd.format(sum(list, "amount"))}</span></div>
      <ul class="list">${list.map((x) => `
        <li class="item">
          <span class="time">${esc(x.time.slice(0, 5))}</span>
          <div class="info">${esc(x.note)}<small>Trả bằng: ${esc(x.method)}${receipts.some((p) => p.expense_id === x.id) ? ` · ${receipts.filter((p) => p.expense_id === x.id).length} ảnh` : ""}</small></div>
          <span class="money">${vnd.format(x.amount)}</span>
          <button class="btn tiny ghost" data-edit-expense="${esc(x.id)}">Sửa</button>
        </li>`).join("")}</ul>`).join("") : `<p class="empty">Tháng này chưa có khoản chi nào.</p>`;

    const known = new Set(["Tiền mặt", "Chuyển khoản", "Ví điện tử", "Thẻ ngân hàng", ...methods.keys()]);
    $("#methods").innerHTML = [...known].map((m) => `<option value="${esc(m)}"></option>`).join("");
  }

  function renderOverview() {
    const cards = [...students].sort((a, b) => b.active - a.active).map((c) => {
      const list = sessionsOf(c.id);
      const unpaid = list.filter((s) => !s.paid);
      return `<a class="card class-card ${c.active ? "" : "off"}" href="#lop-${esc(c.id)}">
        <h2>${esc(c.name)}</h2>
        <span class="muted">${vnd.format(c.rate)} / ${c.mode === "hour" ? "giờ" : "buổi"}${c.subject ? " · " + esc(c.subject) : ""}</span>
        <strong class="big">${vnd.format(sum(unpaid, "amount"))}</strong>
        <span class="foot"><span>${unpaid.length} buổi${unpaid.length ? " · " + spanText(unpaid.map((s) => s.date)) : " trong đợt mới"}</span>
          ${!c.active ? '<span class="muted">Đã nghỉ</span>' : unpaid.length ? '<span class="badge">Chưa nhận</span>' : list.length ? '<span class="badge ok">Đã nhận đủ</span>' : ""}</span>
      </a>`;
    }).join("");
    $("#classes").innerHTML = cards || `<p class="card empty">Chưa có lớp nào. Bấm “+ Thêm lớp” để cài tên lớp và tiền 1 buổi.</p>`;
  }

  function renderClass(cls, list) {
    $("#class-name").textContent = cls.name;
    $("#class-info").textContent = `${vnd.format(cls.rate)} / ${cls.mode === "hour" ? "giờ" : "buổi"} · ${cls.minutes} phút${cls.subject ? " · " + cls.subject : ""}`;
    const unpaid = list.filter((s) => !s.paid);
    $("#btn-collect").hidden = !unpaid.length;
    $("#btn-collect").textContent = `Đã nhận lương ${vnd.format(sum(unpaid, "amount"))}`;
    $("#sessions").innerHTML = unpaid.length ? sessionList(unpaid)
      : `<p class="empty">Chưa có buổi nào trong đợt mới. Ghi buổi dạy để bắt đầu tính.</p>`;
    const past = cyclesOf(list);
    const open = new Set([...document.querySelectorAll("#history details[open]")].map((d) => d.dataset.cycle));
    $("#history").innerHTML = past.length ? past.map(([key, items]) => `
      <details class="cycle" data-cycle="${esc(key)}" ${open.has(key) ? "open" : ""}>
        <summary>${rangeText(items)} · ${items.length} buổi · ${vnd.format(sum(items, "amount"))}${key ? `<small>Nhận ngày ${new Date(key).toLocaleDateString("vi-VN")}</small>` : ""}</summary>
        <div class="cycle-tools">
          <button class="btn tiny" data-report="${esc(key)}">Xem phiếu</button>
          <button class="btn tiny ghost" data-reopen="${esc(key)}">Hoàn tác đã nhận</button>
        </div>
        ${sessionList(items)}
      </details>`).join("") : `<p class="empty">Chưa có đợt nào đã nhận lương.</p>`;
  }

  const toDate = (date) => new Date(`${date}T00:00:00`);
  const dayText = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  const fullDate = (date) => toDate(date).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
  const rangeText = (items) => spanText(items.map((s) => s.date));

  const spanText = (dates) => {
    const sorted = [...dates].sort();
    const from = dayText(sorted[0]), to = dayText(sorted[sorted.length - 1]);
    return from === to ? from : `${from} – ${to}`;
  };

  // Mỗi lần bấm nhận lương là một đợt (các buổi có cùng paid_at).
  function cyclesOf(list) {
    const map = new Map();
    for (const s of list.filter((x) => x.paid)) {
      const key = s.paid_at || "";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(s);
    }
    return [...map].sort((a, b) => b[0].localeCompare(a[0]));
  }

  function sessionList(items) {
    return `<ul class="list">${items.map((s) => {
      const d = toDate(s.date);
      const shots = photoIndex.filter((p) => p.session_id === s.id).length;
      return `<li class="item">
        <div class="day">${d.getDate()}/${d.getMonth() + 1}<small>${d.getDay() ? "T" + (d.getDay() + 1) : "CN"}</small></div>
        <div class="info">${s.note ? esc(s.note) : '<span class="muted">Không ghi nội dung</span>'}${shots ? `<small>${shots} ảnh minh chứng</small>` : ""}</div>
        <span class="money">${vnd.format(s.amount)}</span>
        <button class="btn tiny ghost" data-edit-session="${esc(s.id)}">Sửa</button>
      </li>`;
    }).join("")}</ul>`;
  }

  // ----- Form lớp (bảng "students") -----
  const fStudent = $("#form-student");
  function openStudent(st) {
    fStudent.reset();
    fStudent.elements.id.value = st?.id ?? "";
    if (st) {
      for (const k of ["name", "subject", "mode", "rate", "minutes"]) fStudent.elements[k].value = st[k];
      fStudent.elements.rate.value = moneyText(st.rate);
      fStudent.elements.active.checked = st.active;
    }
    $("#student-title").textContent = st ? "Cài đặt lớp" : "Thêm lớp";
    fStudent.querySelector("details").open = st?.mode === "hour" || st?.active === false;
    fStudent.querySelector("[data-delete]").hidden = !st;
    $("#dlg-student").showModal();
  }

  // ----- Form buổi dạy -----
  const fSession = $("#form-session");
  let editing = null;
  // Sửa buổi cũ vẫn giữ đơn giá lúc ghi.
  const pricing = () => ({ mode: editing.mode, rate: Number(editing.rate) });
  function preview() {
    const { minutes, extra } = fSession.elements;
    $("#preview").textContent = vnd.format(Calc.amount({ ...pricing(), minutes: Number(minutes.value), extra: money(extra.value) }));
  }
  function openSession(s) {
    editing = s;
    fSession.reset();
    const f = fSession.elements;
    for (const k of ["id", "date", "minutes", "note", "extra"]) f[k].value = s[k];
    f.extra.value = moneyText(s.extra);
    f.paid.checked = s.paid;
    preview();
    $("#dlg-session").showModal();
    openSessionPhotos(s.id);
  }
  fSession.addEventListener("input", preview);

  // ----- Ảnh minh chứng (buổi dạy và khoản chi) -----
  const MAX_PHOTOS = 4;
  const PHOTO_KEY = { sessions: "session_id", expenses: "expense_id" };

  // Khung chọn ảnh: ảnh đang có, nút chụp bằng camera và nút chọn từ máy.
  function photoField(id, title) {
    const root = $(id);
    root.innerHTML = `<span class="field-title">${title}</span><div class="thumbs"></div>
      <div class="picker-buttons">
        <label class="btn file-btn">Chụp ảnh<input type="file" accept="image/*" capture="environment"></label>
        <label class="btn file-btn">Chọn ảnh<input type="file" accept="image/*" multiple></label>
      </div>`;
    return { root, box: root.querySelector(".thumbs") };
  }
  const thumbs = (items) => items.map((p) => `
    <figure>
      <button type="button" data-view-photo><img src="${esc(p.data)}" alt="Ảnh minh chứng"></button>
      <button type="button" class="remove" data-remove-photo="${esc(p.id)}" aria-label="Xóa ảnh">×</button>
    </figure>`).join("");
  function bindField({ root }, onFiles, onRemove) {
    root.addEventListener("change", guard(async (e) => {
      const input = e.target;
      const files = [...input.files];
      input.value = "";
      if (files.length) await onFiles(files);
    }));
    root.addEventListener("click", guard(async (e) => {
      const b = e.target.closest("button[data-view-photo], button[data-remove-photo]");
      if (!b) return;
      if (b.dataset.removePhoto) return onRemove(b.dataset.removePhoto);
      $("#photo-full").src = b.querySelector("img").src;
      $("#dlg-photo").showModal();
    }));
  }
  const tooMany = () => toast(`Tối đa ${MAX_PHOTOS} ảnh.`);

  // Form ghi nhanh: ảnh nằm chờ trên máy, lưu cùng lúc bấm ghi.
  function pendingPhotos(id) {
    const field = photoField(id, "Ảnh minh chứng (không bắt buộc)");
    let items = [], count = 0, queue = Promise.resolve();
    const draw = () => { field.box.innerHTML = thumbs(items); };
    bindField(field, (files) => (queue = queue.then(async () => {
      for (const file of files) {
        if (items.length >= MAX_PHOTOS) return tooMany();
        items.push({ id: String(++count), data: await Photo.compress(file) });
        draw();
      }
    }).catch((e) => toast(e.message))), (removeId) => { items = items.filter((p) => p.id !== removeId); draw(); });
    return {
      async take() { await queue; return items.map((p) => p.data); },
      clear() { items = []; draw(); },
    };
  }
  async function addPhotos(kind, ownerId, list) {
    for (const data of list) await Store.save(`${PHOTO_KEY[kind].slice(0, -3)}_photos`, { [PHOTO_KEY[kind]]: ownerId, data });
  }

  // Hộp thoại sửa: ảnh được lưu và xóa ngay.
  function savedPhotos(id, kind) {
    const field = photoField(id, `Ảnh minh chứng (tối đa ${MAX_PHOTOS}, lưu ngay khi chọn)`);
    let owner = null;
    async function show() {
      const mine = owner;
      const list = await Store.photos(kind, [mine]);
      if (owner === mine) field.box.innerHTML = thumbs(list) || '<span class="muted">Chưa có ảnh.</span>';
    }
    bindField(field, async (files) => {
      const mine = owner;
      const room = MAX_PHOTOS - (await Store.photoIndex(kind, [mine])).length;
      if (files.length > room) tooMany();
      for (const file of files.slice(0, Math.max(room, 0))) await addPhotos(kind, mine, [await Photo.compress(file)]);
      await show(); await reload();
    }, async (removeId) => {
      if (!(await ask("Xóa ảnh này? Không thể hoàn tác."))) return;
      await Store.remove(`${PHOTO_KEY[kind].slice(0, -3)}_photos`, removeId);
      await show(); await reload();
    });
    return (ownerId) => { owner = ownerId; field.box.innerHTML = ""; guard(show)(); };
  }
  const sessionPending = pendingPhotos("#pick-session");
  const expensePending = pendingPhotos("#pick-expense");
  const openSessionPhotos = savedPhotos("#edit-session-photos", "sessions");
  const openExpensePhotos = savedPhotos("#edit-expense-photos", "expenses");

  // ----- Phiếu buổi dạy gửi phụ huynh -----
  let report = null, pageTitle = document.title;
  // Ảnh càng lớn khi càng ít buổi, sao cho phiếu vẫn vừa một trang A4.
  const shotHeight = (count) => {
    const rows = count > 8 ? Math.ceil(count / 2) : count;
    return Math.max(62, Math.min(116, Math.floor(930 / rows) - 15));
  };
  function drawReport() {
    const { cls, list, shots } = report;
    const fee = $("#report-fee").checked, withPhotos = $("#report-photos").checked;
    const message = $("#report-message").value.trim();
        const total = sum(list, "amount"), due = sum(list.filter((s) => !s.paid), "amount");
    $("#report-sheet").innerHTML = `
      <header>
        <h1>Phiếu theo dõi buổi học</h1>
        <p>Từ ${fullDate(list[0].date)} đến ${fullDate(list[list.length - 1].date)}</p>
      </header>
      <dl>
        <div><dt>Lớp</dt><dd>${esc(cls.name)}</dd></div>
        ${userName ? `<div><dt>Giáo viên</dt><dd>${esc(userName)}</dd></div>` : ""}
        <div><dt>Tổng số buổi</dt><dd>${list.length}</dd></div>
      </dl>
      <ol class="cards${list.length > 8 ? " two" : ""}" style="--shot:${shotHeight(list.length)}px">${list.map((s, i) => {
        const images = shots.filter((p) => p.session_id === s.id).slice(0, 4);
        return `<li>
          ${withPhotos ? `<div class="shot n${images.length}">${images.map((p) => `<img src="${esc(p.data)}" alt="Ảnh buổi học">`).join("") || "<span>Không có ảnh</span>"}</div>` : ""}
          <div class="what">
            <span class="no">Buổi ${i + 1}</span>
            <b>${toDate(s.date).toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" })}</b>
            <small>${s.minutes} phút${fee ? ` · ${vnd.format(s.amount)}` : ""}</small>
            ${s.note ? `<p>${esc(s.note)}</p>` : ""}
          </div>
        </li>`;
      }).join("")}</ol>
      ${fee ? `<div class="totals"><p>Tổng học phí: <b>${vnd.format(total)}</b></p><p>Đã đóng: <b>${vnd.format(total - due)}</b></p><p>Còn lại: <b>${vnd.format(due)}</b></p></div>` : ""}
      ${message ? `<p class="message">${esc(message)}</p>` : ""}`;
  }
  // key = null: đợt hiện tại; ngược lại là paid_at của một đợt đã nhận.
  async function openReport(key = null) {
    const cls = student(currentId());
    const mine = sessionsOf(cls.id);
    const items = key === null ? mine.filter((s) => !s.paid) : mine.filter((s) => s.paid && (s.paid_at || "") === key);
    const list = [...items].reverse();
    if (!list.length) return toast("Đợt này chưa có buổi nào. Xem phiếu đợt cũ ở mục “Các đợt đã nhận”.");
    const shots = await Store.photos("sessions", list.map((s) => s.id));
    report = { cls, list, shots };
    $("#report-message").value = "";
    drawReport();
    document.title = `Phiếu buổi học ${cls.name} ${list[0].date} đến ${list[list.length - 1].date}`; // tên file PDF gợi ý
    $("#app").hidden = true;
    $("#report").hidden = false;
    window.scrollTo(0, 0);
  }
  const closeReport = () => {
    if ($("#report").hidden) return;
    document.title = pageTitle;
    $("#report").hidden = true;
    $("#app").hidden = false;
  };
  $("#btn-report").onclick = guard(() => openReport());
  $("#report-close").onclick = closeReport;
  $("#report-print").onclick = () => window.print();
  for (const sel of ["#report-fee", "#report-photos", "#report-message"]) $(sel).addEventListener("input", drawReport);
  window.addEventListener("hashchange", closeReport);

  // ----- Ghi nhanh một buổi trong lớp đang mở -----
  const fQuick = $("#form-quick");
  const resetQuick = () => {
    fQuick.reset();
    fQuick.elements.date.value = today();
  };
  fQuick.addEventListener("submit", guard(async (e) => {
    e.preventDefault();
    const cls = student(currentId());
    const date = fQuick.elements.date.value;
    const button = fQuick.querySelector("button.primary");
    button.disabled = true;
    try {
      if (sessions.some((s) => s.student_id === cls.id && s.date === date) &&
          !(await ask("Lớp này đã có buổi trong ngày đó. Vẫn ghi thêm?"))) return;
      const photos = await sessionPending.take();
      const sessionId = await Store.save("sessions", {
        student_id: cls.id, date, minutes: cls.minutes, mode: cls.mode, rate: Number(cls.rate),
        extra: 0, note: fQuick.elements.note.value.trim(), paid: false,
      });
      fQuick.elements.note.value = "";
      sessionPending.clear();
      let photoError = "";
      try { await addPhotos("sessions", sessionId, photos); }
      catch (err) { photoError = err.message; } // buổi dạy đã lưu, chỉ ảnh bị lỗi
      await reload();
      toast(photoError ? `Đã ghi buổi, nhưng chưa lưu được ảnh: ${photoError}` : "Đã ghi buổi dạy");
    } finally { button.disabled = false; }
  }));

  // ----- Chi tiêu -----
  const fSpend = $("#form-spend");
  const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const resetSpend = () => {
    const f = fSpend.elements;
    f.date.value = month === ym(new Date()) ? today() : `${month}-01`;
    f.time.value = nowTime();
  };
  const expenseRow = (f) => {
    const row = { date: f.date.value, time: f.time.value.slice(0, 5), amount: money(f.amount.value), note: f.note.value.trim(), method: f.method.value.trim() };
    if (!row.note || !row.method) throw new Error("Hãy ghi nội dung chi và hình thức trả.");
    if (!(row.amount > 0)) throw new Error("Số tiền phải lớn hơn 0.");
    if (row.amount > 1e10) throw new Error("Số tiền tối đa là 10.000.000.000.");
    return row;
  };
  fSpend.addEventListener("submit", guard(async (e) => {
    e.preventDefault();
    const button = fSpend.querySelector("button.primary");
    button.disabled = true;
    try {
      const row = expenseRow(fSpend.elements);
      const photos = await expensePending.take();
      const expenseId = await Store.save("expenses", row);
      expensePending.clear();
      let photoError = "";
      try { await addPhotos("expenses", expenseId, photos); }
      catch (err) { photoError = err.message; } // khoản chi đã lưu, chỉ ảnh bị lỗi
      month = row.date.slice(0, 7);
      await reload();
      // Giữ hình thức trả để ghi khoản tiếp theo nhanh hơn
      fSpend.elements.amount.value = fSpend.elements.note.value = "";
      fSpend.elements.time.value = nowTime();
      toast(photoError ? `Đã ghi khoản chi, nhưng chưa lưu được ảnh: ${photoError}` : "Đã ghi khoản chi");
    } finally { button.disabled = false; }
  }));
  const fExpense = $("#form-expense");
  function openExpense(x) {
    for (const k of ["id", "date", "amount", "note", "method"]) fExpense.elements[k].value = x[k];
    fExpense.elements.amount.value = moneyText(x.amount);
    fExpense.elements.time.value = x.time.slice(0, 5);
    $("#dlg-expense").showModal();
    openExpensePhotos(x.id);
  }

  function bindForm(form, table, toRow) {
    const dialog = form.closest("dialog");
    form.addEventListener("submit", guard(async (e) => {
      e.preventDefault();
      const button = e.submitter;
      if (button) button.disabled = true;
      try {
        const row = toRow(form.elements);
        if (form.elements.id.value) row.id = form.elements.id.value;
        await Store.save(table, row);
        dialog.close();
        if (table === "expenses") month = row.date.slice(0, 7);
        await reload();
        toast("Đã lưu");
      } finally { if (button) button.disabled = false; }
    }));
    form.querySelector("[data-close]").onclick = () => dialog.close();
    form.querySelector("[data-delete]").onclick = guard(async () => {
      if (!(await ask("Xóa mục này? Không thể hoàn tác."))) return;
      try { await Store.remove(table, form.elements.id.value); }
      finally { dialog.close(); }
      if (table === "students") location.hash = "day-hoc";
      await reload();
    });
  }
  bindForm(fStudent, "students", (f) => {
    const name = f.name.value.trim();
    if (!name) throw new Error("Tên lớp không được để trống.");
    const rate = money(f.rate.value);
    if (rate < 0 || rate > 1e8) throw new Error("Tiền 1 buổi phải từ 0 đến 100.000.000.");
    return { name, subject: f.subject.value.trim(), mode: f.mode.value, rate, minutes: Number(f.minutes.value), active: f.active.checked };
  });
  bindForm(fSession, "sessions", (f) => {
    const row = {
      student_id: editing.student_id, date: f.date.value, minutes: Number(f.minutes.value),
      ...pricing(), extra: money(f.extra.value), note: f.note.value.trim(), paid: f.paid.checked,
      paid_at: f.paid.checked ? editing.paid_at || new Date().toISOString() : null,
    };
    if (Math.abs(row.extra) > 1e8) throw new Error("Phụ cấp/khấu trừ tối đa 100.000.000.");
    if (Calc.amount(row) < 0) throw new Error("Khấu trừ không được lớn hơn tiền buổi dạy.");
    return row;
  });

  bindForm(fExpense, "expenses", expenseRow);

  // ----- CSV -----
  function exportCsv() {
    if (spendingTab()) {
      if (!expenses.length) return toast("Tháng này chưa có dữ liệu.");
      return download(`chi-tieu-${month}.csv`, [["Ngày", "Giờ", "Nội dung", "Trả bằng", "Số tiền"],
        ...[...expenses].reverse().map((x) => [x.date, x.time.slice(0, 5), x.note, x.method, Number(x.amount)])]);
    }
    const id = currentId();
    const data = id ? sessionsOf(id) : sessions;
    if (!data.length) return toast("Chưa có dữ liệu.");
    const rows = [["Ngày", "Lớp", "Số phút", "Cách tính", "Đơn giá", "Phụ cấp/khấu trừ", "Thành tiền", "Trạng thái", "Ngày nhận lương", "Nội dung dạy"],
      ...[...data].reverse().map((s) => [s.date, student(s.student_id)?.name, s.minutes, s.mode === "hour" ? "Theo giờ" : "Theo buổi",
        Number(s.rate), Number(s.extra), Number(s.amount), s.paid ? "Đã nhận" : "Chưa nhận", s.paid_at ? new Date(s.paid_at).toLocaleDateString("vi-VN") : "", s.note])];
    download(`luong-gia-su-${today()}.csv`, rows);
  }

  function download(filename, rows) {
    // Chặn CSV/formula injection khi mở bằng Excel
    const cell = (v) => {
      let t = String(v ?? "");
      if (typeof v === "string" && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function loadSample() {
    if ((await Store.students()).length || expenses.length) return toast("Đã có dữ liệu, không nạp thêm.");
    await Store.save("students", { name: "Lớp A (minh họa)", subject: "Toán 9", mode: "session", rate: 200000, minutes: 90, active: true });
    await Store.save("students", { name: "Lớp B (minh họa)", subject: "Tiếng Anh 7", mode: "session", rate: 180000, minutes: 90, active: true });
    const list = await Store.students();
    const days = [2, 5, 9, 12, 16, 19];
    for (const [i, day] of days.entries()) {
      const st = list[i % 2];
      await Store.save("sessions", { student_id: st.id, date: `${month}-${pad(day)}`, minutes: st.minutes, mode: st.mode, rate: st.rate, extra: 0, note: "", paid: i < 3, paid_at: i < 3 ? new Date().toISOString() : null });
    }
    for (const [day, time, amount, note, method] of [[3, "07:15", 30000, "Ăn sáng (minh họa)", "Tiền mặt"], [3, "12:05", 45000, "Ăn trưa (minh họa)", "Ví điện tử"], [10, "18:40", 70000, "Đổ xăng (minh họa)", "Chuyển khoản"]])
      await Store.save("expenses", { date: `${month}-${pad(day)}`, time, amount, note, method });
    await reload();
  }

  // ----- Sự kiện -----
  const go = guard(async (value) => { if (!value) return; month = value; await reload(); });
  $("#prev").onclick = () => go(shiftMonth(month, -1));
  $("#next").onclick = () => go(shiftMonth(month, 1));
  $("#month").onchange = (e) => go(e.target.value);
  for (const sel of ["#prev", "#next", "#month"]) $(sel).addEventListener(sel === "#month" ? "change" : "click", () => setTimeout(() => { resetQuick(); resetSpend(); }));
  window.addEventListener("hashchange", () => { sessionPending.clear(); expensePending.clear(); resetQuick(); resetSpend(); render(); window.scrollTo(0, 0); });
  $("#btn-setup").onclick = () => openStudent(student(currentId()));
  $("#btn-student").onclick = () => openStudent();
  $("#btn-csv").onclick = exportCsv;
  $("#btn-sample").onclick = guard(loadSample);
  $("#app").addEventListener("click", guard(async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { editSession, editExpense, report: cycle, reopen } = b.dataset;
    if (editExpense) openExpense(expenses.find((x) => x.id === editExpense));
    else if (editSession) openSession(sessions.find((s) => s.id === editSession));
    else if (cycle !== undefined) await openReport(cycle);
    else if (reopen !== undefined) {
      if (!(await ask("Chuyển đợt này về chưa nhận lương?"))) return;
      await Store.setPaid(sessionsOf(currentId()).filter((s) => s.paid && (s.paid_at || "") === reopen).map((s) => s.id), false);
      await reload();
    } else if (b.id === "btn-collect") {
      if (!(await ask("Xác nhận đã nhận lương? Đợt này được chốt, buổi ghi sau sẽ tính sang đợt mới."))) return;
      await Store.setPaid(sessionsOf(currentId()).filter((s) => !s.paid).map((s) => s.id), true);
      await reload();
      toast("Đã chốt đợt lương");
    }
  }));

  // ----- Khởi động -----
  const showLogin = (message = "") => { $("#loading").hidden = true; $("#app").hidden = true; $("#login").hidden = false; $("#login-error").textContent = message; };
  Health.init({ guard, toast, ask, reload, today, esc });
  resetQuick();
  resetSpend();
  guard(async () => {
    if (Store.demo) {
      $("#app").hidden = false; $("#demo-banner").hidden = false; $("#btn-logout").hidden = true; $("#loading").hidden = true;
      return reload();
    }
    $("#btn-login").onclick = guard(() => Store.login());
    $("#btn-logout").onclick = guard(async () => { await Store.logout(); location.reload(); });
    try {
      const user = await Store.user();
      if (!user) return showLogin();
      // Không tự đăng xuất khi kiểm tra quyền thất bại: làm vậy sẽ hủy phiên đang còn hạn.
      // Dữ liệu vẫn được Row Level Security bảo vệ. Thử lại một lần trước khi báo lỗi.
      let owner = await Store.isOwner();
      if (!owner) {
        await new Promise((done) => setTimeout(done, 1500));
        owner = await Store.isOwner();
      }
      if (!owner) return showLogin("Chưa xác nhận được quyền truy cập. Hãy tải lại trang, hoặc đăng nhập đúng tài khoản GitHub.");
      userName = user.name ?? "";
      $("#user-name").textContent = userName;
      // Mạng yếu hoặc database vừa "ngủ dậy" có thể lỗi lần đầu: tự thử lại một lần.
      await reload().catch(() => new Promise((done) => setTimeout(done, 1000)).then(reload));
      $("#loading").hidden = true;
      $("#app").hidden = false;
    } catch (e) {
      // Lỗi tải không phải là mất đăng nhập: ở lại màn hình chờ và cho thử lại.
      $("#loading-text").textContent = `Không tải được dữ liệu. ${e.message || ""}`;
      $("#btn-retry").hidden = false;
      $("#btn-retry").onclick = () => location.reload();
    }
  })();
})();
