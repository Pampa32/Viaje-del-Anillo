// app.js - arranque
import { apiPost, apiGet } from "./api.js";
import { syncStepsWithBackend } from "./stepsSync.js";
import { renderJourney, renderMap, renderHistory, renderProgress } from "./render.js";
import { byId } from "./utils.js";

// Persistencia de sesión : recuerda el último código en el dispositivo
const LS_AUTH_CODE = "vda_auth_code";
const LS_AUTH_NAME = "vda_auth_name";

function getRememberedAuth() {
  const code = (localStorage.getItem(LS_AUTH_CODE) || "").trim();
  const name = (localStorage.getItem(LS_AUTH_NAME) || "").trim();
  return code ? { code, name: name || "Viajero" } : null;
}

function rememberAuth(code, name) {
  try {
    localStorage.setItem(LS_AUTH_CODE, String(code || "").trim());
    localStorage.setItem(LS_AUTH_NAME, String(name || "Viajero").trim());
  } catch {}
}

function forgetRememberedAuth() {
  try {
    localStorage.removeItem(LS_AUTH_CODE);
    localStorage.removeItem(LS_AUTH_NAME);
  } catch {}
}

let PAGE = detectPage();
highlightNav(PAGE);
showScreen(PAGE);
setupSpaRouting();
/* Transición suave entre pantallas (evita el “parpadeo” al navegar) */
initPageFade();
setupImageLightbox();

function initPageFade() {
  try {
    // No dupliques si el navegador vuelve desde bfcache
    let fade = document.getElementById("page-fade");
    if (!fade) {
      fade = document.createElement("div");
      fade.id = "page-fade";
      document.body.appendChild(fade);
    }

    // Al entrar, ocultamos el velo en el siguiente frame (para que la transición se vea)
    requestAnimationFrame(() => fade.classList.add("hide"));

    // Interceptar navegación interna (links relativos) para meter un fade-out corto
    document.addEventListener("click", (ev) => {
      const a = ev.target && ev.target.closest ? ev.target.closest("a") : null;
      if (!a) return;

      const href = a.getAttribute("href") || "";
      if (!href || href.startsWith("#")) return;
      if (a.target && a.target !== "_self") return;
      if (a.hasAttribute("download")) return;

      // Solo enlaces internos (misma origin) y a html (o relativos)
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;

      // Si es la misma página, no hagas nada
      if (url.href === window.location.href) return;

      ev.preventDefault();
      fade.classList.remove("hide");
      // Pequeño delay para que se vea la transición antes del cambio real de página
      setTimeout(() => {
        window.location.href = url.href;
      }, 130);
    }, true);

    // Si el navegador restaura la página (volver atrás), asegúrate de que no quede el velo encima
    window.addEventListener("pageshow", () => fade.classList.add("hide"));
  } catch (e) {
    // Si algo falla, no bloqueamos la navegación
    console.warn("initPageFade:", e);
  }
}


