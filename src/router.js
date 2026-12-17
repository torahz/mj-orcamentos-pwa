import { renderDashboard } from './components/Dashboard.js';
import { renderOrcamentoForm } from './components/OrcamentoForm.js';
import { renderOrcamentoView } from './components/OrcamentoView.js';
import { renderClientes } from './components/Clientes.js';
import { renderParcelas } from './components/Parcelas.js';
import { renderConfig } from './components/Config.js';
import { renderAuthView } from './components/AuthView.js';
import { closeModal } from './components/Modal.js';
import { el } from './utils/dom.js';

const routes = new Map([
  ['/', renderAuthView], ['/dashboard', renderDashboard], ['/clientes', renderClientes], ['/config', renderConfig],
  ['/orcamento/novo', () => renderOrcamentoForm()],
  ['/orcamento/editar', params => renderOrcamentoForm(params.get('uuid'))],
  ['/orcamento/ver', async params => {
    await renderOrcamentoView(params.get('uuid'));
    if (params.has('imprimir')) {
      const logo = document.querySelector('.document-company img');
      if (logo) {
        await logo.decode().catch(() => {});
        window.print();
      }
    }
  }],
  ['/parcelas', params => renderParcelas(params.get('uuid'))],
]);

let pending = Promise.resolve();
function handleRoute() {
  const hash = location.hash;
  pending = pending.catch(console.error).then(async () => {
    if (hash !== location.hash) return;
    const [path, query] = hash.slice(1).split('?');
    const route = routes.get(path || (localStorage.getItem('mj_started') ? '/dashboard' : '/'));
    if (!route) return navigate('/dashboard');
    if (route !== renderAuthView) localStorage.setItem('mj_started', '1');
    closeModal();
    document.querySelector('.app-header')?.remove();
    document.querySelector('.bottom-nav')?.remove();
    window.scrollTo(0, 0);
    try {
      await route(new URLSearchParams(query));
    } catch (error) {
      console.error(error);
      document.querySelector('#app-root').replaceChildren(el('div', { class: 'view active' },
        el('h1', {}, 'Erro ao carregar a tela'), el('p', {}, error.message),
        el('button', { class: 'btn btn-primary', onclick: () => navigate('/dashboard') }, 'Voltar ao início')));
    }
  });
}

export function initRouter() {
  window.addEventListener('hashchange', handleRoute);
  handleRoute();
}

export function navigate(path, params = {}) {
  const query = new URLSearchParams(params).toString();
  const hash = '#' + path + (query ? (path.includes('?') ? '&' : '?') + query : '');
  if (location.hash === hash) handleRoute();
  else location.hash = hash;
}
