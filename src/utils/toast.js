import { el } from './dom.js';

export function showToast(message, type = 'info', duration = 4000) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = el('div', { class: 'toast-container', 'aria-live': 'polite' });
    document.body.append(container);
  }
  const toast = el('div', { class: 'toast ' + type }, el('span', {}, message),
    el('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Fechar aviso', onclick: () => toast.remove() }, '✕'));
  container.append(toast);
  setTimeout(() => toast.remove(), duration);
}