/* ---------- Lightbox: ampliar imágenes (mapa + ilustraciones) ---------- */
function setupImageLightbox() {
  const modal = document.getElementById("imgModal");
  const modalImg = document.getElementById("imgModalImg");
  const stage = document.getElementById("imgModalStage");
  const btnClose = document.getElementById("imgModalClose");

  if (!modal || !stage || !modalImg || !btnClose) return;

  function open(src, alt = "") {
    // Asegura modo "imagen normal"
    if (!stage.contains(modalImg)) { stage.innerHTML = ""; stage.appendChild(modalImg); }
    if (!src) return;
    modalImg.src = src;
    modalImg.alt = alt || "";
    resetTransform();
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  
  function openMapClone(mapWrapEl) {
    if (!mapWrapEl) return;
    // Clonar el contenedor para incluir SVG (puntito)
    const clone = mapWrapEl.cloneNode(true);

    // Quitar posibles fallbacks visibles/ocultos según estado original
   
    stage.innerHTML = "";
    stage.appendChild(clone);

    resetTransform();

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }


  /* ---------- Lightbox: zoom/pan (mapa e imágenes) ---------- */
  let scale = 1;
  let tx = 0, ty = 0;

  // Pointer tracking for touch pinch
  const pointers = new Map(); // pointerId -> {x,y}

  function currentTarget() {
    // Si hay un clon (map-wrap) en stage, es el primer hijo. Si no, usamos modalImg.
    return stage.firstElementChild || modalImg;
  }

  function applyTransform() {
    const t = currentTarget();
    t.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }

  function resetTransform() {
    scale = 1;
    tx = 0; ty = 0;
    const t = currentTarget();
    t.style.transform = "";
  }

  function clampScale(s) {
    return Math.max(1, Math.min(8, s));
  }

  function zoomAt(clientX, clientY, newScale) {
    const t = currentTarget();
    const rect = stage.getBoundingClientRect();
    const cx = clientX - rect.left - rect.width / 2;
    const cy = clientY - rect.top - rect.height / 2;

    // Ajuste para que el punto bajo el cursor no "huya"
    const ratio = newScale / scale;
    tx = tx - cx * (ratio - 1);
    ty = ty - cy * (ratio - 1);

    scale = newScale;
    applyTransform();
  }

  // Wheel zoom (desktop)
  stage.addEventListener("wheel", (e) => {
    if (!modal.classList.contains("is-open")) return;
    e.preventDefault();
    const delta = -e.deltaY;
    const step = delta > 0 ? 0.2 : -0.2;
    const newScale = clampScale(scale + step);
    zoomAt(e.clientX, e.clientY, newScale);
  }, { passive: false });

  // Double click/tap to zoom
  let lastTap = 0;
  stage.addEventListener("pointerup", (e) => {
    if (!modal.classList.contains("is-open")) return;
    const now = Date.now();
    if (now - lastTap < 300) {
      // toggle
      if (scale === 1) {
        zoomAt(e.clientX, e.clientY, 2.8);
      } else {
        scale = 1; tx = 0; ty = 0;
        applyTransform();
      }
      lastTap = 0;
    } else {
      lastTap = now;
    }
  });

  // Pan with one pointer (when zoomed)
  let isPanning = false;
  let panStartX = 0, panStartY = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (!modal.classList.contains("is-open")) return;

    // Track pointer for pinch
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Start panning when zoomed and single pointer
    if (scale > 1 && pointers.size === 1) {
      isPanning = true;
      panStartX = e.clientX - tx;
      panStartY = e.clientY - ty;
      stage.setPointerCapture(e.pointerId);
    }
  });

  stage.addEventListener("pointermove", (e) => {
    if (!modal.classList.contains("is-open")) return;

    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch with two pointers
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const dx = pts[0].x - pts[1].x;
      const dy = pts[0].y - pts[1].y;
      const dist = Math.hypot(dx, dy);

      // store initial pinch distance on target
      if (!stage._pinchStartDist) {
        stage._pinchStartDist = dist;
        stage._pinchStartScale = scale;
        // midpoint
        stage._pinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      } else {
        const factor = dist / stage._pinchStartDist;
        const newScale = clampScale(stage._pinchStartScale * factor);
        const mid = stage._pinchMid;
        zoomAt(mid.x, mid.y, newScale);
      }
      return;
    } else {
      stage._pinchStartDist = null;
      stage._pinchStartScale = null;
      stage._pinchMid = null;
    }

    // Pan move
    if (isPanning) {
      tx = e.clientX - panStartX;
      ty = e.clientY - panStartY;
      applyTransform();
    }
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      stage._pinchStartDist = null;
      stage._pinchStartScale = null;
      stage._pinchMid = null;
    }
    if (pointers.size === 0) isPanning = false;
  }

  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);


  function close() {
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    modalImg.src = "";
    stage.innerHTML = "";
    stage.appendChild(modalImg);
    document.body.style.overflow = "";
  }

  btnClose.addEventListener("pointerdown", (e) => e.stopPropagation());
  btnClose.addEventListener("click", (e) => { e.stopPropagation(); close(); });

  modal.addEventListener("click", (e) => {
    // Cerrar al clicar fuera de la imagen
    if (e.target === modal) close();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.classList.contains("is-open")) close();
  });

  // Delegación: cualquier IMG con data-lightbox abre el modal
  document.addEventListener("click", (e) => {
    const img = e.target && e.target.closest ? e.target.closest("img[data-lightbox]") : null;
    if (!img) return;

    // Si es el mapa, abrir el contenedor completo (incluye puntito SVG)
    if (img.id === "mapImg") {
      const mapWrap = document.getElementById("mapWrap");
      openMapClone(mapWrap);
      return;
    }

    // Evita abrir si está oculto (por ejemplo, imágenes del historial colapsadas)
    const cs = window.getComputedStyle(img);
    if (cs && cs.display === "none") return;

    open(img.currentSrc || img.src, img.alt || "");
  }, true);
}



