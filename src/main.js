import { registerSW } from 'virtual:pwa-register';
import { db } from './db.js';
import { initAuth } from './auth.js';
import { initRouter } from './router.js';
import { startSyncEngine } from './sync.js';
import { el } from './utils/dom.js';
import './styles.css';

try {
  await db.open();
  initAuth();
  startSyncEngine();
  initRouter();
} catch (error) {
  document.querySelector('#app-root').replaceChildren(el('div', { class: 'view active' },
    el('h1', {}, 'Erro ao abrir o armazenamento local'), el('p', {}, error.message),
    el('button', { class: 'btn btn-primary', onclick: () => location.reload() }, 'Tentar novamente')));
}

const update = registerSW({
  onNeedRefresh() {
    document.body.append(el('div', { class: 'update-banner no-print', role: 'status' },
      el('span', {}, 'Nova versão disponível. Salve as edições antes de atualizar.'),
      el('button', { class: 'btn btn-primary', onclick: () => update(true) }, 'Atualizar')));
  },
});
