import { el } from '../utils/dom.js';
import { navigate } from '../router.js';
import { getGoogleEmail, isLoggedIn, logout } from '../auth.js';
import { forceSync, getLastSyncAt, hasSyncError, isSyncing } from '../sync.js';
import { openModal, closeModal, confirmDialog } from './Modal.js';
import logo from '../assets/logo-mj-servicos.png';

export function renderHeader(title = 'MJ Serviços', actions = []) {
  document.querySelector('.app-header')?.remove();
  const header = el('header', { class: 'app-header no-print' },
    el('a', { href: '#/dashboard', class: 'app-header-logo', 'aria-label': 'Início' },
      el('img', { src: logo, alt: '', width: 44, height: 44 })),
    el('h1', { class: 'app-header-title', title }, title),
    el('div', { class: 'app-header-actions' },
      el('div', { id: 'sync-badge', role: 'status', class: 'sync-status' }), ...actions,
      el('button', { class: 'btn btn-ghost btn-icon', onclick: showUserMenu, 'aria-label': 'Menu do usuário' }, '☰')));
  document.body.prepend(header);
  refreshSyncBadge();
  return header;
}

export function refreshSyncBadge() {
  const badge = document.querySelector('#sync-badge');
  if (!badge) return;
  const ts = getLastSyncAt();
  let status = ['offline', navigator.onLine ? 'Neste dispositivo' : 'Offline'];
  if (navigator.onLine && isLoggedIn()) {
    if (isSyncing()) status = ['pending', 'Sincronizando'];
    else if (hasSyncError()) status = ['error', 'Sync pendente'];
    else status = ts ? ['synced', 'Drive conectado'] : ['pending', 'Drive conectado'];
  }
  badge.className = 'sync-status ' + status[0];
  badge.title = ts && isLoggedIn() ? 'Última sincronização: ' + new Date(ts).toLocaleString('pt-BR') : status[1];
  badge.replaceChildren(el('span', { class: 'dot', 'aria-hidden': 'true' }), status[1]);
}

function showUserMenu() {
  const menu = el('div', { class: 'account-actions' }, el('p', {}, getGoogleEmail() || 'Google Drive desconectado'),
    el('button', { class: 'btn btn-outline', onclick: () => { closeModal(); navigate('/config'); } }, 'Configurações'));
  if (isLoggedIn()) menu.append(
    el('button', { class: 'btn btn-outline', onclick: () => { closeModal(); forceSync(); } }, 'Sincronizar agora'),
    el('button', { class: 'btn btn-danger', onclick: async () => {
      closeModal();
      if (await confirmDialog('Desconectar o Google Drive deste aplicativo?')) { logout(); navigate('/config'); }
    } }, 'Desconectar Google Drive'));
  openModal({ title: 'Conta', body: menu });
}

window.addEventListener('mj-sync-change', refreshSyncBadge);
