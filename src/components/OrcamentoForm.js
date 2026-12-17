// src/components/OrcamentoForm.js
import { el, clear, formatCurrency, parseCurrency, formatDateBR, parseDateBR, todayISO, addDays, debounce, delegate, escapeHTML } from '../utils/dom.js';
import { renderHeader } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { getConfig, saveOrcamento, getOrcamento, getCliente, listClientes, saveCliente, genUuid } from '../db.js';
import { getSugestoes, learnSugestao } from '../db.js';
import { openModal, closeModal, confirmDialog, alertDialog } from './Modal.js';
import { showToast } from '../utils/toast.js';
import { fetchCEP } from '../utils/cep.js';
import Sortable from 'sortablejs';

let currentOrcamento = null;
let currentCliente = null;
let saving = false;
let itensSortable = null;

// ===== ENTRY POINT =====
export async function renderOrcamentoForm(uuid = null) {
  const root = document.getElementById('app-root');
  clear(root);

  const view = el('div', { class: 'view active', id: 'view-orcamento-form' });
  root.appendChild(view);

  // Carrega dados
  itensSortable?.destroy();
  currentOrcamento = uuid ? await getOrcamento(uuid) : null;
  const cfg = await getConfig();
  currentCliente = null;

  // Cliente
  if (currentOrcamento?.clienteUuid) {
    currentCliente = await getCliente(currentOrcamento.clienteUuid);
  }

  // Header
  renderHeader(currentOrcamento ? `Editar ${currentOrcamento.tipo === 'contrato' ? 'Contrato' : 'Orçamento'} ${currentOrcamento.numero}` : 'Novo Orçamento', [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => navigate('/dashboard'), 'aria-label': 'Voltar' }, '←'),
    el('button', { class: 'btn btn-primary', onclick: handleSave }, '💾 Salvar'),
    el('div', { class: 'btn-group', style: 'display:flex;gap:4px' }, [
      el('button', { class: 'btn btn-outline btn-sm', onclick: () => navigate('/orcamento/ver', { uuid, imprimir: '1' }), disabled: !uuid }, '🖨️ PDF'),
      el('button', { class: 'btn btn-secondary btn-sm', onclick: handleDuplicate }, '📋'),
      el('button', { class: 'btn btn-danger btn-sm', onclick: handleDelete }, '🗑️')
    ])
  ]);
  renderBottomNav();
  setActive('/dashboard'); // Mantém dashboard ativo

  // Build Form
  view.innerHTML = buildFormHTML();
  bindEvents(cfg);
  populateForm(cfg);


}

