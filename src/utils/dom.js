// src/utils/dom.js
export function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  Object.entries(attrs).forEach(([key, val]) => {
    if (val === false || val == null) return;
    if (key === 'class') element.className = val;
    else if (key === 'style' && typeof val === 'object') Object.assign(element.style, val);
    else if (key.startsWith('on') && typeof val === 'function') element.addEventListener(key.slice(2).toLowerCase(), val);
    else if (key === 'dataset') Object.assign(element.dataset, val);
    else element.setAttribute(key, val);
  });
  children.flat(Infinity).forEach(child => {
    if (child == null) return;
    if (typeof child === 'string' || typeof child === 'number') element.appendChild(document.createTextNode(child));
    else element.appendChild(child);
  });
  return element;
}

export function mount(parent, child) { parent.appendChild(child); return child; }
export function unmount(el) { el?.remove(); }
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
export function qs(sel, root = document) { return root.querySelector(sel); }
export function qsa(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function delegate(parent, selector, event, handler) {
  parent.addEventListener(event, e => {
    const target = e.target.closest(selector);
    if (target && parent.contains(target)) handler.call(target, e, target);
  });
}

export function formatCurrency(val) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0); }
export function parseCurrency(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const clean = String(value ?? '').replace(/[^\d.,-]/g, '');
  const normalized = clean.includes(',') ? clean.replaceAll('.', '').replace(',', '.') : clean.replace(/\.(?=\d{3}(?:\.|$))/g, '');
  return Number(normalized) || 0;
}
export function formatDateBR(iso) { if (!iso) return ''; const [y,m,d] = iso.split('T')[0].split('-'); return `${d}/${m}/${y}`; }
export function parseDateBR(br) { if (!br) return ''; const [d,m,y] = br.split('/'); return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`; }
export function todayISO() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}
export function addDays(iso, days) {
  if (!iso) return '';
  const date = new Date(iso + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function addMonths(iso, months) {
  const date = new Date(iso + 'T00:00:00Z');
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}
export function debounce(callback, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}
export function escapeHTML(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
}
