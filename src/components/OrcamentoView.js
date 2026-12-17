// src/components/OrcamentoView.js
import { el, clear, formatCurrency, formatDateBR, escapeHTML } from '../utils/dom.js';
import { renderHeader } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { getOrcamento, getCliente, getConfig, saveOrcamento } from '../db.js';
import { showToast } from '../utils/toast.js';
import { openModal, confirmDialog } from './Modal.js';

export async function renderOrcamentoView(uuid) {
  const root = document.getElementById('app-root');
  clear(root);

  const orcamento = await getOrcamento(uuid);
  if (!orcamento) { showToast('Não encontrado', 'error'); navigate('/dashboard'); return; }

  const [cliente, cfg] = await Promise.all([
    orcamento.clienteUuid ? getCliente(orcamento.clienteUuid) : null,
    getConfig()
  ]);

  const view = el('div', { class: 'view active print-version', id: 'view-orcamento-view' });
  root.appendChild(view);

  renderHeader(`${orcamento.tipo === 'contrato' ? 'Contrato' : 'Orçamento'} ${orcamento.numero}`, [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => navigate('/dashboard') }, '←'),
    el('button', { class: 'btn btn-outline', onclick: () => navigate(`/orcamento/editar?uuid=${uuid}`) }, '✏️ Editar'),
    el('button', { class: 'btn btn-outline', onclick: () => navigate('/parcelas', { uuid }) }, 'Parcelas'),
    el('button', { class: 'btn btn-primary', onclick: () => window.print() }, '🖨️ PDF / Imprimir')
  ]);
  renderBottomNav();
  setActive('/dashboard');

  view.innerHTML = buildPrintHTML(orcamento, cliente, cfg);
  const layout = cfg.layout;
  const validColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  view.style.setProperty('--brand-graphite', validColor(layout.corPrimaria, '#24272a'));
  view.style.setProperty('--brand-gold', validColor(layout.corSecundaria, '#ce942a'));
  view.style.setProperty('--font-familia', /^[a-z ,'-]+$/i.test(layout.fonteFamilia) ? layout.fonteFamilia : 'system-ui');
  view.style.setProperty('--font-tamanho', /^(9|10|11|12)pt$/.test(layout.fonteTamanho) ? layout.fonteTamanho : '10pt');
  const margins = ['Top', 'Right', 'Bottom', 'Left'].map(side => Math.min(50, Math.max(0, Number(layout['margem' + side]) || 0)) + 'mm');
  const pageStyle = document.createElement('style');
  pageStyle.textContent = '@media print { @page { size: A4; margin: ' + margins.join(' ') + '; } }';
  view.append(pageStyle);

  // Botão "Virar Contrato" se for orçamento aprovado/enviado
  if (orcamento.tipo === 'orcamento' && ['aprovado', 'enviado'].includes(orcamento.status)) {
    const btn = el('button', { class: 'btn btn-secondary no-print', style: 'position:fixed;bottom:80px;right:16px;z-index:50;box-shadow:var(--shadow-lg)', onclick: async () => {
      if (await confirmDialog('Converter para Contrato?')) {
        const novo = await import('../db.js').then(m => m.duplicateOrcamento(uuid, 'contrato'));
        await saveOrcamento({ ...novo, status: 'aprovado', tipo: 'contrato' });
        showToast('Contrato criado!', 'success');
        navigate(`/orcamento/ver?uuid=${novo.uuid}`);
      }
    }}, '📑 Virar Contrato');
    view.appendChild(btn);
  }
}

function buildPrintHTML(o, c, cfg) {
  const emp = cfg.empresa || {};
  const cols = cfg.layout?.mostrarColunas || { dimensoes: true, quantidade: true, unitario: true, total: true };
  const itemsHtml = (o.itens || []).map((item, i) => `
    <tr>
      <td style="text-align:center;padding:4px 6px">${i+1}</td>
      <td style="padding:4px 6px">${escapeHTML(item.descricao)}</td>
      ${cols.dimensoes ? `<td style="padding:4px 6px;font-size:9pt">${escapeHTML(item.dimensoes || '')}</td>` : ''}
      ${cols.quantidade ? `<td style="text-align:center;padding:4px 6px">${escapeHTML(item.qtd || 1)}</td>` : ''}
      ${cols.unitario ? `<td style="text-align:right;padding:4px 6px">${formatCurrency(item.unitario)}</td>` : ''}
      ${cols.total ? `<td style="text-align:right;padding:4px 6px;font-weight:600">${formatCurrency(item.total)}</td>` : ''}
    </tr>
  `).join('');

  const cidadeEmp = [emp.endereco?.cidade, emp.endereco?.uf].filter(Boolean).join(" / ");
  const enderecoEmp = [emp.endereco?.logradouro, emp.endereco?.numero, emp.endereco?.bairro, cidadeEmp, emp.endereco?.cep].filter(Boolean).join(', ');

  return `
    <!-- CABEÇALHO FIXO PARA PRINT -->
    <header id="header-print" class="no-print" style="display:none;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--brand-graphite);padding-bottom:10px;margin-bottom:15px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${import.meta.env.BASE_URL}icons/logo-mj.svg" width="60" height="60" alt="">
          <div>
            <h1 style="margin:0;font-size:1.5rem;color:var(--brand-graphite)">${escapeHTML(emp.nomeFantasia || 'MJ Serviços')}</h1>
            <small style="color:#666">${escapeHTML(emp.razaoSocial || '')} | CNPJ: ${escapeHTML(emp.cnpj || '')}</small><br>
            <small style="color:#666">${escapeHTML(enderecoEmp)}</small><br>
            <small style="color:#666">Tel: ${escapeHTML(emp.telefone || '')} | ${escapeHTML(emp.email || '')}</small>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:1.5rem;font-weight:700;color:var(--brand-gold);text-transform:uppercase">${o.tipo === 'contrato' ? 'Contrato' : 'Orçamento'} Nº ${escapeHTML(o.numero)}</div>
          <div style="font-size:0.85rem;color:#666;margin-top:4px">Data: ${escapeHTML(formatDateBR(o.data))} | Validade: ${escapeHTML(formatDateBR(o.validade))}</div>
        </div>
      </div>
    </header>

    <!-- RODAPÉ FIXO PARA PRINT -->
    <footer id="footer-print" class="no-print" style="display:none;">
      <div style="display:flex;justify-content:space-between;font-size:7pt;color:#999;border-top:1px solid #ddd;padding-top:5px;">
        <span>${escapeHTML(emp.nomeFantasia)} - ${escapeHTML(emp.cnpj)}</span>
        <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
        <span>Gerado em ${new Date().toLocaleString('pt-BR')}</span>
      </div>
    </footer>

    <!-- CORPO DO DOCUMENTO -->
    <div style="font-family:var(--font-familia,'Inter'),sans-serif;font-size:var(--font-tamanho,10pt);line-height:1.5;color:#000;">

      <!-- DADOS CLIENTE -->
      <div style="margin-bottom:20px;padding:12px;background:#f5f5f5;border-radius:6px;border:1px solid #ddd;">
        <h3 style="margin:0 0 8px;font-size:1rem;color:var(--brand-graphite);border-bottom:1px solid #ddd;padding-bottom:4px">Dados do Cliente</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:0.9rem;">
          <div><strong>Nome/Razão:</strong> ${escapeHTML(c?.nome || 'Não informado')}</div>
          <div><strong>${c?.tipo === 'pj' ? 'CNPJ' : 'CPF'}:</strong> ${escapeHTML(c?.cpfCnpj || 'Não informado')}</div>
          <div><strong>Endereço:</strong> ${[c?.logradouro, c?.numero, c?.complemento, c?.bairro, [c?.cidade, c?.uf].filter(Boolean).join(' / '), c?.cep].filter(Boolean).join(', ') || 'Não informado'}</div>
          <div><strong>Contato:</strong> ${escapeHTML(c?.telefone || '')} ${c?.email ? `| ${escapeHTML(c.email)}` : ''}</div>
        </div>
      </div>

      <!-- ITENS -->
      <table style="width:100%;border-collapse:collapse;margin-bottom:15px;font-size:9pt;border:1px solid #ccc;">
        <thead>
          <tr style="background:#24272A;color:white;">
            <th style="padding:6px;text-align:center;width:30px">#</th>
            <th style="padding:6px;text-align:left">Descrição dos Serviços / Materiais</th>
            ${cols.dimensoes ? '<th style="padding:6px;text-align:left">Dimensões / Especificações</th>' : ''}
            ${cols.quantidade ? '<th style="padding:6px;text-align:center;width:50px">Qtd</th>' : ''}
            ${cols.unitario ? '<th style="padding:6px;text-align:right;width:80px">Vl. Unit.</th>' : ''}
            ${cols.total ? '<th style="padding:6px;text-align:right;width:80px">Total</th>' : ''}
          </tr>
        </thead>
        <tbody>${itemsHtml}</tbody>
        <tfoot>
          <tr style="background:#f0f0f0;font-weight:600;">
            <td colspan="${1 + (cols.dimensoes?1:0) + (cols.total ? 0 : 1) + (cols.quantidade?1:0) + (cols.unitario?1:0)}" style="text-align:right;padding:8px 6px;border-top:2px solid #000">Subtotal</td>
            ${cols.total ? `<td style="text-align:right;padding:8px 6px;border-top:2px solid #000">${formatCurrency(o.subtotal)}</td>` : ''}
          </tr>
          <tr style="font-weight:600;">
            <td colspan="${1 + (cols.dimensoes?1:0) + (cols.total ? 0 : 1) + (cols.quantidade?1:0) + (cols.unitario?1:0)}" style="text-align:right;padding:8px 6px">Desconto</td>
            ${cols.total ? `<td style="text-align:right;padding:8px 6px">${formatCurrency(o.desconto)}</td>` : ''}
          </tr>
          <tr style="background:#24272A;color:#CE942A;font-size:1.1rem;font-weight:700;">
            <td colspan="${1 + (cols.dimensoes?1:0) + (cols.total ? 0 : 1) + (cols.quantidade?1:0) + (cols.unitario?1:0)}" style="text-align:right;padding:10px 6px">TOTAL</td>
            ${cols.total ? `<td style="text-align:right;padding:10px 6px">${formatCurrency(o.total)}</td>` : ''}
          </tr>
        </tfoot>
      </table>

      <!-- OBSERVAÇÕES -->
      ${o.observacoes ? `
      <div style="margin-bottom:15px;padding:12px;background:#fff8e1;border-left:4px solid #f57f17;border-radius:0 6px 6px 0;">
        <h4 style="margin:0 0 6px;font-size:0.95rem;color:#f57f17">⚠️ Observações Importantes</h4>
        <p style="margin:0;white-space:pre-wrap;font-size:0.9rem">${escapeHTML(o.observacoes)}</p>
      </div>` : ''}

      <!-- CONDIÇÕES -->
      ${o.condicoes ? `
      <div style="margin-bottom:25px;padding:12px;background:#e3f2fd;border-left:4px solid #1565c0;border-radius:0 6px 6px 0;">
        <h4 style="margin:0 0 6px;font-size:0.95rem;color:#1565c0">📋 Condições Gerais</h4>
        <p style="margin:0;white-space:pre-wrap;font-size:0.9rem">${escapeHTML(o.condicoes)}</p>
      </div>` : ''}

      <!-- ASSINATURAS -->
      <div class="assinaturas-print" style="margin-top:40px;padding-top:20px;border-top:1px solid #ccc;page-break-inside:avoid;">
        <div class="assinatura-bloco" style="width:45%;text-align:center;">
          <div class="linha-assinatura" style="border-top:1px solid #000;height:50px;margin-bottom:8px"></div>
          <strong>${escapeHTML(o.assinaturas?.prestador?.nome || emp.razaoSocial || emp.nomeFantasia)}</strong><br>
          <small>${escapeHTML(o.assinaturas?.prestador?.cargo || 'Prestador')}</small><br>
          <small>CNPJ: ${escapeHTML(o.assinaturas?.prestador?.doc || cfg.empresa?.cnpj || '—')}</small>
        </div>
        <div class="assinatura-bloco" style="width:45%;text-align:center;">
          <div class="linha-assinatura" style="border-top:1px solid #000;height:50px;margin-bottom:8px"></div>
          <strong>${escapeHTML(o.assinaturas?.cliente?.nome || c?.nome || 'Nome do Cliente')}</strong><br>
          <small>${o.assinaturas?.cliente?.doc ? (c?.tipo === 'pj' ? 'CNPJ' : 'CPF') + ': ' + escapeHTML(o.assinaturas.cliente.doc) : ''}</small><br>
          <small>Data: ___/___/______</small>
        </div>
      </div>
    </div>
  `;
}
