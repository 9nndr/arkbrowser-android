import { db, isNative } from "./store.js";

const ENGINES = {
  duckduckgo: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
  google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  brave: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}`,
  bing: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}`,
};

const state = {
  tabs: [],
  activeId: null,
  nextId: 1,
  engine: "duckduckgo",
  desktop: false,
  shield: true,
};

const KIND_LABEL = { speeddial: "اختصار", bar: "شريط المفضلة", bookmark: "مفضلة" };
const STATE_LABEL = { started: "جارٍ", downloading: "جارٍ", done: "مكتمل", failed: "فشل" };
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const isInternal = (u) => !u || u.startsWith("ark://");
const letter = (u) => {
  try { return (new URL(u).hostname.replace(/^www\./, "")[0] || "A").toUpperCase(); } catch { return "A"; }
};

function toast(msg) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function normalizeUrl(raw) {
  const s = (raw || "").trim();
  if (!s) return "ark://home";
  if (s.startsWith("ark://") || /^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(s) && !s.includes(" ")) return "https://" + s;
  return (ENGINES[state.engine] || ENGINES.duckduckgo)(s);
}

function activeTab() {
  return state.tabs.find((t) => t.id === state.activeId) || state.tabs[0];
}

function persistTabs() {
  db.kvSet("sessionTabs", JSON.stringify(state.tabs.map((t) => ({ url: t.url, title: t.title }))));
  document.getElementById("tab-count").textContent = String(state.tabs.length);
}

function applyTheme() {
  const theme = db.kvGet("theme", "dark");
  const accent = db.kvGet("accent", "#6366f1");
  const lang = db.kvGet("lang", "ar");
  state.engine = db.kvGet("engine", "duckduckgo");
  state.shield = db.kvGet("shield", "true") === "true";
  state.desktop = db.kvGet("desktop", "false") === "true";

  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--accent-soft", `${accent}2b`);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.getElementById("btn-shield").classList.toggle("active", state.shield);
}

function renderViewport() {
  const tab = activeTab();
  if (!tab) return;
  db.setAtHome(isInternal(tab.url));
  document.getElementById("omnibox-input").value = tab.url === "ark://home" ? "" : tab.url;
  const vp = document.getElementById("viewport");

  if (!isInternal(tab.url)) {
    if (isNative()) {
      db.tabOpen(`tab-${tab.id}`, tab.url);
    } else {
      vp.innerHTML = `<div class="empty">وضع المعاينة على الويب — داخل تطبيق Android APK يفتح الموقع بمحرك WebView الأصلي:<br/><br/><a class="btn-primary" href="${esc(tab.url)}" target="_blank">فتح ${esc(tab.url)} ↗</a></div>`;
    }
    return;
  }

  db.tabHideAll();
  if (tab.url === "ark://history") return renderHistory(vp);
  if (tab.url === "ark://bookmarks") return renderBookmarks(vp);
  if (tab.url === "ark://downloads") return renderDownloads(vp);
  if (tab.url === "ark://privacy") return renderPrivacy(vp);
  if (tab.url === "ark://settings") return renderSettings(vp);
  if (tab.url === "ark://crash") return renderCrash(vp);
  renderHome(vp);
}

function renderHome(vp) {
  const now = new Date();
  const tiles = db.bookmarksList("speeddial");
  vp.innerHTML = `
    <div class="home-clock">${now.toLocaleTimeString(db.kvGet("lang", "ar") === "ar" ? "ar-EG" : [], { hour: "2-digit", minute: "2-digit" })}</div>
    <div class="home-date">${now.toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })}</div>
    <form id="home-form" class="home-search">
      <input id="home-input" type="text" placeholder="ابحث أو اكتب عنوان الموقع" inputmode="search" />
      <button class="btn-primary" type="submit">بحث</button>
    </form>
    <div class="speed-grid">
      ${tiles.map((b) => `
        <button class="speed-card" data-url="${esc(b.url)}">
          <div class="speed-badge">${esc(letter(b.url))}</div>
          <div>${esc(b.title)}</div>
        </button>
      `).join("")}
    </div>
  `;
  vp.querySelectorAll(".speed-card").forEach((el) => el.addEventListener("click", () => navigate(el.dataset.url)));
  vp.querySelector("#home-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const value = vp.querySelector("#home-input").value.trim();
    if (value) navigate(value);
  });
}