// ===== HTML TEMPLATE =====
function buildFormHTML() {
  const cols = { dimensoes: true, quantidade: true, unitario: true, total: true };
  return `
    <form id="orcamento-form" novalidate>
      <input type="hidden" id="input-uuid" name="uuid">
      <input type="hidden" id="input-tipo" name="tipo" value="${escapeHTML(currentOrcamento?.tipo || 'orcamento')}">
      <input type="hidden" id="input-status" name="status" value="${escapeHTML(currentOrcamento?.status || 'rascunho')}">
      <input type="hidden" id="input-numero" name="numero">
      <input type="hidden" id="input-cliente-uuid" name="clienteUuid">
      <input type="hidden" id="input-validade" name="validade">

      <!-- SEÇÃO 1: CABEÇALHO -->
      <section class="editor-section card" style="margin-bottom:var(--space-4);">
        <header class="editor-section-title"><h3>📋 Cabeçalho</h3></header>
        <div class="card-body">
          <div class="input-row input-row-3">
            <div>
              <label class="label">Número</label>
              <input type="text" id="input-numero-view" class="input" readonly style="background:var(--brand-bg);cursor:default">
            </div>
            <div>
              <label class="label">Tipo</label>
              <select id="input-tipo-view" class="input">
                <option value="orcamento">📄 Orçamento</option>
                <option value="contrato">📑 Contrato</option>
              </select>
            </div>
            <div>
              <label class="label">Status</label>
              <select id="input-status-view" class="input">
                <option value="rascunho">Rascunho</option>
                <option value="enviado">Enviado</option>
                <option value="aprovado">Aprovado</option>
                <option value="recusado">Recusado</option>
                <option value="convertido">Convertido</option>
              </select>
            </div>
          </div>
          <div class="input-row input-row-2" style="margin-top:var(--space-3);">
            <div>
              <label class="label">Data</label>
              <input type="date" id="input-data" name="data" class="input" required>
            </div>
            <div>
              <label class="label">Validade (dias)</label>
              <input type="number" id="input-validade-dias" name="validadeDias" class="input" min="1" max="365" value="30">
            </div>
          </div>
        </div>
      </section>

      <!-- SEÇÃO 2: CLIENTE -->
      <section class="editor-section card" style="margin-bottom:var(--space-4);">
        <header class="editor-section-title">
          <h3>👤 Cliente</h3>
          <button type="button" id="btn-busca-cliente" class="btn btn-outline btn-sm">🔍 Buscar / Selecionar</button>
        </header>
        <div class="card-body">
          <div class="input-row input-row-2">
            <div>
              <label class="label">Tipo</label>
              <select id="input-cliente-tipo" name="clienteTipo" class="input">
                <option value="pf">Pessoa Física (CPF)</option>
                <option value="pj">Pessoa Jurídica (CNPJ)</option>
              </select>
            </div>
            <div>
              <label class="label" id="label-cpfcnpj">CPF</label>
              <input type="text" id="input-cpfcnpj" name="cpfCnpj" class="input" placeholder="000.000.000-00" required>
            </div>
          </div>
          <div class="input-row" style="margin-top:var(--space-3);">
            <div style="flex:1"><label class="label">Nome / Razão Social *</label><input type="text" id="input-nome" name="nome" class="input" placeholder="Nome completo ou Razão Social" required></div>
            <div style="width:140px"><label class="label">Nome Fantasia</label><input type="text" id="input-fantasia" name="fantasia" class="input" placeholder="Fantasia"></div>
          </div>
          <div class="input-row input-row-3" style="margin-top:var(--space-3);">
            <div>
              <label class="label">CEP</label>
              <input type="text" id="input-cep" name="cep" class="input" placeholder="00000-000" maxlength="9">
            </div>
            <div style="flex:1"><label class="label">Endereço</label><input type="text" id="input-logradouro" name="logradouro" class="input" style="background:var(--brand-bg)"></div>
            <div><label class="label">Nº *</label><input type="text" id="input-numero-end" name="numeroEnd" class="input" placeholder="Número" required autofocus></div>
          </div>
          <div class="input-row input-row-3" style="margin-top:var(--space-3);">
            <div><label class="label">Complemento</label><input type="text" id="input-complemento" name="complemento" class="input"></div>
            <div><label class="label">Bairro</label><input type="text" id="input-bairro" name="bairro" class="input" style="background:var(--brand-bg)"></div>
            <div><label class="label">Cidade / UF</label><input type="text" id="input-cidade-uf" name="cidadeUf" class="input" style="background:var(--brand-bg)"></div>
          </div>
          <div class="input-row input-row-2" style="margin-top:var(--space-3);">
            <div><label class="label">Telefone / WhatsApp</label><input type="tel" id="input-telefone" name="telefone" class="input" placeholder="(00) 00000-0000"></div>
            <div><label class="label">E-mail</label><input type="email" id="input-email" name="email" class="input" placeholder="cliente@email.com"></div>
          </div>
          <p class="text-xs" style="color:var(--brand-graphite-light);margin-top:var(--space-2)">* Campos obrigatórios para salvar o cliente automaticamente.</p>
        </div>
      </section>

      <!-- SEÇÃO 3: ITENS (GRID EXCEL-LIKE) -->
      <section class="editor-section card" style="margin-bottom:var(--space-4);">
        <header class="editor-section-title">
          <h3>🧱 Itens do ${currentOrcamento?.tipo === 'contrato' ? 'Contrato' : 'Orçamento'}</h3>
          <button type="button" id="btn-add-item" class="btn btn-primary btn-sm">+ Adicionar Item</button>
        </header>
        <div class="card-body" style="padding:0;overflow:auto;">
          <table class="items-table" id="items-table">
            <thead>
              <tr>
                <th style="width:40px">#</th>
                <th class="col-desc">Descrição do Serviço / Material</th>
                ${cols.dimensoes ? '<th class="col-dim">Dimensões / Especificações</th>' : ''}
                ${cols.quantidade ? '<th class="col-qtd">Qtd</th>' : ''}
                ${cols.unitario ? '<th class="col-unit">Vl. Unitário</th>' : ''}
                ${cols.total ? '<th class="col-total">Total</th>' : ''}
                <th class="col-actions" style="width:40px"></th>
              </tr>
            </thead>
            <tbody id="items-tbody"></tbody>
            <tfoot>
              <tr>
                <td colspan="${3 + (cols.dimensoes?1:0) + (cols.quantidade?1:0) + (cols.unitario?1:0)}" style="text-align:right;padding:var(--space-3);font-weight:600">Subtotal</td>
                <td class="col-total" id="foot-subtotal" style="font-weight:700;color:var(--brand-graphite)">${formatCurrency(0)}</td>
                <td></td>
              </tr>
              <tr>
                <td colspan="${3 + (cols.dimensoes?1:0) + (cols.quantidade?1:0) + (cols.unitario?1:0)}" style="text-align:right;padding:0  var(--space-3);font-weight:600">
                  Desconto <input type="text" inputmode="decimal" id="input-desconto" name="desconto" class="input" style="width:100px;display:inline-block;padding:4px 8px;font-weight:600" value="0">
                </td>
                <td class="col-total" id="foot-total" style="font-weight:700;font-size:var(--fs-lg);color:var(--brand-gold)">${formatCurrency(0)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <!-- SEÇÃO 4: OBSERVAÇÕES & CONDIÇÕES -->
      <section class="editor-section card" style="margin-bottom:var(--space-4);">
        <header class="editor-section-title"><h3>📝 Observações & Condições</h3></header>
        <div class="card-body" style="display:grid;gap:var(--space-4);">
          <div>
            <label class="label">Observações Importantes <span style="font-weight:400;color:var(--brand-graphite-light)">(sugestões baseadas no histórico)</span></label>
            <textarea id="input-observacoes" name="observacoes" class="textarea" rows="4" placeholder="Ex: Prazo de execução, responsabilidades, materiais por conta do cliente..."></textarea>
            <datalist id="dl-observacoes"></datalist>
          </div>
          <div>
            <label class="label">Condições Gerais <span style="font-weight:400;color:var(--brand-graphite-light)">(formas de pagamento, garantias, prazos)</span></label>
            <textarea id="input-condicoes" name="condicoes" class="textarea" rows="5" placeholder="Ex: Entrada 30%, meio 40%, final 30%. Garantia 5 anos..."></textarea>
            <datalist id="dl-condicoes"></datalist>
          </div>
        </div>
      </section>

      <section class="editor-section card">
        <header class="editor-section-title"><h3>Assinaturas do documento</h3></header>
        <div class="card-body input-row input-row-2">
          <div><label class="label" for="input-assina-prestador">Nome do prestador</label><input class="input" id="input-assina-prestador"></div>
          <div><label class="label" for="input-assina-cargo">Cargo do prestador</label><input class="input" id="input-assina-cargo"></div>
          <div><label class="label" for="input-assina-cliente">Nome de quem assina pelo cliente</label><input class="input" id="input-assina-cliente" placeholder="Nome do cadastro"></div>
          <div><label class="label" for="input-assina-doc">Documento do signatário</label><input class="input" id="input-assina-doc" placeholder="CPF ou CNPJ do cadastro"></div>
        </div>
      </section>
    </form>
  `;
}

