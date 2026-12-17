// src/components/BottomNav.js
import { el } from '../utils/dom.js';
import { navigate } from '../router.js';

const NAV_ITEMS = [
  { path: '/dashboard', icon: '📋', label: 'Orçamentos', exact: true },
  { path: '/clientes', icon: '👥', label: 'Clientes' },
  { path: '/config', icon: '⚙️', label: 'Ajustes' },
];

let navEl = null;

export function renderBottomNav() {
  if (navEl) navEl.remove();

  navEl = el('nav', { class: 'bottom-nav', role: 'navigation', 'aria-label': 'Navegação principal' });

  NAV_ITEMS.forEach(item => {
    const a = el('a', {
      class: 'nav-item',
      href: `#${item.path}`,
      'data-path': item.path,
      onclick: e => {
        // Permite navegação nativa do hash, só marca ativo
        setActive(item.path);
      }
    }, [
      el('span', { style: 'font-size:1.25rem;line-height:1' }, item.icon),
      el('span', { class: 'nav-item-label' }, item.label)
    ]);
    navEl.appendChild(a);
  });

  document.body.appendChild(navEl);
  setActive(window.location.hash.slice(1) || '/dashboard');
  return navEl;
}

export function setActive(path) {
  if (!navEl) return;
  const hash = path.split('?')[0];
  navEl.querySelectorAll('.nav-item').forEach(a => {
    const itemPath = a.dataset.path;
    const isActive = (itemPath === '/dashboard' && (hash === '/dashboard' || hash === '')) || hash.startsWith(itemPath);
    a.classList.toggle('active', isActive);
    a.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
}
