// api.js - llamadas a backend (sesión PHP)
// Objetivo: que funcione igual en web y en app (Capacitor).
// En app nativa usamos CapacitorHttp (evita CORS/Failed to fetch en WebView).
// En web normal usamos fetch.

const API_BASE_PROD = "https://nicopampa.com/viaje-del-anillo/www/api";

function isCapacitorNative() {
  try {
    if (window?.Capacitor?.isNativePlatform?.()) return true;
    return location.protocol === "capacitor:";
  } catch {
    return false;
  }
}

const IS_NATIVE = isCapacitorNative();
const API_BASE = IS_NATIVE ? API_BASE_PROD : "./api";

function buildUrl(path) {
  const clean = String(path || "")
    .trim()
    .replace(/^\.\/api\/?/, "")
    .replace(/^\/?api\/?/, "")
    .replace(/^\/+/, "");
  return `${API_BASE}/${clean}`;
}

function getCapacitorHttp() {
  // Según versión, puede estar en Plugins o como global
  return (
    window?.Capacitor?.Plugins?.CapacitorHttp ||
    window?.CapacitorHttp ||
    null
  );
}

async function parseJsonSafeFetch(res) {
  try { return await res.json(); } catch { return null; }
}

function extractErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data === "string") return data || fallback;
  if (typeof data === "object" && data.error) return String(data.error);
  return fallback;
}

export async function apiPost(path, payload) {
  const url = buildUrl(path);

  // ✅ App nativa: CapacitorHttp (evita CORS en WebView)
  if (IS_NATIVE) {
    const http = getCapacitorHttp();
    if (!http) throw new Error("CapacitorHttp no disponible en esta build.");

    const resp = await http.request({
      url,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      data: payload ?? {},
      responseType: "json",
    });

    const ok = resp.status >= 200 && resp.status < 300;
    if (!ok) {
      throw new Error(extractErrorMessage(resp.data, `Error HTTP ${resp.status}`));
    }
    return resp.data;
  }

  // 🌐 Web normal
  const res = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload ?? {}),
  });

  const data = await parseJsonSafeFetch(res);
  if (!res.ok) throw new Error(extractErrorMessage(data, `Error HTTP ${res.status}`));
  return data;
}

export async function apiGet(path) {
  const url = buildUrl(path);

  if (IS_NATIVE) {
    const http = getCapacitorHttp();
    if (!http) throw new Error("CapacitorHttp no disponible en esta build.");

    const resp = await http.request({
      url,
      method: "GET",
      responseType: "json",
    });

    const ok = resp.status >= 200 && resp.status < 300;
    if (!ok) {
      throw new Error(extractErrorMessage(resp.data, `Error HTTP ${resp.status}`));
    }
    return resp.data;
  }

  const res = await fetch(url, {
    method: "GET",
    cache: "no-store",
    credentials: "include",
  });

  const data = await parseJsonSafeFetch(res);
  if (!res.ok) throw new Error(extractErrorMessage(data, `Error HTTP ${res.status}`));
  return data;
}
