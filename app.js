// Source de la playlist : projet public iptv-org/iptv (licence CC0).
// Tu peux remplacer cette URL par ta propre playlist .m3u si tu veux
// composer ta propre sélection de chaînes.
const PLAYLIST_URL = "https://iptv-org.github.io/iptv/countries/fr.m3u";

const els = {
  status: document.getElementById("status"),
  grid: document.getElementById("grid"),
  empty: document.getElementById("empty"),
  genres: document.getElementById("genres"),
  search: document.getElementById("search"),
  overlay: document.getElementById("overlay"),
  video: document.getElementById("video"),
  chNumber: document.getElementById("ch-number"),
  chName: document.getElementById("ch-name"),
  closeBtn: document.getElementById("close-btn"),
  playerError: document.getElementById("player-error"),
};

let channels = [];
let activeGenre = "Tout";
let hls = null;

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

function uniqueGenres(list) {
  const set = new Set(list.map((c) => c.group));
  return ["Tout", ...Array.from(set).sort((a, b) => a.localeCompare(b))];
}

function renderGenres(list) {
  els.genres.innerHTML = "";
  uniqueGenres(list).forEach((g) => {
    const btn = document.createElement("button");
    btn.className = "genre-pill" + (g === activeGenre ? " active" : "");
    btn.textContent = g;
    btn.addEventListener("click", () => {
      activeGenre = g;
      renderGenres(list);
      applyFilters();
    });
    els.genres.appendChild(btn);
  });
}

function applyFilters() {
  const q = els.search.value.trim().toLowerCase();
  const filtered = channels.filter((c) => {
    const matchesGenre = activeGenre === "Tout" || c.group === activeGenre;
    const matchesQuery = !q || c.name.toLowerCase().includes(q);
    return matchesGenre && matchesQuery;
  });
  renderGrid(filtered);
}

function renderGrid(list) {
  els.grid.innerHTML = "";
  els.empty.classList.toggle("hidden", list.length > 0);

  list.forEach((c) => {
    const tile = document.createElement("button");
    tile.className = "tile";
    tile.setAttribute("aria-label", "Regarder " + c.name);

    const num = String(c.index + 1).padStart(2, "0");

    tile.innerHTML = `
      <div class="tile-top">
        <span class="tile-number">CH ${num}</span>
        <span class="tile-group">${escapeHtml(c.group)}</span>
      </div>
      <div class="tile-logo">
        ${c.logo
          ? `<img src="${escapeHtml(c.logo)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'fallback',textContent:'${escapeHtml(initials(c.name))}'}))">`
          : `<div class="fallback">${escapeHtml(initials(c.name))}</div>`}
      </div>
      <div class="tile-name">${escapeHtml(c.name)}</div>
    `;

    tile.addEventListener("click", () => openPlayer(c));
    els.grid.appendChild(tile);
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

function openPlayer(channel) {
  els.chNumber.textContent = String(channel.index + 1).padStart(2, "0");
  els.chName.textContent = channel.name;
  els.playerError.classList.add("hidden");
  els.overlay.classList.remove("hidden");

  stopPlayback();

  if (Hls.isSupported()) {
    hls = new Hls();
    hls.loadSource(channel.url);
    hls.attachMedia(els.video);
    hls.on(Hls.Events.ERROR, (event, data) => {
      if (data.fatal) showPlayerError();
    });
  } else if (els.video.canPlayType("application/vnd.apple.mpegurl")) {
    els.video.src = channel.url;
  } else {
    showPlayerError();
    return;
  }

  els.video.play().catch(() => {});
}

function showPlayerError() {
  els.playerError.textContent =
    "Ce flux est hors ligne ou inaccessible pour le moment. Les chaînes de cette liste sont des flux publics tiers, certaines ne sont pas toujours disponibles — essaie une autre chaîne.";
  els.playerError.classList.remove("hidden");
}

function stopPlayback() {
  if (hls) {
    hls.destroy();
    hls = null;
  }
  els.video.removeAttribute("src");
  els.video.load();
}

function closePlayer() {
  els.overlay.classList.add("hidden");
  stopPlayback();
}

els.closeBtn.addEventListener("click", closePlayer);
els.overlay.addEventListener("click", (e) => {
  if (e.target === els.overlay) closePlayer();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePlayer();
});
els.search.addEventListener("input", applyFilters);

async function init() {
  try {
    const res = await fetch(PLAYLIST_URL);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    const parsed = parseM3U(text).map((c, i) => ({ ...c, index: i }));
    channels = parsed;
    els.status.textContent = parsed.length + " chaînes";
    renderGenres(channels);
    renderGrid(channels);
  } catch (err) {
    els.status.textContent = "échec du chargement du bouquet";
    els.empty.textContent =
      "Impossible de charger la liste de chaînes (" + err.message + "). Vérifie ta connexion ou l'URL de la playlist dans app.js.";
    els.empty.classList.remove("hidden");
  }
}

init();