let HITOS = null;
let LAST_STATE = null;
let BOOTED = false;

// Auto-sync pasos (Health Connect) — sin molestar con alerts.
// Nota: la primera vez puede requerir permisos; si no están, fallará en silencio y quedará el botón manual.
const AUTO_SYNC_KEY = "steps_autosync_ts";
const AUTO_SYNC_MIN_INTERVAL_MS = 60 * 1000; // 1 min (evita spamear al navegar)

function canAutoSyncSteps(force = false) {
  if (force) return true;
  const last = Number(localStorage.getItem(AUTO_SYNC_KEY) || 0);
  return (Date.now() - last) > AUTO_SYNC_MIN_INTERVAL_MS;
}

async function autoSyncStepsSilent({ force = false } = {}) {
  try {
    if (!canAutoSyncSteps(force)) return { didUpdate: false };
    localStorage.setItem(AUTO_SYNC_KEY, String(Date.now()));

    // Intento "silencioso": si stepsSync.js soporta { silent:true }, genial.
    // Si no, igual capturamos errores y no mostramos nada.
    const res = await syncStepsWithBackend({ silent: true }).catch(() => syncStepsWithBackend());

    if (res && res.ok && (res.deltaKm || 0) > 0) {
      // Refrescamos para que se vea el nuevo total y, si toca, avance de hito.
      await refreshUI({ journeyFx: true }).catch(() => {});
      return { didUpdate: true, deltaKm: res.deltaKm };
    }
    return { didUpdate: false };
  } catch {
    // Silencio absoluto: si no hay permisos / no está Health Connect, no molestamos.
    return { didUpdate: false };
  }
}

registerSW();

boot().catch(err => {
  console.error(err);
  alert(err.message || String(err));
});

// Si el navegador restaura la página desde bfcache (volver atrás / adelante),
// el módulo puede NO re-ejecutarse. Forzamos refresco del estado al volver a mostrarse.
window.addEventListener("pageshow", (ev) => {
  if (!BOOTED) return;
  if (ev.persisted) {
    autoSyncStepsSilent({ force: true }).finally(() => {
      (async () => {
      const r = await autoSyncStepsSilent({ force: false });
      if (!r.didUpdate) {
        await refreshUI({ journeyFx: false }).catch(() => {});
      }
    })();
    });
  }
});

document.addEventListener("visibilitychange", () => {
  if (!BOOTED) return;
  if (document.visibilityState === "visible") {
    autoSyncStepsSilent({ force: true }).finally(() => {
      (async () => {
      const r = await autoSyncStepsSilent({ force: false });
      if (!r.didUpdate) {
        await refreshUI({ journeyFx: false }).catch(() => {});
      }
    })();
    });
  }
});

