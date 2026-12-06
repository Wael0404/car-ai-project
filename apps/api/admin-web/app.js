// RobiCar admin website: everything about the app, for its owner.
// Plain JavaScript, no outside script (strict CSP). Data from /v1/admin/*,
// admin accounts only. Login with the app's email code.

const API = "/v1";
const REFRESH_KEY = "robicar.admin.refresh";
const THEME_KEY = "robicar.admin.theme";
const PERIOD_KEY = "robicar.admin.days";

/* ------------------------------- Small helpers ------------------------------- */

const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* private window: kept for this visit only */
    }
  },
};

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Every value from the database goes through this before reaching the page. */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const nf = new Intl.NumberFormat("fr-FR");
const int = (n) => nf.format(n ?? 0);
const usd = (n) => `${(n ?? 0).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: n && Math.abs(n) < 0.1 ? 4 : 2 })} $`;
/** Dollars on a chart axis: more decimals for cents. */
const dollars = (v) => (v === 0 ? "0" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: v < 0.1 ? 3 : 2 })} $`);
const dt = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const dtt = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const dayShort = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const debounce = (fn, ms = 300) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
function ago(iso) {
  if (!iso) return "jamais";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  if (s < 30 * 86400) return `il y a ${Math.round(s / 86400)} j`;
  return dt(iso);
}

const REASONS = {
  signup_bonus: "Cadeau de bienvenue",
  ad_reward: "Pub regardée",
  dev_reward: "Pub de test",
  vehicle_analysis: "Analyse d'une voiture",
  price_unlock: "Prix des pièces",
  fuel_update: "Essence ou diesel",
  car_estimate: "Estimation du prix",
  car_ad: "Annonce de vente",
  refund: "Remboursement",
  admin: "Cadeau admin",
};
const reason = (r) => REASONS[r] ?? r;

const SPEC = { READY: ["ok", "✓ Analysée"], PENDING: ["warn", "… En cours"], FAILED: ["bad", "✕ Échec"] };
const LISTING = { DRAFT: ["", "Brouillon"], PUBLISHED: ["ok", "✓ En ligne"], SOLD: ["pri", "Vendue"] };
const STEP = { NONE: ["", "—"], PENDING: ["warn", "… en cours"], READY: ["ok", "✓ prête"], FAILED: ["bad", "✕ échec"] };
const PARTNER = { pending: ["warn", "En attente"], approved: ["ok", "✓ Validé"], paused: ["", "En pause"], rejected: ["bad", "✕ Refusé"] };
const SERVICES = { oil: "Vidange", mechanics: "Mécanique", body: "Carrosserie", tyres: "Pneus", electric: "Électricité", diagnosis: "Diagnostic", aircon: "Climatisation", wash: "Lavage" };
const chip = (map, k) => {
  const [cls, label] = map[k] ?? ["", k];
  return `<span class="chip ${cls}">${esc(label)}</span>`;
};

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
  car: '<path d="M5 17h14v-4.5l-1.8-4.6A2 2 0 0 0 15.3 6.5H8.7a2 2 0 0 0-1.9 1.4L5 12.5z"/><path d="M5 12.5h14"/><circle cx="8" cy="17" r="1.8"/><circle cx="16" cy="17" r="1.8"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>',
  award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5"/>',
  coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/><path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5M15 12H4"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/* ----------------------------------- API ----------------------------------- */

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let access = null;

async function send(path, { method = "GET", body, auth = true } = {}) {
  // The free ngrok address shows a warning page to browsers; this header skips it for API calls.
  const headers = { "ngrok-skip-browser-warning": "1" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth && access) headers.authorization = `Bearer ${access}`;
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new HttpError(0, "Serveur injoignable. Vérifiez votre connexion.");
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) throw new HttpError(res.status, data?.error || `Erreur ${res.status}`, data?.code);
  return data;
}

let refreshing = null;
/** New access token from the stored refresh token (rotated by the server). */
function refresh() {
  const rt = store.get(REFRESH_KEY);
  if (!rt) return Promise.resolve(false);
  if (!refreshing) {
    refreshing = send("/auth/refresh", { method: "POST", body: { refreshToken: rt }, auth: false })
      .then((t) => {
        access = t.accessToken;
        store.set(REFRESH_KEY, t.refreshToken);
        return true;
      })
      .catch((e) => {
        if (e.status === 401) store.set(REFRESH_KEY, null);
        access = null;
        return false;
      })
      .then((ok) => {
        refreshing = null;
        return ok;
      });
  }
  return refreshing;
}

async function api(path, opts) {
  if (!access && !(await refresh())) {
    showLogin();
    throw new HttpError(401, "Session expirée.");
  }
  try {
    return await send(path, opts);
  } catch (e) {
    if (e.status === 401 && (await refresh())) return send(path, opts);
    if (e.status === 401) showLogin();
    throw e;
  }
}

async function logout() {
  const rt = store.get(REFRESH_KEY);
  store.set(REFRESH_KEY, null);
  access = null;
  if (rt) await send("/auth/logout", { method: "POST", body: { refreshToken: rt }, auth: false }).catch(() => {});
  showLogin();
}

/* ---------------------------------- Theme ---------------------------------- */

function applyTheme() {
  const t = store.get(THEME_KEY);
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
function toggleTheme() {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === "dark"
    : window.matchMedia("(prefers-color-scheme: dark)").matches;
  store.set(THEME_KEY, dark ? "light" : "dark");
  applyTheme();
}

/* ---------------------------------- Charts --------------------------------- */

/** A ceiling that reads well on an axis: 1, 2, 2.5, 5 × 10ⁿ. */
function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
/** A bar whose data end (top) is rounded 4px, anchored square on the baseline. */
function bar(x, y, w, h, r = 4) {
  if (h <= 0) return "";
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

/**
 * Day-by-day bars, one series or two stacked (legend shown then). Hover (or
 * tap) a day for its numbers; the same numbers are in a table under it. The
 * drawing is made at the card's real width (drawCharts), so its text keeps
 * its size on a phone and on a wide screen.
 */
const chartSpecs = new Map();
let chartSeq = 0;
function barChart(rows, opts) {
  const { series, fmt = int } = opts;
  const id = `c${++chartSeq}`;
  chartSpecs.set(id, { rows, opts });
  const legend = series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i class="${s.cls}"></i>${esc(s.name)}</span>`).join("")}</div>` : "";
  const table = `<details class="data"><summary>Voir les chiffres</summary><div class="table-wrap"><table><thead><tr><th>Jour</th>${series
    .map((s) => `<th class="r">${esc(s.name)}</th>`)
    .join("")}</tr></thead><tbody>${[...rows]
    .reverse()
    .map((r) => `<tr><td>${esc(dayShort(r.label))}</td>${r.values.map((v) => `<td class="r num">${esc(fmt(v || 0))}</td>`).join("")}</tr>`)
    .join("")}</tbody></table></div></details>`;
  return `${legend}<div class="chart" data-chart="${id}"></div>${table}`;
}
function drawCharts(root = document) {
  for (const el of root.querySelectorAll(".chart[data-chart]")) {
    const spec = chartSpecs.get(el.dataset.chart);
    if (spec) el.innerHTML = svgBars(spec.rows, { ...spec.opts, width: Math.max(240, Math.round(el.clientWidth)) });
  }
}
window.addEventListener("resize", debounce(() => drawCharts(), 150));

function svgBars(rows, { series, fmt = int, height = 190, width }) {
  const W = width;
  const H = height;
  const m = { l: 44, r: 6, t: 10, b: 24 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const total = (r) => r.values.reduce((s, v) => s + (v || 0), 0);
  const top = Math.max(0, ...rows.map(total));
  // Counts: whole numbers on the axis (the middle line too).
  const max = fmt === int ? Math.max(2, Math.ceil(niceMax(top) / 2) * 2) : niceMax(top);
  const slot = pw / Math.max(rows.length, 1);
  const bw = Math.max(2, Math.min(26, slot - 2));
  const y = (v) => m.t + ph - (v / max) * ph;
  let g = "";
  for (const f of [0, 0.5, 1]) {
    const yy = y(max * f);
    g += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}"/><text class="axis" x="${m.l - 6}" y="${yy + 4}" text-anchor="end">${esc(fmt(max * f))}</text>`;
  }
  let bars = "";
  let hits = "";
  rows.forEach((r, i) => {
    const x = m.l + i * slot + (slot - bw) / 2;
    let base = 0;
    const segs = r.values.map((v, k) => ({ v: v || 0, k })).filter((s) => s.v > 0);
    segs.forEach((s, j) => {
      const top = j === segs.length - 1;
      const y0 = y(base + s.v);
      // A 2px surface gap between stacked segments.
      const h = y(base) - y0 - (j > 0 ? 2 : 0);
      bars += `<path class="${series[s.k].cls}" d="${top ? bar(x, y0, bw, h) : `M${x},${y0}h${bw}v${h}h${-bw}Z`}"/>`;
      base += s.v;
    });
    const tip = [`<b>${esc(dayShort(r.label))}</b>`, ...series.map((s, k) => `${esc(s.name)} : ${esc(fmt(r.values[k] || 0))}`)].join("<br>");
    hits += `<rect class="hit" x="${m.l + i * slot}" y="${m.t}" width="${slot}" height="${ph}" data-tip="${esc(tip)}"/>`;
  });
  const lab = (i, anchor) =>
    rows[i] ? `<text class="axis" x="${m.l + i * slot + slot / 2}" y="${H - 6}" text-anchor="${anchor}">${esc(dayShort(rows[i].label))}</text>` : "";
  const xl = lab(0, "start") + (rows.length > 2 ? lab(Math.floor((rows.length - 1) / 2), "middle") : "") + (rows.length > 1 ? lab(rows.length - 1, "end") : "");
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(series.map((s) => s.name).join(", "))} par jour">${g}${bars}${xl}${hits}</svg>`;
}