// ===== EVENT BINDINGS =====
function bindEvents(cfg) {
  const form = document.getElementById('orcamento-form');
  const view = document.getElementById('view-orcamento-form');

  // --- Cliente Tipo Change (CPF/CNPJ Mask) ---
  view.querySelector('#input-cliente-tipo').addEventListener('change', e => {
    const isPJ = e.target.value === 'pj';
    const cpfInput = view.querySelector('#input-cpfcnpj');
    const label = view.querySelector('#label-cpfcnpj');
    label.textContent = isPJ ? 'CNPJ' : 'CPF';
    cpfInput.placeholder = isPJ ? '00.000.000/0000-00' : '000.000.000-00';
    cpfInput.value = '';
    applyMask(cpfInput, isPJ ? 'cnpj' : 'cpf');
  });

  // --- CEP Lookup ---
  let cepTimeout;
  view.querySelector('#input-cep').addEventListener('input', e => {
    clearTimeout(cepTimeout);
    const val = e.target.value.replace(/\D/g, '');
    if (val.length === 8) {
      cepTimeout = setTimeout(() => { if (view.isConnected) lookupCEP(val); }, 300);
    }
  });

  // --- Busca Cliente Modal ---
  view.querySelector('#btn-busca-cliente').addEventListener('click', openClienteSelector);

  // --- Itens Table ---
  const tbody = view.querySelector('#items-tbody');
  view.querySelector('#btn-add-item').addEventListener('click', () => addItemRow());

  // Delegation para inputs da tabela
  delegate(tbody, 'input, select', 'input', debounce(() => { if (view.isConnected) updateTotals(); }, 100));
  delegate(tbody, 'input[name="descricao"]', 'focusin', (e, input) => setupAutocomplete(input, 'descricao_item'));
  delegate(tbody, 'input[name="dimensoes"]', 'focusin', (e, input) => setupAutocomplete(input, 'dimensoes_item'));
  delegate(tbody, '.btn-delete-item', 'click', (e, btn) => {
    btn.closest('tr').remove();
    updateTotals();
    reorderRows();
  });
  delegate(tbody, '.btn-dup-item', 'click', (e, btn) => duplicateItemRow(btn.closest('tr')));

  // --- Drag & Drop Sortable (SortableJS) ---
    itensSortable = new Sortable(tbody, {
      animation: 150, handle: '.drag-handle', ghostClass: 'sortable-ghost',
      onEnd: () => { reorderRows(); updateTotals(); }
    });

  // --- Observações/Condições Autocomplete ---
  setupAutocomplete(view.querySelector('#input-observacoes'), 'observacoes');
  setupAutocomplete(view.querySelector('#input-condicoes'), 'condicoes');

  // --- Desconto ---
  view.querySelector('#input-desconto').addEventListener('input', updateTotals);

  // --- Tipo/Status Change (Header Sync) ---
  view.querySelector('#input-tipo-view').addEventListener('change', e => {
    form.querySelector('#input-tipo').value = e.target.value;
    view.querySelector('#input-tipo-view').value = e.target.value;
  });
  view.querySelector('#input-status-view').addEventListener('change', e => {
    form.querySelector('#input-status').value = e.target.value;
  });

  // --- Validade Auto ---
  view.querySelector('#input-data').addEventListener('change', e => {
    const dias = parseInt(view.querySelector('#input-validade-dias').value) || 30;
    view.querySelector('#input-validade').value = addDays(e.target.value, dias);
  });
  view.querySelector('#input-validade-dias').addEventListener('input', e => {
    const data = view.querySelector('#input-data').value;
    if (data) view.querySelector('#input-validade').value = addDays(data, parseInt(e.target.value) || 30);
  });

  // --- Form Submit ---
  form.addEventListener('submit', e => { e.preventDefault(); handleSave(); });
}

