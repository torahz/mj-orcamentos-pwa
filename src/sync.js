import { db, genUuid } from './db.js';
import { getAccessToken, logout } from './auth.js';
import { createFile, downloadFile, listAppFiles } from './drive.js';
import { showToast } from './utils/toast.js';

let started = false;
let syncing = false;
let failed = false;
let lastSync = 0;
const entityName = '(clientes|orcamentos|parcelas|config)';
const versioned = new RegExp(`^mj-${entityName}_(app|[a-f0-9-]+)_(\\d{17})_([a-f0-9-]+)\\.json$`);
const legacy = new RegExp(`^${entityName}_(app|[a-f0-9-]+)\\.json$`);
const stamp = value => new Date(value).toISOString().replace(/\D/g, '');
const keyFor = (entity, uuid) => `${entity}/${uuid}`;
const notify = () => window.dispatchEvent(new Event('mj-sync-change'));
export const getLastSyncAt = () => lastSync;
export const isSyncing = () => syncing;
export const hasSyncError = () => failed;

function indexFiles(files) {
  const latest = new Map();
  for (const file of files) {
    const modern = file.name.match(versioned);
    const match = modern || file.name.match(legacy);
    if (!match) continue;
    const [, entity, uuid] = match;
    const version = modern ? `${match[3]}_${match[4]}` : `${stamp(file.modifiedTime)}_legacy`;
    const key = keyFor(entity, uuid);
    if (!latest.has(key) || latest.get(key).version < version) latest.set(key, { file, entity, uuid, version, modern });
  }
  return latest;
}

async function pushQueue(token, files) {
  const names = new Set(files.map(file => file.name));
  const queue = await db.syncQueue.orderBy('id').toArray();
  for (const item of queue) {
    if (getAccessToken() !== token) throw new Error('Sessão do Google encerrada.');
    if (item.retryAt > Date.now()) continue;
    const changeId = item.changeId || genUuid();
    if (!item.changeId) await db.syncQueue.update(item.id, { changeId });
    const name = `mj-${item.entity}_${item.uuid}_${stamp(item.timestamp)}_${changeId}.json`;
    const { id, ...record } = item.payload || {};
    try {
      const uploaded = names.has(name) ? null : await createFile(token, name, { deleted: item.action === 'delete', record });
      if (uploaded) files.push({ id: uploaded.id, name });
      await db.syncQueue.delete(item.id);
    } catch (error) {
      const retries = (item.retries || 0) + 1;
      await db.syncQueue.update(item.id, { retries, retryAt: Date.now() + Math.min(300000, 1000 * 2 ** retries) });
      throw error;
    }
  }
}

async function pullLatest(token, files) {
  for (const [key, { file, entity, uuid, version, modern }] of indexFiles(files)) {
    if (getAccessToken() !== token) throw new Error('Sessão do Google encerrada.');
    if ((await db.syncMeta.get(key))?.value >= version) continue;
    const result = await downloadFile(token, file.id);
    const { id, ...record } = (modern ? result.record : result) || {};
    const table = db[entity];
    await db.transaction('rw', table, db.syncMeta, db.syncQueue, async () => {
      const pending = await db.syncQueue.where('uuid').equals(uuid).filter(change => change.entity === entity).count();
      if (pending) return;
      const local = entity === 'config' ? await table.get('app') : await table.where('uuid').equals(uuid).first();
      if (local?.updatedAt && stamp(local.updatedAt) > version.slice(0, 17)) return;
      if (modern && result.deleted) {
        if (local) await table.delete(local.id ?? local.key);
      } else if (entity === 'config') {
        await table.put({ ...record, key: 'app' });
      } else {
        await table.put({ ...record, uuid, ...(local ? { id: local.id } : {}) });
      }
      await db.syncMeta.put({ key, value: version });
    });
  }
}

async function synchronize(token) {
  const files = await listAppFiles(token);
  await pushQueue(token, files);
  await pullLatest(token, files);
  if (await db.syncQueue.count()) return false;
  lastSync = Date.now();
  return true;
}

async function runSync(manual = false) {
  const token = getAccessToken();
  if (!navigator.onLine || !token || syncing) {
    if (manual) showToast(!navigator.onLine ? 'Você está sem conexão.' : !token ? 'Conecte o Google Drive em Configurações.' : 'Sincronização em andamento.', 'info');
    return;
  }
  syncing = true;
  notify();
  try {
    const done = navigator.locks ? await navigator.locks.request('mj-drive-sync', () => synchronize(token)) : await synchronize(token);
    failed = !done;
    if (manual) showToast(done ? 'Sincronização concluída.' : 'Há alterações aguardando uma nova tentativa.', done ? 'success' : 'info');
  } catch (error) {
    failed = true;
    if (error.status === 401) logout();
    if (manual) showToast(error.message, 'error');
  } finally {
    syncing = false;
    notify();
  }
}

export const forceSync = () => runSync(true);

export function startSyncEngine() {
  if (started) return;
  started = true;
  for (const event of ['online', 'focus', 'mj-auth-change']) window.addEventListener(event, () => { notify(); runSync(); });
  window.addEventListener('offline', notify);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) runSync(); });
  setInterval(() => { if (!document.hidden) runSync(); }, 30000);
}