/** Horizontal bars for a ranking (top car makes). */
function hbars(items) {
  if (!items.length) return `<p class="empty">Pas encore de données.</p>`;
  const max = Math.max(...items.map((i) => i.n), 1);
  return `<div class="hbars">${items
    .map((i) => `<div class="hbar"><span>${esc(i.label)}</span><div class="track"><div class="fill" data-w="${(i.n / max) * 100}"></div></div><b class="num">${int(i.n)}</b></div>`)
    .join("")}</div>`;
}
/** Widths set through the DOM: the CSP allows no style attribute in markup. */
function sizeBars(root) {
  for (const el of root.querySelectorAll(".fill[data-w]")) el.style.width = `${Math.max(2, Number(el.dataset.w))}%`;
}

// One tooltip for every chart: hover with a mouse, tap on a phone.
const tooltip = document.getElementById("tooltip");
function showTip(target, x, y) {
  tooltip.innerHTML = target.dataset.tip; // built from escaped values only
  tooltip.hidden = false;
  const r = tooltip.getBoundingClientRect();
  tooltip.style.left = `${Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 12))}px`;
  tooltip.style.top = `${Math.max(8, y - r.height - 12)}px`;
}
document.addEventListener("pointermove", (e) => {
  const t = e.target.closest?.(".hit");
  if (t) showTip(t, e.clientX, e.clientY);
  else tooltip.hidden = true;
});
document.addEventListener("pointerdown", (e) => {
  const t = e.target.closest?.(".hit");
  if (t) showTip(t, e.clientX, e.clientY);
});

/* ---------------------------------- Shell ---------------------------------- */

const app = document.getElementById("app");
let me = null;
let pendingGarages = 0;

const PAGES = [
  { id: "", label: "Vue d'ensemble", icon: "grid", render: pageOverview },
  { id: "users", label: "Utilisateurs", icon: "users", render: pageUsers },
  { id: "vehicles", label: "Voitures", icon: "car", render: pageVehicles },
  { id: "listings", label: "Annonces", icon: "tag", render: pageListings },
  { id: "garages", label: "Garages partenaires", icon: "award", render: pageGarages },
  { id: "tokens", label: "Jetons et pubs", icon: "coin", render: pageTokens },
  { id: "ai", label: "Coûts IA", icon: "spark", render: pageAi },
  { id: "system", label: "Système", icon: "server", render: pageSystem },
];

