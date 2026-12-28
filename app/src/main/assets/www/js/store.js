const native = () => window.ArkAndroid || null;
const LS_KEY = "arkbrowser_android_v1";

function loadLS() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  const ts = Math.floor(Date.now() / 1000);
  return {
    kv: { theme: "dark", accent: "#6366f1", lang: "ar", engine: "duckduckgo", shield: "true", desktop: "false" },
    history: [],
    bookmarks: [
      { id: 1, kind: "speeddial", url: "https://github.com", title: "GitHub", ts },
      { id: 2, kind: "speeddial", url: "https://www.wikipedia.org", title: "Wikipedia", ts },
      { id: 3, kind: "speeddial", url: "https://duckduckgo.com", title: "DuckDuckGo", ts },
      { id: 4, kind: "speeddial", url: "https://developer.mozilla.org", title: "MDN", ts },
    ],
    downloads: [],
    nextId: 10,
  };
}
function saveLS(d) { localStorage.setItem(LS_KEY, JSON.stringify(d)); }

export const isNative = () => Boolean(native());

export const db = {
  kvGet(key, fallback = null) {
    const n = native();
    if (n) {
      const v = n.kvGet(key);
      return v === null || v === undefined ? fallback : v;
    }
    const d = loadLS();
    return key in d.kv ? d.kv[key] : fallback;
  },
  kvSet(key, value) {
    const s = String(value);
    const n = native();
    if (n) return n.kvSet(key, s);
    const d = loadLS();
    d.kv[key] = s;
    saveLS(d);
  },
  historyList(query = "", limit = 200) {
    const n = native();
    if (n) return JSON.parse(n.historyList(query, limit) || "[]");
    const q = query.trim().toLowerCase();
    return loadLS().history.filter((h) => !q || h.url.toLowerCase().includes(q) || h.title.toLowerCase().includes(q)).slice(0, limit);
  },
  historyAdd(url, title) {
    const n = native();
    if (n) return n.historyAdd(url, title);
    const d = loadLS();
    d.history.unshift({ id: d.nextId++, url, title, ts: Math.floor(Date.now() / 1000) });
    saveLS(d);
  },
  historyDelete(id) {
    const n = native();
    if (n) return n.historyDelete(id);
    const d = loadLS();
    d.history = d.history.filter((h) => h.id !== id);
    saveLS(d);
  },
  historyClear() {
    const n = native();
    if (n) return n.historyClear();
    const d = loadLS();
    d.history = [];
    saveLS(d);
  },
  bookmarksList(kind = "") {
    const n = native();
    if (n) return JSON.parse(n.bookmarksList(kind) || "[]");
    const items = loadLS().bookmarks;
    return kind ? items.filter((b) => b.kind === kind) : items;
  },
  bookmarksAdd(kind, url, title) {
    const n = native();
    if (n) return n.bookmarksAdd(kind, url, title);
    const d = loadLS();
    d.bookmarks.unshift({ id: d.nextId++, kind, url, title, ts: Math.floor(Date.now() / 1000) });
    saveLS(d);
  },
  bookmarksDelete(id) {
    const n = native();
    if (n) return n.bookmarksDelete(id);
    const d = loadLS();
    d.bookmarks = d.bookmarks.filter((b) => b.id !== id);
    saveLS(d);
  },
  downloadsList() {
    const n = native();
    if (n) return JSON.parse(n.downloadsList() || "[]");
    return loadLS().downloads;
  },
  downloadsClear() {
    const n = native();
    if (n) return n.downloadsClear();
    const d = loadLS();
    d.downloads = [];
    saveLS(d);
  },
  clearAll() {
    const n = native();
    if (n) return n.clearBrowsingData();
    const d = loadLS();
    d.history = [];
    saveLS(d);
  },
  tabOpen(label, url) { native()?.tabOpen(label, url, 56, 58); },
  tabHideAll() { native()?.tabHideAll(); },
  tabClose(label) { native()?.tabClose(label); },
  goBack() { native()?.goBack(); },
  goForward() { native()?.goForward(); },
  reload() { native()?.reload(); },
  findInPage(q) { native()?.findInPage(q); },
  setZoom(pct) { native()?.setZoom(pct); },
  setShield(enabled) { native()?.setShield(Boolean(enabled)); },
  setDesktopMode(enabled) { native()?.setDesktopMode(Boolean(enabled)); },
  setAtHome(flag) { native()?.setAtHome(Boolean(flag)); },
  lastCrash() {
    const n = native();
    return n ? (n.lastCrash() || "") : (localStorage.getItem("ark_last_crash") || "");
  },
  copyText(text) {
    const n = native();
    if (n) return n.copyText(String(text));
    try { navigator.clipboard?.writeText(String(text)); } catch (_) {}
  },
  appVersion() {
    const n = native();
    return n ? (n.appVersion() || "") : "0.4.0";
  },
};