// ===== POPULATE FORM =====
function populateForm(cfg) {
  const form = document.getElementById('orcamento-form');
  const view = document.getElementById('view-orcamento-form');

  const signatures = currentOrcamento?.assinaturas;
  form.querySelector('#input-assina-prestador').value = signatures?.prestador?.nome || cfg.empresa.razaoSocial || cfg.empresa.nomeFantasia;
  form.querySelector('#input-assina-cargo').value = signatures?.prestador?.cargo || 'Prestador';
  form.querySelector('#input-assina-cliente').value = signatures?.cliente?.nome || '';
  form.querySelector('#input-assina-doc').value = signatures?.cliente?.doc || '';
  if (currentOrcamento) {
    // Dados Principais
    form.uuid.value = currentOrcamento.uuid;
    form.tipo.value = currentOrcamento.tipo;
    form.status.value = currentOrcamento.status;
    form.numero.value = currentOrcamento.numero;
    form.clienteUuid.value = currentOrcamento.clienteUuid || '';
    form.data.value = currentOrcamento.data;
    form.querySelector('#input-validade').value = currentOrcamento.validade;
    form.querySelector('#input-validade-dias').value = Math.ceil((new Date(currentOrcamento.validade) - new Date(currentOrcamento.data)) / 86400000);
    form.querySelector('#input-desconto').value = currentOrcamento.desconto || 0;
    form.querySelector('#input-observacoes').value = currentOrcamento.observacoes || '';
    form.querySelector('#input-condicoes').value = currentOrcamento.condicoes || '';

    // View fields
    view.querySelector('#input-numero-view').value = currentOrcamento.numero;
    view.querySelector('#input-tipo-view').value = currentOrcamento.tipo;
    view.querySelector('#input-status-view').value = currentOrcamento.status;

    // Cliente
    if (currentCliente) {
      populateClienteFields(currentCliente);
    }

    // Itens
    const tbody = view.querySelector('#items-tbody');
    tbody.innerHTML = '';
    (currentOrcamento.itens || []).forEach((item, i) => addItemRow(item, i));
  } else {
    // Novo: Defaults
    const hoje = todayISO();
    form.data.value = hoje;
    form.querySelector('#input-validade').value = addDays(hoje, 30);
    form.querySelector('#input-validade-dias').value = 30;
    form.querySelector('#input-numero-view').value = '(Automático ao salvar)';
    form.querySelector('#input-tipo-view').value = 'orcamento';
    form.querySelector('#input-status-view').value = 'rascunho';

    // Termos/Condições Padrão do Config
    form.querySelector('#input-condicoes').value = cfg.condicoesPadrao || '';
    form.querySelector('#input-observacoes').value = cfg.termosPadrao || '';

    // Uma linha vazia inicial
    addItemRow();
  }
  updateTotals();
  reorderRows();
}

