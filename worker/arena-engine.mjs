import {arenaCatalogScript} from './arena-catalog.mjs';

export const arenaScript = arenaCatalogScript + String.raw`
const $ = id => document.getElementById(id);
const sides = ['A', 'B'];
const portraits = Object.fromEntries(Array.from($('portraits').content.querySelectorAll('img'),
  img => [img.dataset.legacyPortrait, img.getAttribute('src')]));
const bonuses = [['-30','Grande desvantagem −30'], ['-15','Desvantagem −15'], ['0','Neutro'],
  ['15','Vantagem +15'], ['30','Grande vantagem +30'], ['60','Contra-ataque perfeito +60']];
const fighterFields = ['name', 'power', 'rank', 'bonus', 'desc'];
const settingFields = ['allow', 'luck', 'context'];
const makeFighter = () => ({name:'', power:90, rank:'', img:'', bonus:0, desc:''});
const limitedText = (value, max) => typeof value === 'string' ? value.slice(0, max) : '';
const power = value => Math.min(99999, Math.max(1, Math.round(Number(value) || 1)));
const safePortrait = value => typeof value === 'string' && value.length <= 300000 &&
  /^data:image\/(?:jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value);
const effective = value => value <= 100 ? value : 100 + (value - 100) * 10;
const fmt = p => (p * 100).toFixed((p > 0 && p < .01) || (p > .99 && p < 1) ? 2 : 1) + '%';
function powerTier(value) {
  if (value > 100) return ['rupture', 'Além do limite'];
  if (value === 100) return ['limit', 'Limite humano'];
  if (value > 90) return ['apex', 'Ápice dos feiticeiros'];
  return ['common', 'Potencial comum'];
}
let fighters, history, last = null, initialized = false;
let editingSide = null, revealTimer = null, pendingVictory = false, victoryPortrait = '';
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
    desc:limitedText(value.desc, 2000), img:safePortrait(savedImage) ? savedImage : ''
  };
}

function savedSettings(saved) {
  return {allow:['A','B'].includes(saved?.allow) ? saved.allow : 'both',
    luck:['0','1','2'].includes(saved?.luck) ? saved.luck : '1',context:limitedText(saved?.context, 2000)};
}
function applySettings(saved) {
  for (const [field,value] of Object.entries(savedSettings(saved))) $(field).value = value;
}
function snapshot(includePortraits = false) {
  const copy = side => ({...fighters[side],img:includePortraits ? fighters[side].img : ''});
  return {fighters:{A:copy('A'), B:copy('B')},allow:$('allow').value,luck:$('luck').value,context:$('context').value};
}

function restoreRecord(row) {
  const known = row.setup?.fighters && sides.includes(row.side) &&
    Number.isFinite(row.probability) && row.probability > 0 && row.probability <= 1;
  return {winner:limitedText(row.winner,100), loser:limitedText(row.loser,100), chance:limitedText(row.chance,20),
    beats:Array.isArray(row.beats) ? row.beats.slice(0,6).filter(line => typeof line === 'string')
      .map(line => limitedText(line,2200)) : [],
    ...(known ? {side:row.side,probability:row.probability,
      at:Number.isSafeInteger(row.at) && row.at > 0 ? row.at : null,
      setup:{...savedSettings(row.setup),fighters:{A:restoreFighter(row.setup.fighters.A), B:restoreFighter(row.setup.fighters.B)}}} : {})
  };
}

function restore(raw) {
  let saved;
  try { saved = typeof raw === 'string' ? JSON.parse(raw) : null; } catch {}
  fighters = {A:restoreFighter(saved?.fighters?.A), B:restoreFighter(saved?.fighters?.B)};
  history = Array.isArray(saved?.history) ? saved.history.slice(0,30).filter(row => typeof row?.winner === 'string' &&
    typeof row.loser === 'string' && typeof row.chance === 'string').map(restoreRecord) : [];
  last = history[0] || null;
  applySettings(saved);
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
  const entry = fighters[side], at = field => $(side + field);
  $(side).innerHTML = '<div class="arena-art"><span class="arena-placeholder">' + arenaSeal + '</span>' +
    '<img id="' + side + 'img" alt="" hidden><button type="button" id="' + side + 'portrait" class="arena-art-upload arena-admin"' +
    ' aria-label="Alterar retrato de ' + side + '" title="Alterar retrato"><span>' + pencil + '</span></button></div>' +
    '<div class="arena-fighter-top"><span class="arena-side-label">Combatente ' + side + '</span><button type="button" id="' + side +
    'edit" class="arena-edit arena-admin" aria-controls="' + side + 'editor" aria-expanded="false">' + pencil + '<span>Editar</span></button></div>' +
    '<div class="arena-fighter-bottom"><div class="arena-nameplate"><h2 id="' + side + 'namecard"></h2>' +
    '<p id="' + side + 'rankcard" hidden></p><p class="arena-strategy" id="' + side + 'strategy"></p></div>' +
    '<div class="arena-power" id="' + side + 'powerblock">' + arenaCracks + '<span>Poder</span><strong id="' + side + 'powercard"></strong>' +
    '<small id="' + side + 'tier"></small></div></div>' + portraitInput(side);
  at('editor').innerHTML = '<section class="arena-surface" data-side="' + side + '"><div class="arena-section-head">' +
    '<h2>Combatente ' + side + '</h2><button class="arena-quiet" type="button" id="' + side + 'done">Concluir edição</button></div>' +
    '<div class="arena-fields">' + fighterInputs(side) + '</div><div class="arena-actions arena-editor-actions">' +
    '<button class="arena-quiet" type="button" id="' + side + 'change">Alterar retrato</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'remove">Remover retrato</button>' +
    '<button class="arena-quiet" type="button" id="' + side + 'catalog">Salvar no catálogo</button></div></section>';
  at('portrait').onclick = at('change').onclick = () => at('file').click();
  at('edit').onclick = () => setEditor(editingSide === side ? null : side);
  at('done').onclick = () => { setEditor(); at('edit').focus?.({preventScroll:true}); revealAt('stage'); };
  at('remove').onclick = () => { at('file-status').portraitTicket = null; entry.img = ''; update(); };
  at('catalog').onclick = () => {
    setEditor();
    openCatalogEditor(catalogDraft({...entry}));
  };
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
  const entry = fighters[side], status = $(side + 'file-status'), ticket = Symbol();
  status.portraitTicket = ticket;
  const current = () => fighters[side] === entry && status.portraitTicket === ticket;
  try {
    const portrait = await preparePortrait(file);
    if (!current()) return;
    entry.img = portrait;
    status.textContent = '';
    update();
  } catch (error) { if (current()) status.textContent = error.message; }
}

function chances() {
  const ea = effective(fighters.A.power) + fighters.A.bonus, eb = effective(fighters.B.power) + fighters.B.bonus;
  const d = ea - eb, luck = Number($('luck').value);
  const scale = [15,25,42][luck], floor = [.0002,.002,.015][luck];
  const base = .5 + d / (2 * (Math.abs(d) + scale));
  const allow = $('allow').value;
  return {p:allow === 'A' ? 0 : allow === 'B' ? 1 : base * (1 - 2 * floor) + floor, ea, eb};
}

function save() {
  parent.postMessage({type:'grimorio-arena:save', state:JSON.stringify({...snapshot(true), history,
    animate:$('animate').checked})}, '*');
}
const fighterName = side => fighters[side].name.trim() || 'Combatente ' + side;
function update(persist = true) {
  for (const side of sides) {
    const entry = fighters[side], image = $(side + 'img'), rank = $(side + 'rankcard');
    const [tier,label] = powerTier(entry.power);
    $(side + 'namecard').textContent = entry.name.trim() || 'Sem nome';
    $(side + 'powercard').textContent = entry.power;
    $(side + 'powerblock').dataset.tier = tier;
    $(side + 'tier').textContent = label;
    $(side + 'strategy').textContent = bonuses.find(([key]) => Number(key) === entry.bonus)?.[1] || 'Neutro';
    rank.textContent = entry.rank;
    rank.hidden = !entry.rank.trim();
    if (entry.img) {
      if (image.getAttribute?.('src') !== entry.img) image.src = entry.img;
    }
    else image.removeAttribute('src');
    image.hidden = !entry.img;
    $(side + 'remove').disabled = !entry.img;
  }
  const {p, ea, eb} = chances();
  $('an').textContent = fighterName('A');
  $('bn').textContent = fighterName('B');
  $('ap').textContent = fmt(p);
  $('bp').textContent = fmt(1 - p);
  $('bar').style.width = (p * 100) + '%';
  const locked=$('allow').value;
  $('favorite').dataset.side = p === .5 ? '' : p > .5 ? 'A' : 'B';
  $('favorite').textContent = locked !== 'both' ? 'Trava narrativa · ' + fighterName(locked) + ' não pode vencer' :
    p === .5 ? 'Confronto equilibrado' : 'Favorito · ' + fighterName(p > .5 ? 'A' : 'B');
  $('math').textContent = 'Poder equivalente ' + ea + ' × ' + eb + ' · Diferença de ' + Math.abs(ea - eb) + ' pontos';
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
  for (const row of history) {
    const item = document.createElement('div'), winner = document.createElement('b');
    winner.textContent = row.winner;
    item.append(winner, ' venceu ' + row.loser + ' · ' + row.chance);
    list.append(item);
  }
}

function fight() {
  if (pendingVictory) return;
  setEditor();
  const {p} = chances(), aWins = Math.random() < p;
  const wSide = aWins ? 'A' : 'B', lSide = aWins ? 'B' : 'A';
  const w = {...fighters[wSide], name:fighterName(wSide)}, l = {...fighters[lSide], name:fighterName(lSide)};
  const chance = aWins ? p : 1 - p, upset = chance < .5;
  const notes = [
    $('context').value.trim() || 'Os dois combatentes entram em posição, avaliando o oponente.',
    upset ? l.name + ' impõe sua superioridade inicial e força ' + w.name + ' a procurar uma abertura.' :
      w.name + ' estabelece o ritmo, pressionando ' + l.name + '.',
    $('allow').value !== 'both' ? 'A condição narrativa impede uma vitória do adversário.' :
      upset ? w.name + ' encontra uma oportunidade rara: o rival comete um erro no instante decisivo.' :
        w.name + ' aproveita uma brecha e executa seu movimento decisivo.',
    w.name + ' vence o confronto. ' + (upset ? 'O resultado demonstra que poder não é destino.' :
      chance === .5 ? 'O equilíbrio se rompe no momento decisivo.' : 'O favorito converte sua vantagem em vitória.')
  ];
  if (w.desc) notes.splice(1,0,'Informações de ' + w.name + ': ' + w.desc);
  if (l.desc) notes.splice(2,0,'Informações de ' + l.name + ': ' + l.desc);
  last = {winner:w.name, loser:l.name, chance:fmt(chance), beats:notes, probability:chance,
    side:wSide, at:Date.now(), setup:snapshot()};
  victoryPortrait = w.img;
  history = [last, ...history].slice(0,30);
  renderHistory();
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

function victoryClass(p) {
  if (p === 1) return ['inevitable','Vitória inevitável'];
  if (p > .6) return ['expected','Vitória esperada'];
  if (p >= .4) return ['balanced','Vitória equilibrada'];
  if (p >= .1) return ['upset','Vitória improvável'];
  if (p > 0) return ['impossible','Vitória extremamente improvável'];
  return ['expected','Vitória'];
}
const recordProbability = row => row.probability ?? Number.parseFloat(row.chance.replace(',', '.')) / 100;

function setScreen(screen) {
  const clash = screen === 'clash';
  $('board').dataset.screen = screen;
  $('match').hidden = screen === 'victory';
  $('report').hidden = screen !== 'victory';
  $('editors').inert = $('conditions').inert = $('stage').inert = clash;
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
  const [tone,label] = victoryClass(recordProbability(last)),winner = last.setup?.fighters[last.side];
  const loser = last.setup?.fighters[last.side === 'A' ? 'B' : 'A'];
  $('report').dataset.victory = tone;
  $('report').dataset.side = last.side || '';
  $('victory-class').textContent = label;
  $('arena-report').textContent = last.winner;
  $('victory-title').textContent = winner?.rank || '';
  $('victory-title').hidden = !winner?.rank;
  $('victory-chance').textContent = last.chance;
  for (const [id,fighter] of [['winner-power',winner],['loser-power',loser]]) {
    const field = $(id);
    field.hidden = !fighter;
    if (fighter) {
      const value = field.querySelector?.('dd');
      if (value) value.textContent = fighter.power;
    }
  }
  const image = $('victory-image'),img = victoryPortrait || winner?.img;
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
  fighters = {A:{...setup.fighters.A},B:{...setup.fighters.B}};
  applySettings(setup);
  sides.forEach(bindFighter);
  setEditor();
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
  let wins = 0;
  for (let trial = 0; trial < 1000; trial++) if (Math.random() < p) wins++;
  $('batchout').textContent = fighterName('A') + ': ' + wins + ' vitórias · ' + fighterName('B') + ': ' + (1000 - wins) + ' vitórias';
  $('batch-chart').replaceChildren(renderBatch('A',wins,p),renderBatch('B',1000 - wins,1 - p));
  $('batch-report').hidden = false;
  revealAt('batch-report');
}

function start(raw) {
  restore(raw);
  sides.forEach(bindFighter);
  for (const field of settingFields) $(field).oninput = () => update();
  $('animate').onchange = save;
  $('fight').onclick = fight;
  $('skip').onclick = finishFight;
  $('last-result').onclick = showVictory;
  $('back').onclick = backToSetup;
  $('rematch').onclick = () => {
    if (last?.setup) {
      const setup = last.setup;
      // Enquanto o confronto atual está aberto, a revanche conserva os retratos carregados.
      const keepPortrait = side => setup.fighters[side].img ||
        (fighters[side].name === setup.fighters[side].name ? fighters[side].img : '');
      useSetup({...setup,fighters:{A:{...setup.fighters.A,img:keepPortrait('A')},B:{...setup.fighters.B,img:keepPortrait('B')}}});
    }
    backToSetup();
    fight();
  };
  $('batch').onclick = runBatch;
  $('swap').onclick = () => {
    [fighters.A, fighters.B] = [fighters.B, fighters.A];
    if ($('allow').value !== 'both') $('allow').value = $('allow').value === 'A' ? 'B' : 'A';
    sides.forEach(bindFighter);
    setEditor();
    update();
  };
  $('reset').onclick = () => {
    fighters = {A:makeFighter(), B:makeFighter()};
    $('allow').value = 'both';
    $('context').value = '';
    sides.forEach(bindFighter);
    setEditor();
    update();
  };
  $('clear').onclick = () => {
    if (!confirm('Limpar o histórico de lutas?')) return;
    history = [];
    renderHistory();
    update();
  };
  $('export').onclick = () => {
    if (!last) { alert('Simule uma luta primeiro.'); return; }
    const report = last.winner + ' venceu ' + last.loser + ' (' + last.chance + ')\n' +
      victoryClass(recordProbability(last))[1] + '\n\n' + last.beats.join('\n\n');
    downloadArena('arena-relato.txt', report, 'text/plain');
  };
  $('victory-seal').innerHTML = arenaSeal;
  startArenaCatalog();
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
  const {type, dark, state} = event.data || {};
  if (type === 'grimorio-arena:theme' || type === 'grimorio-arena:load') {
    if (dark === true) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  }
  if (initialized || type !== 'grimorio-arena:load') return;
  initialized = true;
  start(state);
});
parent.postMessage({type:'grimorio-arena:ready'}, '*');
`;
