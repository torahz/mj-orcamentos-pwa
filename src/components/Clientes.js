// src/components/Clientes.js
import { el, clear, escapeHTML, formatDateBR, debounce, delegate } from '../utils/dom.js';
import { renderHeader } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { listClientes, getCliente, saveCliente, deleteCliente } from '../db.js';
import { openModal, closeModal, confirmDialog } from './Modal.js';
import { showToast } from '../utils/toast.js';

export async function renderClientes() {
  const root = document.getElementById('app-root');
  clear(root);

  const view = el('div', { class: 'view active', id: 'view-clientes' });
  root.appendChild(view);

  renderHeader('Clientes', [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => navigate('/dashboard') }, '←'),
    el('button', { class: 'btn btn-primary', onclick: openClienteModal }, '+ Novo Cliente')
  ]);
  renderBottomNav();
  setActive('/clientes');

  view.innerHTML = `
    <div class="card">
      <div class="card-header" style="flex-wrap:wrap;gap:var(--space-2);">
        <h3 style="margin:0;font-size:var(--fs-lg)">Lista de Clientes</h3>
        <input type="search" id="clientes-busca" class="input" placeholder="Buscar nome, CPF/CNPJ, telefone..." style="min-width:200px;flex:1;max-width:300px">
      </div>
      <div class="card-body" style="padding:0;max-height:calc(100vh - 200px);overflow:auto;">
        <table class="table">
          <thead><tr><th>Nome / Fantasia</th><th>Tipo</th><th>Documento</th><th>Cidade/UF</th><th>Telefone</th><th style="width:100px">Ações</th></tr></thead>
          <tbody id="clientes-tbody"></tbody>
        </table>
        <div id="clientes-empty" style="display:none;padding:var(--space-6);text-align:center;color:var(--brand-graphite-light)">Nenhum cliente encontrado.</div>
      </div>
    </div>
  `;

  const tbody = view.querySelector('#clientes-tbody');
  const empty = view.querySelector('#clientes-empty');
  const busca = view.querySelector('#clientes-busca');

  busca.addEventListener('input', debounce(loadClientes, 300));

  delegate(tbody, '.btn-view', 'click', (e, btn) => openClienteModal(btn.dataset.uuid));
  delegate(tbody, '.btn-delete', 'click', async (e, btn) => {
    if (await confirmDialog('Excluir cliente? Orçamentos vinculados impedirão a exclusão.')) {
      try { await deleteCliente(btn.dataset.uuid); showToast('Excluído', 'success'); loadClientes(); }
      catch (err) { showToast(err.message, 'error'); }
    }
  });

  async function loadClientes() {
    const clientes = await listClientes(busca.value);
    if (clientes.length === 0) { tbody.innerHTML = ''; empty.style.display = 'block'; return; }
    empty.style.display = 'none';
    tbody.innerHTML = clientes.map(c => `
      <tr>
        <td><strong>${escapeHTML(c.nome)}</strong> ${c.fantasia ? `<br><small style="color:var(--brand-graphite-light)">(${escapeHTML(c.fantasia)})</small>` : ''}</td>
        <td><span class="badge ${c.tipo === 'pj' ? 'badge-info' : 'badge-neutral'}">${c.tipo === 'pj' ? 'PJ' : 'PF'}</span></td>
        <td>${escapeHTML(c.cpfCnpj)}</td>
        <td>${escapeHTML(c.cidade || '')}/${escapeHTML(c.uf || '')}</td>
        <td>${escapeHTML(c.telefone || '-')}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-ghost btn-icon btn-view" data-uuid="${escapeHTML(c.uuid)}" title="Ver/Editar">✏️</button>
            <button class="btn btn-ghost btn-icon btn-delete" data-uuid="${escapeHTML(c.uuid)}" title="Excluir" style="color:var(--brand-danger)">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  await loadClientes();
}

// ===== MODAL CLIENTE (Criar/Editar) =====
async function openClienteModal(uuid = null) {
  const cliente = uuid ? await getCliente(uuid) : null;
  const isEdit = !!cliente;

  const formHtml = `
    <form id="form-cliente" novalidate>
      <input type="hidden" name="uuid" value="${escapeHTML(cliente?.uuid || '')}">
      <div class="input-row input-row-2">
        <div>
          <label class="label">Tipo</label>
          <select name="tipo" class="input" id="cliente-tipo-modal" required>
            <option value="pf" ${cliente?.tipo === 'pf' ? 'selected' : ''}>Pessoa Física (CPF)</option>
            <option value="pj" ${cliente?.tipo === 'pj' ? 'selected' : ''}>Pessoa Jurídica (CNPJ)</option>
          </select>
        </div>
        <div>
          <label class="label" id="cliente-doc-label">${cliente?.tipo === 'pj' ? 'CNPJ' : 'CPF'}</label>
          <input type="text" name="cpfCnpj" class="input" id="cliente-doc-input" placeholder="${cliente?.tipo === 'pj' ? '00.000.000/0000-00' : '000.000.000-00'}" value="${escapeHTML(cliente?.cpfCnpj || '')}" required>
        </div>
      </div>
      <div style="margin-top:var(--space-3)"><label class="label">Nome / Razão Social *</label><input type="text" name="nome" class="input" value="${escapeHTML(cliente?.nome || '')}" required></div>
      <div style="margin-top:var(--space-3)"><label class="label">Nome Fantasia</label><input type="text" name="fantasia" class="input" value="${escapeHTML(cliente?.fantasia || '')}"></div>
      <div class="input-row input-row-3" style="margin-top:var(--space-3);">
        <div><label class="label">CEP</label><input type="text" name="cep" class="input" id="cliente-cep" placeholder="00000-000" maxlength="9" value="${escapeHTML(cliente?.cep || '')}"></div>
        <div style="flex:1"><label class="label">Endereço</label><input type="text" name="logradouro" class="input" id="cliente-logradouro" value="${escapeHTML(cliente?.logradouro || '')}"></div>
        <div><label class="label">Nº</label><input type="text" name="numero" class="input" value="${escapeHTML(cliente?.numero || '')}"></div>
      </div>
      <div class="input-row input-row-3" style="margin-top:var(--space-3);">
        <div><label class="label">Complemento</label><input type="text" name="complemento" class="input" value="${escapeHTML(cliente?.complemento || '')}"></div>
        <div><label class="label">Bairro</label><input type="text" name="bairro" class="input" id="cliente-bairro" value="${escapeHTML(cliente?.bairro || '')}"></div>
        <div><label class="label">Cidade/UF</label><input type="text" name="cidadeUf" class="input" id="cliente-cidade-uf" value="${escapeHTML((cliente?.cidade||'') + '/' + (cliente?.uf||''))}"></div>
      </div>
      <div class="input-row input-row-2" style="margin-top:var(--space-3);">
        <div><label class="label">Telefone/WhatsApp</label><input type="tel" name="telefone" class="input" value="${escapeHTML(cliente?.telefone || '')}"></div>
        <div><label class="label">E-mail</label><input type="email" name="email" class="input" value="${escapeHTML(cliente?.email || '')}"></div>
      </div>
    </form>
  `;

  openModal({
    title: isEdit ? 'Editar Cliente' : 'Novo Cliente',
    body: formHtml,
    width: '95vw',
    maxWidth: '550px',
    footer: [
      el('button', { class: 'btn btn-outline', onclick: closeModal }, 'Cancelar'),
      el('button', { class: 'btn btn-primary', onclick: saveClienteModal }, 'Salvar')
    ]
  });

  // Máscara dinâmica
  const tipoSel = document.getElementById('cliente-tipo-modal');
  const docInput = document.getElementById('cliente-doc-input');
  const docLabel = document.getElementById('cliente-doc-label');
  const applyMask = (type) => {
    docLabel.textContent = type === 'pj' ? 'CNPJ' : 'CPF';
    docInput.placeholder = type === 'pj' ? '00.000.000/0000-00' : '000.000.000-00';
    docInput.value = '';
    // Reusa a lógica de máscara do OrcamentoForm (global ou import)
    docInput.removeEventListener('input', docInput._maskHandler);
    docInput._maskHandler = e => {
      let v = e.target.value.replace(/\D/g, '');
      if (type === 'cpf') { if (v.length > 11) v = v.slice(0,11); v = v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2'); }
      else { if (v.length > 14) v = v.slice(0,14); v = v.replace(/(\d{2})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{4})(\d{1,2})$/,'$1-$2'); }
      e.target.value = v;
    };
    docInput.addEventListener('input', docInput._maskHandler);
  };
  tipoSel.addEventListener('change', e => applyMask(e.target.value));
  applyMask(cliente?.tipo || 'pf');

  // CEP
  const cepInput = document.getElementById('cliente-cep');
  let cepTimer;
  cepInput.addEventListener('input', e => {
    clearTimeout(cepTimer);
    const v = e.target.value.replace(/\D/g, '');
    if (v.length === 8) cepTimer = setTimeout(() => fetchCEP(v).then(d => { if(!d.erro){ document.getElementById('cliente-logradouro').value=d.logradouro||''; document.getElementById('cliente-bairro').value=d.bairro||''; document.getElementById('cliente-cidade-uf').value=`${d.localidade||''}/${d.uf||''}`; showToast('Endereço preenchido','success'); } }).catch(()=>{}), 300);
  });
}

async function saveClienteModal() {
  const form = document.getElementById('form-cliente');
  if (!form.reportValidity()) return;
  const fd = new FormData(form);
  const data = Object.fromEntries(fd);
  [data.cidade, data.uf = ''] = (data.cidadeUf || '').split('/').map(part => part.trim());
  delete data.cidadeUf;
  try {
    await saveCliente(data);
    showToast('Cliente salvo!', 'success');
    closeModal();
    // Recarrega lista se estiver na view
    const view = document.getElementById('view-clientes');
    if (view) view.querySelector('#clientes-busca').dispatchEvent(new Event('input'));
  } catch (err) { showToast(err.message, 'error'); }
}

// Importa fetchCEP do utils (precisa estar disponível globalmente ou importado)
import { fetchCEP } from '../utils/cep.js';