function populateClienteFields(c) {
  const view = document.getElementById('view-orcamento-form');
  view.querySelector('#input-cliente-tipo').value = c.tipo;
  view.querySelector('#input-cliente-tipo').dispatchEvent(new Event('change')); // Ativa máscara
  view.querySelector('#input-cpfcnpj').value = c.cpfCnpj;
  view.querySelector('#input-nome').value = c.nome;
  view.querySelector('#input-fantasia').value = c.fantasia || '';
  view.querySelector('#input-cep').value = c.cep || '';
  view.querySelector('#input-logradouro').value = c.logradouro || '';
  view.querySelector('#input-numero-end').value = c.numero || '';
  view.querySelector('#input-complemento').value = c.complemento || '';
  view.querySelector('#input-bairro').value = c.bairro || '';
  view.querySelector('#input-cidade-uf').value = `${escapeHTML(c.cidade || '')} / ${c.uf || ''}`;
  view.querySelector('#input-telefone').value = c.telefone || '';
  view.querySelector('#input-email').value = c.email || '';
  document.getElementById('orcamento-form').clienteUuid.value = c.uuid;
}

// ===== ITEM ROW MANAGEMENT =====
function addItemRow(data = {}, index = -1) {
  const view = document.getElementById('view-orcamento-form');
  if (!view) return;
  const tbody = view.querySelector('#items-tbody');
  const cols = { dimensoes: true, quantidade: true, unitario: true, total: true };
  const uuid = data.uuid || genUuid();
  const ordem = index >= 0 ? index : tbody.children.length;

  const tr = document.createElement('tr');
  tr.dataset.uuid = uuid;
  tr.dataset.ordem = ordem;
  tr.innerHTML = `
    <td class="drag-handle" style="cursor:grab;color:var(--brand-graphite-light);text-align:center;padding:var(--space-2);">⋮⋮</td>
    <td>
      <input type="hidden" name="itemUuid" value="${escapeHTML(uuid)}">
      <input type="text" name="descricao" class="input" placeholder="Descrição do serviço/material" value="${escapeHTML(data.descricao || '')}" list="dl-descricao" required style="font-size:var(--fs-sm);padding:8px;">
    </td>
    ${cols.dimensoes ? `<td><input type="text" name="dimensoes" class="input" placeholder="Dimensões/Espec." value="${escapeHTML(data.dimensoes || '')}" list="dl-dimensoes" style="font-size:var(--fs-sm);padding:8px;"></td>` : ''}
    ${cols.quantidade ? `<td><input type="number" name="qtd" class="input" value="${escapeHTML(data.qtd || 1)}" min="0" step="0.01" style="font-size:var(--fs-sm);padding:8px;text-align:center;width:70px"></td>` : ''}
    ${cols.unitario ? `<td><input type="text" name="unitario" class="input" value="${data.unitario ? formatCurrency(data.unitario) : ''}" placeholder="0,00" style="font-size:var(--fs-sm);padding:8px;text-align:right;width:90px"></td>` : ''}
    ${cols.total ? `<td class="col-total" style="font-weight:600;color:var(--brand-graphite);padding:var(--space-2);text-align:right">${data.total ? formatCurrency(data.total) : 'R$ 0,00'}</td>` : ''}
    <td style="text-align:center;padding:var(--space-1)">
      <button type="button" class="btn btn-ghost btn-icon btn-dup-item" title="Duplicar" style="padding:4px">📋</button>
      <button type="button" class="btn btn-ghost btn-icon btn-delete-item" title="Excluir" style="padding:4px;color:var(--brand-danger)">🗑️</button>
    </td>
  `;
  tbody.appendChild(tr);

  // Máscara moeda nos inputs unitario
  tr.querySelectorAll('input[name="unitario"]').forEach(inp => {
    inp.addEventListener('blur', e => { e.target.value = formatCurrency(parseCurrency(e.target.value)); });
    inp.addEventListener('focus', e => { e.target.value = String(parseCurrency(e.target.value)); });
  });
}

