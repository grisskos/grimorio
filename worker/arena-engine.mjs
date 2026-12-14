import {arenaCatalogScript} from './arena-catalog.mjs';
import {createArenaBalance} from './arena-balance.mjs';
import {arenaTeamsScript} from './arena-teams.mjs';

export const arenaScript = 'const Balance = (' + createArenaBalance.toString() + ')();\n' +
  arenaCatalogScript + arenaTeamsScript + String.raw`
const $ = id => document.getElementById(id);
const sides = ['A', 'B'];
const portraits = Object.fromEntries(Array.from($('portraits').content.querySelectorAll('img'),
  img => [img.dataset.legacyPortrait, img.getAttribute('src')]));
const bonuses = [['-30','Grande desvantagem −30'], ['-15','Desvantagem −15'], ['0','Neutro'],
  ['15','Vantagem +15'], ['30','Grande vantagem +30'], ['60','Contra-ataque perfeito +60']];
const strategyLabel = value => bonuses.find(([key]) => Number(key) === value)?.[1] || 'Neutro';
const fighterFields = ['name', 'power', 'rank', 'bonus', 'desc'];
const settingFields = ['allow', 'luck', 'context'];
const makeFighter = () => ({name:'', power:90, rank:'', img:'', bonus:0, desc:'',traits:[],temporary:[]});
const limitedText = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
const power = value => Math.min(99999, Math.max(1, Math.round(Number(value) || 1)));
const safePortrait = value => typeof value === 'string' && value.length <= 300000 &&
  /^data:image\/(?:jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value);
const fmt = p => (p * 100).toFixed((p > 0 && p < .01) || (p > .99 && p < 1) ? 2 : 1) + '%';
function powerTier(value) {
  if (value > 100) return ['rupture', 'Além do limite'];
  if (value === 100) return ['limit', 'Limite humano'];
  if (value > 90) return ['apex', 'Ápice dos feiticeiros'];
  return ['common', 'Potencial comum'];
}
let fighters, reserves, teamsConfig, balance, narrative, history, last = null, initialized = false;
let editingSide = null, revealTimer = null, pendingVictory = false, presenting = false;
const pencil = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15l-1 5Z"/></svg>';
const arenaSeal = '<svg viewBox="0 0 50 50" aria-hidden="true"><path d="m25 2 5 11 12-3-4 11 10 7-11 4 1 12-9-7-4 11-4-11-9 7 1-12L2 28l10-7-4-11 12 3zM9 26q16-24 32 0-16 24-32 0Z"/><circle cx="25" cy="26" r="6"/></svg>';
const arenaCracks = '<svg class="arena-cracks" viewBox="0 0 90 55" preserveAspectRatio="none" aria-hidden="true">' +
  '<path d="m0 9 16 5 7-7 11 6-4 12 13 7-3 10 12 13M90 6 71 12l-8 12-14-1-6 9m19-8 6 12 15 3M23 7l-1-7"/></svg>';

function restoreFighter(value) {
  if (!value || typeof value !== 'object') return makeFighter();
  const savedImage = portraits[value.img?.replace?.(/\.webp$/, '')] || value.img;
  return {
    name:limitedText(value.name, 100), rank:limitedText(value.rank, 100),
    power:power(value.power), bonus:bonuses.some(([key]) => key === String(value.bonus)) ? Number(value.bonus) : 0,
    desc:limitedText(value.desc, 2000), img:safePortrait(savedImage) ? savedImage : '',
    traits:Balance.selectedTraits(value.traits),temporary:Balance.selectedTraits(value.temporary)
  };
}

function savedSettings(saved) {
  return {allow:['A','B'].includes(saved?.allow) ? saved.allow : 'both',
    luck:['0','1','2'].includes(saved?.luck) ? saved.luck : '1',context:limitedText(saved?.context, 2000)};
}
function applySettings(saved) {
  for (const [field,value] of Object.entries(savedSettings(saved))) $(field).value = value;
}
function mapSetupFighters(setup, read) {
  const sideMap = fn => Object.fromEntries(sides.map(side=>[side,fn(side)]));
  return {fighters:sideMap(side=>read(setup?.fighters?.[side])),
    reserves:sideMap(side=>Array.isArray(setup?.reserves?.[side]) ? setup.reserves[side].slice(0,4).map(read) : [])};
}
const roster = side => [fighters[side],...reserves[side]];
const fieldFighter = side => roster(side)[editSlots[side]] || fighters[side];
const allRosters = setup => Object.fromEntries(sides.map(side=>[side,[setup.fighters[side],...setup.reserves[side]]]));
function readSetup(setup, images = []) {
  const read = entry => restoreFighter(Number.isInteger(entry?.portrait) ? {...entry,img:images[entry.portrait]} : entry);
  return {...savedSettings(setup),...mapSetupFighters(setup,read),balance:Balance.settings(setup?.balance),
    teams:Object.fromEntries(sides.map(side=>[side,Balance.teamSettings(setup?.teams?.[side])])),
    narrative:Balance.narrativeSettings(setup?.narrative)};
}
function snapshot() {
  return readSetup({fighters,reserves,teams:teamsConfig,balance,narrative,allow:$('allow').value,luck:$('luck').value,context:$('context').value});
}
function applySetup(setup) {
  const current=readSetup(setup);
  ({fighters,reserves,teams:teamsConfig,balance,narrative}=current);
  editSlots.A=editSlots.B=0;
  catalogTarget=null;
  applySettings(current);
}

function restoreRecord(row,images) {
  const known = row.setup?.fighters && sides.includes(row.side) &&
    Number.isFinite(row.probability) && row.probability > 0 && row.probability <= 1;
  return {winner:limitedText(row.winner,100), loser:limitedText(row.loser,100), chance:limitedText(row.chance,20),
    beats:Array.isArray(row.beats) ? row.beats.slice(0,8).filter(line => typeof line === 'string')
      .map(line => limitedText(line,2200)) : [],
    ...(known ? {side:row.side,probability:row.probability,
      at:Number.isSafeInteger(row.at) && row.at > 0 ? row.at : null,
      layered:row.layered===true,setup:readSetup(row.setup,images)} : {})
  };
}

function restore(raw, archive) {
  let saved;
  try { saved = typeof raw === 'string' ? JSON.parse(raw) : null; } catch {}
  applySetup(saved);
  const records = Array.isArray(archive?.records) ? archive.records : saved?.history;
  const images = Array.isArray(archive?.portraits) ? archive.portraits : [];
  history = Array.isArray(records) ? records.slice(0,30).filter(row => typeof row?.winner === 'string' &&
    typeof row.loser === 'string' && typeof row.chance === 'string').map(row => restoreRecord(row,images)) : [];
  last = history[0] || null;
  $('animate').checked = saved?.animate !== false;
}

function fighterInputs(prefix) {
  return '<label for="' + prefix + 'name">Nome<input id="' + prefix + 'name" maxlength="100" placeholder="Nome do combatente"></label>' +
    '<label for="' + prefix + 'rank">Título<input id="' + prefix + 'rank" maxlength="100"></label>' +
    '<label for="' + prefix + 'power">Poder<input id="' + prefix + 'power" type="number" min="1" max="99999" step="1"></label>' +
    '<label for="' + prefix + 'bonus">Vantagem estratégica<select id="' + prefix + 'bonus">' +
    bonuses.map(([key,label]) => '<option value="' + key + '">' + label + '</option>').join('') + '</select></label>' +
    '<label class="arena-wide" for="' + prefix + 'desc">Habilidades e fraquezas<textarea id="' + prefix +
    'desc" rows="3" maxlength="2000" placeholder="Técnicas, experiência ou limitações"></textarea></label>';
}

function portraitInput(prefix) {
  return '<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="' + prefix + 'file" hidden>' +
    '<p class="arena-hint" role="status" id="' + prefix + 'file-status"></p>';
}

function setEditor(side = null, focus = true) {
  editingSide = side;
  $('editors').hidden = !side;
  for (const id of sides) {
    $(id + 'editor').hidden = id !== side;
    $(id + 'edit').setAttribute?.('aria-expanded', String(id === side));
  }
  if (side && focus) {
    $(side + 'name').focus?.({preventScroll:true});
    revealAt('editors');
  }
}

function revealAt(id) {
  parent.postMessage({type:'grimorio-arena:report', offset:$(id).offsetTop || 0}, '*');
}

function bindFighter(side) {
  const entry = fieldFighter(side), at = field => $(side + field);
  $(side).innerHTML = '<div class="arena-art"><span class="arena-placeholder">' + arenaSeal + '</span>' +
    '<img id="' + side + 'img" alt="" hidden><button type="button" id="' + side + 'portrait" class="arena-art-upload arena-admin"' +
    ' aria-label="Alterar retrato de ' + side + '" title="Alterar retrato"><span>' + pencil + '</span></button></div>' +
    '<div class="arena-fighter-top"><span class="arena-side-label" id="' + side + 'side-label">Combatente ' + side + '</span><button type="button" id="' + side +
    'edit" class="arena-edit arena-admin" aria-controls="' + side + 'editor" aria-expanded="false">' + pencil + '<span>Editar</span></button></div>' +
    '<div class="arena-fighter-bottom"><div class="arena-nameplate"><h2 id="' + side + 'namecard"></h2>' +
    '<p id="' + side + 'rankcard" hidden></p><p class="arena-strategy" id="' + side + 'strategy"></p></div>' +
    '<div class="arena-power" id="' + side + 'powerblock">' + arenaCracks + '<span id="' + side + 'power-label">Poder</span><strong id="' + side + 'powercard"></strong>' +
    '<small id="' + side + 'tier"></small></div></div>' + portraitInput(side);
  at('editor').innerHTML = '<section class="arena-surface" data-side="' + side + '"><div class="arena-section-head">' +
    '<h2>Combatente ' + side + ' · posição ' + (editSlots[side]+1) + '</h2><button class="arena-quiet" type="button" id="' + side + 'done">Concluir edição</button></div>' +
    '<div class="arena-fields">' + fighterInputs(side) + '</div><div class="arena-actions arena-editor-actions">' +
    '<button class="arena-quiet" type="button" id="' + side + 'change">Alterar retrato</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'remove">Remover retrato</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'catalog">Salvar no catálogo</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'replace">Substituir pelo catálogo</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'kick">Remover combatente</button></div><div id="' + side + 'traits"></div></section>';
  at('portrait').onclick = () => {
    const index=chances().teams[side].members[0].index;
    if(editSlots[side]!==index)openTeamFighter(side,index,false);
    at('file').click();
  };
  at('change').onclick = () => at('file').click();
  at('edit').onclick = () => editingSide===side ? setEditor() : openTeamFighter(side,chances().teams[side].members[0].index);
  at('done').onclick = () => { setEditor(); at('edit').focus?.({preventScroll:true}); revealAt('stage'); };
  at('remove').onclick = () => { at('file-status').portraitTicket = null; entry.img = ''; update(); };
  at('catalog').onclick = () => {
    setEditor();
    openCatalogEditor(catalogDraft({...entry,temporary:[]}));
  };
  at('replace').onclick = () => chooseCatalogSlot(side,editSlots[side]);
  at('kick').disabled = !reserves[side].length;
  at('kick').onclick = () => removeTeamFighter(side,editSlots[side]);
  fighterTraitEditor(at('traits'),entry,update);
  for (const field of fighterFields) {
    const input = at(field);
    input.value = entry[field];
    input.oninput = () => {
      entry[field] = field === 'power' ? power(input.value) : field === 'bonus' ? Number(input.value) : input.value;
      update();
    };
  }
  at('file').onchange = () => {
    loadPortrait(side, at('file').files[0]);
    at('file').value = '';
  };
}

function preparePortrait(file) {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 8000000) {
    return Promise.reject(Error('Use uma imagem PNG, JPEG, WebP ou GIF de até 8 MB.'));
  }
  return new Promise((resolve,reject) => {
    const image = new Image(), source = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(source);
      try {
        const canvas = document.createElement('canvas'),scale = Math.min(1,700 / image.width,700 / image.height);
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        const data = canvas.toDataURL('image/jpeg',.8);
        if (!safePortrait(data)) throw Error('A imagem ficou grande demais para guardar neste navegador.');
        resolve(data);
      } catch (error) { reject(error); }
    };
    image.onerror = () => { URL.revokeObjectURL(source); reject(Error('Não foi possível abrir esta imagem.')); };
    image.src = source;
  });
}
async function loadPortrait(side, file) {
  if (!file) return;
  const entry = fieldFighter(side), status = $(side + 'file-status'), ticket = Symbol();
  status.portraitTicket = ticket;
  const current = () => roster(side).includes(entry) && status.portraitTicket === ticket;
  try {
    const portrait = await preparePortrait(file);
    if (!current()) return;
    entry.img = portrait;
    status.textContent = '';
    update();
  } catch (error) { if (current()) status.textContent = error.message; }
}

function chances() {
  return Balance.calculate({A:roster('A'),B:roster('B')},{balance,teams:teamsConfig,narrative,luck:$('luck').value,allow:$('allow').value});
}

function save() {
  parent.postMessage({type:'grimorio-arena:save', state:JSON.stringify({...snapshot(),
    animate:$('animate').checked})}, '*');
}
function packHistory() {
  const portraits = new Map();
  const records = history.map(row => {
    if (!row.setup) return row;
    const entries = mapSetupFighters(row.setup,({img,...entry}) => {
      if (safePortrait(img) && !portraits.has(img)) portraits.set(img,portraits.size);
      return {...entry,portrait:portraits.get(img)};
    });
    return {...row,setup:{...row.setup,...entries}};
  });
  return {records,portraits:[...portraits.keys()]};
}
function saveHistory() {
  parent.postMessage({type:'grimorio-arena:history',history:packHistory()},'*');
}
const displayFighter = (entry,side,index=0) => entry.name.trim() || 'Combatente ' + side + (index ? ' · ' + (index+1) : '');
const fighterName = side => reserves[side].length ? 'Equipe ' + side : displayFighter(fighters[side],side);
function update(persist = true) {
  const calculation=chances();
  for (const side of sides) {
    const lineup=roster(side),score=calculation.teams[side],lead=score.members[0],group=lineup.length>1;
    const entry = lineup[lead.index], image = $(side + 'img'), rank = $(side + 'rankcard');
    const [tier,label] = powerTier(entry.power);
    $(side).dataset.grouped=String(group);
    $(side + 'namecard').textContent = entry.name.trim() || 'Sem nome';
    $(side + 'side-label').textContent=group?'Equipe '+side+' · '+lineup.length:'Combatente '+side;
    $(side + 'power-label').textContent=group?'Poder coletivo':'Poder';
    $(side + 'powercard').textContent = group ? arenaNumber(score.total) : entry.power;
    $(side + 'powerblock').dataset.tier = tier;
    $(side + 'tier').textContent = label;
    $(side + 'strategy').textContent = strategyLabel(entry.bonus);
    rank.textContent = entry.rank;
    rank.hidden = !entry.rank.trim();
    if (entry.img) {
      if (image.getAttribute?.('src') !== entry.img) image.src = entry.img;
    }
    else image.removeAttribute('src');
    image.hidden = !entry.img;
    $(side + 'remove').disabled = !fieldFighter(side).img;
    paintTeam(side,lineup,score);
  }
  const {p, ea, eb} = calculation;
  $('an').textContent = fighterName('A');
  $('bn').textContent = fighterName('B');
  $('ap').textContent = fmt(p);
  $('bp').textContent = fmt(1 - p);
  $('bar').style.width = (p * 100) + '%';
  const locked=$('allow').value;
  $('favorite').dataset.side = p === .5 ? '' : p > .5 ? 'A' : 'B';
  $('favorite').textContent = locked !== 'both' ? 'Trava narrativa · ' + fighterName(locked) + ' não pode vencer' :
    p === .5 ? 'Confronto equilibrado' : 'Favorito · ' + fighterName(p > .5 ? 'A' : 'B');
  $('math').textContent = 'Poder equivalente ' + arenaNumber(ea) + ' × ' + arenaNumber(eb) +
    ' · Diferença de ' + arenaNumber(Math.abs(ea-eb)) + ' pontos';
  $('narrative-impact').textContent=narrativeImpact(calculation);
  $('condition-preview').textContent = [
    $('allow').value === 'both' ? 'Ambos podem vencer' : fighterName($('allow').value) + ' não pode vencer',
    ['Realista','Narrativo','Caótico'][Number($('luck').value)],
    $('context').value.trim() ? 'Com contexto' : ''
  ].filter(Boolean).join(' · ');
  $('batchout').textContent = '';
  $('batch-report').hidden = true;
  if (persist) save();
}

function renderHistory() {
  const list = $('history');
  $('clear').disabled = !history.length;
  list.replaceChildren();
  if (!history.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'Sem confrontos registrados.';
    list.append(empty);
    return;
  }
  for (const row of history) list.append(historyCard(row));
}
const openHistory = new WeakSet();
const historyDate = at => new Date(at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
function historyCard(row) {
  const item = arenaElement('details','arena-history-card arena-disclosure');
  item.open = openHistory.has(row);
  item.ontoggle = () => {
    if (item.open) openHistory.add(row);
    else openHistory.delete(row);
  };
  const summary = arenaElement('summary'), names = arenaElement('span','arena-history-names');
  const faces = arenaElement('span','arena-history-faces');
  const summaryStats=recordStats(row),[tone,label] = victoryClass(recordProbability(row),row.layered);
  item.dataset.victory = tone;
  for (const [i,name] of [row.winner,row.loser].entries()) {
    const side = i === 0 ? row.side : row.side === 'A' ? 'B' : 'A';
    const ranked=summaryStats?.teams[side];
    const lineup=summaryStats?.lineups[side];
    const fighter=ranked?lineup[ranked.members[0].index]:row.setup?.fighters[side];
    if (fighter?.img) faces.append(catalogPortrait(fighter));
    if (i) names.append(' × ');
    names.append(arenaElement('b','',name),fighter ? ' · ' + arenaNumber(lineup?.length>1?ranked.total:fighter.power) : '');
  }
  const info = arenaElement('span');
  const detailLabel = [row.winner + ' venceu',label,row.chance,row.at ? historyDate(row.at) : ''].filter(Boolean).join(' · ');
  info.append(names,arenaElement('small','arena-history-meta',detailLabel));
  if (faces.firstElementChild) summary.append(faces);
  const icon = arenaElement('span','arena-plus');icon.setAttribute('aria-hidden','true');
  summary.append(info,icon);
  const detail = arenaElement('div','arena-history-detail');
  if (row.setup) {
    const {allow,luck,context,fighters:entries} = row.setup;
    const blocked = row.setup.reserves[allow]?.length?'Equipe '+allow:entries[allow]?.name || ('Combatente ' + allow);
    detail.append(arenaElement('p','arena-hint',
      [allow === 'both' ? 'Ambos podiam vencer' : blocked + ' não podia vencer',
        ['Realista','Narrativo','Caótico'][Number(luck)],
        ...sides.map(side => side + ' · ' + strategyLabel(entries[side].bonus))].join(' · ')));
    if (context) detail.append(arenaElement('p','arena-history-context','Contexto · ' + context));
    if(summaryStats)detail.append(resultDetails(summaryStats,row));
  } else detail.append(arenaElement('p','arena-hint','Registro anterior ao salvamento de condições e poderes.'));
  const beats = arenaElement('ol','arena-beats');
  beats.append(...row.beats.map(note => arenaElement('li','',note)));
  detail.append(beats);
  const controls = arenaElement('div','arena-actions');
  controls.append(catalogButton('Ver resultado',() => { last = row; showVictory(); }));
  if (row.setup) controls.append(catalogButton('Reutilizar configuração',() => { useSetup(row.setup); backToSetup(); }));
  detail.append(controls);
  item.append(summary,detail);
  return item;
}

function fight() {
  if (pendingVictory) return;
  setEditor();
  const calculation=chances(),p=calculation.p, aWins = Math.random() < p;
  const wSide = aWins ? 'A' : 'B', lSide = aWins ? 'B' : 'A';
  const w = {...roster(wSide)[calculation.teams[wSide].members[0].index], name:fighterName(wSide)};
  const l = {...roster(lSide)[calculation.teams[lSide].members[0].index], name:fighterName(lSide)};
  const chance = aWins ? p : 1 - p, upset = chance < .5;
  const grouped=reserves.A.length||reserves.B.length;
  const notes = grouped ? [
    $('context').value.trim() || w.name+' e '+l.name+' se enfrentam.',
    'Poder coletivo de '+arenaNumber(calculation.ea)+' para o lado A e '+arenaNumber(calculation.eb)+' para o lado B.',
    $('allow').value!=='both'?'A trava narrativa decide quem pode vencer.':
      calculation.applied?'O piso narrativo eleva a chance do azarão para '+fmt(calculation.floor)+'.':
      'O confronto é decidido pelas chances calculadas para os dois lados.',
    w.name+' vence o confronto com '+fmt(chance)+' de chance antes da simulação.'
  ] : [
    $('context').value.trim() || 'Os dois combatentes entram em posição, avaliando o oponente.',
    upset ? l.name + ' impõe sua superioridade inicial e força ' + w.name + ' a procurar uma abertura.' :
      w.name + ' estabelece o ritmo, pressionando ' + l.name + '.',
    $('allow').value !== 'both' ? 'A condição narrativa impede uma vitória do adversário.' :
      upset ? w.name + ' encontra uma oportunidade rara: o rival comete um erro no instante decisivo.' :
        w.name + ' aproveita uma brecha e executa seu movimento decisivo.',
    w.name + ' vence o confronto. ' + (upset ? 'O resultado demonstra que poder não é destino.' :
      chance === .5 ? 'O equilíbrio se rompe no momento decisivo.' : 'O favorito converte sua vantagem em vitória.')
  ];
  if (!grouped&&w.desc) notes.splice(1,0,'Informações de ' + w.name + ': ' + w.desc);
  if (!grouped&&l.desc) notes.splice(2,0,'Informações de ' + l.name + ': ' + l.desc);
  const factors=Balance.factors.filter(([id])=>narrative.factors[wSide].includes(id)).map(row=>row[1]);
  if(factors.length)notes.splice(notes.length-1,0,'Fatores narrativos do vencedor · '+factors.join(', ')+'.');
  last = {winner:w.name, loser:l.name, chance:fmt(chance), beats:notes, probability:chance,
    side:wSide, at:Date.now(), layered:true,setup:snapshot()};
  history = [last, ...history].slice(0,30);
  renderHistory();
  saveHistory();
  update();
  pendingVictory = true;
  setScreen('clash');
  if (!$('animate').checked || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false) {
    finishFight();
  } else {
    revealTimer = setTimeout(finishFight, 1720);
    $('skip').focus?.({preventScroll:true});
  }
}

function victoryClass(p,layered=false) {
  if (p === 1) return ['inevitable','Vitória inevitável'];
  if (p > .6) return ['expected','Vitória esperada'];
  if (p >= .4) return ['balanced','Vitória equilibrada'];
  if (p >= .1) return ['upset','Vitória improvável'];
  if (layered&&p>0&&p<=.01) return ['miracle','Vitória milagrosa'];
  if (p > 0) return ['impossible','Vitória extremamente improvável'];
  return ['expected','Vitória'];
}
const recordProbability = row => row.probability ?? Number.parseFloat(row.chance.replace(',', '.')) / 100;

function recordStats(row){
  if(!row.layered||!row.setup)return null;
  const lineups=allRosters(row.setup);
  return {lineups,...Balance.calculate(lineups,row.setup)};
}
function victoryFeats(stats,side){
  if(!stats)return [];
  const rival=side==='A'?'B':'A', labels=[];
  if(stats.lineups[side].length<stats.lineups[rival].length)labels.push('Vitória contra superioridade numérica');
  if(stats.teams[side].total<stats.teams[rival].total&&stats.lineups[rival].some(member=>member.power>100))labels.push('Superação dos limites');
  return labels;
}
function resultDetails(stats,row){
  const section=arenaElement('div','arena-result-details');
  section.append(lineOfStats([['Chance natural A',fmt(stats.natural)],['Chance natural B',fmt(1-stats.natural)],
    ['Chance final A',fmt(stats.p)],['Chance final B',fmt(1-stats.p)]]));
  const reason=row.setup.allow!=='both'?'Trava narrativa aplicada.':stats.applied?
    'Piso narrativo aplicado em '+fmt(stats.floor)+'.':'A chance final segue a probabilidade natural.';
  section.append(arenaElement('p','arena-hint',reason));
  const grid=arenaElement('div','arena-result-teams');
  for(const side of sides){
    const info=arenaElement('section');info.dataset.side=side;
    info.append(arenaElement('h4','','Lado '+side+' · Poder efetivo '+arenaNumber(stats.teams[side].total)),
      teamBreakdown(side,stats.lineups[side],stats.teams[side],false));
    const factors=Balance.factors.filter(([id])=>row.setup.narrative.factors[side].includes(id)).map(entry=>entry[1]);
    if(factors.length)info.append(arenaElement('p','arena-hint','Fatores narrativos · '+factors.join(', ')));
    grid.append(info);
  }
  section.append(grid);
  return section;
}

function setScreen(screen) {
  const clash = screen === 'clash';
  $('board').dataset.screen = screen;
  $('match').hidden = screen === 'victory';
  $('report').hidden = screen !== 'victory';
  $('editors').inert = $('conditions').inert = $('stage').inert = $('arena-balance').inert = $('arena-narrative').inert = clash;
  $('skip').hidden = !clash;
  for (const id of ['fight','batch','swap','reset','last-result']) $(id).disabled = clash;
}
function showVictory() {
  if (!last) return;
  renderResult();
  setScreen('victory');
  $('arena-report').focus?.({preventScroll:true});
  revealAt('report');
}
function finishFight() {
  if (!pendingVictory) return;
  pendingVictory = false;
  if (revealTimer !== null) clearTimeout(revealTimer);
  revealTimer = null;
  showVictory();
}
function backToSetup() {
  setScreen('setup');
  $('fight').focus?.({preventScroll:true});
  revealAt('match');
}

function renderResult() {
  $('export').disabled = !last;
  $('last-result').hidden = !last;
  if (!last) return;
  const stats=recordStats(last),rival=last.side==='A'?'B':'A';
  const [tone,label] = victoryClass(recordProbability(last),last.layered);
  const winner=stats?stats.lineups[last.side][stats.teams[last.side].members[0].index]:last.setup?.fighters[last.side];
  const loser=stats?stats.lineups[rival][stats.teams[rival].members[0].index]:last.setup?.fighters[rival];
  $('report').dataset.victory = tone;
  $('report').dataset.side = last.side || '';
  $('victory-class').textContent = label;
  $('arena-report').textContent = last.winner;
  $('victory-title').textContent = winner?.rank || '';
  $('victory-title').hidden = !winner?.rank;
  $('victory-chance').textContent = last.chance;
  $('victory-feats').replaceChildren(...victoryFeats(stats,last.side).map(feat=>arenaElement('span','',feat)));
  $('victory-breakdown').hidden=!stats;
  if(stats){
    const detail=arenaDisclosure('Probabilidades e contribuições','arena-victory-details');
    detail.append(resultDetails(stats,last));$('victory-breakdown').replaceChildren(detail);
  }
  for (const [id,fighter,side] of [['winner-power',winner,last.side],['loser-power',loser,rival]]) {
    const field = $(id);
    field.hidden = !fighter;
    if (fighter) {
      const value = field.querySelector?.('dd');
      const title=field.querySelector?.('dt');
      const group=stats?.lineups[side].length>1;
      if(title)title.textContent=group?'Poder coletivo '+side:id==='winner-power'?'Poder do vencedor':'Poder do adversário';
      if (value) value.textContent = arenaNumber(group?stats.teams[side].total:fighter.power);
    }
  }
  const image = $('victory-image'),img = winner?.img;
  image.hidden = !img;
  if (img) image.src = img;
  else image.removeAttribute('src');
  $('result').replaceChildren(...last.beats.map(note => {
    const line = document.createElement('li');
    line.textContent = note;
    return line;
  }));
}

function useSetup(setup) {
  if (!setup) return;
  applySetup(setup);
  sides.forEach(bindFighter);
  setEditor();refreshTeamEditors();
  update();
}
function downloadArena(name,content,type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function arenaElement(tag, cls, value) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
}

function renderBatch(side, wins, theoretical) {
  const observed = wins / 1000, diff = (observed - theoretical) * 100;
  const delta = Math.abs(diff) < .05 ? '0,0 p.p.' : (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(1).replace('.', ',') + ' p.p.';
  const row = arenaElement('article','arena-batch-row');
  row.dataset.side = side;
  const head = arenaElement('div','arena-section-head');
  head.append(arenaElement('h3','',fighterName(side)), arenaElement('strong','',wins + (wins === 1 ? ' vitória' : ' vitórias')));
  const chart = arenaElement('div','arena-batch-bars');
  for (const [title,percent,style] of [['Observada',observed,'observed'],['Teórica',theoretical,'theoretical']]) {
    const line = arenaElement('div','arena-batch-line');
    const meter = arenaElement('div','arena-batch-meter ' + style), fill = arenaElement('i');
    fill.style.width = (percent * 100) + '%';
    meter.append(fill);
    line.append(arenaElement('span','',title), arenaElement('b','',fmt(percent)), meter);
    chart.append(line);
  }
  row.append(head,chart,arenaElement('p','arena-batch-delta','Diferença de ' + delta));
  return row;
}
function runBatch() {
  const {p} = chances();
  const [wins,losses]=Balance.batch(p,1000);
  $('batchout').textContent = fighterName('A') + ': ' + wins + ' vitórias · ' + fighterName('B') + ': ' + losses + ' vitórias';
  $('batch-chart').replaceChildren(renderBatch('A',wins,p),renderBatch('B',losses,1 - p));
  $('batch-report').hidden = false;
  revealAt('batch-report');
}

function togglePresentation(active) {
  presenting = active;
  setEditor();
  $('board').dataset.presentation = String(active);
  $('leave-presentation').hidden = !active;
  $('back').textContent = active ? 'Voltar ao confronto' : 'Voltar à configuração';
  const result=chances();
  for(const side of sides)paintTeam(side,roster(side),result.teams[side]);
  parent.postMessage({type:'grimorio-arena:presentation',active},'*');
  $(active ? 'leave-presentation' : 'presentation').focus?.({preventScroll:true});
}

function start(raw, archive) {
  restore(raw,archive);
  sides.forEach(bindFighter);
  for (const field of settingFields) $(field).oninput = () => update();
  $('animate').onchange = save;
  $('fight').onclick = fight;
  $('skip').onclick = finishFight;
  $('last-result').onclick = showVictory;
  $('back').onclick = backToSetup;
  $('presentation').onclick = () => togglePresentation(true);
  $('leave-presentation').onclick = () => togglePresentation(false);
  $('rematch').onclick = () => {
    useSetup(last?.setup);
    backToSetup();
    fight();
  };
  $('batch').onclick = runBatch;
  $('swap').onclick = () => {
    const swapped=value=>({A:value.B,B:value.A}),setup=snapshot();
    useSetup({...setup,fighters:swapped(setup.fighters),reserves:swapped(setup.reserves),teams:swapped(setup.teams),
      narrative:{...setup.narrative,factors:swapped(setup.narrative.factors)},allow:setup.allow==='both'?'both':setup.allow==='A'?'B':'A'});
  };
  $('reset').onclick = () => {
    useSetup({balance,luck:$('luck').value,narrative:{...narrative,factors:{A:[],B:[]}}});
  };
  $('clear').onclick = () => {
    if (!confirm('Limpar o histórico de lutas?')) return;
    history = [];
    renderHistory();
    saveHistory();
    update();
  };
  $('export').onclick = () => {
    if (!last) { alert('Simule uma luta primeiro.'); return; }
    const report = last.winner + ' venceu ' + last.loser + ' (' + last.chance + ')\n' +
      [victoryClass(recordProbability(last),last.layered)[1],...victoryFeats(recordStats(last),last.side)].join(' · ') +
      '\n\n' + last.beats.join('\n\n');
    downloadArena('arena-relato.txt', report, 'text/plain');
  };
  $('victory-seal').innerHTML = arenaSeal;
  $('victory-effects').innerHTML = arenaCracks;
  startArenaCatalog();
  startTeamEditor();
  setScreen('setup');
  renderHistory();
  renderResult();
  update(false);
  $('board').hidden = false;
  const resize = () => parent.postMessage({type:'grimorio-arena:resize', height:$('board').offsetHeight}, '*');
  new ResizeObserver(resize).observe($('board'));
  resize();
}

window.addEventListener('message', event => {
  if (event.source !== parent) return;
  const {type, dark, state, history:archive} = event.data || {};
  if (type === 'grimorio-arena:exit-presentation' && presenting) togglePresentation(false);
  if (type === 'grimorio-arena:history-status') {
    $('history-status').textContent = event.data.ok ? '' : 'Não foi possível guardar o histórico neste navegador.';
  }
  if (type === 'grimorio-arena:theme' || type === 'grimorio-arena:load') {
    if (dark === true) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  }
  if (initialized || type !== 'grimorio-arena:load') return;
  initialized = true;
  start(state,archive);
});
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (pendingVictory) finishFight();
  else if (presenting) togglePresentation(false);
  else if (editingSide) { const side = editingSide;setEditor();$(side + 'edit').focus?.({preventScroll:true}); }
});
parent.postMessage({type:'grimorio-arena:ready'}, '*');
`;
