import Dexie from 'dexie';
import { todayISO } from './utils/dom.js';

export const db = new Dexie('MJOrcamentosDB');
db.version(1).stores({
  config: 'key', clientes: '++id, &uuid, updatedAt',
  orcamentos: '++id, &uuid, clienteUuid, updatedAt',
  parcelas: '++id, &uuid, orcamentoUuid, updatedAt',
  sugestoes: '++id, &[termo+contexto], contexto',
  syncQueue: '++id, entity, uuid, timestamp',
});
db.version(3).stores({ syncMeta: 'key' });

export const nowISO = () => new Date().toISOString();
export const genUuid = () => crypto.randomUUID();
const dateFor = record => record?.updatedAt || '';

function defaultConfig() {
  return {
    key: 'app', empresa: { nomeFantasia: 'MJ Serviços', razaoSocial: '', cnpj: '', endereco: {}, telefone: '', email: '' },
    numeracao: { proximoNumero: 1001, formato: '{ANO}-{SEQ:04d}' },
    layout: {
      fonteFamilia: 'system-ui', fonteTamanho: '10pt', corPrimaria: '#24272a', corSecundaria: '#ce942a',
      margemTop: 25, margemRight: 15, margemBottom: 25, margemLeft: 15,
      mostrarColunas: { dimensoes: true, quantidade: true, unitario: true, total: true },
    },
    termosPadrao: 'Validade de 30 dias a partir da emissão. O início dos serviços depende da aprovação do orçamento e das condições acordadas. Serviços adicionais precisam de aprovação prévia.',
    condicoesPadrao: 'Forma de pagamento, prazo de execução e condições de garantia a combinar.',
  };
}

export async function getConfig() {
  const defaults = defaultConfig();
  const config = await db.config.get('app');
  if (!config) return defaults;
  return {
    ...defaults, ...config,
    empresa: { ...defaults.empresa, ...config.empresa, endereco: config.empresa?.endereco || {} },
    layout: { ...defaults.layout, ...config.layout, mostrarColunas: { ...defaults.layout.mostrarColunas, ...config.layout?.mostrarColunas } },
    numeracao: { ...defaults.numeracao, ...config.numeracao },
  };
}

export async function queueChange(entity, uuid, payload, timestamp = nowISO()) {
  await db.syncQueue.add({ entity, uuid, payload, timestamp, action: payload ? 'update' : 'delete', retries: 0 });
}

export async function saveConfig(patch) {
  return db.transaction('rw', db.config, db.syncQueue, async () => {
    const record = { ...await getConfig(), ...patch, key: 'app', updatedAt: nowISO() };
    await db.config.put(record);
    await queueChange('config', 'app', record, record.updatedAt);
    return record;
  });
}

function getRecord(entity, uuid) {
  return db[entity].where('uuid').equals(uuid).first();
}

async function putRecord(entity, data, uuid = data.uuid || genUuid()) {
  const { id, ...fields } = data;
  const previous = await getRecord(entity, uuid);
  const record = { ...fields, ...(previous ? { id: previous.id } : {}), uuid, updatedAt: nowISO() };
  record.id = await db[entity].put(record);
  await queueChange(entity, uuid, record, record.updatedAt);
  return record;
}

async function removeRecord(entity, uuid) {
  await db[entity].where('uuid').equals(uuid).delete();
  await queueChange(entity, uuid, null);
}

export const getCliente = uuid => uuid && getRecord('clientes', uuid);
export const getOrcamento = uuid => uuid && getRecord('orcamentos', uuid);

export async function listClientes(search = '') {
  const term = search.trim().toLocaleLowerCase('pt-BR');
  const records = await db.clientes.toArray();
  return records.filter(c => [c.nome, c.cpfCnpj, c.telefone].some(value => String(value ?? '').toLocaleLowerCase('pt-BR').includes(term)))
    .sort((a, b) => dateFor(b).localeCompare(dateFor(a)));
}

export function saveCliente(data) {
  return db.transaction('rw', db.clientes, db.syncQueue, () => putRecord('clientes', data));
}

export async function deleteCliente(uuid) {
  return db.transaction('rw', db.clientes, db.orcamentos, db.syncQueue, async () => {
    if (await db.orcamentos.where('clienteUuid').equals(uuid).count()) {
      throw new Error('O cliente possui orçamentos ou contratos vinculados.');
    }
    await removeRecord('clientes', uuid);
  });
}