function duplicateItemRow(tr) {
  const data = {
    descricao: tr.querySelector('input[name="descricao"]').value,
    dimensoes: tr.querySelector('input[name="dimensoes"]')?.value,
    qtd: tr.querySelector('input[name="qtd"]')?.value,
    unitario: parseCurrency(tr.querySelector('input[name="unitario"]')?.value),
  };
  addItemRow(data);
  updateTotals();
  reorderRows();
}

function reorderRows() {
  const tbody = document.getElementById('items-tbody');
  [...tbody.rows].forEach((tr, i) => {
    tr.dataset.ordem = i;
    tr.cells[0].setAttribute("aria-label", "Mover item " + (i + 1));
  });
}

// ===== TOTALS CALCULATION =====
function updateTotals() {
  const view = document.getElementById('view-orcamento-form');
  const tbody = view.querySelector('#items-tbody');
  let subtotal = 0;

  [...tbody.rows].forEach(tr => {
    const qtd = Number(tr.querySelector('input[name="qtd"]').value);
    const unit = parseCurrency(tr.querySelector('input[name="unitario"]')?.value) || 0;
    const total = Math.round(qtd * unit * 100) / 100;
    subtotal += total;
    tr.querySelector('.col-total').textContent = formatCurrency(total);
  });

  const desconto = parseCurrency(view.querySelector('#input-desconto').value) || 0;
  const total = Math.max(0, subtotal - Math.max(0, desconto));

  view.querySelector('#foot-subtotal').textContent = formatCurrency(subtotal);
  view.querySelector('#foot-total').textContent = formatCurrency(total);


}

// ===== AUTOCOMPLETE PREDITIVO =====
async function setupAutocomplete(input, contexto) {
  if (input._autocompleteReady) return;
  input._autocompleteReady = true;
  input.setAttribute('list', `dl-${contexto}`);

  let debounceTimer;
  input.addEventListener('input', async () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const sugestoes = await getSugestoes(contexto, input.value);
      const dl = document.getElementById(`dl-${contexto}`) || document.createElement('datalist');
      dl.id = `dl-${contexto}`;
      dl.innerHTML = sugestoes.map(s => `<option value="${escapeHTML(s)}">`).join('');
      if (!document.getElementById(dl.id)) document.body.appendChild(dl);
      input.setAttribute('list', dl.id);
    }, 200);
  });

  input.addEventListener('blur', () => {
    if (input.value.trim().length >= 3) learnSugestao(input.value, contexto);
  });
}

// ===== CEP LOOKUP =====
async function lookupCEP(cep) {
  const view = document.getElementById('view-orcamento-form');
  const btn = view.querySelector('#input-cep');
  btn.style.background = 'url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27%23CE942A%27%3E%3Ccircle cx=%2712%27 cy=%2712%27 r=%2710%27 stroke=%27white%27 stroke-width=%273%27 stroke-dasharray=%2730%27 stroke-dashoffset=%270%27%3E%3CanimateTransform attributeName=%27transform%27 type=%27rotate%27 from=%270 12 12%27 to=%27360 12 12%27 dur=%271s%27 repeatCount=%27indefinite%27/%3E%3C/circle%3E%3C/svg%3E") center right 8px no-repeat';
  btn.style.backgroundSize = '18px';

  try {
    const data = await fetchCEP(cep);
    if (data.erro) throw new Error('CEP não encontrado');
    if (!view.isConnected || btn.value.replace(/\D/g, '') !== cep) return;
    view.querySelector('#input-logradouro').value = data.logradouro || '';
    view.querySelector('#input-bairro').value = data.bairro || '';
    view.querySelector('#input-cidade-uf').value = `${data.localidade || ''} / ${data.uf || ''}`;
    view.querySelector('#input-numero-end').focus();
    showToast('Endereço preenchido automaticamente', 'success');
  } catch (err) {
    showToast('CEP não encontrado ou erro na busca', 'warning');
  } finally {
    btn.style.background = '';
  }
}