function renderShell() {
  app.innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand"><img src="robi.png" width="34" height="34" alt=""><div><b>RobiCar</b><span>Administration</span></div></div>
      <nav class="nav" aria-label="Menu">${PAGES.map(
        (p) => `<a href="#/${p.id}" data-page="${p.id}">${icon(p.icon)}<span class="label">${esc(p.label)}</span>${p.id === "garages" ? '<span class="badge" data-pending hidden></span>' : ""}</a>`,
      ).join("")}</nav>
      <div class="side-foot">
        <span class="who">${esc(me?.email ?? "")}</span>
        <button class="btn sm" data-act="theme" title="Clair / sombre" aria-label="Clair ou sombre">${icon("moon")}</button>
        <button class="btn sm" data-act="logout" title="Se déconnecter" aria-label="Se déconnecter">${icon("out")}</button>
      </div>
    </aside>
    <main class="main" id="main" tabindex="-1"></main>
  </div>`;
  app.querySelector('[data-act="theme"]').addEventListener("click", toggleTheme);
  app.querySelector('[data-act="logout"]').addEventListener("click", logout);
  updatePendingBadge();
}

function updatePendingBadge() {
  const b = app.querySelector("[data-pending]");
  if (!b) return;
  b.hidden = pendingGarages === 0;
  b.textContent = String(pendingGarages);
}

let renderSeq = 0;
/** The page for the address after "#/": "users", "users/<id>"… */
async function route() {
  if (!document.getElementById("main")) return;
  const [id = "", ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  const page = PAGES.find((p) => p.id === id) ?? PAGES[0];
  for (const a of app.querySelectorAll(".nav a")) a.classList.toggle("on", a.dataset.page === page.id);
  // On a phone the menu scrolls sideways: keep the current page in sight.
  app.querySelector(".nav a.on")?.scrollIntoView({ inline: "center", block: "nearest" });
  const main = document.getElementById("main");
  const seq = ++renderSeq;
  chartSpecs.clear();
  const live = () => seq === renderSeq;
  main.innerHTML = `<div class="page-head"><h1>${esc(page.label)}</h1></div><div class="card"><p class="muted">Chargement…</p></div>`;
  try {
    await page.render(main, rest, live);
    if (live()) drawCharts(main);
  } catch (e) {
    if (live() && e.status !== 401) main.innerHTML = `<div class="page-head"><h1>${esc(page.label)}</h1></div><div class="card"><p class="err">${esc(e.message)}</p><button class="btn" data-retry>Réessayer</button></div>`;
    main.querySelector("[data-retry]")?.addEventListener("click", route);
  }
}
window.addEventListener("hashchange", route);

const period = () => Number(store.get(PERIOD_KEY)) || 30;
function periodSeg() {
  return `<div class="seg" role="group" aria-label="Période">${[7, 30, 90].map((d) => `<button data-days="${d}" class="${period() === d ? "on" : ""}">${d} j</button>`).join("")}</div>`;
}
function bindPeriod(main) {
  for (const b of main.querySelectorAll("[data-days]"))
    b.addEventListener("click", () => {
      store.set(PERIOD_KEY, b.dataset.days);
      route();
    });
}
const kpi = (label, value, sub, cls = "") => `<div class="card kpi"><span class="label">${esc(label)}</span><span class="value ${cls}">${value}</span>${sub ? `<span class="sub">${sub}</span>` : ""}</div>`;
const pager = (total, offset, limit) =>
  total > limit
    ? `<div class="pager"><span>${int(offset + 1)}–${int(Math.min(total, offset + limit))} sur ${int(total)}</span><button class="btn sm" data-prev ${offset === 0 ? "disabled" : ""}>Précédent</button><button class="btn sm" data-next ${offset + limit >= total ? "disabled" : ""}>Suivant</button></div>`
    : total > 0
      ? `<div class="pager">${int(total)} au total</div>`
      : "";
function bindPager(root, onPage) {
  root.querySelector("[data-prev]")?.addEventListener("click", () => onPage(-1));
  root.querySelector("[data-next]")?.addEventListener("click", () => onPage(1));
}
const userLink = (id, email) => `<a href="#/users/${esc(id)}">${esc(email)}</a>`;
function linkRows(root) {
  for (const tr of root.querySelectorAll("tr[data-href]")) tr.addEventListener("click", (e) => {
    if (!e.target.closest("a, button")) location.hash = tr.dataset.href;
  });
}

/* ------------------------------- Vue d'ensemble ----------------------------- */

async function pageOverview(main, _rest, live) {
  const d = await api(`/admin/overview?days=${period()}`);
  if (!live()) return;
  pendingGarages = d.partners.pending;
  updatePendingBadge();
  const s = d.series;
  const sum = (k) => s.reduce((t, r) => t + r[k], 0);
  main.innerHTML = `
    <div class="page-head"><h1>Vue d'ensemble</h1>${periodSeg()}</div>
    ${
      d.config.devRewards
        ? `<div class="banner"><span>⚠️</span><div><b>Mode test.</b> Le serveur donne les jetons des pubs de test et l'appli montre les pubs de test de Google : rien n'est encore gagné. Au lancement sur le Play Store, passez le serveur en production.</div></div>`
        : ""
    }
    ${
      d.partners.pending > 0
        ? `<a class="banner info" href="#/garages"><span>🔔</span><div><b>${int(d.partners.pending)} ${d.partners.pending > 1 ? "garages attendent" : "garage attend"} votre réponse.</b> Ouvrez « Garages partenaires » pour accepter ou refuser.</div></a>`
        : ""
    }
    <div class="grid kpis">
      ${kpi("Utilisateurs", int(d.users.total), `+${int(d.users.new)} sur ${d.days} j · ${int(d.users.active7)} actifs (7 j)`)}
      ${kpi("Voitures", int(d.vehicles.total), `${int(d.vehicles.ready)} analysées · ${int(d.vehicles.pending)} en cours · ${int(d.vehicles.failed)} en échec`)}
      ${kpi("Points de la semaine", int(d.checkins.total), `${int(d.checkins.period)} sur ${d.days} j · ${int(d.maintenanceRecords)} entretiens notés`)}
      ${kpi("Annonces en ligne", int(d.listings.published), `${int(d.listings.draft)} brouillons · ${int(d.listings.sold)} vendues · ${int(d.listings.views)} vues`)}
      ${kpi("Garages partenaires", int(d.partners.approved), `${int(d.partners.pending)} en attente · ${int(d.partners.leads)} contacts`)}
      ${kpi("Coût Claude", usd(d.ai.costUsd), `aujourd'hui ${usd(d.ai.todayUsd)} · ${int(d.ai.runs)} appels`)}
      ${kpi("Pubs regardées", int(d.ads.real + d.ads.test), `${int(d.ads.real)} réelles · ${int(d.ads.test)} de test`)}
      ${kpi("Résultat estimé", usd(d.ads.marginUsd), `pubs ${usd(d.ads.revenueUsd)} (estimation ${esc(d.config.ecpmUsd)} $ / 1 000)`, d.ads.marginUsd < 0 ? "bad" : "good")}
      ${kpi("Jetons en circulation", int(d.tokens.balance), `+${int(d.tokens.earned)} gagnés · −${int(d.tokens.spent)} utilisés`)}
    </div>
    <div class="grid two">
      <div class="card"><div class="card-head"><h2>Nouveaux utilisateurs</h2><span class="chart-total">${int(sum("newUsers"))}</span></div>${barChart(
        s.map((r) => ({ label: r.day, values: [r.newUsers] })),
        { series: [{ name: "Inscriptions", cls: "s1" }] },
      )}</div>
      <div class="card"><div class="card-head"><h2>Points de la semaine saisis</h2><span class="chart-total">${int(sum("checkins"))}</span></div>${barChart(
        s.map((r) => ({ label: r.day, values: [r.checkins] })),
        { series: [{ name: "Points", cls: "s1" }] },
      )}</div>
      <div class="card"><div class="card-head"><h2>Coût Claude par jour</h2><span class="chart-total">${usd(sum("aiCostUsd"))}</span></div>${barChart(
        s.map((r) => ({ label: r.day, values: [r.aiCostUsd] })),
        { series: [{ name: "Coût", cls: "s1" }], fmt: dollars },
      )}</div>
      <div class="card"><div class="card-head"><h2>Pubs regardées</h2><span class="chart-total">${int(sum("adsReal") + sum("adsTest"))}</span></div>${barChart(
        s.map((r) => ({ label: r.day, values: [r.adsReal, r.adsTest] })),
        { series: [{ name: "Réelles", cls: "s1" }, { name: "De test", cls: "s2" }] },
      )}</div>
    </div>
    <div class="grid two">
      <div class="card"><div class="card-head"><h2>Clients qui coûtent le plus (Claude)</h2><a class="small" href="#/users" data-sort-link="cost">Tous</a></div>${topList(d.topCost, (u) => usd(u.aiCostUsd), (u) => `${int(u.aiCalls)} appels · résultat ${usd(u.marginUsd)}`)}</div>
      <div class="card"><div class="card-head"><h2>Clients qui regardent le plus de pubs</h2><a class="small" href="#/users" data-sort-link="ads">Tous</a></div>${topList(d.topAds, (u) => int(u.adsReal + u.adsTest), (u) => `${int(u.adsReal)} réelles · AdMob ${usd(u.adRevenueUsd)}`)}</div>
    </div>
    <div class="grid two">
      <div class="card"><h2>Marques les plus suivies</h2>${hbars(d.vehicles.topMakes.map((m) => ({ label: m.make, n: m.n })))}</div>
      <div class="card"><div class="card-head"><h2>Activité récente</h2><a href="#/tokens" class="small">Tout voir</a></div><div class="feed">${
        d.recent.length
          ? d.recent
              .map(
                (r) =>
                  `<div class="item"><span class="num ${r.delta > 0 ? "pos" : "neg"}">${r.delta > 0 ? "+" : ""}${int(r.delta)}</span><div class="what">${esc(reason(r.reason))}<span class="muted">${esc(r.email)} · ${esc(ago(r.date))}</span></div><a class="small" href="#/users/${esc(r.userId)}">Voir</a></div>`,
              )
              .join("")
          : `<p class="empty">Rien pour l'instant.</p>`
      }</div></div>
    </div>`;
  bindPeriod(main);
  sizeBars(main);
  for (const l of main.querySelectorAll("[data-sort-link]"))
    l.addEventListener("click", () => {
      userQuery.sort = l.dataset.sortLink;
      userQuery.offset = 0;
    });
}

/** A short ranking of owners, each line opening their page. */
function topList(users, value, sub) {
  if (!users.length) return `<p class="empty">Rien pour l'instant.</p>`;
  return `<div class="feed">${users
    .map((u) => `<div class="item"><div class="what"><a href="#/users/${esc(u.id)}">${esc(u.email)}</a><span class="muted">${esc(sub(u))}</span></div><b class="num">${esc(value(u))}</b></div>`)
    .join("")}</div>`;
}

/* -------------------------------- Utilisateurs ------------------------------ */

const USER_SORTS = [
  ["recent", "Plus récents"],
  ["cost", "Coût Claude"],
  ["ads", "Pubs regardées"],
  ["margin", "Résultat (pertes d'abord)"],
  ["tokens", "Jetons utilisés"],
  ["seen", "Dernière visite"],
];
const userQuery = { q: "", offset: 0, sort: "recent" };
const money = (n) => `<span class="num ${n < 0 ? "neg-money" : n > 0 ? "pos" : ""}">${usd(n)}</span>`;

