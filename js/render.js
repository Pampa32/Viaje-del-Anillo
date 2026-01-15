import { byId, clamp, daysSince } from "./utils.js";

function setTxt(id, value) {
  const el = byId(id);
  if (el) el.textContent = value;
}

export function renderJourney({ hitoActual, hitoPrev, hitoSiguiente, run, totals }) {
  setTxt("actoTxt", hitoActual?.acto ?? "—");
  setTxt("hitoTitulo", hitoActual?.titulo ?? "—");
  setTxt("diaFrodoTxt", hitoActual ? `Día ${hitoActual.diaDeViaje} del viaje de Frodo` : "");

  const textoCorto = hitoActual?.textoCorto ?? "—";
  const textoLargo = hitoActual?.textoLargo ?? "—";
  setTxt("textoCorto", textoCorto);
  setTxt("textoLargo", textoLargo);
  setTxt("acompanantesTxt",
    (hitoActual?.acompañantes?.length ? hitoActual.acompañantes.join(", ") : "—")
  );

  const kmSim = Number(run.km_simbolicos);
  const totalAll = Number(totals?.km_total_simbolicos ?? 0);

  // Tramo hacia el próximo hito: desde el hito actual alcanzado hasta el siguiente.
  const prevKm = Number(hitoActual?.distanciaDesdeInicioKm ?? 0);
  const targetKm = Number(hitoSiguiente?.distanciaDesdeInicioKm ?? totalAll);

  const tramo = Math.max(1e-6, targetKm - prevKm);
  const pct = clamp((kmSim - prevKm) / tramo, 0, 1);

  const barNext = byId("barNext");
  if (barNext) barNext.style.width = `${(pct * 100).toFixed(1)}%`;

  const faltan = Math.max(0, targetKm - kmSim);
  const proximo = hitoSiguiente?.titulo || "el próximo hito";
  setTxt("kmNextTxt", `${faltan.toFixed(1)} km para ${proximo}`);

  const diaReal = daysSince(run.started_at);
  setTxt("tuDiaTxt", `Día ${diaReal} desde que comenzaste`);
  setTxt("tuKmTxt", `${Number(run.km_real).toFixed(1)} km `);
  const quedan = Math.max(0, totalAll - kmSim);
  setTxt("tuRestoTxt", `${quedan.toFixed(1)} km por delante (simbólicos)`);

  const img = document.getElementById("hitoImg");
  const perg = document.getElementById("pergamino");
  const pergTxt = document.getElementById("pergaminoTxt");
  const pCorto = document.getElementById("textoCorto");
  const btnLeer = document.getElementById("btnLeerMas");
  const bloqueLargo = document.getElementById("bloqueLargo");

  const src = hitoActual?.imagen ? resolveImg(hitoActual.imagen) : "";
  const hasImage = Boolean(src);

  if (hasImage) {
    if (perg) perg.style.display = "none";
    if (pergTxt) pergTxt.textContent = "—";

    if (img) {
      img.src = src;
      img.alt = hitoActual?.titulo || "Imagen del hito";
      img.style.display = "";
      img.onerror = () => { img.style.display = "none"; };
    }
    if (pCorto) pCorto.style.display = "";
    if (btnLeer) btnLeer.style.display = "";
  } else {
    if (img) {
      img.removeAttribute("src");
      img.style.display = "none";
    }

    if (perg) perg.style.display = "";
    if (pergTxt) {
      const t = (textoLargo && textoLargo !== "—") ? textoLargo : textoCorto;
      pergTxt.textContent = t || "—";
    }
    if (pCorto) pCorto.style.display = "none";
    if (btnLeer) btnLeer.style.display = "none";
    if (bloqueLargo) bloqueLargo.style.display = "none";
  }
}

