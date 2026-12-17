// src/components/Config.js
import { el, clear, escapeHTML } from '../utils/dom.js';
import { renderHeader } from './Header.js';
import { renderBottomNav, setActive } from './BottomNav.js';
import { navigate } from '../router.js';
import { getConfig, saveConfig, db } from '../db.js';
import { confirmDialog, promptDialog } from './Modal.js';
import { showToast } from '../utils/toast.js';
import { exportBackup, importBackup } from '../backup.js';
import { forceSync } from '../sync.js';
import { logout, isLoggedIn, isGoogleConfigured, login, getGoogleEmail } from '../auth.js';

export async function renderConfig() {
  const root = document.getElementById('app-root');
  clear(root);

  const cfg = await getConfig();
  const view = el('div', { class: 'view active', id: 'view-config' });
  root.appendChild(view);

  renderHeader('Configurações', [
    el('button', { class: 'btn btn-ghost btn-icon', onclick: () => navigate('/dashboard') }, '←')
  ]);
  renderBottomNav();
  setActive('/config');

  view.innerHTML = `
    <div style="max-width:760px;margin:0 auto;">
      <div class="config-tabs" role="group" aria-label="Seções de configuração"></div>
      <!-- ABA EMPRESA -->
      <section class="card" style="margin-bottom:var(--space-4);" id="tab-empresa">
        <div class="card-header"><h3>🏢 Dados da Empresa</h3></div>
        <div class="card-body">
          <form id="form-empresa">
            <div class="input-row input-row-2">
              <div><label class="label">Nome Fantasia</label><input type="text" name="nomeFantasia" class="input" value="${escapeHTML(cfg.empresa?.nomeFantasia || '')}"></div>
              <div><label class="label">Razão Social</label><input type="text" name="razaoSocial" class="input" value="${escapeHTML(cfg.empresa?.razaoSocial || '')}"></div>
            </div>
            <div style="margin-top:var(--space-3)"><label class="label">CNPJ</label><input type="text" name="cnpj" class="input" id="cfg-cnpj" value="${escapeHTML(cfg.empresa?.cnpj || '')}"></div>
            <div class="input-row input-row-3" style="margin-top:var(--space-3);">
              <div><label class="label">CEP</label><input type="text" name="cep" class="input" id="cfg-cep" placeholder="00000-000" maxlength="9" value="${escapeHTML(cfg.empresa?.endereco?.cep || '')}"></div>
              <div style="flex:1"><label class="label">Endereço</label><input type="text" name="logradouro" class="input" id="cfg-logradouro" value="${escapeHTML(cfg.empresa?.endereco?.logradouro || '')}"></div>
              <div><label class="label">Nº</label><input type="text" name="numero" class="input" value="${escapeHTML(cfg.empresa?.endereco?.numero || '')}"></div>
            </div>
            <div class="input-row input-row-3" style="margin-top:var(--space-3);">
              <div><label class="label">Complemento</label><input type="text" name="complemento" class="input" value="${escapeHTML(cfg.empresa?.endereco?.complemento || '')}"></div>
              <div><label class="label">Bairro</label><input type="text" name="bairro" class="input" id="cfg-bairro" value="${escapeHTML(cfg.empresa?.endereco?.bairro || '')}"></div>
              <div><label class="label">Cidade/UF</label><input type="text" name="cidadeUf" class="input" id="cfg-cidade-uf" value="${(cfg.empresa?.endereco?.cidade||'') + '/' + (cfg.empresa?.endereco?.uf||'')}"></div>
            </div>
            <div class="input-row input-row-2" style="margin-top:var(--space-3);">
              <div><label class="label">Telefone/WhatsApp</label><input type="tel" name="telefone" class="input" value="${escapeHTML(cfg.empresa?.telefone || '')}"></div>
              <div><label class="label">E-mail</label><input type="email" name="email" class="input" value="${escapeHTML(cfg.empresa?.email || '')}"></div>
            </div>
            <div class="card-footer" style="margin-top:var(--space-4)"><button type="submit" class="btn btn-primary">Salvar Empresa</button></div>
          </form>
        </div>
      </section>

      <!-- ABA LAYOUT -->
      <section class="card" style="margin-bottom:var(--space-4);" id="tab-layout">
        <div class="card-header"><h3>🎨 Layout & Aparência</h3></div>
        <div class="card-body">
          <form id="form-layout">
            <div class="input-row input-row-2">
              <div><label class="label">Família de Fonte</label><select name="fonteFamilia" class="input"><option value="Inter, system-ui, sans-serif" ${cfg.layout?.fonteFamilia === 'Inter, system-ui, sans-serif' ? 'selected' : ''}>Inter (Padrão)</option><option value="Roboto, sans-serif" ${cfg.layout?.fonteFamilia === 'Roboto, sans-serif' ? 'selected' : ''}>Roboto</option><option value="Georgia, serif" ${cfg.layout?.fonteFamilia === 'Georgia, serif' ? 'selected' : ''}>Georgia</option><option value="'Times New Roman', serif" ${cfg.layout?.fonteFamilia === "'Times New Roman', serif" ? 'selected' : ''}>Times New Roman</option></select></div>
              <div><label class="label">Tamanho Base (Print)</label><select name="fonteTamanho" class="input"><option value="9pt" ${cfg.layout?.fonteTamanho === '9pt' ? 'selected' : ''}>9pt (Compacto)</option><option value="10pt" ${cfg.layout?.fonteTamanho === '10pt' ? 'selected' : ''}>10pt (Padrão)</option><option value="11pt" ${cfg.layout?.fonteTamanho === '11pt' ? 'selected' : ''}>11pt (Legível)</option><option value="12pt" ${cfg.layout?.fonteTamanho === '12pt' ? 'selected' : ''}>12pt (Grande)</option></select></div>
            </div>
            <div class="input-row input-row-2" style="margin-top:var(--space-3);">
              <div><label class="label">Cor Primária (Textos/Títulos)</label><input type="color" name="corPrimaria" class="input" style="height:44px;padding:2px" value="${escapeHTML(cfg.layout?.corPrimaria || '#24272A')}"></div>
              <div><label class="label">Cor Secundária (Destaques/Ouro)</label><input type="color" name="corSecundaria" class="input" style="height:44px;padding:2px" value="${escapeHTML(cfg.layout?.corSecundaria || '#CE942A')}"></div>
            </div>
            <div style="margin-top:var(--space-3)"><label class="label">Margens (mm) - Topo / Direita / Baixo / Esquerda</label>
              <div class="input-row input-row-4" style="margin-top:var(--space-2);">
                <div><input type="number" name="margemTop" class="input" placeholder="Topo" min="10" max="50" value="${escapeHTML(cfg.layout?.margemTop || 25)}"></div>
                <div><input type="number" name="margemRight" class="input" placeholder="Direita" min="10" max="50" value="${escapeHTML(cfg.layout?.margemRight || 15)}"></div>
                <div><input type="number" name="margemBottom" class="input" placeholder="Baixo" min="15" max="50" value="${escapeHTML(cfg.layout?.margemBottom || 25)}"></div>
                <div><input type="number" name="margemLeft" class="input" placeholder="Esquerda" min="10" max="50" value="${escapeHTML(cfg.layout?.margemLeft || 15)}"></div>
              </div>
            </div>
            <fieldset style="margin-top:var(--space-4);border:1px solid var(--brand-border);border-radius:var(--radius-md);padding:var(--space-3);">
              <legend style="font-weight:600;padding:0 var(--space-2)">Colunas na Tabela de Itens</legend>
              <div style="display:flex;flex-wrap:wrap;gap:var(--space-3);align-items:center;">
                ${['dimensoes', 'quantidade', 'unitario', 'total'].map(key => `
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:400">
                    <input type="checkbox" name="mostrarColunas" value="${key}" ${cfg.layout?.mostrarColunas?.[key] ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--brand-gold)">
                    <span>${key.charAt(0).toUpperCase() + key.slice(1)}</span>
                  </label>
                `).join('')}
              </div>
            </fieldset>
            <div class="card-footer" style="margin-top:var(--space-4)"><button type="submit" class="btn btn-primary">Salvar Layout</button></div>
          </form>
        </div>
      </section>

      <!-- ABA NUMERAÇÃO -->
      <section class="card" style="margin-bottom:var(--space-4);" id="tab-numeracao">
        <div class="card-header"><h3>🔢 Numeração</h3></div>
        <div class="card-body">
          <form id="form-numeracao">
            <div class="input-row input-row-2">
              <div><label class="label">Próximo Número</label><input type="number" name="proximoNumero" class="input" min="1" value="${escapeHTML(cfg.numeracao?.proximoNumero || 1001)}"></div>
              <div><label class="label">Formato</label><select name="formato" class="input"><option value="{ANO}-{SEQ:04d}" ${cfg.numeracao?.formato === '{ANO}-{SEQ:04d}' ? 'selected' : ''}>2024-0001</option><option value="{SEQ:04d}" ${cfg.numeracao?.formato === '{SEQ:04d}' ? 'selected' : ''}>0001</option><option value="{ANO}{SEQ:04d}" ${cfg.numeracao?.formato === '{ANO}{SEQ:04d}' ? 'selected' : ''}>20240001</option><option value="MJ-{SEQ:04d}" ${cfg.numeracao?.formato === 'MJ-{SEQ:04d}' ? 'selected' : ''}>MJ-0001</option></select></div>
            </div>
            <p class="text-xs" style="color:var(--brand-graphite-light);margin-top:var(--space-2)">{ANO} = Ano atual (ex: 2024) | {SEQ} = Sequencial | {SEQ:04d} = Sequencial com 4 dígitos (0001)</p>
            <div class="card-footer" style="margin-top:var(--space-4)"><button type="submit" class="btn btn-primary">Salvar Numeração</button></div>
          </form>
        </div>
      </section>

      <!-- ABA TEXTOS PADRÃO -->
      <section class="card" style="margin-bottom:var(--space-4);" id="tab-textos">
        <div class="card-header"><h3>📝 Textos Padrão</h3></div>
        <div class="card-body">
          <form id="form-textos">
            <div style="margin-bottom:var(--space-4);"><label class="label">Termos Padrão (Cabeçalho/Rodapé do Orçamento)</label><textarea name="termosPadrao" class="textarea" rows="6">${escapeHTML(cfg.termosPadrao || '')}</textarea></div>
            <div><label class="label">Condições Gerais (Pagamento, Garantia, Responsabilidades)</label><textarea name="condicoesPadrao" class="textarea" rows="8">${escapeHTML(cfg.condicoesPadrao || '')}</textarea></div>
            <div class="card-footer" style="margin-top:var(--space-4)"><button type="submit" class="btn btn-primary">Salvar Textos</button></div>
          </form>
        </div>
      </section>

      <!-- ABA SINC / BACKUP -->
      <section class="card" style="margin-bottom:var(--space-4);" id="tab-sync">
        <div class="card-header"><h3>☁️ Sincronização & Backup</h3></div>
        <div class="card-body">
          <div style="display:grid;gap:var(--space-3);">
            <div style="padding:var(--space-3);background:var(--brand-bg);border-radius:var(--radius-md);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:var(--space-2);">
              <div>
                <strong>Google Drive</strong> <small id="drive-account" role="status"></small>
                <p class="drive-setup" id="drive-setup" hidden>Configure o Client ID OAuth no Google Cloud para habilitar a conexão. <a href="https://github.com/torahz/mj-orcamentos-pwa#conectar-google-drive" target="_blank" rel="noopener">Ver instruções</a></p>
              </div>
              <div class="drive-actions" id="drive-actions">
                <button type="button" class="btn btn-primary" id="btn-connect-gdrive">Conectar Google Drive</button>
                <button type="button" id="btn-sync-now" class="btn btn-primary">Sincronizar agora</button>
                <button type="button" id="btn-logout-gdrive" class="btn btn-outline">Desconectar</button>
              </div>
            </div>
            <div style="padding:var(--space-3);background:var(--brand-bg);border-radius:var(--radius-md);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:var(--space-2);">
              <div><strong>Backup Local (Arquivo .json)</strong><br><small style="color:var(--brand-graphite-light)">Exporte uma cópia ou importe um arquivo para mesclar pelo identificador dos registros.</small></div>
              <div style="display:flex;gap:var(--space-2);">
                <button type="button" id="btn-export-backup" class="btn btn-secondary">📤 Exportar Backup</button>
                <button type="button" id="btn-import-backup" class="btn btn-outline">📥 Importar Backup</button>
              </div>
            </div>
            <div style="padding:var(--space-3);background:var(--brand-danger-bg);border-radius:var(--radius-md);border:1px solid var(--brand-danger);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:var(--space-2);">
              <div><strong>Zona de Perigo</strong><br><small style="color:var(--brand-danger)">Apaga TODOS os dados locais do navegador. Irreversível.</small></div>
              <button type="button" id="btn-clear-all" class="btn btn-danger">🗑️ Limpar Tudo (Local)</button>
            </div>
          </div>
        </div>
      </section>

    </div>
  `;


  const tabs = [['empresa', 'Empresa'], ['layout', 'Layout'], ['numeracao', 'Numeração'], ['textos', 'Textos'], ['sync', 'Sync e backup']];
  const tabBar = view.querySelector('.config-tabs');
  function selectTab(active) {
    for (const [id] of tabs) {
      view.querySelector('#tab-' + id).hidden = id !== active;
      tabBar.querySelector('[data-tab="' + id + '"]').setAttribute('aria-pressed', String(id === active));
    }
  }
  for (const [id, label] of tabs) {
    tabBar.append(el('button', { class: 'btn btn-outline', 'data-tab': id, onclick: () => selectTab(id) }, label));
  }
  selectTab(new URLSearchParams(location.hash.split('?')[1]).get('aba') === 'sync' ? 'sync' : 'empresa');

  const connect = view.querySelector('#btn-connect-gdrive');
  function updateDriveButtons() {
    const configured = isGoogleConfigured();
    const connected = isLoggedIn();
    view.querySelector('#drive-actions').hidden = !configured;
    view.querySelector('#drive-setup').hidden = configured;
    connect.hidden = connected;
    connect.disabled = !configured;
    view.querySelector('#btn-sync-now').hidden = !connected;
    view.querySelector('#btn-logout-gdrive').hidden = !connected;
    view.querySelector('#drive-account').textContent = connected ? getGoogleEmail() || 'Conectado' : configured ? 'Desconectado' : 'OAuth ainda não configurado';
  }
  updateDriveButtons();
  connect.onclick = async () => {
    connect.disabled = true;
    try { await login(); showToast('Google Drive conectado.', 'success'); }
    catch (error) { showToast(error.message, 'error'); }
    finally { updateDriveButtons(); }
  };
  // ===== EVENT HANDLERS =====
  // Empresa
  view.querySelector('#form-empresa').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const empresa = Object.fromEntries(fd);
    // Converte cidadeUf
    const [cidade, uf] = (empresa.cidadeUf || '').split('/').map(s => s.trim());
    delete empresa.cidadeUf;
    await saveConfig({ empresa: { ...cfg.empresa, ...empresa, endereco: { ...cfg.empresa?.endereco, ...empresa, cidade, uf } } });
    showToast('Empresa salva!', 'success');
  });
  // CEP Empresa
  setupCEP(view.querySelector('#cfg-cep'), view.querySelector('#cfg-logradouro'), view.querySelector('#cfg-bairro'), view.querySelector('#cfg-cidade-uf'));

  // Layout
  view.querySelector('#form-layout').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const layout = Object.fromEntries(fd);
    layout.mostrarColunas = { dimensoes: false, quantidade: false, unitario: false, total: false };
    fd.getAll('mostrarColunas').forEach(k => layout.mostrarColunas[k] = true);
    // Converte margens para number
    ['margemTop','margemRight','margemBottom','margemLeft'].forEach(k => layout[k] = parseInt(layout[k]) || 0);
    await saveConfig({ layout });
    showToast('Layout salvo!', 'success');
    // Atualiza CSS Variables dinâmicas

  });

  // Numeração
  view.querySelector('#form-numeracao').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const numeracao = { proximoNumero: parseInt(fd.get('proximoNumero')), formato: fd.get('formato') };
    await saveConfig({ numeracao });
    showToast('Numeração salva!', 'success');
  });

  // Textos
  view.querySelector('#form-textos').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await saveConfig({ termosPadrao: fd.get('termosPadrao'), condicoesPadrao: fd.get('condicoesPadrao') });
    showToast('Textos salvos!', 'success');
  });

  // Sync/Backup
  view.querySelector('#btn-sync-now').onclick = async () => { await forceSync(); };
  view.querySelector('#btn-logout-gdrive').onclick = async () => { if (await confirmDialog('Desconectar Google Drive?')) { logout(); updateDriveButtons(); } };
  view.querySelector('#btn-export-backup').onclick = async () => {
    const result = await exportBackup();
    if (!result.cancelled) showToast(result.success ? 'Backup exportado.' : result.error, result.success ? 'success' : 'error');
  };
  view.querySelector('#btn-import-backup').onclick = async () => {
    const result = await importBackup();
    if (result.cancelled) return;
    if (result.success) navigate('/config', { aba: 'sync' });
    showToast(result.success ? 'Backup importado.' : result.error, result.success ? 'success' : 'error');
  };
  view.querySelector('#btn-clear-all').onclick = async () => {
    if (await confirmDialog('ISSO APAGA TUDO LOCALMENTE (IndexedDB). Backups no Drive/Arquivos NÃO são afetados. Tem certeza?')) {
      if ((await promptDialog('Digite APAGAR para confirmar.', '', 'Limpar dados locais')) === 'APAGAR') {
        logout();
        await db.delete(); // Dexie method
        showToast('Banco limpo. Recarregando...', 'success');
        setTimeout(() => window.location.reload(), 1000);
      }
    }
  };

  function setupCEP(cepInput, logrInput, bairroInput, cidadeInput) {
    let timer;
    cepInput.addEventListener('input', e => {
      clearTimeout(timer);
      const v = e.target.value.replace(/\D/g, '');
      if (v.length === 8) timer = setTimeout(() => fetchCEP(v).then(d => { if(!d.erro){ logrInput.value=d.logradouro||''; bairroInput.value=d.bairro||''; cidadeInput.value=`${d.localidade||''}/${d.uf||''}`; showToast('Endereço preenchido','success'); } }).catch(()=>{}), 300);
    });
  }
}

import { fetchCEP } from '../utils/cep.js';