// ===== CLIENTE SELECTOR MODAL =====
async function openClienteSelector() {
  const clientes = await listClientes();
  const body = document.createElement('div');
  body.style.maxHeight = '400px';
  body.style.overflow = 'auto';

  if (clientes.length === 0) {
    body.innerHTML = '<p style="text-align:center;color:var(--brand-graphite-light);padding:var(--space-4)">Nenhum cliente cadastrado.</p>';
  } else {
    const list = document.createElement('div');
    clientes.forEach(c => {
      list.append(el('button', { type: 'button', class: 'btn btn-outline w-full mb-2', onclick: () => {
        populateClienteFields(c);
        closeModal();
      } }, c.nome, c.fantasia ? ' (' + c.fantasia + ')' : '', c.cpfCnpj ? ' · ' + c.cpfCnpj : ''));
    });
    body.appendChild(list);
  }

  openModal({
    title: 'Selecionar Cliente',
    body,
    width: '95vw',
    maxWidth: '600px',
    footer: [
      el('button', { class: 'btn btn-outline', onclick: closeModal }, 'Cancelar'),
      el('button', { class: 'btn btn-primary', onclick: openNovoClienteModal }, '+ Novo Cliente')
    ]
  });

}

// ===== NOVO CLIENTE MODAL (Rápido) =====
function openNovoClienteModal() {
  openModal({
    title: 'Novo Cliente Rápido',
    body: el('form', { id: 'form-novo-cliente' }, [
      el('div', { class: 'input-row input-row-2' }, [
        el('div', {}, [ el('label', { class: 'label' }, 'Tipo'), el('select', { class: 'input', name: 'tipo' }, [ el('option', { value: 'pf' }, 'Pessoa Física'), el('option', { value: 'pj' }, 'Pessoa Jurídica') ]) ]),
        el('div', {}, [ el('label', { class: 'label' }, 'CPF/CNPJ'), el('input', { class: 'input', name: 'cpfCnpj', placeholder: '000.000.000-00' }) ])
      ]),
      el('div', { style: 'margin-top:var(--space-3)' }, [ el('label', { class: 'label' }, 'Nome / Razão Social *'), el('input', { class: 'input', name: 'nome', required: true }) ]),
      el('div', { style: 'margin-top:var(--space-3)' }, [ el('label', { class: 'label' }, 'Telefone'), el('input', { class: 'input', name: 'telefone', type: 'tel' }) ]),
      el('div', { style: 'margin-top:var(--space-3)' }, [ el('label', { class: 'label' }, 'E-mail'), el('input', { class: 'input', name: 'email', type: 'email' }) ]),
    ]),
    footer: [
      el('button', { class: 'btn btn-outline', onclick: closeModal }, 'Cancelar'),
      el('button', { class: 'btn btn-primary', onclick: async (e) => {
        e.preventDefault();
        const form = document.getElementById('form-novo-cliente');
        if (!form.reportValidity()) return;
        const fd = new FormData(form);
        const data = Object.fromEntries(fd);
        data.tipo = data.tipo || 'pf';
        try {
          const cliente = await saveCliente(data);
          populateClienteFields(cliente);
          showToast('Cliente criado e selecionado!', 'success');
          closeModal();
        } catch (err) { showToast(err.message, 'error'); }
      }}, 'Salvar e Selecionar')
    ]
  });

  // Máscara CPF/CNPJ dinâmica no modal
  const tipoSel = document.querySelector('#form-novo-cliente [name="tipo"]');
  const cpfInput = document.querySelector('#form-novo-cliente [name="cpfCnpj"]');
  tipoSel.addEventListener('change', e => applyMask(cpfInput, e.target.value === 'pj' ? 'cnpj' : 'cpf'));
  applyMask(cpfInput, 'cpf');
}

// ===== MÁSCARAS =====
function applyMask(input, type) {
  input.removeEventListener('input', input._maskHandler);
  input._maskHandler = e => {
    let v = e.target.value.replace(/\D/g, '');
    if (type === 'cpf') {
      if (v.length > 11) v = v.slice(0, 11);
      v = v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
    } else if (type === 'cnpj') {
      if (v.length > 14) v = v.slice(0, 14);
      v = v.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
    }
    e.target.value = v;
  };
  input.addEventListener('input', input._maskHandler);
}