export function renderMap({ hitoActual, run, totals }) {
  const diaReal = daysSince(run.started_at);
  setTxt("mapInfo",
    hitoActual
      ? `${hitoActual.titulo} · Día ${hitoActual.diaDeViaje} (Frodo) · Día ${diaReal} (tú)`
      : "—"
  );

  const kmSim = Number(run.km_simbolicos);
  const totalAll = Number(totals?.km_total_simbolicos ?? totals?.km_total_simbolico ?? 0);
  const pct = totalAll > 0 ? clamp((kmSim / totalAll) * 100, 0, 100) : 0;

  const kmEl = byId("mapKmTxt");
  if (kmEl) kmEl.textContent = `${Number.isFinite(kmSim) ? kmSim.toFixed(1) : "—"} km simbólicos`;

  const pctEl = byId("mapPctTxt");
  if (pctEl) pctEl.textContent = `${pct.toFixed(1)}% del camino`;

  const storyKm = Number(hitoActual?.distanciaDesdeInicioKm ?? 0);

  const route = [
    { label: "Bolsón Cerrado", x: 524, y: 232, km: 0 },
    { label: "Camino del Este", x: 584, y: 226, km: 68 },
    { label: "Bree", x: 663, y: 237, km: 260 },
    { label: "Amon Sûl (Weathertop)", x: 746, y: 204, km: 402 },
    { label: "Rivendel", x: 984, y: 212, km: 742 },
    { label: "Puertas de Moria", x: 979, y: 391, km: 1115 },
    { label: "Caras Galadhon", x: 1075, y: 465, km: 1310 },
    { label: "El gran Anduin", x: 1196, y: 572, km: 1477 },
    { label: "Amon Hen", x: 1209, y: 714, km: 1560 },
    { label: "Pantanos de la Muerte", x: 1300, y: 753, km: 1671 },
    { label: "El Morannon", x: 1369, y: 756, km: 1744 },
    { label: "Henneth Annûn", x: 1344, y: 805, km: 1873 },
    { label: "Minas Morgul", x: 1349, y: 874, km: 1989 },
    { label: "Cirith Ungol", x: 1388, y: 852, km: 2069 },
    { label: "La Grieta del Destino", x: 1440, y: 830, km: 2704 },
    { label: "Rescate por las Águilas", x: 1396, y: 742, km: 2911 },
    { label: "Curación en Minas Tirith", x: 1325, y: 876, km: 2923 },
    { label: "Rivendel (retorno)", x: 993, y: 223, km: 2983 },
    { label: "Bree (retorno)", x: 672, y: 234, km: 2995 },
    { label: "La Comarca", x: 562, y: 234, km: 3019 },
    { label: "Los Puertos Grises", x: 356, y: 226, km: 3043 },
  ];

  const g = byId("mapMarkers");
  if (g) {
    const poiExtra = [
      { label: "Gondor (POI)", x: 1141, y: 849, km: 2923 },
      { label: "Isengard (POI)", x: 883, y: 627, km: null },
    ];

    const allPois = [...route, ...poiExtra];

    const mk = (p) => {
      const visited = (p.km != null) && kmSim >= p.km;
      const r = visited ? 6 : 4;
      const fill = visited ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.45)";
      const stroke = "rgba(2,6,23,0.55)";
      return `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="${r + 6}" fill="rgba(255,255,255,0.12)"></circle>
          <circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"></circle>
          <title>${p.label}</title>
        </g>`;
    };

    g.innerHTML = allPois.map(mk).join("");
  }

  const pos = pointOnKmRoute(route, storyKm);

  const dot = byId("youDot");
  const glow = byId("youGlow");
  if (dot) { dot.setAttribute("cx", pos.x); dot.setAttribute("cy", pos.y); }
  if (glow) { glow.setAttribute("cx", pos.x); glow.setAttribute("cy", pos.y); }
}

