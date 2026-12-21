/* Yönetim paneli: özet, kitap CRUD, sipariş durumu, kategoriler */
(async function () {
  "use strict";
  const { api, $, $$, esc, toast, formatPrice, formatDate, conditionLabel, coverHTML, createBook3D, makeRotatable } = window.BH;
  if (!(await BH.requireUser("admin"))) return;

  const STATUS = { hazirlaniyor: "Hazırlanıyor", kargoda: "Kargoda", teslim_edildi: "Teslim edildi", iptal: "İptal" };
  let books = [], categories = [], editingId = null;

  // ---------------------------------------------------------- sekmeler
  function show(tab) {
    $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    $$("[data-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.pane !== tab));
    if (tab === "ozet") loadStats();
    if (tab === "siparisler") loadOrders();
    if (tab === "kullanicilar") loadUsers();
    if (tab === "ekle") updatePreview();
  }
  $("#tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.tab !== "ekle" && !confirmLeave()) return;
    if (b.dataset.tab === "ekle" && editingId === null && !isDirty()) resetForm();
    show(b.dataset.tab);
  });

  // ---------------------------------------------------------- özet
  async function loadStats() {
    const s = await api("/stats");
    const items = [
      ["Toplam kitap", s.books], ["Sıfır", s.newBooks], ["İkinci el", s.usedBooks],
      ["Azalan stok (≤2)", s.lowStock], ["Sipariş", s.orders], ["Ciro", formatPrice(s.revenue)], ["Kullanıcı", s.users],
    ];
    $("#kpis").innerHTML = items.map(([k, v]) => `<div class="panel kpi"><span>${k}</span><strong>${v}</strong></div>`).join("");
    loadCatalogStatus();
  }

  // ---------------------------------------------------------- katalog dosyası (database/katalog.json)
  async function loadCatalogStatus() {
    try {
      const s = await api("/admin/catalog");
      const same = s.fileBooks === s.dbBooks && s.fileCategories === s.dbCategories;
      $("#catalog-status").innerHTML = s.exists
        ? `<code>${esc(s.path)}</code> · son güncelleme: <strong>${formatDate(s.exportedAt)}</strong><br>
           Dosyada ${s.fileBooks} kitap, ${s.fileCategories} kategori · Veritabanında ${s.dbBooks} kitap, ${s.dbCategories} kategori
           ${same ? "" : '<br><span class="warn">Dosya ile veritabanı farklı. Ekipten gelen değişiklikleri almak için "Dosyadan yükle"ye basın.</span>'}`
        : "Katalog dosyası henüz oluşmamış.";
    } catch (err) { $("#catalog-status").textContent = err.message; }
  }
  $("#catalog-export").addEventListener("click", async () => {
    try { await api("/admin/catalog/export", { method: "POST" }); toast("Katalog dosyası güncellendi."); loadCatalogStatus(); }
    catch (err) { toast(err.message, "error"); }
  });
  $("#catalog-import").addEventListener("click", async () => {
    if (!confirm("Katalog dosyasındaki kitaplar ve kategoriler veritabanına uygulanacak.\n\n"
      + "• Dosyadaki kitaplar eklenir veya güncellenir.\n• Dosyada olmayan kitaplar ve kategoriler silinir.\n"
      + "• Kullanıcılar ve siparişler etkilenmez.\n\nDevam edilsin mi?")) return;
    try {
      const r = await api("/admin/catalog/import", { method: "POST" });
      toast(`Dosyadan yüklendi: ${r.books} kitap, ${r.categories} kategori` + (r.removedBooks ? `, ${r.removedBooks} kitap kaldırıldı` : "") + ".");
      await Promise.all([loadBooks(), loadCategories(), loadStats()]);
    } catch (err) { toast(err.message, "error"); }
  });

  // ---------------------------------------------------------- kategoriler
  async function loadCategories() {
    categories = await api("/categories");
    const groups = BH.groupCategories(categories);
    const selected = $("#f-category").value;
    $("#f-category").innerHTML = '<option value="">— Seçiniz —</option>' + groups.map((g) =>
      `<optgroup label="${esc(g.name)}">${g.items.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</optgroup>`).join("");
    $("#f-category").value = selected;
    $("#group-list").innerHTML = groups.map((g) => `<option value="${esc(g.name)}">`).join("");
    $("#cats").innerHTML = groups.map((g) => `
      <div class="cat-admin-group"><h4>${esc(g.name)} <span>${g.count} kitap</span></h4>
        <div class="chips">${g.items.map((c) => `<span class="chip">${esc(c.name)}<span>${c.count}</span></span>`).join("")}</div>
      </div>`).join("");
  }
  $("#cat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/categories", { method: "POST", body: { name: $("#cat-name").value, group: $("#cat-group").value } });
      $("#cat-name").value = "";
      toast("Kategori eklendi.");
      loadCategories();
    } catch (err) { toast(err.message, "error"); }
  });

  // ---------------------------------------------------------- kitap listesi
  async function loadBooks() {
    books = await api("/books");
    renderRows();
  }
  function renderRows() {
    const f = $("#filter").value.trim().toLocaleLowerCase("tr");
    const list = f ? books.filter((b) => (b.title + " " + b.author).toLocaleLowerCase("tr").includes(f)) : books;
    $("#book-rows").innerHTML = list.map((b) => `
      <tr data-id="${b.id}">
        <td><div class="mini-cover">${coverHTML(b)}</div></td>
        <td><div class="t-title">${esc(b.title)}</div><div class="t-sub">${esc(b.author)}</div></td>
        <td><span class="tag ${b.condition === "ikinci_el" ? "tag-used" : "tag-new"}">${conditionLabel(b.condition)}</span></td>
        <td>${esc(b.categoryName || "—")}</td>
        <td>${formatPrice(b.price)}</td>
        <td class="${b.stock <= 2 ? "low" : ""}">${b.stock}</td>
        <td>${b.has3D ? "✓" : "–"}${b.featured ? " ★" : ""}</td>
        <td><div class="row-actions">
          <a class="btn btn-ghost btn-sm" href="/kitap.html?id=${b.id}" target="_blank">Gör</a>
          <button class="btn btn-ghost btn-sm" data-a="edit">Düzenle</button>
          <button class="btn btn-danger btn-sm" data-a="del">Sil</button>
        </div></td>
      </tr>`).join("") || `<tr><td colspan="8" class="empty">Kitap bulunamadı.</td></tr>`;
  }
  $("#filter").addEventListener("input", renderRows);
  $("#new-book").addEventListener("click", () => { if (!confirmLeave()) return; resetForm(); show("ekle"); });
  $("#book-rows").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-a]"); if (!btn) return;
    const id = Number(btn.closest("tr").dataset.id);
    const book = books.find((b) => b.id === id);
    if (btn.dataset.a === "edit") { if (!confirmLeave()) return; fillForm(book); show("ekle"); }
    if (btn.dataset.a === "del") {
      if (!confirm(`"${book.title}" kalıcı olarak silinsin mi?`)) return;
      try { await api("/books/" + id, { method: "DELETE" }); toast("Kitap silindi."); loadBooks(); loadCategories(); }
      catch (err) { toast(err.message, "error"); }
    }
  });

  // ---------------------------------------------------------- form + canlı 3B önizleme
  const form = $("#book-form");
  let previewStage = $("#preview-stage");
  let rotator = null, lastRot = { x: -10, y: -32 };

  function readForm() {
    const fd = new FormData(form);
    const num = (k) => (fd.get(k) === "" ? null : Number(fd.get(k)));
    return {
      title: fd.get("title").trim(), author: fd.get("author").trim(), publisher: fd.get("publisher").trim() || null,
      isbn: fd.get("isbn").trim() || null, categoryId: num("categoryId"), condition: fd.get("condition"),
      conditionNote: fd.get("conditionNote").trim() || null, price: num("price"), stock: num("stock") ?? 0,
      pages: num("pages"), year: num("year"), description: fd.get("description").trim() || null,
      coverColor: fd.get("coverColor"), textColor: fd.get("textColor"), coverImage: fd.get("coverImage") || null,
      backCoverImage: fd.get("backCoverImage") || null,
      has3D: form.elements.has3D.checked, featured: form.elements.featured.checked,
    };
  }

  function updatePreview() {
    const b = readForm();
    $("#note-field").classList.toggle("hidden", b.condition !== "ikinci_el");
    $("#clear-img").classList.toggle("hidden", !b.coverImage);
    $("#clear-back").classList.toggle("hidden", !b.backCoverImage);
    if (rotator) lastRot = rotator.get();
    // sahneyi yenisiyle değiştir ki eski sürükleme dinleyicileri birikmesin
    const stage = previewStage.cloneNode(false);
    previewStage.replaceWith(stage);
    previewStage = stage;
    const el = createBook3D({ ...b, title: b.title || "Kitap Adı", author: b.author || "Yazar" }, 200);
    stage.appendChild(el);
    rotator = makeRotatable(el, lastRot);
    updateDirtyUI();
  }

  // ---------------------------------------------------------- kaydedilmemiş değişiklik takibi
  // Formun son kaydedilen hâli saklanır; farklıysa uyarı çıkar ve sayfadan/sekmeden çıkarken sorulur.
  let savedSnapshot = "";
  const snapshot = () => JSON.stringify(readForm());
  const isDirty = () => !$('[data-pane="ekle"]').classList.contains("hidden") && snapshot() !== savedSnapshot;
  function markClean() { savedSnapshot = snapshot(); updateDirtyUI(); }
  function updateDirtyUI() {
    const dirty = snapshot() !== savedSnapshot;
    $("#unsaved").classList.toggle("hidden", !dirty);
    $("#save").classList.toggle("pulse", dirty);
  }
  function confirmLeave() {
    return !isDirty() || confirm("Kaydedilmemiş değişiklikler var. Kaydetmeden çıkarsanız kaybolacak.\n\nYine de çıkılsın mı?");
  }
  window.addEventListener("beforeunload", (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });
  let previewTimer;
  form.addEventListener("input", () => { clearTimeout(previewTimer); previewTimer = setTimeout(updatePreview, 120); });
  form.addEventListener("change", updatePreview);

  function resetForm() {
    editingId = null;
    form.reset();
    form.elements.coverImage.value = "";
    form.elements.backCoverImage.value = "";
    $("#f-file").value = "";
    $("#f-back-file").value = "";
    $("#form-title").textContent = "Yeni Kitap";
    $("#tab-ekle").textContent = "Kitap Ekle";
    updatePreview();
    markClean();
  }

  function fillForm(b) {
    editingId = b.id;
    const set = (name, v) => (form.elements[name].value = v ?? "");
    set("title", b.title); set("author", b.author); set("publisher", b.publisher); set("isbn", b.isbn);
    set("categoryId", b.categoryId); set("condition", b.condition); set("conditionNote", b.conditionNote);
    set("price", b.price); set("stock", b.stock); set("pages", b.pages); set("year", b.year);
    set("description", b.description); set("coverColor", b.coverColor); set("textColor", b.textColor); set("coverImage", b.coverImage);
    set("backCoverImage", b.backCoverImage);
    form.elements.has3D.checked = b.has3D; form.elements.featured.checked = b.featured;
    $("#f-file").value = "";
    $("#f-back-file").value = "";
    $("#form-title").textContent = "Düzenle: " + b.title;
    $("#tab-ekle").textContent = "Kitabı Düzenle";
    updatePreview();
    markClean();
  }

  /** Ön / arka kapak görseli yükleme: dosya seçilince sunucuya yükler, adresi gizli alana yazar.
      view: önizlemede kitabın döneceği açı (arka kapak yüklenince kitap arkasını gösterir). */
  function setupCoverUpload({ input, field, side, clear, label, view }) {
    /** Görseli forma yazar; kitap zaten kayıtlıysa hemen veritabanına da kaydeder (Kaydet'e gerek kalmaz). */
    async function apply(url, doneMsg) {
      form.elements[field].value = url || "";
      if (editingId) {
        const saved = await api(`/books/${editingId}/image`, { method: "PUT", body: { side, url } });
        books = books.map((b) => (b.id === saved.id ? saved : b));
        renderRows();
        // yalnızca görsel alanını "kaydedildi" say; formdaki diğer kaydedilmemiş değişiklikler uyarıda kalmaya devam eder
        const snap = JSON.parse(savedSnapshot);
        snap[field] = url || null;
        savedSnapshot = JSON.stringify(snap);
        toast(doneMsg + " ve kaydedildi.");
      } else {
        toast(doneMsg + ". Kitabı eklemek için Kaydet'e basmayı unutmayın.");
      }
      updatePreview();
    }
    $(input).addEventListener("change", async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const fd = new FormData(); fd.append("file", file);
      try {
        const { url } = await api("/upload", { method: "POST", body: fd });
        await apply(url, label + " yüklendi");
        rotator.set(view.x, view.y);
      } catch (err) { toast(err.message, "error"); e.target.value = ""; }
    });
    $(clear).addEventListener("click", async () => {
      try { await apply(null, label + " kaldırıldı"); $(input).value = ""; }
      catch (err) { toast(err.message, "error"); }
    });
  }
  setupCoverUpload({ input: "#f-file", field: "coverImage", side: "front", clear: "#clear-img", label: "Ön kapak görseli", view: { x: -8, y: -24 } });
  setupCoverUpload({ input: "#f-back-file", field: "backCoverImage", side: "back", clear: "#clear-back", label: "Arka kapak görseli", view: { x: -8, y: 156 } });

  $("#cancel").addEventListener("click", () => { if (!confirmLeave()) return; resetForm(); show("kitaplar"); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = readForm();
    if (!data.title || !data.author || data.price === null) { toast("Kitap adı, yazar ve fiyat zorunludur.", "error"); return; }
    $("#save").disabled = true;
    try {
      if (editingId) await api("/books/" + editingId, { method: "PUT", body: data });
      else await api("/books", { method: "POST", body: data });
      toast(editingId ? "Kitap güncellendi." : "Kitap eklendi.");
      resetForm();
      await Promise.all([loadBooks(), loadCategories()]);
      show("kitaplar");
    } catch (err) { toast(err.message, "error"); }
    finally { $("#save").disabled = false; }
  });

  // ---------------------------------------------------------- siparişler
  async function loadOrders() {
    const orders = await api("/orders");
    $("#orders").innerHTML = orders.length ? orders.map((o) => `
      <div class="panel order" data-id="${o.id}">
        <div class="order-head">
          <div><strong>Sipariş #${o.id}</strong> · ${esc(o.username)}<div class="muted">${formatDate(o.createdAt)}</div></div>
          <select class="input" style="width:auto" aria-label="Durum">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === o.status ? "selected" : ""}>${v}</option>`).join("")}</select>
        </div>
        <ul>${o.items.map((i) => `<li><span>${esc(i.title)} × ${i.quantity}</span><span>${formatPrice(i.unitPrice * i.quantity)}</span></li>`).join("")}</ul>
        <div class="order-foot"><span class="muted">${esc(o.address || "")}</span><strong>${formatPrice(o.total)}</strong></div>
      </div>`).join("") : '<div class="panel empty"><h3>Henüz sipariş yok</h3></div>';
  }
  $("#orders").addEventListener("change", async (e) => {
    if (e.target.tagName !== "SELECT") return;
    const id = e.target.closest(".order").dataset.id;
    try { await api(`/orders/${id}/status`, { method: "PUT", body: { status: e.target.value } }); toast("Sipariş durumu güncellendi."); }
    catch (err) { toast(err.message, "error"); }
  });

  // ---------------------------------------------------------- kayıtlı kullanıcılar
  let users = [];
  async function loadUsers() {
    try { users = await api("/users"); renderUsers(); }
    catch (err) { toast(err.message, "error"); }
  }
  function renderUsers() {
    const f = $("#user-filter").value.trim().toLocaleLowerCase("tr");
    const list = f ? users.filter((u) => (u.username + " " + u.fullName + " " + (u.phone || "")).toLocaleLowerCase("tr").includes(f)) : users;
    const fmtPhone = (p) => (p ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 9)} ${p.slice(9)}` : "—");
    $("#user-info").textContent = `${users.length} kayıtlı kullanıcı · ${users.filter((u) => u.role === "admin").length} yönetici, ${users.filter((u) => u.role !== "admin").length} müşteri`;
    $("#user-rows").innerHTML = list.map((u) => `
      <tr>
        <td><span class="avatar">${esc((u.fullName || u.username).trim().charAt(0).toLocaleUpperCase("tr"))}</span></td>
        <td><div class="t-title">${esc(u.fullName)}</div><div class="t-sub">@${esc(u.username)}</div></td>
        <td style="white-space:nowrap">${esc(fmtPhone(u.phone))}</td>
        <td><span class="tag ${u.role === "admin" ? "tag-admin" : "tag-new"}">${u.role === "admin" ? "Yönetici" : "Müşteri"}</span></td>
        <td>${formatDate(u.createdAt)}</td>
        <td>${u.orderCount}</td>
        <td>${formatPrice(u.spent)}</td>
        <td>${u.favoriteCount}</td>
      </tr>`).join("") || `<tr><td colspan="8" class="empty">Kullanıcı bulunamadı.</td></tr>`;
  }
  $("#user-filter").addEventListener("input", renderUsers);

  // ---------------------------------------------------------- başlangıç
  await Promise.all([loadCategories(), loadBooks(), loadStats()]);
})();
