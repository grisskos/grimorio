import {campaignRelationshipsEnabled, characterKey, readMesas} from './mesas.mjs';
import {isThumbnail} from './sheet-validation.mjs';
import {readNPCRelationshipPoints, readRelationshipBond, relationshipRef, relationshipSession, standaloneRelationshipSession} from './relationship-bonds.mjs';

const pageSize = 16;
const removed = row => row?.customMetadata?.removed === '1';

async function directoryEntry(bucket, key, portraits, self, session) {
  const row = await (portraits ? bucket.get(key) : bucket.head(key));
  if (!row || removed(row)) return null;
  let name, thumb;
  try { name = JSON.parse(row.customMetadata?.owlbear || '{}').name; } catch {}
  if (portraits || typeof name !== 'string' || !name.trim()) {
    const body = portraits ? row : await bucket.get(key);
    if (!body || removed(body)) return null;
    const record = await body.json();
    if (record.removed) return null;
    name = record.name || record.sheet?.name || name;
    if (portraits && isThumbnail(record.thumb)) thumb = record.thumb;
  }
  if (typeof name !== 'string' || !name.trim()) return null;
  const target = await relationshipRef(key);
  const bond = self ? await readRelationshipBond(bucket, self, target, session) : null;
  return {target, name: name.trim().slice(0, 72), ...(thumb ? {thumb} : {}), ...(bond ? {bond} : {})};
}

export async function allowedNPCLinks(bucket, source, previous, next) {
  const saved = new Map(previous.filter(entry => entry.kind === 'npc').map(entry => [entry.id, entry]));
  const changed = next.filter(entry => {
    const existing = saved.get(entry.id);
    return !existing || existing.name !== entry.name || (existing.target ?? null) !== (entry.target ?? null);
  });
  if (!changed.length) return true;
  if (changed.some(entry => !entry.target)) return false;
  const {tables, assign} = await readMesas(bucket);
  const table = tables.find(table => table.id === assign[source]);
  if (!campaignRelationshipsEnabled(table)) return false;
  const npcs = table?.npcs || [];
  const available = new Map(npcs.map(({id, name}) => [id, name]));
  return changed.every(entry => available.get(entry.target) === entry.name);
}

export async function relationshipDirectory(bucket, params, prefix, gm) {
  const key = params.get('key');
  if (key !== null && !gm) return [{}, 403];
  const source = key ?? prefix + (params.get('id') || '');
  const cursor = params.get('cursor');
  if (!characterKey.test(source) || (cursor !== null && !/^\d{1,4}$/.test(cursor))) return [{}, 400];
  const origin = await bucket.head(source);
  if (!origin || removed(origin)) return [{}, 404];
  const {tables, assign, revision} = await readMesas(bucket);
  if (cursor !== null && params.get('revision') !== revision) return [{}, 409];
  const table = assign[source];
  const current = tables.find(entry => entry.id === table);
  const mechanics=campaignRelationshipsEnabled(current);
  if (!mechanics && params.get('registry') !== '1') return [{error:'Relações desativadas nesta campanha.'}, 403];
  const self = mechanics && params.get('bonds') === '1' ? await relationshipRef(source) : null;
  if (!table) {
    const directory = {players: [], assigned: false, cursor: null};
    if (self) {
      const body = await bucket.get(source);
      if (!body || removed(body)) return [{}, 404];
      const record = await body.json();
      if (record.removed) return [{}, 404];
      directory.session = standaloneRelationshipSession(record.sheet);
      directory.npcPoints = await readNPCRelationshipPoints(bucket, self, directory.session);
    }
    return [directory];
  }
  const keys = Object.keys(assign).filter(candidate => candidate !== source && assign[candidate] === table).sort();
  const offset = Number(cursor || 0);
  const portraits = params.get('portraits') === '1';
  const session = relationshipSession(current);
  const [entries, npcPoints] = await Promise.all([
    Promise.all(keys.slice(offset, offset + pageSize).map(key => directoryEntry(bucket, key, portraits, self, session))),
    self && !offset ? readNPCRelationshipPoints(bucket, self, session) : undefined
  ]);
  const npcs = !offset && current?.npcs?.map(({id, name, thumb}) =>
    ({id, name, ...(portraits && thumb ? {thumb} : {})}));
  return [{players: entries.filter(Boolean), ...(npcs?.length ? {npcs} : {}), ...(self ? {session} : {}), ...(npcPoints ? {npcPoints} : {}),
    assigned: true, revision, cursor: offset + pageSize < keys.length ? offset + pageSize : null}];
}
