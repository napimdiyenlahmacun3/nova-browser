const defaults = [
  { title: "YouTube", url: "https://www.youtube.com", mark: "▶" },
  { title: "Wikipedia", url: "https://www.wikipedia.org", mark: "W" },
  { title: "GitHub", url: "https://github.com", mark: "⌘" },
  { title: "Reddit", url: "https://www.reddit.com", mark: "r" },
];
const storeKey = "nova-browser-settings-v1";
const loadState = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) || "{}");
    return {
      theme: ["dark", "light", "violet"].includes(saved.theme) ? saved.theme : "dark",
      accent: /^#[0-9a-f]{6}$/i.test(saved.accent || "") ? saved.accent : "#a78bfa",
      provider: ["duckduckgo", "google", "bing"].includes(saved.provider) ? saved.provider : "duckduckgo",
      bookmarks: Array.isArray(saved.bookmarks) ? saved.bookmarks.filter(validBookmark) : defaults,
      recent: Array.isArray(saved.recent) ? saved.recent.slice(0, 5) : [],
    };
  } catch (error) {
    console.warn("Nova ayarları okunamadı; varsayılanlar kullanılıyor.", error);
    return { theme: "dark", accent: "#a78bfa", provider: "duckduckgo", bookmarks: defaults, recent: [] };
  }
};
function validBookmark(item) {
  return item && typeof item.title === "string" && typeof item.url === "string" && /^https?:\/\//i.test(item.url);
}
let state = loadState();
let activeView = "home";
let currentUrl = "";
let toastTimer;
let tabCount = 1;
const $ = (id) => document.getElementById(id);
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(state));
  } catch (error) {
    console.error("Nova ayarları kaydedilemedi.", error);
    showToast("Ayarlar kaydedilemedi; tarayıcı depolama alanını kontrol et.");
  }
}
function applyAppearance() {
  document.body.dataset.theme = state.theme;
  document.body.classList.toggle("light", state.theme === "light");
  document.body.classList.toggle("violet", state.theme === "violet");
  document.documentElement.style.setProperty("--accent", state.accent);
  document.documentElement.style.setProperty("--accent-soft", `${state.accent}22`);
  document.querySelectorAll("[data-theme-choice]").forEach((button) => button.classList.toggle("selected", button.dataset.themeChoice === state.theme));
  document.querySelectorAll("[data-accent]").forEach((button) => button.classList.toggle("selected", button.dataset.accent === state.accent));
  $("searchProvider").value = state.provider;
}
function showView(view) {
  activeView = view;
  $("homeView").classList.toggle("hidden", view !== "home");
  $("resultsView").classList.toggle("hidden", view !== "results");
  $("pageView").classList.toggle("hidden", view !== "page");
}
function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2800);
}
function safeUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    try { return new URL(trimmed).href; } catch { return null; }
  }
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed) && !/\s/.test(trimmed)) return `https://${trimmed}`;
  return null;
}
function externalSearchUrl(query) {
  const engines = {
    duckduckgo: `https://duckduckgo.com/?q=${encodeURIComponent(query)}`,
    google: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    bing: `https://www.bing.com/search?q=${encodeURIComponent(query)}`,
  };
  return engines[state.provider];
}
function renderShortcuts() {
  const container = $("shortcuts");
  container.replaceChildren();
  state.bookmarks.forEach((bookmark, index) => {
    const link = document.createElement("a");
    link.className = "shortcut";
    link.href = "#";
    link.innerHTML = `<span class="shortcut-icon"></span><span class="shortcut-label"></span>`;
    link.querySelector(".shortcut-icon").textContent = bookmark.mark || bookmark.title.slice(0, 1).toUpperCase();
    link.querySelector(".shortcut-label").textContent = bookmark.title;
    link.title = bookmark.url;
    link.addEventListener("click", (event) => { event.preventDefault(); navigate(bookmark.url); });
    const remove = document.createElement("button");
    remove.className = "shortcut-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `${bookmark.title} kısayolunu sil`);
    remove.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      state.bookmarks.splice(index, 1);
      save();
      renderShortcuts();
    });
    link.append(remove);
    container.append(link);
  });
}
function renderRecent() {
  const section = $("recentSection");
  const list = $("recentList");
  list.replaceChildren();
  section.classList.toggle("hidden", state.recent.length === 0);
  state.recent.forEach((query) => {
    const button = document.createElement("button");
    button.className = "recent-item";
    button.textContent = query;
    button.title = query;
    button.addEventListener("click", () => search(query));
    list.append(button);
  });
}
function setTab(title) {
  const tabs = $("tabs");
  let tab = tabs.querySelector(".tab");
  if (!tab) {
    tab = document.createElement("div");
    tab.className = "tab active";
    tab.innerHTML = '<span class="tab-title"></span><button class="tab-close" aria-label="Sekmeyi kapat">×</button>';
    tabs.append(tab);
    tab.querySelector(".tab-close").addEventListener("click", showHome);
  }
  tab.querySelector(".tab-title").textContent = title;
  document.title = `${title} — Nova`;
}
function showHome() {
  showView("home");
  setTab("Yeni sekme");
  $("addressInput").value = "";
  $("searchInput").focus();
}
function navigate(url) {
  const parsed = safeUrl(url);
  if (!parsed) {
    search(url);
    return;
  }
  currentUrl = parsed;
  $("addressInput").value = parsed;
  $("pageAddress").textContent = parsed;
  $("pageFrame").src = parsed;
  $("openExternal").onclick = () => window.open(parsed, "_blank", "noopener,noreferrer");
  showView("page");
  setTab(new URL(parsed).hostname);
}
function renderResultCard(title, url, snippet) {
  const card = document.createElement("article");
  card.className = "result-card";
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = title;
  const heading = document.createElement("h3");
  heading.append(link);
  const address = document.createElement("div");
  address.className = "result-url";
  address.textContent = url;
  const paragraph = document.createElement("p");
  paragraph.textContent = snippet;
  card.append(address, heading, paragraph);
  return card;
}
async function search(query) {
  const text = query.trim();
  if (!text) return;
  const url = safeUrl(text);
  if (url) { navigate(url); return; }
  state.recent = [text, ...state.recent.filter((item) => item !== text)].slice(0, 5);
  save();
  renderRecent();
  $("searchInput").value = text;
  $("resultsSearchInput").value = text;
  $("resultMeta").textContent = "Nova Search · Wikipedia sonuçları";
  $("resultsList").replaceChildren();
  $("webSearchCallout").replaceChildren();
  const loading = document.createElement("div");
  loading.className = "empty-results";
  loading.textContent = "Nova senin için arıyor…";
  $("resultsList").append(loading);
  showView("results");
  setTab(text);
  try {
    const endpoint = new URL("https://tr.wikipedia.org/w/api.php");
    endpoint.searchParams.set("action", "query");
    endpoint.searchParams.set("list", "search");
    endpoint.searchParams.set("srsearch", text);
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("origin", "*");
    endpoint.searchParams.set("srlimit", "7");
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Search API returned ${response.status}`);
    const data = await response.json();
    const results = data.query?.search || [];
    $("resultsList").replaceChildren();
    if (results.length) {
      results.forEach((item) => {
        const title = item.title;
        const pageUrl = `https://tr.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;
        const snippet = item.snippet.replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&");
        $("resultsList").append(renderResultCard(title, pageUrl, snippet));
      });
    } else {
      const empty = document.createElement("div");
      empty.className = "empty-results";
      empty.textContent = "Nova Search'te eşleşme bulunamadı. Web'de aramayı deneyebilirsin.";
      $("resultsList").append(empty);
    }
    const more = document.createElement("a");
    more.href = externalSearchUrl(text);
    more.target = "_blank";
    more.rel = "noopener noreferrer";
    more.textContent = "Web'de daha fazla ara ↗";
    $("webSearchCallout").append("Tüm web sonuçları için ", more);
  } catch (error) {
    console.error("Nova Search isteği başarısız oldu.", error);
    $("resultsList").replaceChildren();
    const failure = document.createElement("div");
    failure.className = "empty-results";
    failure.textContent = "Nova Search'e şu an ulaşılamıyor. Web aramasını kullanabilirsin.";
    $("resultsList").append(failure);
    const more = document.createElement("a");
    more.href = externalSearchUrl(text);
    more.target = "_blank";
    more.rel = "noopener noreferrer";
    more.textContent = "Web'de ara ↗";
    $("webSearchCallout").append(more);
  }
}
function openModal() {
  $("modalBackdrop").classList.remove("hidden");
}
function closeModal() {
  $("modalBackdrop").classList.add("hidden");
}
function addBookmark() {
  const title = prompt("Kısayol adı:");
  if (!title?.trim()) return;
  const rawUrl = prompt("Web adresi (ör. https://example.com):");
  if (!rawUrl) return;
  const url = safeUrl(rawUrl);
  if (!url) { showToast("Geçerli bir web adresi gir."); return; }
  state.bookmarks.push({ title: title.trim(), url, mark: title.trim().slice(0, 1).toUpperCase() });
  save();
  renderShortcuts();
  showToast("Kısayol eklendi.");
}
$("dateLine").textContent = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
$("searchForm").addEventListener("submit", (event) => { event.preventDefault(); search($("searchInput").value); });
$("resultsSearchForm").addEventListener("submit", (event) => { event.preventDefault(); search($("resultsSearchInput").value); });
$("addressForm").addEventListener("submit", (event) => { event.preventDefault(); const value = $("addressInput").value; safeUrl(value) ? navigate(value) : search(value); });
$("homeButton").addEventListener("click", showHome);
$("bookmarksButton").addEventListener("click", () => { showHome(); $("shortcuts").scrollIntoView({ behavior: "smooth", block: "center" }); });
$("newTab").addEventListener("click", () => { tabCount += 1; showHome(); if (tabCount > 1) showToast("Yeni sekme açıldı."); });
$("reloadButton").addEventListener("click", () => {
  if (activeView === "page" && currentUrl) $("pageFrame").src = currentUrl;
  else if (activeView === "results") search($("resultsSearchInput").value);
  else showHome();
});
$("backButton").addEventListener("click", () => { if (activeView !== "home") showHome(); else history.back(); });
$("forwardButton").addEventListener("click", () => history.forward());
$("bookmarkCurrent").addEventListener("click", () => {
  if (!currentUrl) { showToast("Önce bir web sayfası aç."); return; }
  const hostname = new URL(currentUrl).hostname.replace(/^www\./, "");
  if (!state.bookmarks.some((item) => item.url === currentUrl)) {
    state.bookmarks.push({ title: hostname, url: currentUrl, mark: hostname.slice(0, 1).toUpperCase() });
    save();
    renderShortcuts();
    showToast("Yer işaretlerine eklendi.");
  } else showToast("Bu sayfa zaten yer işaretlerinde.");
});
["settingsButton", "topSettings", "footerCustomize"].forEach((id) => $(id).addEventListener("click", openModal));
$("permissionsButton").addEventListener("click", () => {
  openModal();
  showToast("Site izinleri tarayıcının güvenlik ayarlarında yönetilir.");
});
$("modalClose").addEventListener("click", closeModal);
$("modalBackdrop").addEventListener("click", (event) => { if (event.target === $("modalBackdrop")) closeModal(); });
document.querySelectorAll("[data-theme-choice]").forEach((button) => button.addEventListener("click", () => {
  state.theme = button.dataset.themeChoice;
  save();
  applyAppearance();
}));
document.querySelectorAll("[data-accent]").forEach((button) => button.addEventListener("click", () => {
  state.accent = button.dataset.accent;
  save();
  applyAppearance();
}));
$("searchProvider").addEventListener("change", (event) => { state.provider = event.target.value; save(); });
$("addShortcut").addEventListener("click", addBookmark);
$("manageBookmarks").addEventListener("click", () => {
  closeModal();
  $("shortcuts").classList.toggle("editing");
  showToast("Yer işaretlerini silmek için × simgesini kullan.");
});
$("clearRecent").addEventListener("click", () => { state.recent = []; save(); renderRecent(); });
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
    event.preventDefault();
    $("addressInput").focus();
    $("addressInput").select();
  }
});
applyAppearance();
renderShortcuts();
renderRecent();
setTab("Yeni sekme");
