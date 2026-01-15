// utils.js
export function daysSince(dateStr){
  const d0 = new Date(dateStr);
  const d1 = new Date();
  const ms = d1 - d0;
  return Math.max(1, Math.floor(ms / 86400000) + 1);
}

export function clamp(n,min,max){ return Math.max(min, Math.min(max,n)); }

export function byId(id){ return document.getElementById(id); }