function renderHistory(vp) {
  const draw = (q = "") => {
    const items = db.historyList(q, 200);
    vp.querySelector("#h-list").innerHTML = items.length ? items.map((i) => `
      <div class="row">
        <div class="row-main" data-url="${esc(i.url)}">
          <div class="row-title">${esc(i.title)}</div>
          <div class="row-sub">${esc(i.url)}</div>
        </div>
        <button class="btn-danger" data-del="${i.id}">حذف</button>
      </div>
    `).join("") : `<div class="empty">لا يوجد سجل تصفح بعد</div>`;
    vp.querySelectorAll(".row-main").forEach((el) => el.addEventListener("click", () => navigate(el.dataset.url)));
    vp.querySelectorAll("[data-del]").forEach((btn) => btn.addEventListener("click", () => {
      db.historyDelete(Number(btn.dataset.del));
      draw(vp.querySelector("#h-q").value);
    }));
  };
  vp.innerHTML = `<div class="page-head"><h1>السجل</h1><button id="h-clear" class="btn-danger">مسح</button></div><input id="h-q" class="input-box" placeholder="بحث في السجل..." /><div id="h-list"></div>`;
  vp.querySelector("#h-q").addEventListener("input", (e) => draw(e.target.value));
  vp.querySelector("#h-clear").addEventListener("click", () => { db.historyClear(); draw(); toast("تم المسح"); });
  draw();
}

function renderBookmarks(vp) {
  const draw = () => {
    const items = db.bookmarksList("");
    vp.querySelector("#b-list").innerHTML = items.length ? items.map((b) => `
      <div class="row">
        <div class="row-main" data-url="${esc(b.url)}">
          <div class="row-title">${esc(b.title)}</div>
          <div class="row-sub">${esc(b.url)} · ${esc(KIND_LABEL[b.kind] || b.kind)}</div>
        </div>
        <button class="btn-danger" data-del="${b.id}">حذف</button>
      </div>
    `).join("") : `<div class="empty">لا توجد إشارات مرجعية</div>`;
    vp.querySelectorAll(".row-main").forEach((el) => el.addEventListener("click", () => navigate(el.dataset.url)));
    vp.querySelectorAll("[data-del]").forEach((btn) => btn.addEventListener("click", () => {
      db.bookmarksDelete(Number(btn.dataset.del));
      draw();
    }));
  };
  vp.innerHTML = `
    <div class="page-head"><h1>المفضلة</h1></div>
    <form id="b-form">
      <input id="b-title" class="input-box" placeholder="الاسم" required />
      <input id="b-url" class="input-box" placeholder="https://..." required />
      <button class="btn-primary" style="width:100%;margin-bottom:14px" type="submit">إضافة</button>
    </form>
    <div id="b-list"></div>
  `;
  vp.querySelector("#b-form").addEventListener("submit", (e) => {
    e.preventDefault();
    db.bookmarksAdd("speeddial", vp.querySelector("#b-url").value.trim(), vp.querySelector("#b-title").value.trim());
    e.target.reset();
    draw();
    toast("تمت الإضافة");
  });
  draw();
}

function renderDownloads(vp) {
  const items = db.downloadsList();
  vp.innerHTML = `
    <div class="page-head"><h1>التنزيلات</h1><button id="d-clear" class="btn-danger">مسح</button></div>
    ${items.length ? items.map((d) => {
      const name = String(d.path || "").split("/").pop() || d.url;
      return `<div class="row"><div class="row-main"><div class="row-title">${esc(name)}</div><div class="row-sub">${esc(STATE_LABEL[d.state] || d.state)} · ${esc(d.url)}</div></div></div>`;
    }).join("") : `<div class="empty">لا توجد تنزيلات بعد</div>`}
  `;
  vp.querySelector("#d-clear").addEventListener("click", () => { db.downloadsClear(); renderDownloads(vp); });
}

