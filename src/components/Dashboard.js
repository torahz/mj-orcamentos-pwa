// src/components/Dashboard.js
import { el, clear, formatCurrency, formatDateBR, delegate, debounce, escapeHTML } from '../utils/dom.js';
import { renderHeader, refreshSyncBadge } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { listOrcamentos, listClientes, getConfig, deleteOrcamento, duplicateOrcamento } from '../db.js';
import { openModal, confirmDialog } from './Modal.js';
import { showToast } from '../utils/toast.js';
import { forceSync } from '../sync.js';

let currentFilters = { status: '', tipo: '', busca: '', sort: 'updatedAt_desc' };
let currentView = 'list'; // 'list' | 'cards'

export async function renderDashboard() {
  const root = document.getElementById('app-root');
  clear(root);

  const view = el('div', { class: 'view active', id: 'view-dashboard' });
  root.appendChild(view);

  renderHeader('Dashboard', [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => forceSync(), title: 'Sincronizar', 'aria-label': 'Sincronizar' }, '🔄'),
    el('button', { class: 'btn btn-primary', onclick: () => navigate('/orcamento/novo') }, '+ Novo')
  ]);
  renderBottomNav();
  setActive('/dashboard');

  view.innerHTML = `
    <div class="dashboard-grid" id="stats-cards"></div>

    <div class="card" style="margin-bottom:var(--space-4);">
      <div class="card-header" style="flex-wrap:wrap;gap:var(--space-2);">
        <h3 style="margin:0;font-size:var(--fs-lg)">Orçamentos & Contratos</h3>
        <div style="display:flex;gap:var(--space-2);flex-wrap:wrap;align-items:center;">
          <input type="search" id="filter-busca" class="input" placeholder="Buscar cliente, número..." style="min-width:180px;flex:1;max-width:300px">
          <select id="filter-status" class="input" style="width:auto;padding:0 8px;font-size:var(--fs-sm)"><option value="">Todos Status</option><option value="rascunho">Rascunho</option><option value="enviado">Enviado</option><option value="aprovado">Aprovado</option><option value="recusado">Recusado</option><option value="convertido">Contrato</option></select>
          <select id="filter-tipo" class="input" style="width:auto;padding:0 8px;font-size:var(--fs-sm)"><option value="">Todos Tipos</option><option value="orcamento">Orçamento</option><option value="contrato">Contrato</option></select>
          <select id="filter-sort" class="input" style="width:auto;padding:0 8px;font-size:var(--fs-sm)"><option value="updatedAt_desc">Recentes</option><option value="data_desc">Data ↓</option><option value="data_asc">Data ↑</option><option value="cliente_asc">Cliente A-Z</option><option value="total_desc">Maior Valor</option></select>
          <button id="btn-view-toggle" class="btn btn-outline btn-sm" title="Alternar visualização">📋</button>
        </div>
      </div>
      <div class="card-body" style="padding:0;overflow:hidden;">
        <div class="table-responsive no-print" style="max-height:calc(100vh - 280px);">
          <table class="table" id="orcamentos-table">
            <thead><tr><th>Nº</th><th>Cliente</th><th>Data</th><th>Validade</th><th>Status</th><th>Tipo</th><th>Total</th><th style="width:80px">Ações</th></tr></thead>
            <tbody id="orcamentos-tbody"></tbody>
          </table>
        </div>
        <div id="orcamentos-cards" style="display:none;padding:var(--space-3);max-height:calc(100vh - 280px);overflow:auto;"></div>
        <div id="empty-state" style="display:none;padding:var(--space-6);text-align:center;color:var(--brand-graphite-light);">Nenhum orçamento encontrado.</div>
      </div>
    </div>
  `;

  // Event Listeners
  const tbody = view.querySelector('#orcamentos-tbody');
  const cardsContainer = view.querySelector('#orcamentos-cards');
  const emptyState = view.querySelector('#empty-state');
  const tableWrap = view.querySelector('.table-responsive');

  view.querySelector('#filter-busca').addEventListener('input', debounce(() => applyFilters(), 300));
  view.querySelector('#filter-status').addEventListener('change', applyFilters);
  view.querySelector('#filter-tipo').addEventListener('change', applyFilters);
  view.querySelector('#filter-sort').addEventListener('change', applyFilters);
  view.querySelector('#btn-view-toggle').addEventListener('click', toggleView);

  // Delegação de ações na tabela
  delegate(view, '.btn-view', 'click', (e, btn) => navigate(`/orcamento/ver?uuid=${btn.dataset.uuid}`));
  delegate(view, '.btn-edit', 'click', (e, btn) => navigate(`/orcamento/editar?uuid=${btn.dataset.uuid}`));
  delegate(view, '.btn-duplicate', 'click', async (e, btn) => {
    if (await confirmDialog('Duplicar este orçamento?')) {
      const novo = await duplicateOrcamento(btn.dataset.uuid);
      showToast('Orçamento duplicado!', 'success');
      navigate(`/orcamento/editar?uuid=${novo.uuid}`);
    }
  });
  delegate(view, '.btn-contract', 'click', async (e, btn) => {
    if (await confirmDialog('Converter para Contrato? Isso mudará o tipo e status.')) {
      const novo = await duplicateOrcamento(btn.dataset.uuid, 'contrato');
      await import('../db.js').then(m => m.saveOrcamento({ ...novo, status: 'aprovado', tipo: 'contrato' }));
      showToast('Contrato criado!', 'success');
      navigate(`/orcamento/ver?uuid=${novo.uuid}`);
    }
  });
  delegate(view, '.btn-parcelas', 'click', (e, btn) => navigate(`/parcelas?uuid=${btn.dataset.uuid}`));
  delegate(view, '.btn-pdf', 'click', (e, btn) => navigate('/orcamento/ver', { uuid: btn.dataset.uuid, imprimir: '1' }));
  delegate(view, '.btn-delete', 'click', async (e, btn) => {
    if (await confirmDialog('Excluir definitivamente? Não pode ser desfeito.')) {
      await deleteOrcamento(btn.dataset.uuid);
      showToast('Excluído.', 'success');
      loadData();
    }
  });

  async function loadData() {
    const [orcamentos, clientes, cfg] = await Promise.all([
      listOrcamentos(currentFilters),
      listClientes(),
      getConfig()
    ]);

    const clienteMap = new Map(clientes.map(c => [c.uuid, c.nome]));

    // Stats
    const hoje = new Date();
    const mesAtual = hoje.getMonth();
    const anoAtual = hoje.getFullYear();

    let recebidoMes = 0, receberMes = 0, acumuladoAno = 0;
    // Simplificado: soma totais de aprovados/convertidos no mês/ano
    for (const o of orcamentos) {
      const dt = new Date(o.data + 'T12:00:00');
      const total = Number(o.total) || 0;
      if (dt.getFullYear() === anoAtual) acumuladoAno += total;
      if (dt.getMonth() === mesAtual && dt.getFullYear() === anoAtual) {
        if (['aprovado', 'convertido'].includes(o.status)) recebidoMes += total;
        else if (['enviado', 'rascunho'].includes(o.status)) receberMes += total;
      }
    }

    view.querySelector('#stats-cards').innerHTML = `
      <div class="stat-card"><div class="stat-card-label">Aprovado no mês</div><div class="stat-card-value success">${formatCurrency(recebidoMes)}</div></div>
      <div class="stat-card"><div class="stat-card-label">Em negociação no mês</div><div class="stat-card-value warning">${formatCurrency(receberMes)}</div></div>
      <div class="stat-card"><div class="stat-card-label">Acumulado Ano</div><div class="stat-card-value gold">${formatCurrency(acumuladoAno)}</div></div>
    `;

    // Render List
    if (orcamentos.length === 0) {
      tableWrap.style.display = 'none';
      cardsContainer.style.display = 'none';
      emptyState.style.display = 'block';
      return;
    }

    emptyState.style.display = 'none';
    if (currentView === 'list') {
      tableWrap.style.display = 'block';
      cardsContainer.style.display = 'none';
      tbody.innerHTML = orcamentos.map(o => `
        <tr>
          <td><strong>${escapeHTML(o.numero)}</strong></td>
          <td>${escapeHTML(clienteMap.get(o.clienteUuid) || '—')}</td>
          <td>${formatDateBR(o.data)}</td>
          <td>${formatDateBR(o.validade)}</td>
          <td><span class="badge ${getStatusBadgeClass(o.status)}">${getStatusLabel(o.status)}</span></td>
          <td>${o.tipo === 'orcamento' ? '📄 Orçamento' : '📑 Contrato'}</td>
          <td><strong>${formatCurrency(o.total)}</strong></td>
          <td>
            <div class="table-actions">
              <button class="btn btn-ghost btn-icon btn-view" data-uuid="${escapeHTML(o.uuid)}" title="Ver">👁️</button>
              <button class="btn btn-ghost btn-icon btn-edit" data-uuid="${escapeHTML(o.uuid)}" title="Editar">✏️</button>
              <button class="btn btn-ghost btn-icon btn-duplicate" data-uuid="${escapeHTML(o.uuid)}" title="Duplicar">📋</button>
              ${o.tipo === 'orcamento' ? `<button class="btn btn-ghost btn-icon btn-contract" data-uuid="${escapeHTML(o.uuid)}" title="Virar Contrato">📑</button>` : ''}
              ${['aprovado','convertido'].includes(o.status) ? `<button class="btn btn-ghost btn-icon btn-parcelas" data-uuid="${escapeHTML(o.uuid)}" title="Parcelas">💰</button>` : ''}
              <button class="btn btn-ghost btn-icon btn-pdf" data-uuid="${escapeHTML(o.uuid)}" title="PDF">📄</button>
              <button class="btn btn-ghost btn-icon btn-delete" data-uuid="${escapeHTML(o.uuid)}" title="Excluir">🗑️</button>
            </div>
          </td>
        </tr>
      `).join('');
    } else {
      tableWrap.style.display = 'none';
      cardsContainer.style.display = 'block';
      cardsContainer.innerHTML = orcamentos.map(o => `
        <div class="card" style="margin-bottom:var(--space-3);">
          <div class="card-header" style="justify-content:space-between;">
            <div><strong>${escapeHTML(o.numero)}</strong> <span class="badge ${getStatusBadgeClass(o.status)}">${getStatusLabel(o.status)}</span></div>
            <div class="table-actions">
              <button class="btn btn-ghost btn-icon btn-view" data-uuid="${escapeHTML(o.uuid)}">👁️</button>
              <button class="btn btn-ghost btn-icon btn-edit" data-uuid="${escapeHTML(o.uuid)}">✏️</button>
              <button class="btn btn-ghost btn-icon btn-pdf" data-uuid="${escapeHTML(o.uuid)}">📄</button>
            </div>
          </div>
          <div class="card-body" style="padding:var(--space-3);display:grid;gap:4px;font-size:var(--fs-sm);">
            <div><strong>Cliente:</strong> ${escapeHTML(clienteMap.get(o.clienteUuid) || '—')}</div>
            <div><strong>Data:</strong> ${formatDateBR(o.data)} | <strong>Validade:</strong> ${formatDateBR(o.validade)}</div>
            <div style="color:var(--brand-gold);font-weight:600;font-size:var(--fs-base)">${formatCurrency(o.total)}</div>
          </div>
        </div>
      `).join('');
    }
  }

  function applyFilters() {
    currentFilters = {
      busca: view.querySelector('#filter-busca').value,
      status: view.querySelector('#filter-status').value,
      tipo: view.querySelector('#filter-tipo').value,
      sort: view.querySelector('#filter-sort').value
    };
    loadData();
  }

  function toggleView() {
    currentView = currentView === 'list' ? 'cards' : 'list';
    view.querySelector('#btn-view-toggle').textContent = currentView === 'list' ? '📋' : '📊';
    loadData();
  }

  function getStatusLabel(s) { const m = { rascunho: 'Rascunho', enviado: 'Enviado', aprovado: 'Aprovado', recusado: 'Recusado', convertido: 'Contrato' }; return m[s] || s; }
  function getStatusBadgeClass(s) { const m = { rascunho: 'badge-neutral', enviado: 'badge-info', aprovado: 'badge-success', recusado: 'badge-danger', convertido: 'badge-warning' }; return m[s] || 'badge-neutral'; }


  await loadData();
  refreshSyncBadge();
}
