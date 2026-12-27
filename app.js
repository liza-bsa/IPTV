(() => {
  "use strict";

  const PAGE_SIZE = 120;
  const MAX_RECENT = 60;
  const MAX_INLINE_FILE_BYTES = 1_500_000;
  const STORAGE_KEYS = {
    favs: "telelibre_favs_v1",
    recent: "telelibre_recent_v1",
    customSources: "telelibre_custom_sources_v1",
    bouquet: "telelibre_bouquet_v1",
    httpsOnly: "telelibre_https_only_v1",
    hideOffline: "telelibre_hide_offline_v1",
  };

  const els = {
    bouquetSelect: document.getElementById("bouquet-select"),
    openSourcesBtn: document.getElementById("open-sources-btn"),
    search: document.getElementById("search"),
    status: document.getElementById("status"),
    quickTabs: document.getElementById("quick-tabs"),
    genres: document.getElementById("genres"),
    toggleHttps: document.getElementById("toggle-https"),
    toggleHideOffline: document.getElementById("toggle-hide-offline"),
    clearOfflineBtn: document.getElementById("clear-offline-btn"),
    bouquetNote: document.getElementById("bouquet-note"),
    loadingBar: document.getElementById("loading-bar"),
    loadingText: document.getElementById("loading-text"),
    grid: document.getElementById("grid"),
    empty: document.getElementById("empty"),
    pagination: document.getElementById("pagination"),
    paginationInfo: document.getElementById("pagination-info"),
    loadMoreBtn: document.getElementById("load-more-btn"),
    loadAllBtn: document.getElementById("load-all-btn"),

    overlay: document.getElementById("overlay"),
    prevBtn: document.getElementById("prev-btn"),
    nextBtn: document.getElementById("next-btn"),
    chNumber: document.getElementById("ch-number"),
    chName: document.getElementById("ch-name"),
    chSub: document.getElementById("ch-sub"),
    playerFavBtn: document.getElementById("player-fav-btn"),
    liveDot: document.getElementById("live-dot"),
    closeBtn: document.getElementById("close-btn"),
    video: document.getElementById("video"),
    playerLoading: document.getElementById("player-loading"),
    playerError: document.getElementById("player-error"),
    playerErrorText: document.getElementById("player-error-text"),
    retryBtn: document.getElementById("retry-btn"),
    errorNextBtn: document.getElementById("error-next-btn"),
    externalLinkBtn: document.getElementById("external-link-btn"),
    qualityWrap: document.getElementById("quality-wrap"),
    qualitySelect: document.getElementById("quality-select"),
    audioWrap: document.getElementById("audio-wrap"),
    audioSelect: document.getElementById("audio-select"),
    copyUrlBtn: document.getElementById("copy-url-btn"),
    openDirectLink: document.getElementById("open-direct-link"),

    sourcesOverlay: document.getElementById("sources-overlay"),
    closeSourcesBtn: document.getElementById("close-sources-btn"),
    addSourceForm: document.getElementById("add-source-form"),
    sourceNameInput: document.getElementById("source-name-input"),
    sourceUrlInput: document.getElementById("source-url-input"),
    sourceFileInput: document.getElementById("source-file-input"),
    sourceFeedback: document.getElementById("source-feedback"),
    presetList: document.getElementById("preset-list"),
    customSourcesList: document.getElementById("custom-sources-list"),
  };

  // ---------- Storage helpers ----------
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  // ---------- App state ----------
  const playlistCache = new Map();
  const sessionFileContents = new Map();
  const offlineUrls = new Set();

  let favorites = readJson(STORAGE_KEYS.favs, []);
  let recent = readJson(STORAGE_KEYS.recent, []);
  let customSources = readJson(STORAGE_KEYS.customSources, []);
  let activeBouquetId = readJson(STORAGE_KEYS.bouquet, "all-fr");
  let httpsOnly = Boolean(readJson(STORAGE_KEYS.httpsOnly, false));
  let hideOffline = Boolean(readJson(STORAGE_KEYS.hideOffline, false));

  let channels = [];
  let filteredChannels = [];
  let renderedCount = 0;
  let activeGenre = "Tout";
  let loadToken = 0;

  let hls = null;
  let currentChannel = null;
  let lastFocusedEl = null;
  let retryState = { network: 0, media: 0 };
  let searchTimer = null;

  const isHttpsPage = location.protocol === "https:";

  // ---------- Helpers ----------
  function isSafeHttpUrl(url) {
    return typeof url === "string" && /^https?:\/\//i.test(url.trim());
  }

  function normalizeStreamUrl(url) {
    return url.trim().replace(/\/$/, "");
  }

  function translateGroup(raw) {
    const clean = (raw || "").trim();
    if (!clean) return "Autres";
    if (GROUP_LABELS_FR[clean]) return GROUP_LABELS_FR[clean];
    const title = clean.charAt(0).toUpperCase() + clean.slice(1);
    return GROUP_LABELS_FR[title] || title;
  }

  function parseExtinfHeader(line) {
    // Trouve la virgule finale hors guillemets pour éviter de couper les noms
    // ou URL de logos contenant une virgule.
    let inQuotes = false;
    let commaIndex = -1;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === "," && !inQuotes) commaIndex = i;
    }

    const metaPart = commaIndex >= 0 ? line.slice(0, commaIndex) : line;
    const rawName = commaIndex >= 0 ? line.slice(commaIndex + 1).trim() : "Chaîne";

    const attrs = {};
    const attrRe = /([\w-]+)="([^"]*)"/g;
    let m;
    while ((m = attrRe.exec(metaPart)) !== null) {
      attrs[m[1].toLowerCase()] = m[2].trim();
    }
    return { attrs, rawName };
  }

  function extractChannelMeta(rawName) {
    let name = rawName || "Chaîne";
    let quality = "";
    let geo = false;
    let not247 = false;

    const qualityMatch = name.match(/\b(4K|UHD|2160p|1080p|720p|576p|480p|360p)\b/i);
    if (qualityMatch) {
      const q = qualityMatch[1].toUpperCase();
      quality = q === "2160P" || q === "UHD" ? "4K" : q.replace("P", "p");
      name = name.replace(/\s*\((?:4K|UHD|2160p|1080p|720p|576p|480p|360p)\)\s*/gi, " ");
    }

    if (/\[geo-?blocked\]|Ⓖ/i.test(name)) {
      geo = true;
      name = name.replace(/\s*\[geo-?blocked\]\s*/gi, " ").replace(/Ⓖ/g, "");
    }
    if (/\[not 24\/7\]/i.test(name)) {
      not247 = true;
      name = name.replace(/\s*\[not 24\/7\]\s*/gi, " ");
    }
    name = name.replace(/[ⓈⒹⓎ]/g, "").replace(/\s{2,}/g, " ").trim();
    return { name: name || rawName || "Chaîne", quality, geo, not247 };
  }

  function detectStreamKind(url) {
    const lower = url.toLowerCase();
    if (/^https?:\/\/(www\.)?(youtube\.com|youtu\.be|dailymotion\.com|dai\.ly)\//i.test(url)) {
      return "external";
    }
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lower)) {
      return "media";
    }
    if (/\.(m3u8|m3u)(\?|$)/i.test(lower) || lower.includes("m3u8") || lower.includes("/hls/")) {
      return "hls";
    }
    // Page web HTML classique (souvent présente dans Free-TV/IPTV)
    if (!/\.(ts|flv|mpd)(\?|$)/i.test(lower) && /\/(direct|live|watch|video)(\/?$|\?)/i.test(lower)) {
      return "external";
    }
    return "hls";
  }

  function parseM3U(text, fallbackGroup = "Autres") {
    const lines = text.split(/\r?\n/);
    const out = [];
    let current = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("#EXTINF")) {
        const { attrs, rawName } = parseExtinfHeader(line);
        const rawGroups = (attrs["group-title"] || "")
          .split(";")
          .map((g) => g.trim())
          .filter(Boolean)
          .map((g) => translateGroup(g));
        const uniqueGroups = Array.from(new Set(rawGroups));
        const groups = uniqueGroups.length ? uniqueGroups : [fallbackGroup];
        const info = extractChannelMeta(rawName || attrs["tvg-name"]);
        const logo = isSafeHttpUrl(attrs["tvg-logo"]) ? attrs["tvg-logo"] : "";

        current = {
          tvgId: attrs["tvg-id"] || "",
          name: info.name,
          logo,
          group: groups[0],
          groups,
          hasRealGroup: uniqueGroups.length > 0,
          country: attrs["tvg-country"] || "",
          quality: info.quality,
          geo: info.geo,
          not247: info.not247,
        };
      } else if (!line.startsWith("#") && current) {
        if (isSafeHttpUrl(line)) {
          current.url = line;
          current.kind = detectStreamKind(line);
          current.isHttp = /^http:\/\//i.test(line);
          out.push(current);
        }
        current = null;
      }
    }
    return out;
  }

  function mergeAndDedupe(lists) {
    const byUrl = new Map();
    const order = [];

    for (const list of lists) {
      for (const ch of list) {
        const key = normalizeStreamUrl(ch.url);
        const existing = byUrl.get(key);
        if (!existing) {
          byUrl.set(key, { ...ch, groups: [...(ch.groups || [ch.group])] });
          order.push(key);
        } else {
          // Conserve les infos les plus riches (logo, vraie catégorie, tvg-id)
          if (!existing.logo && ch.logo) existing.logo = ch.logo;
          if (!existing.tvgId && ch.tvgId) existing.tvgId = ch.tvgId;
          if (!existing.quality && ch.quality) existing.quality = ch.quality;
          if (!existing.hasRealGroup && ch.hasRealGroup) {
            existing.group = ch.group;
            existing.hasRealGroup = true;
          }
          for (const g of ch.groups || [ch.group]) {
            if (!existing.groups.includes(g)) existing.groups.push(g);
          }
          existing.geo = existing.geo || ch.geo;
          existing.not247 = existing.not247 || ch.not247;
        }
      }
    }

    return order.map((key, idx) => {
      const item = byUrl.get(key);
      return { ...item, index: idx };
    });
  }

  function initials(name) {
    return (name || "TV")
      .replace(/[^\p{L}\p{N} ]/gu, "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "TV";
  }

  function isFavorite(url) {
    const key = normalizeStreamUrl(url);
    return favorites.some((f) => normalizeStreamUrl(f.url) === key);
  }

  function toggleFavorite(channel) {
    const key = normalizeStreamUrl(channel.url);
    const idx = favorites.findIndex((f) => normalizeStreamUrl(f.url) === key);
    if (idx >= 0) {
      favorites.splice(idx, 1);
    } else {
      favorites.unshift({
        tvgId: channel.tvgId || "",
        name: channel.name,
        logo: channel.logo || "",
        group: channel.group || "Autres",
        groups: channel.groups || [channel.group || "Autres"],
        url: channel.url,
        kind: channel.kind || detectStreamKind(channel.url),
        isHttp: Boolean(channel.isHttp),
        quality: channel.quality || "",
        geo: Boolean(channel.geo),
        not247: Boolean(channel.not247),
      });
    }
    writeJson(STORAGE_KEYS.favs, favorites);
    updateQuickTabCounts();
    syncFavoriteButtons(channel.url);
    if (activeBouquetId === "favorites") {
      channels = favorites.map((c, i) => ({ ...c, index: i }));
      renderGenres();
      applyFilters();
    }
  }

  function syncFavoriteButtons(url) {
    const fav = isFavorite(url);
    document.querySelectorAll(`[data-fav-url]`).forEach((btn) => {
      if (btn.dataset.favUrl === url) {
        btn.classList.toggle("is-fav", fav);
        btn.textContent = fav ? "★" : "☆";
        btn.setAttribute("aria-label", fav ? "Retirer des favoris" : "Ajouter aux favoris");
      }
    });
    if (currentChannel && currentChannel.url === url) {
      els.playerFavBtn.classList.toggle("is-fav", fav);
      els.playerFavBtn.textContent = fav ? "★" : "☆";
      els.playerFavBtn.setAttribute("aria-label", fav ? "Retirer des favoris" : "Ajouter aux favoris");
    }
  }

  function addToRecent(channel) {
    const key = normalizeStreamUrl(channel.url);
    recent = recent.filter((r) => normalizeStreamUrl(r.url) !== key);
    recent.unshift({
      tvgId: channel.tvgId || "",
      name: channel.name,
      logo: channel.logo || "",
      group: channel.group || "Autres",
      groups: channel.groups || [channel.group || "Autres"],
      url: channel.url,
      kind: channel.kind || detectStreamKind(channel.url),
      isHttp: Boolean(channel.isHttp),
      quality: channel.quality || "",
      geo: Boolean(channel.geo),
      not247: Boolean(channel.not247),
    });
    if (recent.length > MAX_RECENT) recent = recent.slice(0, MAX_RECENT);
    writeJson(STORAGE_KEYS.recent, recent);
    updateQuickTabCounts();
  }

  function markOffline(url) {
    offlineUrls.add(url);
    els.clearOfflineBtn.classList.toggle("hidden", offlineUrls.size === 0);
    els.clearOfflineBtn.textContent = `Réinit. HS (${offlineUrls.size})`;
    if (hideOffline) {
      applyFilters();
    } else {
      document.querySelectorAll("[data-tile-url]").forEach((tile) => {
        if (tile.dataset.tileUrl === url && !tile.classList.contains("is-offline")) {
          tile.classList.add("is-offline");
          const badges = tile.querySelector(".tile-badges");
          if (badges && !badges.querySelector(".badge-offline")) {
            const b = document.createElement("span");
            b.className = "badge badge-offline";
            b.textContent = "HS";
            badges.appendChild(b);
          }
        }
      });
    }
  }

  // ---------- Bouquet resolution ----------
  function getAllBouquets() {
    const customBouquets = customSources.map((src) => ({
      id: `custom:${src.id}`,
      label: src.name,
      icon: src.type === "file" ? "📄" : "🔗",
      group: "Mes sources M3U",
      custom: src,
    }));
    const virtualBouquets = [
      { id: "favorites", label: "Favoris", shortLabel: "Favoris", icon: "⭐", group: "Mes playlists", quick: true },
      { id: "recent", label: "Récemment regardées", shortLabel: "Récents", icon: "🕒", group: "Mes playlists", quick: true },
    ];
    return [...BOUQUETS, ...virtualBouquets, ...customBouquets];
  }

  function findBouquet(id) {
    return getAllBouquets().find((b) => b.id === id) || BOUQUETS[0];
  }

  function renderBouquetSelect() {
    const all = getAllBouquets();
    const groups = new Map();
    for (const b of all) {
      if (!groups.has(b.group)) groups.set(b.group, []);
      groups.get(b.group).push(b);
    }

    els.bouquetSelect.innerHTML = "";
    for (const [groupName, items] of groups) {
      const optGroup = document.createElement("optgroup");
      optGroup.label = groupName;
      for (const item of items) {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = `${item.icon ? item.icon + " " : ""}${item.label}`;
        if (item.id === activeBouquetId) opt.selected = true;
        optGroup.appendChild(opt);
      }
      els.bouquetSelect.appendChild(optGroup);
    }
  }

  function renderQuickTabs() {
    const quick = getAllBouquets().filter((b) => b.quick);
    els.quickTabs.innerHTML = "";
    for (const b of quick) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-tab" + (b.id === activeBouquetId ? " active" : "");
      btn.dataset.bouquetId = b.id;

      const labelSpan = document.createElement("span");
      labelSpan.textContent = `${b.icon ? b.icon + " " : ""}${b.shortLabel || b.label}`;
      btn.appendChild(labelSpan);

      if (b.id === "favorites" || b.id === "recent") {
        const count = document.createElement("span");
        count.className = "tab-count";
        count.dataset.countFor = b.id;
        count.textContent = b.id === "favorites" ? favorites.length : recent.length;
        btn.appendChild(count);
      }

      btn.addEventListener("click", () => selectBouquet(b.id));
      els.quickTabs.appendChild(btn);
    }
  }

  function syncActiveQuickTab() {
    els.quickTabs.querySelectorAll(".quick-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.bouquetId === activeBouquetId);
    });
    if (els.bouquetSelect.value !== activeBouquetId) {
      els.bouquetSelect.value = activeBouquetId;
    }
  }

  function updateQuickTabCounts() {
    const favCount = els.quickTabs.querySelector('[data-count-for="favorites"]');
    if (favCount) favCount.textContent = favorites.length;
    const recCount = els.quickTabs.querySelector('[data-count-for="recent"]');
    if (recCount) recCount.textContent = recent.length;
  }

  // ---------- Fetching & loading ----------
  async function fetchPlaylist(url, fallbackGroup) {
    if (playlistCache.has(url)) return playlistCache.get(url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseM3U(text, fallbackGroup);
    playlistCache.set(url, parsed);
    return parsed;
  }

  async function selectBouquet(bouquetId) {
    const bouquet = findBouquet(bouquetId);
    activeBouquetId = bouquet.id;
    activeGenre = "Tout";
    writeJson(STORAGE_KEYS.bouquet, activeBouquetId);
    syncActiveQuickTab();

    const myToken = ++loadToken;
    els.empty.classList.add("hidden");
    els.pagination.classList.add("hidden");

    if (bouquet.description) {
      els.bouquetNote.textContent = bouquet.description;
      els.bouquetNote.classList.remove("hidden");
    } else {
      els.bouquetNote.classList.add("hidden");
    }

    // Bouquets locaux (favoris / récents)
    if (bouquet.id === "favorites") {
      els.loadingBar.classList.add("hidden");
      channels = favorites.map((c, i) => ({ ...c, index: i }));
      renderGenres();
      applyFilters();
      return;
    }

    if (bouquet.id === "recent") {
      els.loadingBar.classList.add("hidden");
      channels = recent.map((c, i) => ({ ...c, index: i }));
      renderGenres();
      applyFilters();
      return;
    }

    // Source personnalisée
    if (bouquet.custom) {
      els.grid.innerHTML = "";
      els.loadingBar.classList.remove("hidden");
      els.loadingText.textContent = `Chargement de « ${bouquet.custom.name} »…`;
      els.status.textContent = "chargement…";
      try {
        let parsed;
        if (bouquet.custom.type === "file") {
          const text = bouquet.custom.content || sessionFileContents.get(bouquet.custom.id) || "";
          if (!text) throw new Error("Fichier non conservé (réimporte-le)");
          parsed = parseM3U(text, bouquet.custom.name);
        } else {
          parsed = await fetchPlaylist(bouquet.custom.url, bouquet.custom.name);
        }
        if (myToken !== loadToken) return;
        channels = mergeAndDedupe([parsed]);
        els.loadingBar.classList.add("hidden");
        renderGenres();
        applyFilters();
      } catch (err) {
        if (myToken !== loadToken) return;
        els.loadingBar.classList.add("hidden");
        channels = [];
        els.genres.innerHTML = "";
        els.status.textContent = "échec du chargement";
        els.empty.textContent = `Impossible de charger « ${bouquet.custom.name} » (${err.message}).`;
        els.empty.classList.remove("hidden");
      }
      return;
    }

    // Bouquet standard (1 ou plusieurs playlists fusionnées)
    els.grid.innerHTML = "";
    els.genres.innerHTML = "";
    els.loadingBar.classList.remove("hidden");
    els.loadingText.textContent =
      bouquet.urls.length > 1
        ? `Chargement et fusion de ${bouquet.urls.length} sources…`
        : `Chargement de « ${bouquet.label} »…`;
    els.status.textContent = "chargement…";

    const results = await Promise.allSettled(
      bouquet.urls.map((src) => fetchPlaylist(src.url, src.fallbackGroup))
    );
    if (myToken !== loadToken) return;

    const okLists = [];
    let failedCount = 0;
    for (const r of results) {
      if (r.status === "fulfilled") okLists.push(r.value);
      else failedCount++;
    }

    els.loadingBar.classList.add("hidden");

    if (okLists.length === 0) {
      channels = [];
      els.status.textContent = "échec du chargement";
      els.empty.textContent =
        "Impossible de charger la liste de chaînes. Vérifie ta connexion Internet ou réessaie dans un instant.";
      els.empty.classList.remove("hidden");
      return;
    }

    channels = mergeAndDedupe(okLists);
    if (failedCount > 0) {
      els.bouquetNote.textContent = `${bouquet.description ? bouquet.description + " " : ""}(${failedCount} source${failedCount > 1 ? "s" : ""} indisponible${failedCount > 1 ? "s" : ""} pour le moment.)`;
      els.bouquetNote.classList.remove("hidden");
    }

    renderGenres();
    applyFilters();
  }

  // ---------- Genre rail ----------
  function computeGenres() {
    const counts = new Map();
    for (const c of channels) {
      const seen = new Set(c.groups && c.groups.length ? c.groups : [c.group || "Autres"]);
      for (const g of seen) {
        counts.set(g, (counts.get(g) || 0) + 1);
      }
    }
    return [
      ["Tout", channels.length],
      ...Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")),
    ];
  }

  function renderGenres() {
    els.genres.innerHTML = "";
    const entries = computeGenres();
    if (entries.length <= 2) return; // Pas besoin de barre de filtre pour une seule catégorie

    for (const [genre, count] of entries) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "genre-pill" + (genre === activeGenre ? " active" : "");
      btn.dataset.genre = genre;

      const label = document.createElement("span");
      label.textContent = genre;
      const num = document.createElement("span");
      num.className = "pill-count";
      num.textContent = count;

      btn.append(label, num);
      btn.addEventListener("click", () => {
        activeGenre = genre;
        els.genres.querySelectorAll(".genre-pill").forEach((pill) => {
          pill.classList.toggle("active", pill.dataset.genre === activeGenre);
        });
        applyFilters();
      });
      els.genres.appendChild(btn);
    }
  }

  // ---------- Filtering & rendering ----------
  function applyFilters() {
    const q = els.search.value.trim().toLowerCase();
    filteredChannels = channels.filter((c) => {
      if (httpsOnly && c.isHttp) return false;
      if (hideOffline && offlineUrls.has(c.url)) return false;
      if (activeGenre !== "Tout") {
        const gs = c.groups && c.groups.length ? c.groups : [c.group];
        if (!gs.includes(activeGenre)) return false;
      }
      if (q) {
        const hay = `${c.name} ${c.group} ${(c.groups || []).join(" ")} ${c.country || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = channels.length;
    const shown = filteredChannels.length;
    if (total === shown) {
      els.status.textContent = `${total.toLocaleString("fr-FR")} chaîne${total > 1 ? "s" : ""}`;
    } else {
      els.status.textContent = `${shown.toLocaleString("fr-FR")} / ${total.toLocaleString("fr-FR")}`;
    }

    els.grid.innerHTML = "";
    renderedCount = 0;

    if (filteredChannels.length === 0) {
      els.pagination.classList.add("hidden");
      if (activeBouquetId === "favorites" && favorites.length === 0) {
        els.empty.textContent = "Aucun favori pour l'instant. Clique sur ★ sur une chaîne pour l'enregistrer ici.";
      } else if (activeBouquetId === "recent" && recent.length === 0) {
        els.empty.textContent = "Aucune chaîne regardée récemment.";
      } else {
        els.empty.textContent = "Aucune chaîne ne correspond à tes filtres.";
      }
      els.empty.classList.remove("hidden");
      return;
    }

    els.empty.classList.add("hidden");
    renderMore(PAGE_SIZE);
  }

  function createTile(c) {
    const tile = document.createElement("div");
    tile.className = "tile" + (offlineUrls.has(c.url) ? " is-offline" : "");
    tile.setAttribute("role", "button");
    tile.tabIndex = 0;
    tile.dataset.tileUrl = c.url;
    tile.setAttribute("aria-label", `Regarder ${c.name}`);

    const open = () => openPlayer(c, tile);
    tile.addEventListener("click", open);
    tile.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });

    const top = document.createElement("div");
    top.className = "tile-top";

    const num = document.createElement("span");
    num.className = "tile-number";
    num.textContent = `CH ${String(c.index + 1).padStart(2, "0")}`;

    const grp = document.createElement("span");
    grp.className = "tile-group";
    grp.textContent = c.group || "Autres";
    grp.title = (c.groups || [c.group]).join(" · ");

    const favBtn = document.createElement("button");
    favBtn.type = "button";
    const fav = isFavorite(c.url);
    favBtn.className = "fav-btn" + (fav ? " is-fav" : "");
    favBtn.dataset.favUrl = c.url;
    favBtn.textContent = fav ? "★" : "☆";
    favBtn.setAttribute("aria-label", fav ? "Retirer des favoris" : "Ajouter aux favoris");
    favBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFavorite(c);
    });
    favBtn.addEventListener("keydown", (e) => e.stopPropagation());

    top.append(num, grp, favBtn);

    const logoWrap = document.createElement("div");
    logoWrap.className = "tile-logo";
    if (c.logo) {
      const img = document.createElement("img");
      img.src = c.logo;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => {
        const fb = document.createElement("div");
        fb.className = "fallback";
        fb.textContent = initials(c.name);
        img.replaceWith(fb);
      });
      logoWrap.appendChild(img);
    } else {
      const fb = document.createElement("div");
      fb.className = "fallback";
      fb.textContent = initials(c.name);
      logoWrap.appendChild(fb);
    }

    const name = document.createElement("div");
    name.className = "tile-name";
    name.textContent = c.name;
    name.title = c.name;

    const badges = document.createElement("div");
    badges.className = "tile-badges";
    if (c.quality) badges.appendChild(makeBadge(c.quality, "badge-hd"));
    if (c.kind === "external") badges.appendChild(makeBadge("WEB", "badge-ext"));
    if (c.isHttp && isHttpsPage) badges.appendChild(makeBadge("HTTP", "badge-http"));
    if (c.geo) badges.appendChild(makeBadge("GEO", ""));
    if (c.not247) badges.appendChild(makeBadge("OCC.", ""));
    if (offlineUrls.has(c.url)) badges.appendChild(makeBadge("HS", "badge-offline"));

    tile.append(top, logoWrap, name);
    if (badges.childElementCount > 0) tile.appendChild(badges);
    return tile;
  }

  function makeBadge(text, extraClass) {
    const span = document.createElement("span");
    span.className = extraClass ? `badge ${extraClass}` : "badge";
    span.textContent = text;
    return span;
  }

  function renderMore(batchSize) {
    const next = filteredChannels.slice(renderedCount, renderedCount + batchSize);
    const frag = document.createDocumentFragment();
    for (const c of next) frag.appendChild(createTile(c));
    els.grid.appendChild(frag);
    renderedCount += next.length;

    const remaining = filteredChannels.length - renderedCount;
    if (remaining > 0) {
      els.pagination.classList.remove("hidden");
      els.paginationInfo.textContent = `${renderedCount.toLocaleString("fr-FR")} / ${filteredChannels.length.toLocaleString("fr-FR")} affichées`;
      els.loadMoreBtn.textContent = `Afficher ${Math.min(PAGE_SIZE, remaining)} de plus`;
      els.loadAllBtn.classList.toggle("hidden", remaining > 1200);
    } else if (filteredChannels.length > PAGE_SIZE) {
      els.pagination.classList.remove("hidden");
      els.paginationInfo.textContent = `Toutes les ${filteredChannels.length.toLocaleString("fr-FR")} chaînes sont affichées.`;
      els.loadMoreBtn.classList.add("hidden");
      els.loadAllBtn.classList.add("hidden");
    } else {
      els.pagination.classList.add("hidden");
      els.loadMoreBtn.classList.remove("hidden");
    }
    if (remaining > 0) els.loadMoreBtn.classList.remove("hidden");
  }

  // ---------- Player ----------
  function setLiveStatus(state) {
    els.liveDot.className = "live-dot";
    if (state === "loading") {
      els.liveDot.textContent = "● CHARGEMENT";
      els.liveDot.classList.add("is-loading");
    } else if (state === "error") {
      els.liveDot.textContent = "● HORS LIGNE";
      els.liveDot.classList.add("is-error");
    } else if (state === "external") {
      els.liveDot.textContent = "● EXTERNE";
      els.liveDot.classList.add("is-external");
    } else {
      els.liveDot.textContent = "● DIRECT";
    }
  }

  function resetTrackSelectors() {
    els.qualityWrap.classList.add("hidden");
    els.audioWrap.classList.add("hidden");
    els.qualitySelect.innerHTML = "";
    els.audioSelect.innerHTML = "";
  }

  function populateQualitySelector() {
    if (!hls || !hls.levels || hls.levels.length <= 1) {
      els.qualityWrap.classList.add("hidden");
      return;
    }
    els.qualitySelect.innerHTML = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "-1";
    autoOpt.textContent = "Auto";
    els.qualitySelect.appendChild(autoOpt);

    hls.levels.forEach((level, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      const res = level.height ? `${level.height}p` : `Niveau ${idx + 1}`;
      const br = level.bitrate ? ` (${Math.round(level.bitrate / 1000)} kbps)` : "";
      opt.textContent = `${res}${br}`;
      els.qualitySelect.appendChild(opt);
    });
    els.qualitySelect.value = String(hls.currentLevel);
    els.qualityWrap.classList.remove("hidden");
  }

  function populateAudioSelector() {
    if (!hls || !hls.audioTracks || hls.audioTracks.length <= 1) {
      els.audioWrap.classList.add("hidden");
      return;
    }
    els.audioSelect.innerHTML = "";
    hls.audioTracks.forEach((track, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = track.name || track.lang || `Piste ${idx + 1}`;
      els.audioSelect.appendChild(opt);
    });
    els.audioSelect.value = String(hls.audioTrack);
    els.audioWrap.classList.remove("hidden");
  }

  function openPlayer(channel, triggerEl = null) {
    if (triggerEl) lastFocusedEl = triggerEl;
    currentChannel = channel;
    retryState = { network: 0, media: 0 };

    els.chNumber.textContent = String(channel.index + 1).padStart(2, "0");
    els.chName.textContent = channel.name;
    els.chSub.textContent = [
      (channel.groups || [channel.group]).join(" · "),
      channel.country || "",
      channel.quality || "",
    ]
      .filter(Boolean)
      .join(" — ");

    syncFavoriteButtons(channel.url);
    els.openDirectLink.href = channel.url;
    els.openDirectLink.classList.remove("hidden");
    els.externalLinkBtn.href = channel.url;
    els.overlay.classList.remove("hidden");

    addToRecent(channel);
    startPlayback(channel);
    els.closeBtn.focus();
  }

  function startPlayback(channel) {
    stopPlayback();
    resetTrackSelectors();
    els.playerError.classList.add("hidden");
    els.externalLinkBtn.classList.add("hidden");

    if (channel.kind === "external") {
      els.playerLoading.classList.add("hidden");
      setLiveStatus("external");
      showPlayerError(
        "Ce flux pointe vers une page externe (YouTube, Dailymotion ou site officiel) qui ne peut pas être lue directement dans le lecteur HLS.",
        true
      );
      return;
    }

    els.playerLoading.classList.remove("hidden");
    setLiveStatus("loading");

    if (channel.kind === "media") {
      els.video.src = channel.url;
      els.video.play().catch(() => {});
      return;
    }

    if (typeof Hls !== "undefined" && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        maxBufferLength: 30,
      });
      hls.loadSource(channel.url);
      hls.attachMedia(els.video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        populateQualitySelector();
        populateAudioSelector();
        els.video.play().catch(() => {});
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, populateAudioSelector);

      hls.on(Hls.Events.ERROR, (event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && retryState.network < 2) {
          retryState.network++;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && retryState.media < 2) {
          retryState.media++;
          hls.recoverMediaError();
          return;
        }
        handlePlaybackFailure(channel);
      });
    } else if (els.video.canPlayType("application/vnd.apple.mpegurl")) {
      els.video.src = channel.url;
      els.video.play().catch(() => {});
    } else {
      handlePlaybackFailure(
        channel,
        "Le lecteur HLS (hls.js) n'a pas pu se charger. Vérifie ta connexion ou ton bloqueur de scripts."
      );
    }
  }

  function handlePlaybackFailure(channel, customMessage) {
    els.playerLoading.classList.add("hidden");
    setLiveStatus("error");
    markOffline(channel.url);

    let msg = customMessage;
    if (!msg) {
      if (channel.isHttp && isHttpsPage) {
        msg =
          "Flux bloqué par le navigateur : cette chaîne est diffusée en HTTP alors que le site est en HTTPS (contenu mixte). Essaie le filtre « HTTPS seul » ou une autre chaîne.";
      } else if (channel.geo) {
        msg =
          "Ce flux est indiqué comme géo-restreint et ne répond pas depuis ta région ou est temporairement hors ligne.";
      } else {
        msg =
          "Ce flux est hors ligne, géo-restreint ou inaccessible pour le moment (source publique tierce). Essaie la chaîne suivante ou réessaie plus tard.";
      }
    }
    showPlayerError(msg, true);
  }

  function showPlayerError(message, showExternal) {
    els.playerErrorText.textContent = message;
    els.externalLinkBtn.classList.toggle("hidden", !showExternal);
    els.playerError.classList.remove("hidden");
  }

  function stopPlayback() {
    if (hls) {
      hls.destroy();
      hls = null;
    }
    els.video.pause();
    els.video.removeAttribute("src");
    els.video.load();
  }

  function closePlayer() {
    if (els.overlay.classList.contains("hidden")) return;
    els.overlay.classList.add("hidden");
    els.playerLoading.classList.add("hidden");
    els.playerError.classList.add("hidden");
    stopPlayback();
    resetTrackSelectors();
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
      lastFocusedEl = null;
    }
  }

  function stepChannel(delta) {
    if (!currentChannel || filteredChannels.length === 0) return;
    const idx = filteredChannels.findIndex((c) => c.url === currentChannel.url);
    const nextIdx =
      idx >= 0
        ? (idx + delta + filteredChannels.length) % filteredChannels.length
        : 0;
    openPlayer(filteredChannels[nextIdx]);
  }

  els.video.addEventListener("playing", () => {
    els.playerLoading.classList.add("hidden");
    els.playerError.classList.add("hidden");
    setLiveStatus("live");
  });

  els.video.addEventListener("waiting", () => {
    if (!els.overlay.classList.contains("hidden") && els.playerError.classList.contains("hidden")) {
      els.playerLoading.classList.remove("hidden");
      setLiveStatus("loading");
    }
  });

  els.video.addEventListener("error", () => {
    if (!els.overlay.classList.contains("hidden") && currentChannel && !hls && els.video.src) {
      handlePlaybackFailure(currentChannel);
    }
  });

  // ---------- Sources modal ----------
  function setSourceFeedback(msg, isError = false) {
    els.sourceFeedback.textContent = msg;
    els.sourceFeedback.classList.toggle("is-error", isError);
  }

  function renderPresets() {
    els.presetList.innerHTML = "";
    for (const preset of SOURCE_PRESETS) {
      const row = document.createElement("div");
      row.className = "custom-source-item";

      const meta = document.createElement("div");
      meta.className = "custom-source-meta";
      const name = document.createElement("span");
      name.className = "custom-source-name";
      name.textContent = preset.name;
      const url = document.createElement("span");
      url.className = "custom-source-url";
      url.textContent = preset.url;
      meta.append(name, url);

      const addBtn = document.createElement("button");
      addBtn.type = "button";
      const exists = customSources.some((s) => s.url === preset.url);
      addBtn.className = exists ? "btn-secondary" : "btn-primary";
      addBtn.textContent = exists ? "Charger" : "Ajouter";
      addBtn.addEventListener("click", () => {
        const existing = customSources.find((s) => s.url === preset.url);
        if (existing) {
          closeSourcesModal();
          selectBouquet(`custom:${existing.id}`);
          return;
        }
        const added = addCustomUrlSource(preset.name, preset.url);
        if (added) {
          closeSourcesModal();
          selectBouquet(`custom:${added.id}`);
        }
      });

      row.append(meta, addBtn);
      els.presetList.appendChild(row);
    }
  }

  function renderCustomSources() {
    els.customSourcesList.innerHTML = "";
    if (customSources.length === 0) {
      const empty = document.createElement("p");
      empty.className = "modal-intro";
      empty.textContent = "Aucune source personnalisée ajoutée.";
      els.customSourcesList.appendChild(empty);
      return;
    }

    for (const src of customSources) {
      const row = document.createElement("div");
      row.className = "custom-source-item";

      const meta = document.createElement("div");
      meta.className = "custom-source-meta";
      const name = document.createElement("span");
      name.className = "custom-source-name";
      name.textContent = `${src.type === "file" ? "📄 " : "🔗 "}${src.name}`;
      const url = document.createElement("span");
      url.className = "custom-source-url";
      url.textContent = src.type === "file" ? "Fichier local importé" : src.url;
      meta.append(name, url);

      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "btn-secondary";
      loadBtn.textContent = "Ouvrir";
      loadBtn.addEventListener("click", () => {
        closeSourcesModal();
        selectBouquet(`custom:${src.id}`);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn";
      delBtn.textContent = "✕";
      delBtn.title = "Supprimer cette source";
      delBtn.setAttribute("aria-label", `Supprimer ${src.name}`);
      delBtn.addEventListener("click", () => {
        customSources = customSources.filter((s) => s.id !== src.id);
        sessionFileContents.delete(src.id);
        writeJson(STORAGE_KEYS.customSources, customSources);
        renderBouquetSelect();
        renderPresets();
        renderCustomSources();
        if (activeBouquetId === `custom:${src.id}`) {
          selectBouquet("all-fr");
        }
      });

      row.append(meta, loadBtn, delBtn);
      els.customSourcesList.appendChild(row);
    }
  }

  function addCustomUrlSource(name, url) {
    const cleanName = name.trim();
    const cleanUrl = url.trim();
    if (!cleanName || !isSafeHttpUrl(cleanUrl)) {
      setSourceFeedback("URL invalide (doit commencer par http:// ou https://).", true);
      return null;
    }
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: "url",
      name: cleanName,
      url: cleanUrl,
    };
    customSources.unshift(entry);
    writeJson(STORAGE_KEYS.customSources, customSources);
    renderBouquetSelect();
    renderPresets();
    renderCustomSources();
    setSourceFeedback(`« ${cleanName} » ajoutée.`);
    return entry;
  }

  function openSourcesModal() {
    setSourceFeedback("");
    renderPresets();
    renderCustomSources();
    els.sourcesOverlay.classList.remove("hidden");
    els.sourceNameInput.focus();
  }

  function closeSourcesModal() {
    els.sourcesOverlay.classList.add("hidden");
  }

  // ---------- Event wiring ----------
  els.bouquetSelect.addEventListener("change", () => selectBouquet(els.bouquetSelect.value));
  els.openSourcesBtn.addEventListener("click", openSourcesModal);
  els.closeSourcesBtn.addEventListener("click", closeSourcesModal);
  els.sourcesOverlay.addEventListener("click", (e) => {
    if (e.target === els.sourcesOverlay) closeSourcesModal();
  });

  els.addSourceForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const added = addCustomUrlSource(els.sourceNameInput.value, els.sourceUrlInput.value);
    if (added) {
      els.sourceNameInput.value = "";
      els.sourceUrlInput.value = "";
    }
  });

  els.sourceFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseM3U(text, file.name.replace(/\.(m3u8?|txt)$/i, ""));
      if (parsed.length === 0) {
        setSourceFeedback("Aucune chaîne valide trouvée dans ce fichier.", true);
        return;
      }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const entry = {
        id,
        type: "file",
        name: file.name.replace(/\.(m3u8?|txt)$/i, ""),
      };
      if (text.length <= MAX_INLINE_FILE_BYTES) {
        entry.content = text;
      } else {
        sessionFileContents.set(id, text);
      }
      customSources.unshift(entry);
      const saved = writeJson(STORAGE_KEYS.customSources, customSources);
      if (!saved) {
        delete entry.content;
        sessionFileContents.set(id, text);
      }
      renderBouquetSelect();
      renderCustomSources();
      setSourceFeedback(`${parsed.length} chaînes importées depuis « ${file.name} ».`);
      closeSourcesModal();
      selectBouquet(`custom:${id}`);
    } catch {
      setSourceFeedback("Impossible de lire ce fichier.", true);
    } finally {
      e.target.value = "";
    }
  });

  els.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applyFilters, 120);
  });

  els.toggleHttps.checked = httpsOnly;
  els.toggleHttps.addEventListener("change", () => {
    httpsOnly = els.toggleHttps.checked;
    writeJson(STORAGE_KEYS.httpsOnly, httpsOnly);
    applyFilters();
  });

  els.toggleHideOffline.checked = hideOffline;
  els.toggleHideOffline.addEventListener("change", () => {
    hideOffline = els.toggleHideOffline.checked;
    writeJson(STORAGE_KEYS.hideOffline, hideOffline);
    applyFilters();
  });

  els.clearOfflineBtn.addEventListener("click", () => {
    offlineUrls.clear();
    els.clearOfflineBtn.classList.add("hidden");
    applyFilters();
  });

  els.loadMoreBtn.addEventListener("click", () => renderMore(PAGE_SIZE));
  els.loadAllBtn.addEventListener("click", () => renderMore(filteredChannels.length));

  els.closeBtn.addEventListener("click", closePlayer);
  els.prevBtn.addEventListener("click", () => stepChannel(-1));
  els.nextBtn.addEventListener("click", () => stepChannel(1));
  els.retryBtn.addEventListener("click", () => {
    if (currentChannel) {
      retryState = { network: 0, media: 0 };
      startPlayback(currentChannel);
    }
  });
  els.errorNextBtn.addEventListener("click", () => stepChannel(1));
  els.playerFavBtn.addEventListener("click", () => {
    if (currentChannel) toggleFavorite(currentChannel);
  });

  els.qualitySelect.addEventListener("change", () => {
    if (hls) hls.currentLevel = Number(els.qualitySelect.value);
  });

  els.audioSelect.addEventListener("change", () => {
    if (hls) hls.audioTrack = Number(els.audioSelect.value);
  });

  els.copyUrlBtn.addEventListener("click", async () => {
    if (!currentChannel) return;
    try {
      await navigator.clipboard.writeText(currentChannel.url);
      els.copyUrlBtn.textContent = "Copié ✓";
      setTimeout(() => {
        els.copyUrlBtn.textContent = "Copier le flux";
      }, 1500);
    } catch {
      els.copyUrlBtn.textContent = "Échec copie";
      setTimeout(() => {
        els.copyUrlBtn.textContent = "Copier le flux";
      }, 1500);
    }
  });

  els.overlay.addEventListener("click", (e) => {
    if (e.target === els.overlay) closePlayer();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!els.sourcesOverlay.classList.contains("hidden")) {
        closeSourcesModal();
      } else if (!els.overlay.classList.contains("hidden")) {
        closePlayer();
      }
      return;
    }

    if (!els.overlay.classList.contains("hidden")) {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") stepChannel(-1);
      else if (e.key === "ArrowRight") stepChannel(1);
    }
  });

  // ---------- Init ----------
  renderBouquetSelect();
  renderQuickTabs();
  if (!getAllBouquets().some((b) => b.id === activeBouquetId)) {
    activeBouquetId = "all-fr";
  }
  selectBouquet(activeBouquetId);
})();
