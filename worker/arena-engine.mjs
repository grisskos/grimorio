export const arenaScript = String.raw`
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
let fighters, history, last = null, initialized = false;

function restoreFighter(value) {
  if (!value || typeof value !== 'object') return makeFighter();
  const savedImage = portraits[value.img?.replace?.(/\.webp$/, '')] || value.img;
  return {
    name:limitedText(value.name, 100), rank:limitedText(value.rank, 100),
    power:power(value.power), bonus:bonuses.some(([key]) => key === String(value.bonus)) ? Number(value.bonus) : 0,
    desc:limitedText(value.desc, 2000), img:safePortrait(savedImage) ? savedImage : ''
  };
}

function restore(raw) {
  let saved;
  try { saved = typeof raw === 'string' ? JSON.parse(raw) : null; } catch {}
  fighters = {A:restoreFighter(saved?.fighters?.A), B:restoreFighter(saved?.fighters?.B)};
  history = Array.isArray(saved?.history) ? saved.history.slice(0,30).filter(row => typeof row?.winner === 'string' &&
    typeof row.loser === 'string' && typeof row.chance === 'string').map(row => ({
      winner:limitedText(row.winner,100), loser:limitedText(row.loser,100), chance:limitedText(row.chance,20),
      beats:Array.isArray(row.beats) ? row.beats.slice(0,6).filter(line => typeof line === 'string')
        .map(line => limitedText(line,2200)) : []
    })) : [];
  last = history[0] || null;
  $('allow').value = ['A','B'].includes(saved?.allow) ? saved.allow : 'both';
  $('luck').value = ['0','1','2'].includes(saved?.luck) ? saved.luck : '1';
  $('context').value = limitedText(saved?.context, 2000);
}

function bindFighter(side) {
  const entry = fighters[side], at = field => $(side + field);
  $(side).innerHTML = '<div class="arena-identity"><img id="' + side + 'img" alt="" hidden>' +
    '<div><p class="arena-side-label">Combatente ' + side + '</p><h2 id="' + side + 'namecard"></h2>' +
    '<p class="sectionhint" id="' + side + 'rankcard" hidden></p></div></div>' +
    '<div class="form arena-fighter-fields">' +
    '<label class="arena-wide" for="' + side + 'name">Nome<input id="' + side + 'name" maxlength="100" placeholder="Nome do combatente"></label>' +
    '<label for="' + side + 'power">Poder<input id="' + side + 'power" type="number" min="1" max="99999" step="1"></label>' +
    '<label for="' + side + 'rank">Título<input id="' + side + 'rank" maxlength="100"></label>' +
    '<label class="arena-wide" for="' + side + 'bonus">Vantagem estratégica<select id="' + side + 'bonus">' +
    bonuses.map(([key,label]) => '<option value="' + key + '">' + label + '</option>').join('') + '</select></label>' +
    '<label class="arena-wide" for="' + side + 'desc">Habilidades e fraquezas<textarea id="' + side +
    'desc" rows="3" maxlength="2000" placeholder="Técnicas, experiência ou limitações"></textarea></label>' +
    '<label class="arena-wide" for="' + side + 'file">Retrato opcional' +
    '<input class="arena-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="' + side + 'file"></label>' +
    '<p class="sectionhint arena-wide" role="status" id="' + side + 'file-status"></p></div>';
  for (const field of fighterFields) {
    const input = at(field);
    input.value = entry[field];
    input.oninput = () => {
      entry[field] = field === 'power' ? power(input.value) : field === 'bonus' ? Number(input.value) : input.value;
      update();
    };
  }
  at('file').onchange = () => loadPortrait(side, at('file').files[0]);
}

function loadPortrait(side, file) {
  if (!file) return;
  const entry = fighters[side], status = $(side + 'file-status');
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 8000000) {
    status.textContent = 'Use uma imagem PNG, JPEG, WebP ou GIF de até 8 MB.';
    return;
  }
  const image = new Image(), source = URL.createObjectURL(file);
  image.onload = () => {
    URL.revokeObjectURL(source);
    if (fighters[side] !== entry) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 700 / image.width, 700 / image.height);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const portrait = canvas.toDataURL('image/jpeg', .8);
    if (!safePortrait(portrait)) {
      status.textContent = 'A imagem ficou grande demais para guardar neste navegador.';
      return;
    }
    entry.img = portrait;
    status.textContent = '';
    update();
  };
  image.onerror = () => {
    URL.revokeObjectURL(source);
    status.textContent = 'Não foi possível abrir esta imagem.';
  };
  image.src = source;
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
  parent.postMessage({type:'grimorio-arena:save', state:JSON.stringify({fighters, history,
    allow:$('allow').value, luck:$('luck').value, context:$('context').value})}, '*');
}
const fighterName = side => fighters[side].name.trim() || 'Combatente ' + side;
function update(persist = true) {
  for (const side of sides) {
    const entry = fighters[side], image = $(side + 'img'), rank = $(side + 'rankcard');
    $(side + 'namecard').textContent = entry.name.trim() || 'Sem nome';
    rank.textContent = entry.rank;
    rank.hidden = !entry.rank.trim();
    if (entry.img) image.src = entry.img;
    else image.removeAttribute('src');
    image.hidden = !entry.img;
  }
  const {p, ea, eb} = chances();
  $('an').textContent = fighterName('A');
  $('bn').textContent = fighterName('B');
  $('ap').textContent = fmt(p);
  $('bp').textContent = fmt(1 - p);
  $('bar').style.width = (p * 100) + '%';
  $('math').textContent = 'Poder equivalente: ' + ea + ' × ' + eb + ' (incluindo vantagens). Diferença de ' +
    Math.abs(ea - eb) + ' pontos. ' + ($('allow').value !== 'both' ?
      'A trava narrativa prevalece.' : 'A sorte mantém uma chance de vitória para ambos.');
  $('batchout').textContent = '';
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
      'O favorito converte sua vantagem em vitória.')
  ];
  if (w.desc) notes.splice(1,0,'Informações de ' + w.name + ': ' + w.desc);
  if (l.desc) notes.splice(2,0,'Informações de ' + l.name + ': ' + l.desc);
  last = {winner:w.name, loser:l.name, chance:fmt(chance), beats:notes};
  history = [last, ...history].slice(0,30);
  renderResult();
  renderHistory();
  update();
  parent.postMessage({type:'grimorio-arena:report', offset:$('report').offsetTop}, '*');
}

function renderResult() {
  $('export').disabled = !last;
  if (!last) return;
  const result = $('result'), tag = document.createElement('span'), winner = document.createElement('h3');
  tag.className = 'tag';
  tag.textContent = (parseFloat(last.chance) < 50 ? 'Vitória improvável · ' : 'Chance de vitória · ') + last.chance;
  winner.className = 'arena-winner';
  winner.textContent = last.winner + ' venceu';
  const beats = document.createElement('ol');
  beats.className = 'arena-beats';
  last.beats.forEach(note => {
    const line = document.createElement('li');
    line.textContent = note;
    beats.append(line);
  });
  result.replaceChildren(winner, tag, beats);
}

function start(raw) {
  restore(raw);
  sides.forEach(bindFighter);
  for (const field of settingFields) $(field).oninput = () => update();
  $('fight').onclick = fight;
  $('batch').onclick = () => {
    const {p} = chances();
    let wins = 0;
    for (let trial = 0; trial < 1000; trial++) if (Math.random() < p) wins++;
    $('batchout').textContent = fighterName('A') + ': ' + wins + ' vitórias · ' +
      fighterName('B') + ': ' + (1000 - wins) + ' vitórias';
  };
  $('swap').onclick = () => {
    [fighters.A, fighters.B] = [fighters.B, fighters.A];
    if ($('allow').value !== 'both') $('allow').value = $('allow').value === 'A' ? 'B' : 'A';
    sides.forEach(bindFighter);
    update();
  };
  $('reset').onclick = () => {
    fighters = {A:makeFighter(), B:makeFighter()};
    $('allow').value = 'both';
    $('context').value = '';
    sides.forEach(bindFighter);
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
    const report = last.winner + ' venceu ' + last.loser + ' (' + last.chance + ')\n\n' + last.beats.join('\n\n');
    const url = URL.createObjectURL(new Blob([report], {type:'text/plain'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'arena-relato.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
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
