// js/modules/utils.js

export function showToast(message, type = "default") {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.className = "toast show" + (type === "error" ? " error" : "");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.className = "toast"; }, 3200);
}

export function escapeHtml(str = "") {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function initials(name = "?") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Avatar dibuat otomatis dari inisial nama + warna seed, tanpa Firebase Storage.
export function avatarColor(seed = "") {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 58%, 48%)`;
}

export function applyAvatar(el, name) {
  el.textContent = initials(name);
  el.style.background = avatarColor(name || "?");
}

export function timeAgo(timestamp) {
  if (!timestamp) return "—";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "Baru saja";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} menit lalu`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
  if (diffSec < 2592000) return `${Math.floor(diffSec / 86400)} hari lalu`;
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export function formatDate(timestamp) {
  if (!timestamp) return "—";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function formatNumber(n = 0) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, "") + "jt";
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "rb";
  return String(n);
}

export function excerpt(text = "", len = 130) {
  const clean = text.trim().replace(/\s+/g, " ");
  return clean.length > len ? clean.slice(0, len).trim() + "…" : clean;
}

export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function skeletonCards(count = 6) {
  return Array.from({ length: count }).map(() => `
    <div class="skeleton-card">
      <div class="skeleton-block skeleton-cover"></div>
      <div class="skeleton-block skeleton-line" style="width:80%"></div>
      <div class="skeleton-block skeleton-line" style="width:95%"></div>
      <div class="skeleton-block skeleton-line" style="width:60%"></div>
    </div>
  `).join("");
}

export function skeletonRows(count = 3) {
  return Array.from({ length: count }).map(() => `
    <div class="skeleton-row">
      <div class="skeleton-block skeleton-thumb"></div>
      <div class="skeleton-row-info">
        <div class="skeleton-block skeleton-line" style="width:50%"></div>
        <div class="skeleton-block skeleton-line" style="width:30%"></div>
      </div>
    </div>
  `).join("");
}
