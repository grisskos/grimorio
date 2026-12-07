import {campaignRelationshipsEnabled, characterKey, readMesas} from './mesas.mjs';

const encoder = new TextEncoder();
export const relationshipRefPattern = /^[a-f0-9]{64}$/;

export async function relationshipRef(key) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(key));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export const relationshipSession = table => table ? table.id + ':' + (table.relationSession || 'inicial') : null;
const bondKey = (a, b) => 'relacoes/' + [a, b].sort().join('/');
const npcKey = self => 'relacoes-npc/' + self;
const removed = row => !row || row.customMetadata?.removed === '1';
const tones = ['neutral', 'positive', 'negative'];
const pointActions = ['cycle-point', 'approve-point', 'reject-point'];
const spendActions = ['spend-one', 'spend-three'];
const evolutionActions = ['propose', 'accept', 'cancel'];

export function legacyPointCount(entry) {
  if (entry?.bank != null) return entry.bank;
  if (Array.isArray(entry?.points)) return entry.points.filter(point => point === 'positive' || point === 'negative').length;
  return [1, 2, 3].includes(entry?.level) ? entry.level : 0;
}

function legacySlots(count, level) {
  const color = level > 0 ? 'positive' : level < 0 ? 'negative' : 'neutral';
  return Array.from({length: 3}, (_, i) => i < count ? {color, approved: true} : null);
}

const approvedCount = slots => slots.filter(slot => slot?.approved).length;

function pointSummary(slots, spent, session) {
  return {slots, points: approvedCount(slots), locked: spent === session};
}

function ownBond(bond, self, session) {
  return {
    level: bond.level,
    ...pointSummary(bond.slots?.[self] ?? legacySlots(bond.points?.[self], bond.level), bond.spent[self], session),
    proposal: bond.proposal ? {level: bond.proposal.level, incoming: bond.proposal.by !== self} : null
  };
}

export async function readRelationshipBond(bucket, self, other, session) {
  const row = await bucket.get(bondKey(self, other));
  return row ? ownBond(await row.json(), self, session) : null;
}

export async function readNPCRelationshipPoints(bucket, self, session) {
  const row = await bucket.get(npcKey(self));
  return row ? Object.fromEntries(Object.entries(await row.json()).map(([id, state]) =>
    [id, pointSummary(state.slots, state.spent, session)])) : {};
}

const problem = (error, status = 422) => [{error}, status];

function applyPointAction(slots, locked, {action, index, color}) {
  const slot = slots[index], tone = slot?.color || 'neutral';
  if (slot?.approved || tone !== color) return 'O ponto mudou. Atualize a relação antes de continuar.';
  if (action === 'cycle-point') {
    if (locked && !slot) return 'Você volta a receber pontos na próxima sessão.';
    const next = locked ? 'neutral' : tones[(tones.indexOf(tone) + 1) % tones.length];
    slots[index] = next === 'neutral' ? null : {color: next, approved: false};
  } else {
    if (!slot) return 'Este ponto não está aguardando aprovação.';
    if (action === 'approve-point' && locked) return 'Este personagem pode receber pontos na próxima sessão.';
    slots[index] = action === 'approve-point' ? {...slot, approved: true} : null;
  }
}

function spendPoints(slots, level, action) {
  let amount = action === 'spend-one' ? 1 : 3;
  if (!level || approvedCount(slots) < amount) return 'Você precisa de um nível de relação e de pontos aprovados suficientes.';
  for (let i = slots.length - 1; i >= 0 && amount; i--) {
    if (slots[i]?.approved) {
      slots[i] = null;
      amount--;
    }
  }
}

function applyBondAction(bond, self, other, session, data) {
  const {action, level} = data, slots = bond.slots[self];
  if (pointActions.includes(action)) return applyPointAction(slots, bond.spent[self] === session, data);
  if (spendActions.includes(action)) {
    const error = spendPoints(slots, bond.level, action);
    if (error) return error;
    bond.spent[self] = session;
    bond.proposal = null;
    return;
  }
  if (action === 'propose') {
    const allowed = bond.level ? [bond.level + Math.sign(bond.level)] : [-1, 1];
    if (!allowed.includes(level) || Math.abs(level) > 3) return 'Escolha o próximo nível da relação.';
    if (bond.proposal) return 'Já existe uma proposta para esta relação.';
    if (approvedCount(slots) !== 3) return 'Reúna 3 pontos aprovados para propor uma evolução.';
    bond.proposal = {by: self, level};
    return;
  }
  if (!bond.proposal || bond.proposal.level !== level) return 'A proposta mudou. Confira o vínculo novamente.';
  if (action === 'cancel') {
    bond.proposal = null;
    return;
  }
  if (bond.proposal.by !== other) return 'A outra pessoa precisa aceitar a proposta.';
  if (approvedCount(slots) !== 3 || approvedCount(bond.slots[other]) !== 3)
    return 'Os dois personagens precisam ter 3 pontos de relação aprovados.';
  bond.level = level;
  bond.slots[self] = legacySlots(0, level);
  bond.slots[other] = legacySlots(0, level);
  bond.spent[self] = bond.spent[other] = session;
  bond.proposal = null;
}

