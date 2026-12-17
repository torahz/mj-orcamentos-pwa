// src/components/Parcelas.js
import { el, clear, formatCurrency, parseCurrency, formatDateBR, parseDateBR, todayISO, addMonths, delegate, escapeHTML } from '../utils/dom.js';
import { renderHeader } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { listParcelas, saveParcela, saveParcelasAutomaticas, deleteParcela, getOrcamento } from '../db.js';
import { openModal, closeModal, confirmDialog, promptDialog } from './Modal.js';
import { showToast } from '../utils/toast.js';

export async function renderParcelas(orcamentoUuid) {
  const root = document.getElementById('app-root');
  clear(root);

  const orcamento = await getOrcamento(orcamentoUuid);
  if (!orcamento) { showToast('Orçamento não encontrado', 'error'); navigate('/dashboard'); return; }

  const view = el('div', { class: 'view active', id: 'view-parcelas' });
  root.appendChild(view);

  renderHeader(`Parcelas - ${orcamento.numero}`, [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => navigate(`/orcamento/ver?uuid=${escapeHTML(orcamentoUuid)}`) }, '←'),
    el('button', { class: 'btn btn-primary', onclick: () => openParcelaModal(orcamentoUuid) }, '+ Nova Parcela'),
    el('button', { class: 'btn btn-outline', onclick: () => gerarParcelasAutomaticas(orcamentoUuid, orcamento.total) }, '🔢 Gerar Automático')
  ]);
  renderBottomNav();
  setActive('/dashboard');

  view.innerHTML = `
    <div class="card">
      <div class="card-body" style="padding:0;max-height:calc(100vh - 180px);overflow:auto;">
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:var(--space-3);padding:var(--space-4);border-bottom:1px solid var(--brand-border);background:var(--brand-bg);font-size:var(--fs-sm);font-weight:600;color:var(--brand-graphite-light);">
          <div>Total: <span id="parcelas-total" style="color:var(--brand-gold)">${formatCurrency(orcamento.total)}</span></div>
          <div>Recebido: <span id="parcelas-recebido" style="color:var(--brand-success)">R$ 0,00</span></div>
          <div>Pendente: <span id="parcelas-pendente" style="color:var(--brand-warning)">R$ 0,00</span></div>
          <div>Atrasado: <span id="parcelas-atrasado" style="color:var(--brand-danger)">R$ 0,00</span></div>
        </div>
        <table class="table">
          <thead><tr><th>#</th><th>Vencimento</th><th>Valor</th><th>Status</th><th>Pagamento</th><th>Forma</th><th style="width:100px">Ações</th></tr></thead>
          <tbody id="parcelas-tbody"></tbody>
        </table>
        <div id="parcelas-empty" style="display:none;padding:var(--space-6);text-align:center;color:var(--brand-graphite-light)">Nenhuma parcela cadastrada. Use "Gerar Automático" ou "+ Nova Parcela".</div>
      </div>
    </div>
  `;

  const tbody = view.querySelector('#parcelas-tbody');
  const empty = view.querySelector('#parcelas-empty');

  // Delegation
    delegate(tbody, '.btn-edit', 'click', (e, btn) => openParcelaModal(orcamentoUuid, btn.dataset.uuid));
    delegate(tbody, '.btn-pay', 'click', async (e, btn) => {
      const uuid = btn.dataset.uuid;
      const parcela = (await listParcelas(orcamentoUuid)).find(p => p.uuid === uuid);
      const dataPag = await promptDialog('Data do pagamento:', todayISO(), 'Marcar como Pago', 'date');
      if (dataPag) {
        const forma = await promptDialog('Forma de pagamento:', 'PIX', 'Forma de Pagamento');
        if (forma) {
          await saveParcela({ ...parcela, status: 'paga', dataPagamento: dataPag, formaPagamento: forma });
          showToast('Marcado como pago!', 'success');
          loadParcelas();
        }
      }
    });
    delegate(tbody, '.btn-delete', 'click', async (e, btn) => {
      if (await confirmDialog('Excluir parcela?')) { await deleteParcela(btn.dataset.uuid); showToast('Excluída', 'success'); loadParcelas(); }
    });

  async function loadParcelas() {
    const parcelas = await listParcelas(orcamentoUuid);
    if (parcelas.length === 0) { tbody.innerHTML = ''; empty.style.display = 'block'; updateSummary(0,0,0,0); return; }
    empty.style.display = 'none';

    let recebido = 0, pendente = 0, atrasado = 0;
    const hoje = todayISO();

    tbody.innerHTML = parcelas.map((p, i) => {
      const venc = p.vencimento;
      let statusClass = 'badge-neutral', statusLabel = p.status;
      if (p.status === 'paga') { statusClass = 'badge-success'; statusLabel = 'Paga'; recebido += p.valor; }
      else if (p.status === 'atrasada' || (venc < hoje && p.status === 'aberta')) { statusClass = 'badge-danger'; statusLabel = 'Atrasada'; atrasado += p.valor; }
      else { statusClass = 'badge-warning'; statusLabel = 'Aberta'; pendente += p.valor; }

      return `
        <tr>
          <td>${i+1}</td>
          <td>${formatDateBR(venc)}</td>
          <td>${formatCurrency(p.valor)}</td>
          <td><span class="badge ${statusClass}">${statusLabel}</span></td>
          <td>${p.dataPagamento ? formatDateBR(p.dataPagamento) : '-'}</td>
          <td>${escapeHTML(p.formaPagamento || '-')}</td>
          <td>
            <div class="table-actions">
              ${p.status !== 'paga' ? `<button class="btn btn-ghost btn-icon btn-pay" data-uuid="${escapeHTML(p.uuid)}" title="Marcar Pago">✅</button>` : ''}
              <button class="btn btn-ghost btn-icon btn-edit" data-uuid="${escapeHTML(p.uuid)}" title="Editar">✏️</button>
              <button class="btn btn-ghost btn-icon btn-delete" data-uuid="${escapeHTML(p.uuid)}" title="Excluir" style="color:var(--brand-danger)">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    updateSummary(orcamento.total, recebido, pendente, atrasado);
  }

  function updateSummary(total, rec, pen, atr) {
    view.querySelector('#parcelas-total').textContent = formatCurrency(total);
    view.querySelector('#parcelas-recebido').textContent = formatCurrency(rec);
    view.querySelector('#parcelas-pendente').textContent = formatCurrency(pen);
    view.querySelector('#parcelas-atrasado').textContent = formatCurrency(atr);
  }

  await loadParcelas();
}

// ===== MODAL PARCELA =====
async function openParcelaModal(orcamentoUuid, uuid = null) {
  const parcelas = await listParcelas(orcamentoUuid);
  const parcela = uuid ? parcelas.find(p => p.uuid === uuid) : null;
  const isEdit = !!parcela;
  const proximoNum = isEdit ? parcela.numero : parcelas.length + 1;
  const valorSugerido = isEdit ? parcela.valor : (parcelas.length ? 0 : (await import('../db.js').then(m => m.getOrcamento(orcamentoUuid))).total);

  const formHtml = `
    <form id="form-parcela" novalidate>
      <input type="hidden" name="uuid" value="${escapeHTML(parcela?.uuid || '')}">
      <input type="hidden" name="orcamentoUuid" value="${escapeHTML(orcamentoUuid)}">
      <div class="input-row input-row-3">
        <div><label class="label">Nº Parcela</label><input type="number" name="numero" class="input" value="${escapeHTML(proximoNum)}" min="1" required></div>
        <div><label class="label">Vencimento</label><input type="date" name="vencimento" class="input" value="${escapeHTML(parcela?.vencimento || todayISO())}" required></div>
        <div><label class="label">Valor</label><input type="text" name="valor" class="input" value="${parcela ? formatCurrency(parcela.valor) : formatCurrency(valorSugerido)}" required></div>
      </div>
      <div class="input-row input-row-2" style="margin-top:var(--space-3);">
        <div><label class="label">Status</label><select name="status" class="input"><option value="aberta" ${parcela?.status === 'aberta' ? 'selected' : ''}>Aberta</option><option value="paga" ${parcela?.status === 'paga' ? 'selected' : ''}>Paga</option><option value="atrasada" ${parcela?.status === 'atrasada' ? 'selected' : ''}>Atrasada</option><option value="parcial" ${parcela?.status === 'parcial' ? 'selected' : ''}>Parcial</option></select></div>
        <div><label class="label">Forma Pagamento</label><input type="text" name="formaPagamento" class="input" value="${escapeHTML(parcela?.formaPagamento || '')}" placeholder="PIX, Boleto, Dinheiro..."></div>
      </div>
      ${parcela?.dataPagamento ? `<div style="margin-top:var(--space-3);font-size:var(--fs-sm);color:var(--brand-success)"><strong>Pago em:</strong> ${formatDateBR(parcela.dataPagamento)} (${escapeHTML(parcela.formaPagamento || '')})</div>` : ''}
      <div style="margin-top:var(--space-3)"><label class="label">Observação</label><textarea name="observacao" class="textarea" rows="2">${escapeHTML(parcela?.observacao || '')}</textarea></div>
    </form>
  `;

  openModal({
    title: isEdit ? `Editar Parcela ${parcela.numero}` : 'Nova Parcela',
    body: formHtml,
    footer: [
      el('button', { class: 'btn btn-outline', onclick: closeModal }, 'Cancelar'),
      el('button', { class: 'btn btn-primary', onclick: saveParcelaModal }, 'Salvar')
    ]
  });

  // Máscara moeda
  const valorInput = document.querySelector('#form-parcela [name="valor"]');
  valorInput.addEventListener('blur', e => e.target.value = formatCurrency(parseCurrency(e.target.value)));
  valorInput.addEventListener('focus', e => e.target.value = String(parseCurrency(e.target.value)));
}

async function saveParcelaModal() {
  const form = document.getElementById('form-parcela');
  if (!form.reportValidity()) return;
  const fd = new FormData(form);
  const data = Object.fromEntries(fd);
  data.valor = parseCurrency(data.valor);
  data.numero = Number(data.numero);
  if (data.valor <= 0) return showToast("Informe um valor maior que zero.", "warning");
  try {
    await saveParcela(data);
    showToast('Parcela salva!', 'success');
    closeModal();
    navigate('/parcelas', { uuid: data.orcamentoUuid });
  } catch (err) { showToast(err.message, 'error'); }
}

// ===== GERAR PARCELAS AUTOMÁTICAS =====
async function gerarParcelasAutomaticas(orcamentoUuid, total) {
  const qtd = await promptDialog('Quantas parcelas?', '3', 'Gerar Parcelas Automáticas', 'number');
  if (!qtd) return;
  const n = Number(qtd);
  if (!Number.isInteger(n) || n < 1 || n > 60) return showToast('Entre 1 e 60 parcelas', 'warning');

  const entrada = await promptDialog('Valor da entrada (0 se não houver):', '0', 'Entrada');
  if (entrada === null) return;
  const valEntrada = parseCurrency(entrada);
  const cents = Math.round((total - valEntrada) * 100);
  if (valEntrada < 0 || cents < n) return showToast("Informe uma entrada abaixo do total e parcelas de pelo menos um centavo.", "warning");
  const base = Math.floor(cents / n);
  const valorParcela = base / 100;
  const hoje = todayISO();

  if (await confirmDialog(`Gerar ${n} parcelas de ${formatCurrency(valorParcela)}${valEntrada ? ` + entrada de ${formatCurrency(valEntrada)}` : ''}?`)) {
    const parcelas = [];
    if (valEntrada > 0) {
      parcelas.push({ valor: valEntrada, vencimento: hoje, observacao: 'Entrada' });
    }
    for (let i = 0; i < n; i++) {
      const vencimento = addMonths(hoje, i + (valEntrada > 0 ? 1 : 0));
      parcelas.push({ valor: (base + (i < cents % n ? 1 : 0)) / 100, vencimento });
    }
    try {
      await saveParcelasAutomaticas(orcamentoUuid, parcelas);
      showToast('Parcelas geradas!', 'success');
      navigate('/parcelas', { uuid: orcamentoUuid });
    } catch (error) {
      showToast(error.message, 'warning');
    }
  }
}