async function pageUsers(main, rest, live) {
  if (rest[0]) return pageUser(main, rest[0], live);
  const limit = 50;
  const draw = async () => {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(userQuery.offset), sort: userQuery.sort });
    if (userQuery.q) qs.set("q", userQuery.q);
    const d = await api(`/admin/users?${qs}`);
    if (!live()) return;
    main.querySelector("[data-ecpm]").textContent = `AdMob estimé à ${d.ecpmUsd} $ pour 1 000 pubs réelles (réglable dans « Jetons et pubs »).`;
    const box = main.querySelector("[data-list]");
    box.innerHTML = d.users.length
      ? `<div class="table-wrap"><table><thead><tr><th>Client</th><th class="r">Coût Claude</th><th class="r">Pubs</th><th class="r">AdMob estimé</th><th class="r">Résultat</th><th class="r">Jetons</th><th class="r">Voitures</th><th class="r">Points</th><th>Dernière visite</th></tr></thead><tbody>${d.users
          .map(
            (u) =>
              `<tr class="link" data-href="#/users/${esc(u.id)}">
                <td>${userLink(u.id, u.email)}<div class="small muted">inscrit le ${esc(dt(u.createdAt))}</div></td>
                <td class="r num">${usd(u.aiCostUsd)}<div class="small muted">${int(u.aiCalls)} appels</div></td>
                <td class="r num">${int(u.adsReal + u.adsTest)}<div class="small muted">${int(u.adsReal)} réelles</div></td>
                <td class="r">${money(u.adRevenueUsd)}${u.adsTest ? `<div class="small muted">si réelles ${esc(usd(u.adRevenueIfRealUsd))}</div>` : ""}</td>
                <td class="r">${money(u.marginUsd)}</td>
                <td class="r num">${int(u.credits)}<div class="small muted">−${int(u.tokensSpent)} utilisés</div></td>
                <td class="r num">${int(u.vehicles)}</td>
                <td class="r num">${int(u.checkins)}</td>
                <td>${esc(ago(u.lastSeen))}</td>
              </tr>`,
          )
          .join("")}</tbody></table></div>${pager(d.total, userQuery.offset, limit)}`
      : `<p class="empty">Aucun compte trouvé.</p>`;
    linkRows(box);
    bindPager(box, (dir) => {
      userQuery.offset = Math.max(0, userQuery.offset + dir * limit);
      draw();
    });
  };
  main.innerHTML = `<div class="page-head"><h1>Utilisateurs</h1></div>
    <div class="card">
      <div class="toolbar">
        <input class="input" type="search" placeholder="Chercher un email…" value="${esc(userQuery.q)}" aria-label="Chercher un email" data-q>
        <label class="small muted">Trier par <select class="input" data-sort aria-label="Trier par">${USER_SORTS.map(
          ([v, l]) => `<option value="${v}" ${userQuery.sort === v ? "selected" : ""}>${esc(l)}</option>`,
        ).join("")}</select></label>
      </div>
      <p class="small muted" data-ecpm></p>
      <div data-list><p class="muted">Chargement…</p></div>
    </div>`;
  main.querySelector("[data-q]").addEventListener(
    "input",
    debounce((e) => {
      userQuery.q = e.target.value.trim();
      userQuery.offset = 0;
      draw();
    }),
  );
  main.querySelector("[data-sort]").addEventListener("change", (e) => {
    userQuery.sort = e.target.value;
    userQuery.offset = 0;
    draw();
  });
  await draw();
}

async function pageUser(main, id, live) {
  const d = await api(`/admin/users/${encodeURIComponent(id)}`);
  if (!live()) return;
  const u = d.user;
  const sum = (k) => d.daily.reduce((t, r) => t + r[k], 0);
  main.innerHTML = `
    <div class="page-head"><a href="#/users" class="btn sm">← Utilisateurs</a><h1>${esc(u.email)}</h1></div>
    <div class="grid kpis">
      ${kpi("Coût Claude", usd(u.aiCostUsd), `${int(u.aiCalls)} appels · ${int(u.aiSearches)} recherches web`)}
      ${kpi("Pubs regardées", int(u.adsReal + u.adsTest), `${int(u.adsReal)} réelles · ${int(u.adsTest)} de test`)}
      ${kpi("AdMob estimé", usd(u.adRevenueUsd), u.adsTest ? `si les pubs de test étaient réelles : ${esc(usd(u.adRevenueIfRealUsd))}` : `à ${esc(d.ecpmUsd)} $ pour 1 000 pubs`)}
      ${kpi("Résultat", usd(u.marginUsd), "AdMob estimé − coût Claude", u.marginUsd < 0 ? "bad" : "good")}
      ${kpi("Jetons", `<span data-credits>${int(u.credits)}</span>`, `+${int(u.tokensEarned)} gagnés · −${int(u.tokensSpent)} utilisés`)}
      ${kpi("Inscrit le", esc(dt(u.createdAt)), `dernière visite ${esc(ago(u.lastSeen))}`)}
      ${kpi("Voitures", int(u.vehicles), `${int(u.checkins)} points de la semaine`)}
      ${kpi("Annonces et garages", int(u.listings), `${int(u.garageContacts)} contacts avec des garages partenaires`)}
    </div>
    <div class="grid two">
      <div class="card"><div class="card-head"><h2>Pubs regardées (30 j)</h2><span class="chart-total">${int(sum("adsReal") + sum("adsTest"))}</span></div>${barChart(
        d.daily.map((r) => ({ label: r.day, values: [r.adsReal, r.adsTest] })),
        { series: [{ name: "Réelles", cls: "s1" }, { name: "De test", cls: "s2" }], height: 160 },
      )}</div>
      <div class="card"><div class="card-head"><h2>Coût Claude (30 j)</h2><span class="chart-total">${usd(sum("aiCostUsd"))}</span></div>${barChart(
        d.daily.map((r) => ({ label: r.day, values: [r.aiCostUsd] })),
        { series: [{ name: "Coût", cls: "s1" }], height: 160, fmt: dollars },
      )}</div>
    </div>
    <div class="card"><h2>Ce que ses actions ont coûté en Claude</h2>${
      d.aiByTask.length
        ? `<div class="table-wrap"><table><thead><tr><th>Tâche</th><th class="r">Fois</th><th class="r">Recherches web</th><th class="r">Coût</th></tr></thead><tbody>${d.aiByTask
            .map((k) => `<tr><td>${esc(TASKS[k.task] ?? k.task)}</td><td class="r num">${int(k.runs)}</td><td class="r num">${int(k.searches)}</td><td class="r num"><b>${usd(k.costUsd)}</b></td></tr>`)
            .join("")}</tbody></table></div>`
        : `<p class="empty">Aucun coût enregistré pour ce compte (les coûts sont rattachés aux comptes depuis le 6 décembre 2026 ; un résultat déjà trouvé pour un autre compte ne coûte rien).</p>`
    }</div>
    <div class="card"><h2>Offrir des jetons</h2><div class="toolbar"><input class="input" type="number" min="1" max="100" value="5" aria-label="Nombre de jetons" data-amount><button class="btn primary" data-gift>Offrir</button><span class="small muted" data-gift-note>Noté « Cadeau admin » dans son historique.</span></div></div>
    <div class="card"><h2>Voitures</h2>${
      d.vehicles.length
        ? `<div class="table-wrap"><table><thead><tr><th>Voiture</th><th>VIN</th><th>Analyse</th><th class="r">Km</th><th class="r">Points</th><th class="r">Entretiens</th><th>Ajoutée</th></tr></thead><tbody>${d.vehicles
            .map(
              (v) =>
                `<tr><td><span class="dot" data-color="${esc(v.color)}"></span>${esc(v.name || "—")}</td><td class="mono">${esc(v.vin)}</td><td>${chip(SPEC, v.status)}</td><td class="r num">${v.mileageKm != null ? int(v.mileageKm) : "—"}</td><td class="r num">${int(v.checkins)}</td><td class="r num">${int(v.services)}</td><td>${esc(dt(v.createdAt))}</td></tr>`,
            )
            .join("")}</tbody></table></div>`
        : `<p class="empty">Aucune voiture.</p>`
    }</div>
    ${
      d.listings.length
        ? `<div class="card"><h2>Annonces</h2><div class="table-wrap"><table><thead><tr><th>Voiture</th><th class="r">Prix</th><th class="r">Vues</th><th>Statut</th><th>Créée</th></tr></thead><tbody>${d.listings
            .map(
              (l) =>
                `<tr><td>${esc([l.carMake, l.carModel, l.carYear].filter(Boolean).join(" ") || "—")}</td><td class="r num">${l.priceTnd != null ? `${int(l.priceTnd)} DT` : "—"}</td><td class="r num">${int(l.views)}</td><td>${chip(LISTING, l.status)}</td><td>${esc(dt(l.createdAt))}</td></tr>`,
            )
            .join("")}</tbody></table></div></div>`
        : ""
    }
    ${
      d.garageContacts.length || d.applications.length
        ? `<div class="grid two">
            ${d.garageContacts.length ? `<div class="card"><h2>Garages partenaires contactés</h2><div class="feed">${d.garageContacts.map((g) => `<div class="item"><div class="what">${esc(g.name)}</div><b class="num">${int(g.count)}</b></div>`).join("")}</div></div>` : ""}
            ${d.applications.length ? `<div class="card"><h2>Demandes « Devenir partenaire »</h2><div class="feed">${d.applications.map((a) => `<div class="item"><div class="what">${esc(a.name)}<span class="muted">${esc(a.city)} · ${esc(dt(a.createdAt))}</span></div>${chip(PARTNER, a.status)}</div>`).join("")}</div></div>` : ""}
          </div>`
        : ""
    }
    <div class="card"><h2>Historique des jetons</h2>${ledgerTable(d.credits.map((c) => ({ ...c, date: c.createdAt })), false)}</div>`;
  colorDots(main);
  const amount = main.querySelector("[data-amount]");
  const giftBtn = main.querySelector("[data-gift]");
  const note = main.querySelector("[data-gift-note]");
  giftBtn.addEventListener("click", async () => {
    const n = Math.round(Number(amount.value));
    if (!(n >= 1 && n <= 100)) {
      note.textContent = "Entre 1 et 100 jetons.";
      return;
    }
    giftBtn.disabled = true;
    try {
      const r = await api(`/admin/users/${encodeURIComponent(id)}/credits`, { method: "POST", body: { amount: n } });
      main.querySelector("[data-credits]").textContent = int(r.credits);
      note.textContent = `✓ ${n} jetons offerts.`;
    } catch (e) {
      note.textContent = e.message;
    } finally {
      giftBtn.disabled = false;
    }
  });
}