export const standaloneRelationshipSession = sheet => 'avulsa:' + (sheet?.npcRelationSession || 'inicial');

async function mutateNPCPoints(bucket, source, table, data) {
  const sourceRow = await bucket.get(source);
  if (removed(sourceRow)) return problem('A ficha não está disponível.', 404);
  const {sheet, removed: deleted} = await sourceRow.json();
  if (deleted) return problem('A ficha não está disponível.', 404);
  const relation = sheet?.relationships?.find(entry => entry.kind === 'npc' && entry.id === data.npc);
  if (!relation) return problem('O NPC não está disponível nesta ficha.', 404);
  const session = relationshipSession(table) || standaloneRelationshipSession(sheet);
  if (data.session !== session) return problem('A sessão mudou. Confira o vínculo novamente.', 409);
  const key = npcKey(await relationshipRef(source)), row = await bucket.get(key), records = row ? await row.json() : {};
  const state = Object.hasOwn(records, data.npc) ? records[data.npc] :
    {slots: legacySlots(legacyPointCount(relation), relation.rank), spent: relation.spentSession};
  const spent = spendActions.includes(data.action);
  const error = spent ? spendPoints(state.slots, relation.rank, data.action) :
    applyPointAction(state.slots, state.spent === session, data);
  if (error) return problem(error);
  if (spent) state.spent = session;
  records[data.npc] = state;
  const saved = await bucket.put(key, JSON.stringify(records), {
    onlyIf: row ? {etagMatches: row.etag} : {etagDoesNotMatch: '*'}
  });
  if (!saved) return problem('O vínculo foi atualizado em outra ficha. Confira e tente novamente.', 409);
  return [{bond: pointSummary(state.slots, state.spent, session), session}];
}

export async function mutateRelationshipBond(bucket, prefix, gm, data) {
  const npc = typeof data?.npc === 'string';
  const actions = npc ? [...pointActions, ...spendActions] : [...pointActions, ...spendActions, ...evolutionActions];
  if (!data || (npc ? !/^[a-z0-9-]{1,64}$/i.test(data.npc) :
      typeof data.target !== 'string' || !relationshipRefPattern.test(data.target)) ||
      !actions.includes(data.action)) return problem('Ação de relação inválida.', 400);
  if (pointActions.includes(data.action) && (![0, 1, 2].includes(data.index) || !tones.includes(data.color)))
    return problem('Ponto de relação inválido.', 400);
  if (['approve-point', 'reject-point'].includes(data.action) && !gm)
    return problem('Só o mestre pode decidir a solicitação.', 403);
  if (data.key != null && !gm) return problem('Acesso restrito ao mestre.', 403);
  const source = data.key ?? prefix + (typeof data.id === 'string' ? data.id : '');
  if (typeof source !== 'string' || !characterKey.test(source)) return problem('Ficha inválida.', 400);
  if (evolutionActions.includes(data.action) && !source.startsWith(prefix)) {
    return problem('A evolução precisa ser aprovada pelos jogadores do vínculo.', 403);
  }
  const {tables, assign} = await readMesas(bucket);
  const table = tables.find(entry => entry.id === assign[source]);
  if (!campaignRelationshipsEnabled(table)) return problem('Relações desativadas nesta campanha.', 403);
  if (npc) return mutateNPCPoints(bucket, source, table, data);
  if (!table) return problem('Esta ficha precisa estar vinculada a uma mesa.', 404);
  const session = relationshipSession(table);
  if (data.session !== session) return problem('A sessão da mesa mudou. Confira o vínculo novamente.', 409);

  const self = await relationshipRef(source), other = data.target;
  const peers = Object.keys(assign).filter(key => key !== source && assign[key] === table.id);
  let target;
  for (const key of peers) {
    if (await relationshipRef(key) === other) { target = key; break; }
  }
  if (!target) return problem('O outro personagem precisa estar na mesma mesa.', 404);
  const [mine, theirs, row] = await Promise.all([
    bucket.get(source), bucket.get(target), bucket.get(bondKey(self, other))
  ]);
  if (removed(mine) || removed(theirs)) return problem('Um dos personagens não está disponível.', 404);
  const [a, b] = await Promise.all([mine.json(), theirs.json()]);
  if (a.removed || b.removed) return problem('Um dos personagens não está disponível.', 404);
  const bond = row ? await row.json() : {level: 0, spent: {}, proposal: null};
  if (!bond.slots) {
    const previousCount = (ref, sheet, peer) => bond.points?.[ref] ?? legacyPointCount(
      sheet?.relationships?.find(entry => entry.kind === 'player' && entry.target === peer));
    bond.slots = {[self]: legacySlots(previousCount(self, a.sheet, other), bond.level),
      [other]: legacySlots(previousCount(other, b.sheet, self), bond.level)};
    delete bond.points;
  }
  const error = applyBondAction(bond, self, other, session, data);
  if (error) return problem(error);
  const saved = await bucket.put(bondKey(self, other), JSON.stringify(bond), {
    onlyIf: row ? {etagMatches: row.etag} : {etagDoesNotMatch: '*'}
  });
  if (!saved) return problem('O vínculo foi atualizado em outra ficha. Confira e tente novamente.', 409);
  return [{bond: ownBond(bond, self, session), session}];
}
