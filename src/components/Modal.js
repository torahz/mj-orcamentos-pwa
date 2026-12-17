// src/components/Modal.js
import { el, escapeHTML } from '../utils/dom.js';

let currentModal = null;

export function openModal({ title, body, footer, width = '90vw', maxWidth = '500px', closeOnOverlay = true, onClose }) {
  closeModal();
  const overlay = el('div', { class: 'overlay' });
  const modal = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: { width, maxWidth } });

  modal.innerHTML = `
    <div class="modal-header">
      <h3 class="modal-title"></h3>
      <button class="btn btn-ghost btn-icon" aria-label="Fechar">✕</button>
    </div>
    <div class="modal-body"></div>
    <div class="modal-footer"></div>
  `;

  modal.querySelector('.modal-title').textContent = title;
  const bodyEl = modal.querySelector('.modal-body');
  const footerEl = modal.querySelector('.modal-footer');

  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof Node) bodyEl.appendChild(body);
  else if (typeof body === 'function') body(bodyEl);

  if (footer) {
    if (Array.isArray(footer)) footer.forEach(btn => footerEl.appendChild(btn));
    else footerEl.appendChild(footer);
  } else {
    footerEl.appendChild(el('button', { class: 'btn btn-primary', onclick: closeModal }, 'Fechar'));
  }

  modal.querySelector('.modal-header button').onclick = closeModal;
  if (closeOnOverlay) overlay.onclick = e => { if (e.target === overlay) closeModal(); };

  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  const previousFocus = document.activeElement;
  requestAnimationFrame(() => {
    overlay.classList.add('open');
    (modal.querySelector('[autofocus]') || modal.querySelector('button')).focus();
  });
  overlay.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeModal();
  });
  currentModal = { overlay, previousFocus, onClose };
  return overlay;
}

export function closeModal() {
  if (currentModal) {
    const { overlay, previousFocus, onClose } = currentModal;
    currentModal = null;
    overlay.remove();
    previousFocus?.focus();
    onClose?.();
  }
}

export function confirmDialog(message, title = 'Confirmar') {
  return new Promise(resolve => {
    openModal({
      title,
      body: `<p style="margin:0;color:var(--brand-graphite)">${escapeHTML(message)}</p>`,
      footer: [
        el('button', { class: 'btn btn-outline', onclick: () => { closeModal(); resolve(false); } }, 'Cancelar'),
        el('button', { class: 'btn btn-danger', onclick: () => { resolve(true); closeModal(); } }, 'Confirmar')
      ],
      onClose: () => resolve(false)
    });
  });
}

export function alertDialog(message, title = 'Atenção') {
  return new Promise(resolve => {
    openModal({
      title,
      body: `<p style="margin:0;color:var(--brand-graphite)">${escapeHTML(message)}</p>`,
      footer: [ el('button', { class: 'btn btn-primary', onclick: () => { resolve(true); closeModal(); } }, 'OK') ],
      onClose: () => resolve(false)
    });
  });
}

export function promptDialog(message, defaultValue = '', title = 'Entrada', type = 'text') {
  return new Promise(resolve => {
    let inputEl;
    openModal({
      title,
      body: el('div', {}, [
        el('p', { style: 'margin:0 0 12px;color:var(--brand-graphite)' }, message),
        inputEl = el('input', { class: 'input', type, value: defaultValue, autofocus: true })
      ]),
      footer: [
        el('button', { class: 'btn btn-outline', onclick: () => { closeModal(); resolve(null); } }, 'Cancelar'),
        el('button', { class: 'btn btn-primary', onclick: () => { resolve(inputEl.value); closeModal(); } }, 'OK')
      ],
      onClose: () => resolve(null)
    });
    inputEl.addEventListener('keydown', e => { if (e.key === 'Enter') { resolve(inputEl.value); closeModal(); } });
  });
}
