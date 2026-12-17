import { el } from '../utils/dom.js';
import { isGoogleConfigured, login } from '../auth.js';
import { navigate } from '../router.js';
import { showToast } from '../utils/toast.js';

export function renderAuthView() {
  const buttons = [el('button', { class: 'btn btn-primary', onclick: () => navigate('/dashboard') }, 'Abrir aplicativo')];
  if (isGoogleConfigured()) {
    buttons.push(el('button', { class: 'btn btn-outline', onclick: async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await login(); navigate('/dashboard'); }
      catch (error) { showToast(error.message, 'error'); }
      finally { button.disabled = false; }
    } }, 'Conectar Google Drive'));
  }
  document.querySelector('#app-root').replaceChildren(el('section', { class: 'auth-view' }, el('div', { class: 'auth-card' },
    el('img', { src: import.meta.env.BASE_URL + 'icons/logo-mj.svg', alt: 'MJ Serviços', width: 96, height: 96 }),
    el('h1', {}, 'MJ Orçamentos'), el('p', {}, 'Orçamentos, contratos, clientes e parcelas em um só lugar.'),
    el('div', { class: 'auth-actions' }, buttons))));
}