/** Paint colors set through the DOM (no style attribute in markup). */
function colorDots(root) {
  for (const el of root.querySelectorAll(".dot[data-color]")) if (/^#[0-9a-f]{6}$/i.test(el.dataset.color)) el.style.background = el.dataset.color;
}

function ledgerTable(rows, withUser) {
  if (!rows.length) return `<p class="empty">Aucun mouvement.</p>`;
  return `<div class="table-wrap"><table><thead><tr><th>Date</th>${withUser ? "<th>Compte</th>" : ""}<th>Raison</th><th class="r">Jetons</th><th class="r">Solde</th></tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr><td>${esc(dtt(r.date))}</td>${withUser ? `<td>${userLink(r.userId, r.email)}</td>` : ""}<td>${esc(reason(r.reason))}</td><td class="r num ${r.delta > 0 ? "pos" : "neg"}">${r.delta > 0 ? "+" : ""}${int(r.delta)}</td><td class="r num">${int(r.balance)}</td></tr>`,
    )
    .join("")}</tbody></table></div>`;
}

/* ---------------------------------- Voitures -------------------------------- */

const vehicleQuery = { q: "", status: "", offset: 0 };
async function pageVehicles(main, _rest, live) {
  const limit = 50;
  const draw = async () => {
    const qs = new URLSearchParams({ limit: String(limit), offset: String(vehicleQuery.offset) });
    if (vehicleQuery.q) qs.set("q", vehicleQuery.q);
    if (vehicleQuery.status) qs.set("status", vehicleQuery.status);
    const d = await api(`/admin/vehicles?${qs}`);
    if (!live()) return;
    const box = main.querySelector("[data-list]");
    box.innerHTML = d.vehicles.length
      ? `<div class="table-wrap"><table><thead><tr><th>Voiture</th><th>VIN</th><th>Analyse</th><th class="r">Km</th><th class="r">Points</th><th class="r">Entretiens</th><th>Propriétaire</th><th>Ajoutée</th></tr></thead><tbody>${d.vehicles
          .map(
            (v) =>
              `<tr><td><span class="dot" data-color="${esc(v.color)}"></span>${esc([v.make, v.model, v.year].filter(Boolean).join(" ") || "—")}${v.nickname ? `<div class="small muted">« ${esc(v.nickname)} »</div>` : ""}</td><td class="mono">${esc(v.vin)}</td><td>${chip(SPEC, v.status)}${
                v.status === "FAILED" && v.error ? `<div class="small err">${esc(String(v.error).slice(0, 120))}</div>` : ""
              }</td><td class="r num">${v.mileageKm != null ? int(v.mileageKm) : "—"}</td><td class="r num">${int(v.checkins)}</td><td class="r num">${int(v.services)}</td><td>${userLink(v.ownerId, v.ownerEmail)}</td><td>${esc(dt(v.createdAt))}</td></tr>`,
          )
          .join("")}</tbody></table></div>${pager(d.total, vehicleQuery.offset, limit)}`
      : `<p class="empty">Aucune voiture.</p>`;
    colorDots(box);
    bindPager(box, (dir) => {
      vehicleQuery.offset = Math.max(0, vehicleQuery.offset + dir * limit);
      draw();
    });
  };
  const seg = [
    ["", "Toutes"],
    ["READY", "Analysées"],
    ["PENDING", "En cours"],
    ["FAILED", "En échec"],
  ];
  main.innerHTML = `<div class="page-head"><h1>Voitures</h1></div>
    <div class="card"><div class="toolbar"><div class="seg" role="group" aria-label="Analyse">${seg
      .map(([v, l]) => `<button data-status="${v}" class="${vehicleQuery.status === v ? "on" : ""}">${l}</button>`)
      .join("")}</div><input class="input" type="search" placeholder="Marque, modèle, VIN, email…" value="${esc(vehicleQuery.q)}" aria-label="Chercher une voiture" data-q></div><div data-list><p class="muted">Chargement…</p></div></div>`;
  for (const b of main.querySelectorAll("[data-status]"))
    b.addEventListener("click", () => {
      vehicleQuery.status = b.dataset.status;
      vehicleQuery.offset = 0;
      for (const x of main.querySelectorAll("[data-status]")) x.classList.toggle("on", x === b);
      draw();
    });
  main.querySelector("[data-q]").addEventListener(
    "input",
    debounce((e) => {
      vehicleQuery.q = e.target.value.trim();
      vehicleQuery.offset = 0;
      draw();
    }),
  );
  await draw();
}

/* ---------------------------------- Annonces -------------------------------- */

const listingQuery = { status: "", offset: 0 };
async function pageListings(main, _rest, live) {
  const limit = 50;
  const draw = async () => {
    const d = await api(`/admin/listings?limit=${limit}&offset=${listingQuery.offset}${listingQuery.status ? `&status=${listingQuery.status}` : ""}`);
    if (!live()) return;
    const box = main.querySelector("[data-list]");
    box.innerHTML = d.listings.length
      ? `<div class="table-wrap"><table><thead><tr><th>Voiture</th><th class="r">Prix</th><th>Ville</th><th class="r">Km</th><th class="r">Photos</th><th class="r">Vues</th><th>Statut</th><th>Estimation</th><th>Annonce</th><th>Vendeur</th><th>Mise à jour</th></tr></thead><tbody>${d.listings
          .map(
            (l) =>
              `<tr><td>${esc([l.carMake, l.carModel, l.carYear].filter(Boolean).join(" ") || "—")}${l.title ? `<div class="small muted">${esc(l.title.slice(0, 70))}</div>` : ""}</td><td class="r num">${l.priceTnd != null ? `${int(l.priceTnd)} DT` : "—"}</td><td>${esc(l.city ?? "—")}</td><td class="r num">${l.mileageKm != null ? int(l.mileageKm) : "—"}</td><td class="r num">${int(l.photos)}</td><td class="r num">${int(l.views)}</td><td>${chip(LISTING, l.status)}</td><td>${chip(STEP, l.estimateStatus)}</td><td>${chip(STEP, l.adStatus)}</td><td>${userLink(l.ownerId, l.ownerEmail)}</td><td>${esc(dt(l.soldAt ?? l.publishedAt ?? l.createdAt))}</td></tr>`,
          )
          .join("")}</tbody></table></div>${pager(d.total, listingQuery.offset, limit)}`
      : `<p class="empty">Aucune annonce.</p>`;
    bindPager(box, (dir) => {
      listingQuery.offset = Math.max(0, listingQuery.offset + dir * limit);
      draw();
    });
  };
  const seg = [
    ["", "Toutes"],
    ["PUBLISHED", "En ligne"],
    ["DRAFT", "Brouillons"],
    ["SOLD", "Vendues"],
  ];
  main.innerHTML = `<div class="page-head"><h1>Annonces de vente</h1></div>
    <div class="card"><div class="toolbar"><div class="seg" role="group" aria-label="Statut">${seg
      .map(([v, l]) => `<button data-status="${v}" class="${listingQuery.status === v ? "on" : ""}">${l}</button>`)
      .join("")}</div></div><div data-list><p class="muted">Chargement…</p></div></div>`;
  for (const b of main.querySelectorAll("[data-status]"))
    b.addEventListener("click", () => {
      listingQuery.status = b.dataset.status;
      listingQuery.offset = 0;
      for (const x of main.querySelectorAll("[data-status]")) x.classList.toggle("on", x === b);
      draw();
    });
  await draw();
}

/* ----------------------------- Garages partenaires -------------------------- */

let garageTab = "pending";
async function pageGarages(main, _rest, live) {
  const tabs = [
    ["pending", "En attente"],
    ["approved", "Validés"],
    ["paused", "En pause"],
    ["rejected", "Refusés"],
  ];
  main.innerHTML = `<div class="page-head"><h1>Garages partenaires</h1><div class="seg" role="group" aria-label="Statut">${tabs
    .map(([v, l]) => `<button data-tab="${v}" class="${garageTab === v ? "on" : ""}">${l}</button>`)
    .join("")}</div></div><div class="grid two" data-list><div class="card"><p class="muted">Chargement…</p></div></div>`;
  for (const b of main.querySelectorAll("[data-tab]"))
    b.addEventListener("click", () => {
      garageTab = b.dataset.tab;
      route();
    });
  const d = await api(`/admin/partners?status=${garageTab}`);
  if (!live()) return;
  if (garageTab === "pending") {
    pendingGarages = d.garages.length;
    updatePendingBadge();
  }
  const box = main.querySelector("[data-list]");
  if (!d.garages.length) {
    box.innerHTML = `<div class="card"><p class="empty">Aucun garage ici.</p></div>`;
    return;
  }
  box.innerHTML = d.garages
    .map((g) => {
      const l = g.leads30d || {};
      return `<div class="card garage" data-id="${esc(g.id)}">
        <div class="card-head"><h2>${esc(g.name)}</h2>${chip(PARTNER, g.status)}</div>
        <div class="offer">${esc(g.offer)}</div>
        <dl class="kv">
          <dt>Adresse</dt><dd>${esc(g.address)}, ${esc(g.city)}${g.lat == null ? ' <span class="small muted">(sans position GPS)</span>' : ""}</dd>
          <dt>Téléphone</dt><dd><a href="tel:${esc(g.phone)}">${esc(g.phone)}</a>${g.whatsapp ? ` · WhatsApp ${esc(g.whatsapp)}` : ""}</dd>
          ${g.contactName ? `<dt>Contact</dt><dd>${esc(g.contactName)}</dd>` : ""}
          <dt>Services</dt><dd>${esc(g.services.map((s) => SERVICES[s] ?? s).join(" · "))}</dd>
          ${g.hours ? `<dt>Horaires</dt><dd>${esc(g.hours)}</dd>` : ""}
          ${g.description ? `<dt>Le garage</dt><dd>${esc(g.description)}</dd>` : ""}
          <dt>Demande</dt><dd>${esc(dt(g.createdAt))}${g.approvedAt ? ` · validé le ${esc(dt(g.approvedAt))}` : ""}</dd>
          ${g.adminNote ? `<dt>Raison</dt><dd>${esc(g.adminNote)}</dd>` : ""}
          <dt>Contacts</dt><dd>${int(g.leadsTotal)} en tout · 30 j : ${int(l.call ?? 0)} appels, ${int(l.whatsapp ?? 0)} WhatsApp, ${int(l.route ?? 0)} itinéraires, ${int(l.coupon ?? 0)} coupons</dd>
        </dl>
        <div class="actions">
          ${g.status !== "approved" ? `<button class="btn primary" data-set="approved">${g.status === "paused" ? "Réactiver" : "Valider"}</button>` : `<button class="btn" data-set="paused">Mettre en pause</button>`}
          ${g.status === "pending" ? `<button class="btn danger" data-refuse>Refuser</button>` : ""}
        </div>
        ${
          g.status === "pending"
            ? `<div class="refuse" data-refuse-form hidden><textarea class="input" rows="2" maxlength="300" placeholder="Raison du refus, envoyée au garage (facultatif)" aria-label="Raison du refus" data-reason></textarea><button class="btn danger" data-confirm-refuse>Confirmer le refus</button></div>`
            : ""
        }
        ${g.status === "pending" ? `<p class="small muted">Le garage reçoit un email avec votre réponse.</p>` : ""}
        ${
          g.status === "approved"
            ? `<div class="toolbar"><input class="input" placeholder="Coupon lu par le garage (ROBI-…)" aria-label="Coupon" maxlength="14" data-coupon><button class="btn" data-check>Vérifier</button></div><p class="small" data-coupon-note></p>`
            : ""
        }
      </div>`;
    })
    .join("");
  for (const card of box.querySelectorAll(".garage")) {
    const id = card.dataset.id;
    for (const b of card.querySelectorAll("[data-set]"))
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await api(`/admin/partners/${encodeURIComponent(id)}`, { method: "PATCH", body: { status: b.dataset.set } });
          route();
        } catch (e) {
          b.disabled = false;
          alertIn(card, e.message);
        }
      });
    card.querySelector("[data-refuse]")?.addEventListener("click", () => {
      const form = card.querySelector("[data-refuse-form]");
      form.hidden = !form.hidden;
      if (!form.hidden) form.querySelector("[data-reason]").focus();
    });
    card.querySelector("[data-confirm-refuse]")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const reason = card.querySelector("[data-reason]").value.trim();
      try {
        await api(`/admin/partners/${encodeURIComponent(id)}`, { method: "PATCH", body: { status: "rejected", adminNote: reason || null } });
        route();
      } catch (err) {
        e.target.disabled = false;
        alertIn(card, err.message);
      }
    });
    card.querySelector("[data-check]")?.addEventListener("click", async () => {
      const code = card.querySelector("[data-coupon]").value.trim();
      const note = card.querySelector("[data-coupon-note]");
      if (code.length < 4) return;
      try {
        const r = await api(`/admin/partners/${encodeURIComponent(id)}/coupons/${encodeURIComponent(code)}`);
        note.textContent = r.valid ? `✓ Coupon valide (affiché le ${dt(r.firstShown)}).` : "✕ Ce coupon n'a pas été affiché pour ce garage.";
      } catch (e) {
        note.textContent = e.message;
      }
    });
  }
}
function alertIn(root, msg) {
  let p = root.querySelector(".err");
  if (!p) {
    p = document.createElement("p");
    p.className = "err";
    root.append(p);
  }
  p.textContent = msg;
}

/* ------------------------------- Jetons et pubs ----------------------------- */

const ledgerQuery = { reason: "", offset: 0 };
async function pageTokens(main, _rest, live) {
  const limit = 50;
  const o = await api(`/admin/overview?days=${period()}`);
  if (!live()) return;
  const p = o.config.prices;
  main.innerHTML = `
    <div class="page-head"><h1>Jetons et pubs</h1>${periodSeg()}</div>
    <div class="grid kpis">
      ${kpi("Jetons en circulation", int(o.tokens.balance), "solde de tous les comptes")}
      ${kpi("Gagnés", `+${int(o.tokens.earned)}`, `sur ${o.days} j`)}
      ${kpi("Utilisés", `−${int(o.tokens.spent)}`, `sur ${o.days} j`)}
      ${kpi("Pubs regardées", int(o.ads.real + o.ads.test), `${int(o.ads.real)} réelles · ${int(o.ads.test)} de test`)}
    </div>
    <div class="grid two">
      <div class="card"><h2>Prix en jetons</h2><dl class="kv">
        <dt>Analyser une voiture</dt><dd>${int(p.vehicleAnalysis)} jetons</dd>
        <dt>Prix des pièces</dt><dd>${int(p.priceUnlock)} jetons</dd>
        <dt>Estimation de vente</dt><dd>${int(p.carEstimate)} jetons</dd>
        <dt>Annonce de vente</dt><dd>${int(p.carAd)} jetons</dd>
        <dt>Une pub regardée</dt><dd>+${int(p.adReward)} jeton · ${int(p.maxAdsPerDay)} pubs max par jour</dd>
        <dt>Cadeau de bienvenue</dt><dd>${int(p.signupCredits)} jetons</dd>
      </dl><p class="small muted">Réglés dans apps/api/.env (CREDIT_COST_…, AD_REWARD_CREDITS, MAX_ADS_PER_DAY, SIGNUP_CREDITS).</p></div>
      <div class="card"><h2>Gain AdMob par pub</h2>
        <p class="small muted">Toutes les estimations du site (par client et au total) utilisent ce chiffre. Mettez celui de votre tableau de bord AdMob : l'« eCPM » des annonces avec récompense, en dollars.</p>
        <div class="toolbar"><input class="input" type="number" min="0" max="100" step="0.01" value="${esc(o.config.ecpmUsd)}" aria-label="Dollars pour 1 000 pubs" data-ecpm-input><span class="small muted">$ pour 1 000 pubs</span><button class="btn primary" data-ecpm-save>Enregistrer</button></div>
        <p class="small" data-ecpm-note></p>
      </div>
      <div class="card"><h2>Par raison sur ${o.days} j</h2>${
        o.tokens.byReason.length
          ? `<div class="table-wrap"><table><thead><tr><th>Raison</th><th class="r">Fois</th><th class="r">Jetons</th></tr></thead><tbody>${o.tokens.byReason
              .map((r) => `<tr><td>${esc(reason(r.reason))}</td><td class="r num">${int(r.count)}</td><td class="r num ${r.total > 0 ? "pos" : "neg"}">${r.total > 0 ? "+" : ""}${int(r.total)}</td></tr>`)
              .join("")}</tbody></table></div>`
          : `<p class="empty">Rien sur cette période.</p>`
      }</div>
    </div>
    <div class="card"><div class="card-head"><h2>Historique</h2><select class="input" aria-label="Raison" data-reason><option value="">Toutes les raisons</option>${Object.entries(REASONS)
      .map(([k, v]) => `<option value="${k}" ${ledgerQuery.reason === k ? "selected" : ""}>${esc(v)}</option>`)
      .join("")}</select></div><div data-list><p class="muted">Chargement…</p></div></div>`;
  bindPeriod(main);
  main.querySelector("[data-ecpm-save]").addEventListener("click", async (e) => {
    const v = Number(main.querySelector("[data-ecpm-input]").value);
    const note = main.querySelector("[data-ecpm-note]");
    if (!(v >= 0 && v <= 100)) {
      note.textContent = "Entre 0 et 100.";
      return;
    }
    e.target.disabled = true;
    try {
      await api("/admin/settings", { method: "PUT", body: { admobEcpmUsd: v } });
      note.textContent = `✓ Enregistré : ${v} $ pour 1 000 pubs.`;
    } catch (err) {
      note.textContent = err.message;
    } finally {
      e.target.disabled = false;
    }
  });
  const draw = async () => {
    const d = await api(`/admin/ledger?limit=${limit}&offset=${ledgerQuery.offset}${ledgerQuery.reason ? `&reason=${ledgerQuery.reason}` : ""}`);
    if (!live()) return;
    const box = main.querySelector("[data-list]");
    box.innerHTML = ledgerTable(d.entries, true) + pager(d.total, ledgerQuery.offset, limit);
    bindPager(box, (dir) => {
      ledgerQuery.offset = Math.max(0, ledgerQuery.offset + dir * limit);
      draw();
    });
  };
  main.querySelector("[data-reason]").addEventListener("change", (e) => {
    ledgerQuery.reason = e.target.value;
    ledgerQuery.offset = 0;
    draw();
  });
  await draw();
}

/* ---------------------------------- Coûts IA -------------------------------- */

const TASKS = {
  "vin-research": "Analyse d'une voiture (recherche)",
  "vin-extract": "Analyse d'une voiture (mise en forme)",
  "price-research": "Prix des pièces (recherche)",
  "price-extract": "Prix des pièces (mise en forme)",
  "maintenance-research": "Plan d'entretien (recherche)",
  "maintenance-extract": "Plan d'entretien (mise en forme)",
  "sale-research": "Vente : annonces comparables",
  "sale-estimate": "Vente : estimation",
  "sale-ad": "Vente : rédaction de l'annonce",
  "sale-photo-check": "Vente : contrôle des photos",
  "photo-check": "Contrôle des photos",
  "3d-model-check": "Modèle 3D",
  "fuel-norm": "Consommation normale",
};
async function pageAi(main, _rest, live) {
  const s = await api(`/admin/stats?days=${period()}`);
  if (!live()) return;
  const t = s.totals;
  const days = (() => {
    const out = [];
    for (let i = s.days - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      out.push(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit" }).format(d));
    }
    return out;
  })();
  const byDay = Object.fromEntries(s.daily.map((d) => [d.day, d]));
  main.innerHTML = `
    <div class="page-head"><h1>Coûts IA</h1>${periodSeg()}</div>
    <div class="grid kpis">
      ${kpi("Coût Claude", usd(t.aiCostUsd), `${int(t.aiRuns)} appels · ${int(t.searches)} recherches web`)}
      ${kpi("Gains des pubs", usd(t.adRevenueUsd), `${int(t.adsReal)} pubs réelles`)}
      ${kpi("Résultat", usd(t.marginUsd), "gains − coût", t.marginUsd < 0 ? "bad" : "good")}
      ${kpi("Si les pubs de test étaient réelles", usd(t.adRevenueIfRealUsd), `estimation à ${esc(s.ecpmUsd)} $ pour 1 000 pubs`)}
    </div>
    <div class="card"><div class="card-head"><h2>Coût par jour</h2><span class="chart-total">${usd(t.aiCostUsd)}</span></div>${barChart(
      days.map((d) => ({ label: d, values: [byDay[d]?.costUsd ?? 0] })),
      { series: [{ name: "Coût", cls: "s1" }], fmt: dollars },
    )}</div>
    <div class="card"><h2>Par tâche</h2>${
      s.tasks.length
        ? `<div class="table-wrap"><table><thead><tr><th>Tâche</th><th class="r">Fois</th><th class="r">Recherches web</th><th class="r">Moyenne</th><th class="r">Total</th></tr></thead><tbody>${s.tasks
            .map(
              (k) =>
                `<tr><td>${esc(TASKS[k.task] ?? k.task)}<div class="small muted mono">${esc(k.task)}</div></td><td class="r num">${int(k.runs)}</td><td class="r num">${int(k.searches)}</td><td class="r num">${usd(k.avgCostUsd)}</td><td class="r num"><b>${usd(k.costUsd)}</b></td></tr>`,
            )
            .join("")}</tbody></table></div>`
        : `<p class="empty">Aucun appel à Claude sur cette période (les coûts sont enregistrés depuis le 6 décembre 2026).</p>`
    }<p class="small muted">Une recherche web coûte 0,01 $. Claude Haiku : 0,10 $ par million de mots-jetons lus, 0,50 $ écrits.</p></div>`;
  bindPeriod(main);
}

/* ---------------------------------- Système --------------------------------- */

const QUEUES = {
  "vin-research": "Analyses de voitures",
  "maintenance-plan": "Plans d'entretien",
  "part-prices": "Prix des pièces",
  "part-price-enrich": "Photos des pièces",
  "car-listing": "Annonces de vente",
  "model3d-search": "Modèles 3D",
};
async function pageSystem(main, _rest, live) {
  const s = await api("/admin/system");
  if (!live()) return;
  const c = s.config;
  const failList = (rows, label) =>
    rows.length
      ? `<div class="table-wrap"><table><thead><tr><th>${label}</th><th>Erreur</th><th class="r">Essais</th><th>Date</th></tr></thead><tbody>${rows
          .map(
            (r) =>
              `<tr><td class="mono">${esc(r.vin ? `${r.vin}${r.make ? ` · ${r.make} ${r.model ?? ""}` : ""}` : String(r.key).slice(0, 60))}</td><td class="small">${esc(String(r.error ?? "—").slice(0, 160))}</td><td class="r num">${int(r.attempts)}</td><td>${esc(dtt(r.updatedAt))}</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<p class="empty">Aucun échec ✓</p>`;
  main.innerHTML = `
    <div class="page-head"><h1>Système</h1></div>
    ${
      c.devRewards
        ? `<div class="banner"><span>⚠️</span><div><b>Mode développement</b> (NODE_ENV=${esc(c.nodeEnv)}, ALLOW_DEV_REWARDS) : les pubs de test donnent des jetons. À changer au lancement sur le Play Store.</div></div>`
        : `<div class="banner info"><span>✓</span><div>Mode ${esc(c.nodeEnv)} : seules les vraies pubs, vérifiées par Google, donnent des jetons.</div></div>`
    }
    <div class="grid two">
      <div class="card"><h2>Réglages</h2><dl class="kv">
        <dt>Mode</dt><dd>${esc(c.nodeEnv)}</dd>
        <dt>Modèle Claude</dt><dd class="mono">${esc(c.claudeModel)}</dd>
        <dt>Modèle rapide</dt><dd class="mono">${esc(c.claudeFastModel)}</dd>
        <dt>Estimation AdMob</dt><dd>${esc(c.ecpmUsd)} $ pour 1 000 pubs</dd>
        <dt>Analyse / prix / estimation / annonce</dt><dd>${int(c.prices.vehicleAnalysis)} / ${int(c.prices.priceUnlock)} / ${int(c.prices.carEstimate)} / ${int(c.prices.carAd)} jetons</dd>
      </dl></div>
      <div class="card"><h2>Résultats gardés en mémoire</h2><p class="small muted">Réutilisés pour tous les utilisateurs : ils ne coûtent plus rien.</p><dl class="kv">
        <dt>Voitures analysées</dt><dd>${int(s.cache.specs)}</dd>
        <dt>Plans d'entretien</dt><dd>${int(s.cache.plans)}</dd>
        <dt>Recherches de prix</dt><dd>${int(s.cache.prices)}</dd>
        <dt>Modèles 3D</dt><dd>${int(s.cache.models3d)}</dd>
        <dt>Appels Claude notés</dt><dd>${int(s.cache.aiCalls)}</dd>
      </dl></div>
    </div>
    <div class="card"><h2>Files de travail de l'IA</h2><div class="table-wrap"><table><thead><tr><th>File</th><th class="r">En attente</th><th class="r">En cours</th><th class="r">Plus tard</th><th class="r">Échouées</th><th class="r">Terminées</th></tr></thead><tbody>${s.queues
      .map((q) =>
        q.unavailable
          ? `<tr><td>${esc(QUEUES[q.name] ?? q.name)}</td><td colspan="5" class="err">Indisponible</td></tr>`
          : `<tr><td>${esc(QUEUES[q.name] ?? q.name)}</td><td class="r num">${int(q.waiting)}</td><td class="r num">${int(q.active)}</td><td class="r num">${int(q.delayed)}</td><td class="r num ${q.failed ? "neg" : ""}">${int(q.failed)}</td><td class="r num">${int(q.completed)}</td></tr>`,
      )
      .join("")}</tbody></table></div></div>
    <div class="card"><h2>Analyses de voitures en échec</h2>${failList(s.failures.specs, "Voiture")}</div>
    <div class="card"><h2>Plans d'entretien en échec</h2>${failList(s.failures.plans, "Clé")}</div>
    <div class="card"><h2>Recherches de prix en échec</h2>${failList(s.failures.prices, "Clé")}</div>`;
}

/* ---------------------------------- Login ---------------------------------- */

function showLogin(message) {
  me = null;
  app.innerHTML = `<div class="login"><form class="card" novalidate data-form>
    <div class="brand"><img src="robi.png" width="44" height="44" alt=""><div><b>RobiCar Admin</b><span>Réservé au propriétaire de l'application</span></div></div>
    <div data-step="email">
      <label>Email<input class="input" type="email" autocomplete="email" required data-email></label>
    </div>
    <div data-step="code" hidden>
      <p class="small muted" data-sent></p>
      <label>Code reçu par email<input class="input code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" data-code></label>
    </div>
    <button class="btn primary" type="submit" data-submit>Recevoir le code</button>
    <button class="btn" type="button" data-back hidden>Changer d'email</button>
    <p class="err" data-error>${esc(message ?? "")}</p>
  </form></div>`;
  const form = app.querySelector("[data-form]");
  const email = form.querySelector("[data-email]");
  const code = form.querySelector("[data-code]");
  const submit = form.querySelector("[data-submit]");
  const err = form.querySelector("[data-error]");
  const back = form.querySelector("[data-back]");
  let step = "email";
  const setStep = (s) => {
    step = s;
    form.querySelector('[data-step="email"]').hidden = s !== "email";
    form.querySelector('[data-step="code"]').hidden = s !== "code";
    back.hidden = s !== "code";
    submit.textContent = s === "email" ? "Recevoir le code" : "Se connecter";
    (s === "email" ? email : code).focus();
  };
  back.addEventListener("click", () => setStep("email"));
  email.focus();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    submit.disabled = true;
    try {
      if (step === "email") {
        if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) throw new Error("Email invalide.");
        await send("/auth/code", { method: "POST", body: { email: email.value.trim() }, auth: false });
        form.querySelector("[data-sent]").textContent = `Code envoyé à ${email.value.trim()}. Il expire dans 10 minutes.`;
        setStep("code");
      } else {
        if (!/^\d{6}$/.test(code.value.trim())) throw new Error("Le code a 6 chiffres.");
        const t = await send("/auth/verify", { method: "POST", body: { email: email.value.trim(), code: code.value.trim() }, auth: false });
        access = t.accessToken;
        store.set(REFRESH_KEY, t.refreshToken);
        await start();
      }
    } catch (e2) {
      err.textContent = e2.message;
    } finally {
      submit.disabled = false;
    }
  });
}

/* ---------------------------------- Start ---------------------------------- */

async function start() {
  if (!access && !(await refresh())) return showLogin();
  let who;
  try {
    who = await send("/admin/me");
  } catch (e) {
    if (e.status === 401 && (await refresh())) who = await send("/admin/me");
    else return showLogin(e.status === 401 ? "" : e.message);
  }
  if (!who?.isAdmin) {
    await logout();
    return showLogin("Ce compte n'a pas accès à l'administration.");
  }
  me = { email: who.email ?? "" };
  renderShell();
  await route();
}

applyTheme();
start();
