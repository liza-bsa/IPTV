// Source de la playlist : projet public iptv-org/iptv (licence CC0).
// Remplace cette URL par ta propre playlist .m3u si tu veux composer
// toi-même la sélection de chaînes.
const PLAYLIST_URL = "https://iptv-org.github.io/iptv/countries/fr.m3u";

const HUD_HIDE_DELAY = 3000;      // ms avant que le bandeau chaîne disparaisse
const NUM_ENTRY_TIMEOUT = 1200;   // ms avant validation d'un numéro tapé

const els = {
  video: document.getElementById("video"),
  loading: document.getElementById("loading"),
  playerError: document.getElementById("player-error"),
  hud: document.getElementById("hud"),
  hudNumber: document.getElementById("hud-number"),
  hudName: document.getElementById("hud-name"),
  hudGroup: document.getElementById("hud-group"),
  numEntry: document.getElementById("num-entry"),
  zapUp: document.getElementById("zap-up"),
  zapDown: document.getElementById("zap-down"),
  menuBtn: document.getElementById("menu-btn"),
  backdrop: document.getElementById("backdrop"),
  drawer: document.getElementById("drawer"),
  drawerClose: document.getElementById("drawer-close"),
  search: document.getElementById("search"),
  genres: document.getElementById("genres"),
  list: document.getElementById("channel-list"),
  empty: document.getElementById("empty"),
};

let channels = [];        // tous les canaux, dans l'ordre (= numérotation)
let currentIndex = 0;
let activeGenre = "Tout";
let hls = null;
let hudTimer = null;
let numBuffer = "";
let numTimer = null;

/* ---------------- Parsing M3U ---------------- */

function parseM3U(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let current = null;

  for (const line of lines) {
    if (line.startsWith("#EXTINF")) {
      const logoMatch = line.match(/tvg-logo="([^"]*)"/);
      const groupMatch = line.match(/group-title="([^"]*)"/);
      const nameMatch = line.match(/,(.*)$/);
      current = {
        name: nameMatch ? nameMatch[1].trim() : "Chaîne",
        logo: logoMatch ? logoMatch[1] : "",
        group: groupMatch && groupMatch[1] ? groupMatch[1] : "Autres",
      };
    } else if (line.trim() && !line.startsWith("#") && current) {
      current.url = line.trim();
      out.push(current);
      current = null;
    }
  }
  return out;
}

/* ---------------- Lecture ---------------- */

function playIndex(index) {
  if (!channels.length) return;
  const n = channels.length;
  currentIndex = ((index % n) + n) % n; // boucle en haut/en bas de la liste
  const channel = channels[currentIndex];

  els.playerError.classList.add("hidden");
  els.hudNumber.textContent = String(currentIndex + 1).padStart(2, "0");
  els.hudName.textContent = channel.name;
  els.hudGroup.textContent = channel.group;
  showHud();

  if (Hls.isSupported()) {
    if (!hls) {
      hls = new Hls();
      hls.attachMedia(els.video);
      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) showPlayerError();
      });
    }
    hls.loadSource(channel.url);
  } else if (els.video.canPlayType("application/vnd.apple.mpegurl")) {
    els.video.src = channel.url;
  } else {
    showPlayerError();
    return;
  }

  els.video.play().catch(() => {});
  highlightActiveRow();
}

function showPlayerError() {
  els.playerError.textContent =
    "Ce flux est hors ligne ou inaccessible pour le moment — change de chaîne, certains flux publics tombent de temps en temps.";
  els.playerError.classList.remove("hidden");
}

/* ---------------- HUD auto-hide ---------------- */

function showHud() {
  els.hud.classList.remove("fade");
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => {
    if (!els.drawer.classList.contains("open")) {
      els.hud.classList.add("fade");
    }
  }, HUD_HIDE_DELAY);
}

/* ---------------- Zap (haut/bas) ---------------- */

function zap(delta) {
  playIndex(currentIndex + delta);
}

/* ---------------- Tiroir des chaînes ---------------- */

function openDrawer() {
  els.drawer.classList.add("open");
  els.backdrop.classList.add("open");
  els.menuBtn.setAttribute("aria-expanded", "true");
  els.hud.classList.remove("fade");
  clearTimeout(hudTimer);
  highlightActiveRow(true);
}

function closeDrawer() {
  els.drawer.classList.remove("open");
  els.backdrop.classList.remove("open");
  els.menuBtn.setAttribute("aria-expanded", "false");
  showHud();
}

function toggleDrawer() {
  if (els.drawer.classList.contains("open")) closeDrawer();
  else openDrawer();
}

