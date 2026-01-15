// stepsSync.js - sincronización de pasos (Health Connect via @capgo/capacitor-health)
// Uso: import { syncStepsWithBackend } from "./stepsSync.js";

import { apiPost, apiGet } from "./api.js";

// En Capacitor, el plugin vive en window.Capacitor.Plugins.Health.
// No podemos importar desde node_modules directamente en runtime web.
function getHealthPlugin() {
  return (globalThis.Capacitor && globalThis.Capacitor.Plugins && globalThis.Capacitor.Plugins.Health)
    ? globalThis.Capacitor.Plugins.Health
    : null;
}


// Conversión aproximada. Más adelante podemos dejarla configurable en Ajustes.
const STEP_TO_KM = 0.00075;

function ymd(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function startOfTodayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function nowISO() {
  return new Date().toISOString();
}

function localKey() {
  return `vda_steps_last_${ymd()}`;
}

async function getLastSyncedStepsFallback() {
  const v = Number(localStorage.getItem(localKey()) || 0);
  return Number.isFinite(v) ? v : 0;
}

async function setLastSyncedStepsFallback(steps) {
  localStorage.setItem(localKey(), String(Number(steps) || 0));
}

/**
 * Lee pasos desde Health Connect y los suma a tu backend usando add_km.php.
 * Para evitar duplicados, guarda "últimos pasos sincronizados del día" en localStorage como fallback.
 */
export async function syncStepsWithBackend(opts = {}) {
  const { silent = false } = opts || {};
  const Health = getHealthPlugin();

  // 0) Plugin presente
  if (!Health) {
    const err = new Error("Health Connect no está disponible en esta app (plugin no cargado)");
    if (silent) return { ok: false, reason: "no_plugin" };
    throw err;
  }

  // 1) Disponibilidad
  const avail = await Health.isAvailable();
  const available = !!(avail && (avail.available ?? avail.isAvailable ?? avail));
  const reason = (avail && avail.reason) ? avail.reason : null;

  if (!available) {
    const err = new Error(`Health Connect no disponible (${reason || "sin detalle"})`);
    if (silent) return { ok: false, reason: reason || "not_available" };
    throw err;
  }
// 2) Permisos
  await Health.requestAuthorization({
    read: ["steps"],
    write: [],
  });

  // 3) Leer pasos de hoy
  const { samples } = await Health.readSamples({
    dataType: "steps",
    startDate: startOfTodayISO(),
    endDate: nowISO(),
    limit: 5000,
  });

  const stepsToday = (samples || []).reduce((acc, s) => {
    const v = Number(s?.value || 0);
    return acc + (Number.isFinite(v) ? v : 0);
  }, 0);

  // 4) Obtener último valor ya sincronizado (preferimos backend si existe, si no: localStorage)
  let lastSteps = 0;

  try {
    // Si algún día creas ./api/steps_last.php que devuelva {steps}, lo usamos automáticamente
    const r = await apiGet(`./api/steps_last.php?day=${encodeURIComponent(ymd())}`);
    lastSteps = Number(r?.steps || 0);
    if (!Number.isFinite(lastSteps)) lastSteps = 0;
  } catch {
    lastSteps = await getLastSyncedStepsFallback();
  }

  const deltaSteps = Math.max(0, stepsToday - lastSteps);
  const deltaKm = deltaSteps * STEP_TO_KM;

  // Nada nuevo
  if (deltaSteps === 0 || deltaKm < 0.01) {
    return { ok: true, stepsToday, deltaSteps: 0, deltaKm: 0 };
  }

  // 5) Sumar km en tu backend (esto ya existe en tu app)
  await apiPost("./api/add_km.php", { km_delta: deltaKm });

  // 6) Guardar el nuevo "last steps" (si backend existe, también lo intentamos)
  try {
    // Si algún día creas ./api/steps_sync.php, lo usamos automáticamente
    await apiPost("./api/steps_sync.php", {
      day: ymd(),
      stepsToday,
      deltaSteps,
      deltaKm,
    });
  } catch {
    // fallback local
    await setLastSyncedStepsFallback(stepsToday);
  }

  return { ok: true, stepsToday, deltaSteps, deltaKm };
}