async function boot() {
  // 1) Auth por código (modal si no hay sesión)
  await ensureAuth();

  // 2) Estado actual del servidor
  const state = await apiGet("./api/state.php");
  LAST_STATE = state;

  // 3) Cargar hitos canónicos (archivo local) y cachearlos
  HITOS = await fetch("./data/hitos.json").then(r => r.json());

  const curId = Number(state.run?.current_hito_id) || 1;

  // OJO: en este backend, current_hito_id representa el "objetivo" (próximo hito).
  // Para el progreso del tramo, necesitamos también el hito anterior (último alcanzado).
  const hitoActual = HITOS.find(h => h.id === curId) || HITOS[0];
  const hitoPrev = HITOS.find(h => h.id === Math.max(1, curId - 1)) || null;
  // Por si alguna pantalla lo necesita, mantenemos "siguiente" como el siguiente del objetivo.
  const hitoSiguiente = HITOS.find(h => h.id === curId + 1) || null;

  // Tema visual por acto
  applyActTheme(hitoActual);

  // 4) Render inicial + SPA
  LAST_STATE = state;
  showScreen(PAGE);
  await renderForPage(PAGE);

  // Extras solo para Journey
  if (PAGE === "journey") {
    applyEpilogueMode(hitoActual);
  }

  // Acciones (botones)
  wireJourneyActions();

  BOOTED = true;

  // Auto-sync al iniciar (si ya hay permisos concedidos)
  autoSyncStepsSilent({ force: false }).catch(() => {});
}

async function renderForPage(page) {
  const state = LAST_STATE;
  if (!state) return;

  const curId = Number(state.run?.current_hito_id) || 1;

  // current_hito_id representa el "objetivo" (próximo hito)
  const hitoActual = HITOS.find(h => h.id === curId) || HITOS[0];
  const hitoPrev = HITOS.find(h => h.id === Math.max(1, curId - 1)) || null;
  const hitoSiguiente = HITOS.find(h => h.id === curId + 1) || null;

  // Tema visual por acto
  applyActTheme(hitoActual);

  if (page === "journey") {
    renderJourney({ hitoActual, hitoPrev, hitoSiguiente, run: state.run, totals: state.totals });
  } else if (page === "map") {
    renderMap({ hitoActual, run: state.run, totals: state.totals });
  } else if (page === "history") {
    renderHistory({ history: state.history, hitos: HITOS, run: state.run });
  } else if (page === "progress") {
    renderProgress({ run: state.run, totals: state.totals, historyCount: state.history.length });
  }
}


/* ---------- C4.5: Auth con modal (sin prompt) ---------- */
async function ensureAuth() {
  // 1) Probar si hay sesión vigente
  const ping = await apiGet("./api/ping.php").catch(() => null);
  if (ping && ping.auth) return ping;

  // 2) Si no hay sesión, intentar auto-login con el último código recordado (sin mostrar modal)
  const remembered = getRememberedAuth();
  if (remembered) {
    try {
      await apiPost("./api/auth.php", { code: remembered.code, display_name: remembered.name });
      const ping2 = await apiGet("./api/ping.php").catch(() => null);
      if (ping2 && ping2.auth) return ping2;
    } catch (e) {
      // Si falla, limpiamos y caemos al modal manual
      forgetRememberedAuth();
    }
  }

  // 3) Modal manual (primera vez / usuario cambiado / fallo)
  ensureAuthModal();

  return new Promise((resolve, reject) => {
    const el = document.getElementById("authBackdrop");
    el.style.display = "flex";

    const inputCode = document.getElementById("authCode");
    const inputName = document.getElementById("authName");
    const hint = document.getElementById("authHint");

    // reset
    hint.textContent = "Introduce tu código para continuar.";
    inputCode.value = remembered?.code || "";
    inputName.value = remembered?.name || "";

    // submit
    const submit = async () => {
      const code = inputCode.value.trim();
      const name = inputName.value.trim() || "Viajero";
      if (!code) {
        hint.textContent = "Necesito un código (ej: NICO123).";
        return;
      }
      try {
        hint.textContent = "Entrando…";
        await apiPost("./api/auth.php", { code, display_name: name });

        // Guardar para próximos arranques (persistencia en el dispositivo)
        rememberAuth(code, name);

        el.style.display = "none";
        resolve();
      } catch (e) {
        console.error(e);
        hint.textContent = (e && e.message) ? e.message : "No se pudo validar el código.";
      }
    };

    const btnOk = document.getElementById("authGo");
    const btnCancel = document.getElementById("authCancel");

    const onKey = (ev) => {
      if (ev.key === "Enter") submit();
      if (ev.key === "Escape") cancel();
    };

    const cancel = () => {
      el.style.display = "none";
      reject(new Error("Auth cancelado"));
    };

    if (btnOk) btnOk.onclick = submit;
    if (btnCancel) btnCancel.onclick = cancel;

    inputCode.onkeydown = onKey;
    inputName.onkeydown = onKey;
  });
}