function pointOnKmRoute(route, km) {
  if (!route || route.length === 0) return { x: 0, y: 0 };
  if (route.length === 1) return { x: route[0].x, y: route[0].y };

  const minKm = route[0].km;
  const maxKm = route[route.length - 1].km;
  const k = clamp(km, minKm, maxKm);

  let a0 = route[0];
  let a1 = route[route.length - 1];

  for (let i = 0; i < route.length; i++) {
    if (k >= route[i].km) a0 = route[i];
    if (k <= route[i].km) { a1 = route[i]; break; }
  }

  if (a0.km === a1.km) return { x: a0.x, y: a0.y };

  const t = clamp((k - a0.km) / (a1.km - a0.km), 0, 1);
  return {
    x: a0.x + (a1.x - a0.x) * t,
    y: a0.y + (a1.y - a0.y) * t
  };
}

export function renderHistory({ history, hitos, run }) {
  history = Array.isArray(history) ? history : [];
  const host = byId("historyList");
  host.innerHTML = "";

  if (!history.length) {
    host.innerHTML = `<div class="card small">Aún no has desbloqueado hitos.</div>`;
    return;
  }

  const fmtDate = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("es-ES", { year: "numeric", month: "long", day: "numeric" });
    } catch {
      return iso;
    }
  };

  const diaRealDeUnlock = (unlockedAt) => {
    const start = new Date(run.started_at);
    const u = new Date(unlockedAt);
    const ms = u - start;
    return Math.max(1, Math.floor(ms / 86400000) + 1);
  };

  const completed = history
    .map(row => {
      const h = hitos.find(x => x.id === row.hito_id);
      if (!h) return null;
      return { row, h };
    })
    .filter(Boolean);

  const byAct = new Map();
  for (const item of completed) {
    const act = item.h.acto || "—";
    if (!byAct.has(act)) byAct.set(act, []);
    byAct.get(act).push(item);
  }

  for (const [acto, items] of byAct.entries()) {
    const title = document.createElement("div");
    title.className = "section-title";
    title.textContent = acto;
    host.appendChild(title);

    for (const { row, h } of items) {
      const comp = (h.acompañantes?.length ? h.acompañantes.join(", ") : "—");
      const diaF = h.diaDeViaje ?? "—";
      const diaT = diaRealDeUnlock(row.unlocked_at);
      const fecha = fmtDate(row.unlocked_at);
      const kmAt = (row.km_real_at_unlock != null) ? Number(row.km_real_at_unlock).toFixed(1) : null;

      const card = document.createElement("article");
      card.className = "card entry";

      const hasImg = Boolean(h.imagen);
      const imgSrc = hasImg ? escapeHtml(resolveImg(h.imagen)) : "";

      card.innerHTML = `
        <div class="entry-head">
          <div class="h2">${escapeHtml(h.titulo)}</div>
          <div class="small">${escapeHtml(fecha)}</div>
        </div>

        <div class="chips">
          <span class="chip">Frodo: día ${escapeHtml(diaF)}</span>
          <span class="chip">Tú: día ${escapeHtml(diaT)}</span>
          ${kmAt ? `<span class="chip">${escapeHtml(kmAt)} km reales</span>` : ``}
          ${h.capitulo ? `<span class="chip">${escapeHtml(h.capitulo)}</span>` : ``}
        </div>

        <div class="small" style="margin-top:10px;">Acompañantes: ${escapeHtml(comp)}</div>

        ${hasImg ? `<img class="entry-img" data-img="1" data-lightbox="1" src="${imgSrc}" alt="${escapeHtml(h.titulo)}" style="display:none;" onerror="this.style.display='none';" />` : ""}

        <div class="divider"></div>
        <div class="small">${escapeHtml(h.textoCorto)}</div>

        <div class="entry-actions">
          ${hasImg ? `<button class="btn" data-img-toggle="1">Ver imagen</button>` : ""}
          <button class="btn" data-open="1">Leer más</button>
        </div>

        <div class="entry-long" data-long="1">${escapeHtml(h.textoLargo)}</div>
      `;

      const btnOpen = card.querySelector("[data-open]");
      btnOpen.addEventListener("click", () => {
        const el = card.querySelector("[data-long]");
        const open = (el.style.display === "block");
        el.style.display = open ? "none" : "block";
      });

      const btnImg = card.querySelector("[data-img-toggle]");
      if (btnImg) {
        btnImg.addEventListener("click", () => {
          const el = card.querySelector("[data-img]");
          if (!el) return;
          const open = (el.style.display === "block");
          el.style.display = open ? "none" : "block";
        });
      }

      host.appendChild(card);
    }
  }
}

