import { db, getConfig, nowISO, queueChange } from './db.js';
import { todayISO } from './utils/dom.js';

const types = [{ description: 'Backup JSON', accept: { 'application/json': ['.json'] } }];
const collections = ['clientes', 'orcamentos', 'parcelas', 'config'];
const uuidPattern = /^[a-z0-9-]{1,128}$/i;

export async function exportBackup() {
  try {
    const data = { version: 2, exportedAt: nowISO(), clientes: [], orcamentos: [], parcelas: [], config: [] };
    await db.transaction('r', collections.map(entity => db[entity]), async () => {
      for (const entity of collections) data[entity] = await db[entity].toArray();
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const filename = 'mj-orcamentos-backup-' + todayISO() + '.json';
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({ suggestedName: filename, types });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { success: true };
      } catch (error) {
        if (error.name === 'AbortError') return { cancelled: true };
        if (!['NotAllowedError', 'SecurityError'].includes(error.name)) throw error;
      }
    }
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function chooseFile() {
  if (window.showOpenFilePicker) {
    try {
      const [handle] = await window.showOpenFilePicker({ types });
      return handle.getFile();
    } catch (error) {
      if (error.name === 'AbortError') return null;
      if (!['NotAllowedError', 'SecurityError'].includes(error.name)) throw error;
    }
  }
  return new Promise(resolve => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true });
    const finish = file => { input.remove(); resolve(file); };
    input.addEventListener('change', () => finish(input.files[0]), { once: true });
    input.addEventListener('cancel', () => finish(null), { once: true });
    document.body.append(input);
    input.click();
  });
}

function validate(data) {
  if (!data || ![1, 2].includes(data.version ?? 1) || !Array.isArray(data.clientes) || !Array.isArray(data.orcamentos)) {
    throw new Error('Arquivo de backup inválido.');
  }
  data.config ??= [];
  data.parcelas ??= [];
  for (const entity of collections) {
    const rows = data[entity];
    const key = entity === 'config' ? 'key' : 'uuid';
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || !uuidPattern.test(row[key] || '') ||
      (key === 'key' && row[key] !== 'app') || (entity === 'orcamentos' && row.itens != null && !Array.isArray(row.itens)))) {
      throw new Error('O backup contém registros inválidos em ' + entity + '.');
    }
    if (new Set(rows.map(row => row[key])).size !== rows.length) throw new Error('O backup contém identificadores duplicados.');
  }
}

export async function importBackup() {
  try {
    const file = await chooseFile();
    if (!file) return { cancelled: true };
    if (file.size > 50 * 1024 * 1024) throw new Error('O backup excede o limite de 50 MB.');
    const data = JSON.parse(await file.text());
    validate(data);
    await db.transaction('rw', [...collections.map(entity => db[entity]), db.syncQueue], async () => {
      const timestamp = nowISO();
      for (const entity of collections) {
        const table = db[entity];
        for (const { id, ...row } of data[entity]) {
          const uuid = entity === 'config' ? row.key : row.uuid;
          const existing = entity === 'config' ? await table.get(uuid) : await table.where('uuid').equals(uuid).first();
          const record = { ...row, updatedAt: timestamp };
          if (existing?.id) record.id = existing.id;
          if (entity === 'config') {
            const localSeq = (await getConfig()).numeracao.proximoNumero;
            record.numeracao = { ...row.numeracao, proximoNumero: Math.max(localSeq, Number(row.numeracao?.proximoNumero) || 1) };
          }
          await table.put(record);
          await queueChange(entity, uuid, record, timestamp);
        }
      }
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}