function ensureAuthModal() {
  if (document.getElementById("authBackdrop")) return;

  const backdrop = document.createElement("div");
  backdrop.id = "authBackdrop";
  backdrop.className = "modal-backdrop";
  backdrop.style.display = "none";
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="authTitle">
      <div class="title" id="authTitle">Iniciar viaje</div>
      <div class="hito" style="margin-top:6px;">Tu código de acceso</div>

      <div class="field">
        <label class="label" for="authCode">Código</label>
        <input class="input" id="authCode" placeholder="Ej: NICO123" autocomplete="off" />
      </div>

      <div class="field">
        <label class="label" for="authName">Nombre</label>
        <input class="input" id="authName" placeholder="Viajero" autocomplete="name" />
      </div>

      <div class="meta" id="authHint">Introduce tu código para continuar.</div>

      <div class="actions">
        <button class="btn" id="authCancel">Cancelar</button>
        <button class="btn" id="authGo">Entrar</button>
      </div>
    </div>
  `;

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) {
      // no cerramos clic fuera para evitar quedarte sin app sin querer
    }
  });

  document.body.appendChild(backdrop);
}

/* ---------- Modal confirmación: Reiniciar viaje (sin alert nativo) ---------- */
function ensureResetModal() {
  if (document.getElementById("resetBackdrop")) return;

  const backdrop = document.createElement("div");
  backdrop.id = "resetBackdrop";
  backdrop.className = "modal-backdrop";
  backdrop.style.display = "none";
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="resetTitle">
      <div class="title" id="resetTitle">Reiniciar viaje</div>
      <div class="meta" id="resetHint" style="margin-top:10px;">
        Esto creará un nuevo viaje desde cero.<br>
        Tu historial actual quedará archivado.
      </div>
      <div class="actions">
        <button class="btn" id="resetCancel">Cancelar</button>
        <button class="btn" id="resetConfirm">Reiniciar</button>
      </div>
    </div>
  `;

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) hideResetModal();
  });

  document.body.appendChild(backdrop);

  document.getElementById("resetCancel").onclick = hideResetModal;
  document.getElementById("resetConfirm").onclick = doResetRun;
}

function showResetModal() {
  ensureResetModal();
  const el = document.getElementById("resetBackdrop");
  const hint = document.getElementById("resetHint");
  const btn = document.getElementById("resetConfirm");
  if (hint) hint.textContent = "Esto creará un nuevo viaje desde cero.\nTu historial actual quedará archivado.";
  if (btn) {
    btn.disabled = false;
    btn.textContent = "Reiniciar";
  }
  el.style.display = "flex";
}

function hideResetModal() {
  const el = document.getElementById("resetBackdrop");
  if (el) el.style.display = "none";
}

async function doResetRun() {
  const hint = document.getElementById("resetHint");
  const btn = document.getElementById("resetConfirm");

  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Reiniciando…";
    }
    if (hint) hint.textContent = "Reiniciando…";

    await apiPost("./api/reset_run.php", {});

    hideResetModal();
    await refreshUI({ journeyFx: true });
  } catch (err) {
    console.error(err);
    if (hint) hint.textContent = err?.message || "No se pudo reiniciar.";
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Reiniciar";
    }
  }
}