export async function listOrcamentos(filters = {}) {
  const records = await db.orcamentos.toArray();
  const term = (filters.busca || '').trim().toLocaleLowerCase('pt-BR');
  return records.filter(record =>
    ['status', 'tipo', 'clienteUuid'].every(key => !filters[key] || record[key] === filters[key]) &&
    (!term || [record.numero, record.clienteNome].some(value => String(value ?? '').toLocaleLowerCase('pt-BR').includes(term)))
  ).sort((a, b) => dateFor(b).localeCompare(dateFor(a)));
}

export async function saveOrcamento(data, clienteData) {
  const itens = data.itens || [];
  const money = value => Math.round((Number(value) || 0) * 100);
  const subtotal = itens.reduce((total, item) => total + money(item.total), 0);
  const desconto = Math.min(Math.max(0, money(data.desconto)), Math.max(0, subtotal));
  return db.transaction('rw', db.orcamentos, db.clientes, db.config, db.syncQueue, db.sugestoes, async () => {
    const cliente = clienteData ? await putRecord('clientes', clienteData) : null;
    const fields = cliente ? { ...data, clienteUuid: cliente.uuid, clienteNome: cliente.nome } : data;
    const numero = data.numero || await generateNextNumero();
    const record = await putRecord('orcamentos', { ...fields, numero, itens, subtotal: subtotal / 100, desconto: desconto / 100, total: (subtotal - desconto) / 100 });
    for (const item of itens) {
      await learnSugestao(item.descricao, 'descricao_item');
      await learnSugestao(item.dimensoes, 'dimensoes_item');
    }
    await learnSugestao(record.observacoes, 'observacoes');
    await learnSugestao(record.condicoes, 'condicoes');
    return record;
  });
}

export async function deleteOrcamento(uuid) {
  await db.transaction('rw', db.orcamentos, db.parcelas, db.syncQueue, async () => {
    for (const parcela of await listParcelas(uuid)) await removeRecord('parcelas', parcela.uuid);
    await removeRecord('orcamentos', uuid);
  });
}

export async function duplicateOrcamento(uuid, tipo = 'orcamento') {
  const original = await getOrcamento(uuid);
  if (!original) throw new Error('Orçamento não encontrado.');
  const { id, uuid: oldUuid, numero, createdAt, updatedAt, assinaturas, ...fields } = original;
  return saveOrcamento({ ...fields, tipo, status: 'rascunho', data: todayISO(), assinaturas: {} });
}

export const listParcelas = uuid => db.parcelas.where('orcamentoUuid').equals(uuid).sortBy('numero');
export const saveParcela = data => db.transaction('rw', db.parcelas, db.syncQueue, () => putRecord('parcelas', data));
export const deleteParcela = uuid => db.transaction('rw', db.parcelas, db.syncQueue, () => removeRecord('parcelas', uuid));

export async function saveParcelasAutomaticas(orcamentoUuid, parcelas) {
  return db.transaction('rw', db.orcamentos, db.parcelas, db.syncQueue, async () => {
    const orcamento = await getOrcamento(orcamentoUuid);
    if (!orcamento) throw new Error('Orçamento não encontrado.');
    if (await db.parcelas.where('orcamentoUuid').equals(orcamentoUuid).count()) {
      throw new Error('Já existem parcelas neste documento. Edite as parcelas existentes.');
    }
    for (const [index, parcela] of parcelas.entries()) {
      await putRecord('parcelas', { ...parcela, orcamentoUuid, numero: index + 1, status: 'aberta' });
    }
  });
}

export async function learnSugestao(value, contexto) {
  const termo = String(value ?? '').trim();
  if (termo.length < 3) return;
  await db.transaction('rw', db.sugestoes, async () => {
    const current = await db.sugestoes.where('[termo+contexto]').equals([termo, contexto]).first();
    await db.sugestoes.put({ ...current, termo, contexto, frequencia: (current?.frequencia || 0) + 1, ultimaUso: Date.now() });
  });
}

export async function getSugestoes(contexto, query) {
  if (query.trim().length < 2) return [];
  const matches = await db.sugestoes.where('contexto').equals(contexto)
    .and(record => record.termo.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))).sortBy('frequencia');
  return matches.reverse().slice(0, 8).map(record => record.termo);
}

export async function generateNextNumero() {
  return db.transaction('rw', db.config, db.syncQueue, async () => {
    const { numeracao } = await getConfig();
    const seq = Math.max(1, Number(numeracao.proximoNumero) || 1);
    const numero = numeracao.formato.replaceAll('{ANO}', new Date().getFullYear())
      .replace(/\{SEQ:?04d\}/g, String(seq).padStart(4, '0')).replaceAll('{SEQ}', seq);
    await saveConfig({ numeracao: { ...numeracao, proximoNumero: seq + 1 } });
    return numero;
  });
}