export function renderProgress({ run, totals, historyCount }) {
  totals = totals || { km_total_simbolicos: 2923 };

  // Seguridad por si el backend aún no devolvió run
  run = run || { km_real: 0, km_simbolicos: 0, km_scale: 1, started_at: null };

  historyCount = Number.isFinite(historyCount) ? historyCount : 0;

  const kmReal = Number(run.km_real) || 0;
  const kmSim = Number(run.km_simbolicos) || 0;
  const totalAll = Number(totals.km_total_simbolicos || totals.km_total_simbolico) || 0;

  const pct = totalAll > 0 ? clamp((kmSim / totalAll) * 100, 0, 100) : 0;

  // Texto compatible (antiguo)
  setTxt(
    "progDist",
    `${kmReal.toFixed(1)} km reales · ${kmSim.toFixed(1)} / ${totalAll.toFixed(1)} km simbólicos`
  );

  const bar = byId("barTotal");
  if (bar) bar.style.width = pct.toFixed(2) + "%";

  // Nuevos bloques (si existen en el HTML)
  setTxt("ringPctTxt", `${pct.toFixed(1)}%`);
  setTxt("progKmRealVal", kmReal.toFixed(1));
  setTxt("progKmSimVal", `${kmSim.toFixed(1)} / ${totalAll ? totalAll.toFixed(0) : "—"} km`);
  setTxt("progHitosVal", String(historyCount));

  // Ring (SVG)
  const circle = byId("ringCircleTotal");
  if (circle) {
    const r = Number(circle.getAttribute("r")) || 52;
    const c = 2 * Math.PI * r;
    circle.style.strokeDasharray = String(c);
    circle.style.strokeDashoffset = String(c * (1 - pct / 100));
  }

  const diaReal = run.started_at ? daysSince(run.started_at) : 0;
  setTxt("progTime", `Tú: ${diaReal} días · Frodo (hito actual): ${run.frodo_day ?? "—"} días`);

  setTxt(
    "progSummary",
    `${historyCount} hitos completados · Escala: x${Number(run.km_scale || 1).toFixed(2)} (1 km real = ${Number(run.km_scale || 1).toFixed(2)} km simbólicos)`
  );
}


function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function resolveImg(val) {
  const s0 = String(val || "").trim();
  if (!s0) return "";

  const base = (location && location.pathname && location.pathname.includes("/viaje-del-anillo/www/"))
    ? "/viaje-del-anillo/www"
    : "";

  // Absolutas http(s)
  if (/^https?:\/\//i.test(s0)) return s0;

  let s = s0;

  // Normaliza rutas antiguas que venían sin /www
  if (s.startsWith("/viaje-del-anillo/")) {
    s = s.replace(/^\/viaje-del-anillo/, ""); // -> "/assets/..."
    return base ? (base + s) : s;
  }

  // Absolutas desde raíz del sitio ("/assets/...") -> prefijo base si aplica
  if (s.startsWith("/assets/")) {
    return base ? (base + s) : s;
  }

  // Otras absolutas (dejar tal cual)
  if (s.startsWith("/")) return s;

  // Relativas ya OK
  if (s.startsWith("./") || s.startsWith("../")) return s;
  if (s.startsWith("assets/")) return (base ? (base + "/" + s) : ("/" + s));

  // Por defecto: nombre de archivo en actos
  const rel = `/assets/images/actos/${s}`;
  return base ? (base + rel) : rel;
}