function wireJourneyActions() {
  // --- Leer más (solo existe en VIAJE) ---
  const btnLeerMas = byId("btnLeerMas");
  const bloque = byId("bloqueLargo");

  if (btnLeerMas && bloque) {
    btnLeerMas.onclick = () => {
      bloque.style.display =
        (bloque.style.display === "none" || !bloque.style.display)
          ? "block"
          : "none";
    };
  }

  // --- Botones de control del viaje (pueden existir en VIAJE o PROGRESO) ---
  const btnSumar = byId("btnSumarKm");
  const btnReset = byId("btnReiniciar");

  if (btnSumar) btnSumar.onclick = () => openKmModal();

  // ✅ Reiniciar con modal propio (no confirm nativo)
  if (btnReset) btnReset.onclick = () => showResetModal();

  const btnSync = byId("btnSyncSteps");
  if (btnSync) {
    btnSync.classList.add("btn"); // por si el HTML no lo trae
    btnSync.onclick = async () => {
      const original = btnSync.textContent;
      btnSync.disabled = true;
      btnSync.textContent = "Sincronizando…";
      try {
        const res = await syncStepsWithBackend();
        if (res && res.ok) {
          await refreshUI();
          if ((res.deltaKm || 0) > 0) {
            btnSync.textContent = `Listo (+${Number(res.deltaKm).toFixed(2)} km)`;
          } else {
            btnSync.textContent = "Sin cambios";
          }
        } else {
          btnSync.textContent = "No disponible";
        }
      } catch (e) {
        console.error(e);
        btnSync.textContent = "Error al sincronizar";
      } finally {
        setTimeout(() => { btnSync.textContent = original; }, 1400);
        btnSync.disabled = false;
      }
    };
  }

  // Cambiar usuario (si existe el botón)
  const btnCU = document.getElementById("btnCambiarUsuario");
  if (btnCU) {
    btnCU.addEventListener("click", () => {
      if (!confirm("¿Cambiar de usuario en este dispositivo?")) return;
      forgetRememberedAuth();
      location.reload();
    });
  }
}

async function refreshJourneyUI() {
  // Compat: mantenemos la función por si se llama desde algún sitio antiguo
  await refreshUI({ journeyFx: true });
}

async function refreshUI({ journeyFx = false } = {}) {
  const prevHitoId = LAST_STATE?.run?.current_hito_id ?? null;

  const state = await apiGet("./api/state.php");
  LAST_STATE = state;

  if (!HITOS) {
    HITOS = await fetch("./data/hitos.json").then(r => r.json());
  }

  const curId = Number(state.run?.current_hito_id) || 1;

  const hitoActual = HITOS.find(h => h.id === curId) || HITOS[0];
  const hitoPrev = HITOS.find(h => h.id === Math.max(1, curId - 1)) || null;
  const hitoSiguiente = HITOS.find(h => h.id === curId + 1) || null;

  // Tema visual por acto
  applyActTheme(hitoActual);

  if (PAGE === "journey") {
    const root = document.getElementById("screenJourney");

    if (journeyFx && root) {
      root.style.opacity = "0";
      root.style.transition = "opacity 220ms ease";
      await new Promise(r => setTimeout(r, 220));
    }

    renderJourney({ hitoActual, hitoPrev, hitoSiguiente, run: state.run, totals: state.totals });
    applyEpilogueMode(hitoActual);

    const bloque = document.getElementById("bloqueLargo");
    if (bloque) bloque.style.display = "none";

    if (journeyFx && root) root.style.opacity = "1";

    const newHitoId = state.run?.current_hito_id;
    if (journeyFx && prevHitoId !== null && newHitoId !== prevHitoId) {
      showMilestoneModal({
        titulo: hitoActual.titulo,
        acto: hitoActual.acto,
        diaFrodo: hitoActual.diaDeViaje
      });
    }
  } else if (PAGE === "progress") {
    // inyectar frodo_day para comparar (sin romper si run es null)
    if (state.run) state.run.frodo_day = hitoActual?.diaDeViaje ?? null;
    renderProgress({ run: state.run, totals: state.totals, historyCount: state.history.length });
  }

  // Reenganchar acciones en la página actual (seguro, usa onclick)
  wireJourneyActions();
}