function highlightActiveRow(scrollIntoView) {
  const rows = els.list.querySelectorAll(".channel-row");
  rows.forEach((row) => {
    const isActive = Number(row.dataset.index) === currentIndex;
    row.classList.toggle("active", isActive);
    if (isActive && scrollIntoView) {
      row.scrollIntoView({ block: "nearest" });
    }
  });
}

/* ---------------- Genres / recherche / liste ---------------- */

function uniqueGenres(list) {
  const set = new Set(list.map((c) => c.group));
  return ["Tout", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
}

function renderGenres() {
  els.genres.innerHTML = "";
  uniqueGenres(channels).forEach((g) => {
    const btn = document.createElement("button");
    btn.className = "genre-pill" + (g === activeGenre ? " active" : "");
    btn.textContent = g;
    btn.addEventListener("click", () => {
      activeGenre = g;
      renderGenres();
      renderList();
    });
    els.genres.appendChild(btn);
  });
}

function filteredChannels() {
  const q = els.search.value.trim().toLowerCase();
  return channels
    .map((c, i) => ({ ...c, index: i }))
    .filter((c) => {
      const matchesGenre = activeGenre === "Tout" || c.group === activeGenre;
      const matchesQuery = !q || c.name.toLowerCase().includes(q);
      return matchesGenre && matchesQuery;
    });
}

function initials(name) {
  return name
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[m]));
}

function renderList() {
  const list = filteredChannels();
  els.list.innerHTML = "";
  els.empty.classList.toggle("hidden", list.length > 0);

  list.forEach((c) => {
    const row = document.createElement("button");
    row.className = "channel-row" + (c.index === currentIndex ? " active" : "");
    row.dataset.index = c.index;

    row.innerHTML = `
      <span class="row-number">${String(c.index + 1).padStart(2, "0")}</span>
      <span class="row-logo">
        ${c.logo
          ? `<img src="${escapeHtml(c.logo)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'fallback',textContent:'${escapeHtml(initials(c.name))}'}))">`
          : `<span class="fallback">${escapeHtml(initials(c.name))}</span>`}
      </span>
      <span class="row-text">
        <span class="row-name">${escapeHtml(c.name)}</span>
        <span class="row-group">${escapeHtml(c.group)}</span>
      </span>
    `;

    // Changer de chaîne en cliquant une ligne — le tiroir reste ouvert
    // pour continuer à naviguer, comme sur un décodeur.
    row.addEventListener("click", () => playIndex(c.index));
    els.list.appendChild(row);
  });
}

/* ---------------- Saisie numérique (façon télécommande) ---------------- */

function handleDigit(d) {
  numBuffer += d;
  els.numEntry.textContent = numBuffer;
  els.numEntry.classList.remove("hidden");
  clearTimeout(numTimer);
  numTimer = setTimeout(() => {
    const target = parseInt(numBuffer, 10) - 1;
    if (!Number.isNaN(target) && target >= 0 && target < channels.length) {
      playIndex(target);
    }
    numBuffer = "";
    els.numEntry.classList.add("hidden");
  }, NUM_ENTRY_TIMEOUT);
}

/* ---------------- Évènements ---------------- */

els.menuBtn.addEventListener("click", toggleDrawer);
els.drawerClose.addEventListener("click", closeDrawer);
els.backdrop.addEventListener("click", closeDrawer);
els.zapUp.addEventListener("click", () => zap(-1));
els.zapDown.addEventListener("click", () => zap(1));
els.search.addEventListener("input", renderList);

document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowUp") { e.preventDefault(); zap(-1); }
  else if (e.key === "ArrowDown") { e.preventDefault(); zap(1); }
  else if (e.key === "Enter" || e.key.toLowerCase() === "m") { toggleDrawer(); }
  else if (e.key === "Escape") { closeDrawer(); }
  else if (/^[0-9]$/.test(e.key)) { handleDigit(e.key); }
});

// Montre le HUD quand on bouge la souris ou touche l'écran, même sans zapper.
["mousemove", "touchstart"].forEach((evt) => {
  document.getElementById("tv").addEventListener(evt, () => {
    if (!els.drawer.classList.contains("open")) showHud();
  });
});

/* ---------------- Démarrage ---------------- */

async function init() {
  try {
    const res = await fetch(PLAYLIST_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    channels = parseM3U(text);

    if (!channels.length) throw new Error("playlist vide");

    renderGenres();
    renderList();
    playIndex(0);
    els.loading.classList.add("hidden");
  } catch (err) {
    els.loading.classList.add("hidden");
    els.playerError.textContent =
      "Impossible de charger la grille de chaînes (" + err.message + "). Vérifie ta connexion ou l'URL de la playlist dans app.js.";
    els.playerError.classList.remove("hidden");
  }
}

init();