// ===== COLLECT & VALIDATE =====
function collectFormData(cfg) {
  const form = document.getElementById('orcamento-form');
  const view = document.getElementById('view-orcamento-form');

  // Itens
  const itens = [];
  view.querySelectorAll('#items-tbody tr').forEach((tr, i) => {
    const desc = tr.querySelector('input[name="descricao"]').value.trim();
    if (!desc) return; // Pula linhas vazias
    const qtd = Number(tr.querySelector('input[name="qtd"]').value);
    const unit = parseCurrency(tr.querySelector('input[name="unitario"]')?.value) || 0;
    itens.push({
      uuid: tr.querySelector('input[name="itemUuid"]').value,
      descricao: desc,
      dimensoes: tr.querySelector('input[name="dimensoes"]')?.value.trim() || '',
      qtd, unitario: unit,
      total: Math.round(qtd * unit * 100) / 100,
      ordem: i
    });
  });

  // Cliente (salva/atualiza se tiver nome)
  const clienteUuid = form.clienteUuid.value;
  const nomeCliente = form.querySelector('#input-nome').value.trim();
  return {
    uuid: form.uuid.value || genUuid(),
    tipo: form.tipo.value,
    status: form.status.value,
    numero: form.numero.value,
    clienteUuid,
    clienteNome: nomeCliente,
    data: form.data.value,
    validade: form.querySelector('#input-validade').value,
    itens,
    subtotal: parseCurrency(view.querySelector('#foot-subtotal').textContent),
    desconto: parseCurrency(form.querySelector('#input-desconto').value),
    total: parseCurrency(view.querySelector('#foot-total').textContent),
    observacoes: form.querySelector('#input-observacoes').value,
    condicoes: form.querySelector('#input-condicoes').value,
    assinaturas: {
      prestador: { nome: form.querySelector('#input-assina-prestador').value.trim(), cargo: form.querySelector('#input-assina-cargo').value.trim(), doc: cfg.empresa?.cnpj },
      cliente: { nome: form.querySelector('#input-assina-cliente').value.trim() || nomeCliente, doc: form.querySelector('#input-assina-doc').value.trim() || form.querySelector('#input-cpfcnpj').value }
    }
  };
}

function validateFormSilent() {
  const form = document.getElementById('orcamento-form');
  if (!form.data.value) return false;
  if (!form.querySelector('#input-nome').value.trim()) return false;
  const itens = form.querySelectorAll('#items-tbody tr');
  let hasValidItem = false;
  for (const row of itens) {
    if (!row.querySelector('[name=descricao]').value.trim()) continue;
    const qty = row.querySelector('[name=qtd]');
    if (!qty.checkValidity() || Number(qty.value) <= 0 || parseCurrency(row.querySelector('[name=unitario]').value) < 0) return false;
    hasValidItem = true;
  }
  return hasValidItem;
}

async function handleSave() {
  if (!validateFormSilent()) {
    showToast('Preencha data, cliente e pelo menos um item.', 'warning');
    return;
  }

  if (saving) return;
  saving = true;
  const form = document.getElementById('orcamento-form');
  try {
    const cfg = await getConfig();
    const data = collectFormData(cfg);
    const [cidade, uf] = form.querySelector('#input-cidade-uf').value.split('/').map(part => part.trim());
    const clienteData = {
      uuid: data.clienteUuid || undefined,
      tipo: form.querySelector('#input-cliente-tipo').value,
      nome: form.querySelector('#input-nome').value,
      fantasia: form.querySelector('#input-fantasia').value,
      cpfCnpj: form.querySelector('#input-cpfcnpj').value,
      cep: form.querySelector('#input-cep').value,
      logradouro: form.querySelector('#input-logradouro').value,
      numero: form.querySelector('#input-numero-end').value,
      complemento: form.querySelector('#input-complemento').value,
      bairro: form.querySelector('#input-bairro').value,
      cidade,
      uf: uf || '',
      telefone: form.querySelector('#input-telefone').value,
      email: form.querySelector('#input-email').value,
    };
    const saved = await saveOrcamento(data, clienteData);
    showToast(`${data.tipo === 'contrato' ? 'Contrato' : 'Orçamento'} salvo!`, 'success');
    navigate(`/orcamento/ver?uuid=${saved.uuid}`);
  } catch (err) {
    showToast('Erro ao salvar: ' + err.message, 'error');
  } finally { saving = false; }
}

async function handleDuplicate() {
  if (!currentOrcamento) return;
  if (await confirmDialog('Duplicar este orçamento?')) {
    const novo = await import('../db.js').then(m => m.duplicateOrcamento(currentOrcamento.uuid, currentOrcamento.tipo));
    showToast('Duplicado!', 'success');
    navigate(`/orcamento/editar?uuid=${novo.uuid}`);
  }
}

async function handleDelete() {
  if (!currentOrcamento) return;
  if (await confirmDialog('Excluir definitivamente?')) {
    await import('../db.js').then(m => m.deleteOrcamento(currentOrcamento.uuid));
    showToast('Excluído.', 'success');
    navigate('/dashboard');
  }
}