/* ---------- C4: Modal para sumar km (sin prompt) ---------- */
function ensureKmModal() {
  if (document.getElementById("kmBackdrop")) return;

  const backdrop = document.createElement("div");
  backdrop.id = "kmBackdrop";
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="kmTitle">
      <div class="title" id="kmTitle">Añadir distancia</div>
      <div class="hito" style="margin-top:6px;">¿Cuántos km sumas hoy?</div>

      <div class="field">
        <label class="label" for="kmInput">Kilómetros</label>
        <input class="input" id="kmInput" inputmode="decimal" placeholder="Ej: 4.2" />
      </div>

      <div class="meta" id="kmHint">Puedes usar decimales (4.5).</div>

      <div class="actions">
        <button class="btn" id="kmCancel">Cancelar</button>
        <button class="btn" id="kmSave">Guardar</button>
      </div>
    </div>
  `;

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) hideKmModal();
  });

  document.body.appendChild(backdrop);

  document.getElementById("kmCancel").addEventListener("click", hideKmModal);
  document.getElementById("kmSave").addEventListener("click", submitKmModal);

  document.getElementById("kmInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitKmModal();
    if (e.key === "Escape") hideKmModal();
  });
}

function openKmModal() {
  ensureKmModal();
  const el = document.getElementById("kmBackdrop");
  const input = document.getElementById("kmInput");
  const hint = document.getElementById("kmHint");

  input.value = "";
  hint.textContent = "Puedes usar decimales (4.5).";
  el.style.display = "flex";

  setTimeout(() => input.focus(), 50);
}

function hideKmModal() {
  const el = document.getElementById("kmBackdrop");
  if (el) el.style.display = "none";
}

async function submitKmModal() {
  const input = document.getElementById("kmInput");
  const hint = document.getElementById("kmHint");
  const raw = (input?.value ?? "").trim();
  const km = Number(raw.replace(",", "."));

  if (!Number.isFinite(km) || km <= 0) {
    hint.textContent = "Pon un número válido mayor que 0.";
    return;
  }

  try {
    hint.textContent = "Guardando…";
    await apiPost("./api/add_km.php", { km_delta: km });
    hideKmModal();
    await refreshUI({ journeyFx: true });
  } catch (err) {
    console.error(err);
    hint.textContent = err?.message || "No se pudo guardar.";
  }
}

/* ---------- C2: Modal “nuevo hito descubierto” ---------- */
function ensureMilestoneModal() {
  if (document.getElementById("milestoneBackdrop")) return;

  const backdrop = document.createElement("div");
  backdrop.id = "milestoneBackdrop";
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="milestoneTitle">
      <div class="title" id="milestoneTitle">Nuevo hito descubierto</div>
      <div class="hito" id="milestoneHito">—</div>
      <div class="meta" id="milestoneMeta">—</div>
      <div class="actions">
        <button class="btn" id="milestoneOk">Continuar</button>
      </div>
    </div>
  `;

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) hideMilestoneModal();
  });

  document.body.appendChild(backdrop);
  document.getElementById("milestoneOk").addEventListener("click", hideMilestoneModal);
}

function showMilestoneModal({ titulo, acto, diaFrodo }) {
  ensureMilestoneModal();
  document.getElementById("milestoneHito").textContent = titulo;
  document.getElementById("milestoneMeta").textContent = `${acto} · Día ${diaFrodo} del viaje de Frodo`;
  const el = document.getElementById("milestoneBackdrop");
  el.style.display = "flex";
}

function hideMilestoneModal() {
  const el = document.getElementById("milestoneBackdrop");
  if (el) el.style.display = "none";
}

function detectPage() {
  const h = (location.hash || "").replace("#", "").trim();
  if (h === "journey" || h === "map" || h === "history" || h === "progress") return h;

  // fallback por filename (por si alguien abre map.html directo)
  const p = location.pathname.split("/").pop() || "index.html";
  if (p === "index.html" || p === "") return "journey";
  if (p === "map.html") return "map";
  if (p === "history.html") return "history";
  if (p === "progress.html") return "progress";
  return "journey";
}

function highlightNav(page) {
  const nav = document.getElementById("bottomNav");
  if (!nav) return;
  for (const a of nav.querySelectorAll("a")) {
    if (a.dataset.page === page) a.classList.add("active");
  }
}


function showScreen(page) {
  // SPA: todas las pantallas viven en index.html
  const screens = document.querySelectorAll("main.container[id^='screen']");
  screens.forEach(el => el.classList.remove("is-active"));
  const map = {
    journey: "screenJourney",
    map: "screenMap",
    history: "screenHistory",
    progress: "screenProgress",
  };
  const id = map[page] || "screenJourney";
  const active = document.getElementById(id);
  if (active) active.classList.add("is-active");
  // subir arriba para que no parezca que "arrastra" scroll de otra vista
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
}