function renderPrivacy(vp) {
  vp.innerHTML = `
    <div class="page-head"><h1>الخصوصية والدرع</h1></div>
    <div class="row"><span>تفعيل درع حظر المتتبعات والإعلانات</span><button id="p-shield" class="toggle ${state.shield ? "on" : ""}" role="switch" aria-checked="${state.shield}"></button></div>
    <div class="row"><span>مسح الكوكيز والسجل والكاش</span><button id="p-clear" class="btn-danger">مسح الكل</button></div>
  `;
  vp.querySelector("#p-shield").addEventListener("click", (e) => {
    const btn = e.currentTarget;
    state.shield = !btn.classList.contains("on");
    btn.classList.toggle("on", state.shield);
    btn.setAttribute("aria-checked", String(state.shield));
    db.setShield(state.shield);
    applyTheme();
    toast(state.shield ? "تم تفعيل الدرع" : "تم إيقاف الدرع");
  });
  vp.querySelector("#p-clear").addEventListener("click", () => {
    db.clearAll();
    toast("تم مسح بيانات التصفح");
  });
}

const ACCENTS = ["#6366f1", "#22d3ee", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#64748b"];

function renderSettings(vp) {
  const theme = db.kvGet("theme", "dark");
  const accent = db.kvGet("accent", "#6366f1");
  const lang = db.kvGet("lang", "ar");
  const engine = db.kvGet("engine", "duckduckgo");
  const zoom = db.kvGet("zoom", "100");
  const desktop = db.kvGet("desktop", "false") === "true";
  const version = db.appVersion();

  const select = (id, options, current) => `
    <div class="select-wrap">
      <select id="${id}">
        ${options.map(([value, label]) =>
          `<option value="${esc(value)}" ${String(value) === String(current) ? "selected" : ""}>${esc(label)}</option>`
        ).join("")}
      </select>
    </div>`;

  vp.innerHTML = `
    <div class="page-head"><h1>الإعدادات</h1></div>

    <div class="section-title">الشكل</div>
    <div class="row"><span>المظهر</span>
      ${select("s-theme", [["dark", "داكن"], ["light", "فاتح"]], theme)}
    </div>
    <div class="row col">
      <span>اللون الرئيسي</span>
      <div class="swatches">
        ${ACCENTS.map((c) => `<button class="swatch ${c.toLowerCase() === String(accent).toLowerCase() ? "active" : ""}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}
      </div>
    </div>
    <div class="row"><span>حجم الخط</span>
      ${select("s-zoom", [["85", "٨٥٪"], ["100", "١٠٠٪"], ["115", "١١٥٪"], ["130", "١٣٠٪"]], zoom)}
    </div>

    <div class="section-title">التصفح</div>
    <div class="row"><span>محرك البحث</span>
      ${select("s-engine", [["duckduckgo", "DuckDuckGo"], ["google", "Google"], ["brave", "Brave"], ["bing", "Bing"]], engine)}
    </div>
    <div class="row"><span>وضع الكمبيوتر</span>
      <button id="s-desktop" class="toggle ${desktop ? "on" : ""}" role="switch" aria-checked="${desktop}"></button>
    </div>
    <div class="row"><span>اللغة</span>
      ${select("s-lang", [["ar", "العربية"], ["en", "الإنجليزية"]], lang)}
    </div>

    <div class="section-title">البيانات</div>
    <div class="row"><span>مسح الكوكيز والسجل والكاش</span><button id="s-clear" class="btn-danger">مسح</button></div>
    <div class="row"><span>تقرير خطأ للإرسال</span><button id="s-crash" class="btn-primary">عرض</button></div>

    <div class="section-title">حول</div>
    <div class="row"><span>الاسم</span><span class="muted-text">آرك براوزر</span></div>
    <div class="row"><span>الإصدار</span><span class="muted-text">${esc(version)}</span></div>
    <div class="row"><span>المحرك</span><span class="muted-text">محرك أندرويد الداخلي</span></div>
  `;

  const bind = (id, key) => vp.querySelector(id).addEventListener("change", (e) => {
    db.kvSet(key, e.target.value);
    applyTheme();
    toast("تم الحفظ");
  });
  bind("#s-theme", "theme");
  bind("#s-engine", "engine");
  bind("#s-lang", "lang");

  vp.querySelector("#s-zoom").addEventListener("change", (e) => {
    db.kvSet("zoom", e.target.value);
    db.setZoom(Number(e.target.value));
    toast("تم الحفظ");
  });

  vp.querySelectorAll(".swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      db.kvSet("accent", btn.dataset.color);
      applyTheme();
      vp.querySelectorAll(".swatch").forEach((el) => el.classList.toggle("active", el === btn));
      toast("تم الحفظ");
    });
  });

  vp.querySelector("#s-desktop").addEventListener("click", (e) => {
    const btn = e.currentTarget;
    state.desktop = !btn.classList.contains("on");
    btn.classList.toggle("on", state.desktop);
    btn.setAttribute("aria-checked", String(state.desktop));
    db.kvSet("desktop", state.desktop);
    db.setDesktopMode(state.desktop);
    toast(state.desktop ? "تم تفعيل وضع الكمبيوتر" : "تم إيقاف وضع الكمبيوتر");
  });

  vp.querySelector("#s-clear").addEventListener("click", () => {
    db.clearAll();
    toast("تم مسح بيانات التصفح");
  });

  vp.querySelector("#s-crash").addEventListener("click", () => navigate("ark://crash"));
}

function renderCrash(vp) {
  const text = db.lastCrash() || "";
  vp.innerHTML = `
    <div class="page-head"><h1>تقرير الخطأ</h1></div>
    ${
      text
        ? `<div class="row" style="flex-direction:column;align-items:stretch;gap:10px">
             <div class="row-sub">انسخ النص ده وابعتهولنا عشان نعرف المشكلة فين.</div>
             <pre id="crash-text" class="crash-box">${esc(text)}</pre>
             <button id="crash-copy" class="btn-primary">نسخ التقرير</button>
           </div>`
        : `<div class="empty">مفيش أخطاء مسجلة.</div>`
    }
  `;
  const copyBtn = vp.querySelector("#crash-copy");
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      db.copyText(vp.querySelector("#crash-text").textContent || "");
      toast("تم نسخ التقرير");
    });
  }
}

function renderTabsSheet() {
  const grid = document.getElementById("tabs-grid");
  grid.innerHTML = state.tabs.map((t) => `
    <div class="tab-card ${t.id === state.activeId ? "active" : ""}" data-id="${t.id}">
      <div class="tab-card-top">
        <div class="tab-card-title">${esc(t.title)}</div>
        <button class="icon-btn" data-close="${t.id}" aria-label="إغلاق"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="tab-card-url">${esc(t.url)}</div>
    </div>
  `).join("");
  grid.querySelectorAll(".tab-card").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.dataset.close) return;
      state.activeId = Number(el.dataset.id);
      document.getElementById("tabs-sheet").classList.add("hidden");
      renderViewport();
    });
  });
  grid.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeTab(Number(btn.dataset.close));
      renderTabsSheet();
    });
  });
}

function createTab(url = "ark://home") {
  const u = normalizeUrl(url);
  const t = { id: state.nextId++, url: u, title: u === "ark://home" ? "تبويب جديد" : u };
  state.tabs.push(t);
  state.activeId = t.id;
  persistTabs();
  renderViewport();
}

function closeTab(id) {
  db.tabClose(`tab-${id}`);
  state.tabs = state.tabs.filter((t) => t.id !== id);
  if (!state.tabs.length) return createTab("ark://home");
  if (state.activeId === id) state.activeId = state.tabs[state.tabs.length - 1].id;
  persistTabs();
  renderViewport();
}

function navigate(raw) {
  const t = activeTab();
  if (!t) return;
  const u = normalizeUrl(raw);
  t.url = u;
  t.title = u === "ark://home" ? "تبويب جديد" : u;
  if (!isInternal(u) && !isNative()) db.historyAdd(u, u);
  persistTabs();
  document.getElementById("menu-sheet").classList.add("hidden");
  document.getElementById("tabs-sheet").classList.add("hidden");
  renderViewport();
}

// Native hooks from Kotlin MainActivity
window.arkOnNativeNav = (label, url, title) => {
  const id = Number(label.replace("tab-", ""));
  const tab = state.tabs.find((t) => t.id === id);
  if (tab) {
    tab.url = url;
    tab.title = title || url;
    if (tab.id === state.activeId) document.getElementById("omnibox-input").value = url;
    persistTabs();
  }
};
window.arkOpenExternal = (url) => createTab(url);
window.arkHandleBack = () => {
  const tabsSheet = document.getElementById("tabs-sheet");
  const menuSheet = document.getElementById("menu-sheet");
  if (!tabsSheet.classList.contains("hidden")) { tabsSheet.classList.add("hidden"); renderViewport(); return; }
  if (!menuSheet.classList.contains("hidden")) { menuSheet.classList.add("hidden"); renderViewport(); return; }
  const t = activeTab();
  if (t && !isInternal(t.url)) navigate("ark://home");
};

function wire() {
  document.getElementById("omnibox-form").addEventListener("submit", (e) => {
    e.preventDefault();
    navigate(document.getElementById("omnibox-input").value);
  });
  document.getElementById("btn-back").addEventListener("click", () => db.goBack());
  document.getElementById("btn-forward").addEventListener("click", () => db.goForward());
  document.getElementById("btn-reload").addEventListener("click", () => {
    const t = activeTab();
    if (t && !isInternal(t.url) && isNative()) db.reload(); else renderViewport();
  });
  document.getElementById("btn-home").addEventListener("click", () => navigate("ark://home"));
  document.getElementById("btn-shield").addEventListener("click", () => navigate("ark://privacy"));
  document.getElementById("btn-bookmark").addEventListener("click", () => {
    const t = activeTab();
    if (t && !isInternal(t.url)) {
      db.bookmarksAdd("speeddial", t.url, t.title || t.url);
      toast("تمت الإضافة للمفضلة");
    }
  });
  document.getElementById("btn-tabs").addEventListener("click", () => {
    db.tabHideAll();
    renderTabsSheet();
    document.getElementById("tabs-sheet").classList.remove("hidden");
  });
  document.getElementById("btn-close-tabs-sheet").addEventListener("click", () => {
    document.getElementById("tabs-sheet").classList.add("hidden");
    renderViewport();
  });
  document.getElementById("btn-new-tab-sheet").addEventListener("click", () => {
    document.getElementById("tabs-sheet").classList.add("hidden");
    createTab("ark://home");
  });
  document.getElementById("btn-menu").addEventListener("click", () => {
    db.tabHideAll();
    document.getElementById("menu-sheet").classList.remove("hidden");
  });
  document.getElementById("btn-close-menu").addEventListener("click", () => {
    document.getElementById("menu-sheet").classList.add("hidden");
    renderViewport();
  });
  document.querySelectorAll("[data-page]").forEach((btn) => btn.addEventListener("click", () => navigate(btn.dataset.page)));
  document.getElementById("menu-desktop").addEventListener("click", () => {
    state.desktop = !state.desktop;
    db.kvSet("desktop", state.desktop);
    db.setDesktopMode(state.desktop);
    document.getElementById("menu-sheet").classList.add("hidden");
    toast(state.desktop ? "تم تفعيل وضع الكمبيوتر" : "تم العودة لوضع الهاتف");
  });
  document.getElementById("menu-find").addEventListener("click", () => {
    document.getElementById("menu-sheet").classList.add("hidden");
    document.getElementById("find-sheet").classList.remove("hidden");
  });
  document.getElementById("find-go").addEventListener("click", () => db.findInPage(document.getElementById("find-input").value));
  document.getElementById("find-close").addEventListener("click", () => {
    db.findInPage("");
    document.getElementById("find-sheet").classList.add("hidden");
  });
}

applyTheme();
wire();
try {
  const saved = JSON.parse(db.kvGet("sessionTabs", "[]"));
  if (Array.isArray(saved) && saved.length) saved.forEach((s) => createTab(s.url));
  else createTab("ark://home");
} catch {
  createTab("ark://home");
}