function setupSpaRouting() {
  // Interceptar clicks del bottom nav (hash routing)
  const nav = document.getElementById("bottomNav");
  if (nav) {
    nav.addEventListener("click", (ev) => {
      const a = ev.target.closest("a");
      if (!a) return;
      const page = a.dataset.page;
      if (!page) return;
      ev.preventDefault();
      // transicion breve para disimular micro-tirones
      startPageTransition(() => {
        location.hash = page;
      });
    });
  }

  window.addEventListener("hashchange", () => {
    const next = detectPage();
    if (next === PAGE) return;
    PAGE = next;
    clearNavActive();
    highlightNav(PAGE);
    showScreen(PAGE);
    // Re-render SOLO si ya tenemos estado cargado
    if (LAST_STATE && HITOS) {
      renderForPage(PAGE).catch(() => {});
    }
  });
}

function clearNavActive() {
  const nav = document.getElementById("bottomNav");
  if (!nav) return;
  for (const a of nav.querySelectorAll("a")) a.classList.remove("active");
}

function startPageTransition(navigateFn) {
  // overlay suave (sin modernidades raras)
  const veil = document.getElementById("page-fade");
  if (!veil) { navigateFn(); return; }
  veil.classList.remove("hide");
  // deja ver la animación
  setTimeout(() => {
    navigateFn();
    // al cambiar hash no hay recarga, así que apagamos enseguida
    setTimeout(() => veil.classList.add("hide"), 120);
  }, 90);
}

function applyActTheme(hitoActual) {
  const acto = (hitoActual?.acto || "").trim();

  document.body.classList.remove('act-1', 'act-2', 'act-3', 'act-4', 'act-epilogo');
  delete document.body.dataset.mordor;

  // Epílogo por nombre (y por seguridad por id final)
  if (acto === "Epílogo" || (hitoActual && Number(hitoActual.id) === 135)) {
    document.body.classList.add('act-epilogo');
    return;
  }

  // 1) La Comarca
  if (acto === "La Comarca") {
    document.body.classList.add('act-1');
    return;
  }

  // 2) Eriador
  if (acto === "Eriador") {
    document.body.classList.add('act-2');
    return;
  }

  // 3) Rivendel y Montañas (frío, serio, aún no oscuro)
  if (acto === "Rivendel y Montañas Nubladas") {
    document.body.classList.add('act-3');
    return;
  }

  // 4) Camino final antes de Mordor (oscuro "casi final")
  if (acto === "Lothlórien y el Anduin" || acto === "Hacia Mordor") {
    document.body.classList.add('act-4');
    return;
  }

  // 5) Mordor: el más oscuro
  if (acto === "Mordor") {
    document.body.classList.add('act-4');
    document.body.dataset.mordor = "1";
    return;
  }

  // Default
  document.body.classList.add('act-2');
}

function registerSW() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => { });
  }
}

function applyEpilogueMode(hitoActual) {
  const isEpilogue = hitoActual && Number(hitoActual.id) === 135;
  document.body.classList.toggle('epilogo', !!isEpilogue);
  // Asegurar tema de epílogo
  if (isEpilogue) document.body.classList.add('act-epilogo');
  else document.body.classList.remove('act-epilogo');

  // Add "Cerrar el libro" button once
  if (isEpilogue) {
    let btn = document.getElementById('btnCerrarLibro');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btnCerrarLibro';
      btn.className = 'btn-cerrar-libro';
      btn.textContent = 'Cerrar el libro';
      btn.onclick = () => {
        // 1) salir visualmente del epílogo
        document.body.classList.remove('epilogo');
        document.body.classList.remove('act-epilogo');

        // 2) ir a una pantalla útil
        window.location.href = "./history.html";
      };

      const container = document.getElementById('screenJourney');
      container && container.appendChild(btn);
    }
  } else {
    const btn = document.getElementById('btnCerrarLibro');
    btn && btn.remove();
  }
}
