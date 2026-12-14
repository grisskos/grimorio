export const arenaCatalogScript = String.raw`
let catalogEntries = [], catalogLoaded = false, catalogDraftEntry = null, catalogSequence = 0, catalogReading = null;
const catalogPending = new Map();

function catalogRequest(operation, entry) {
  const request = ++catalogSequence;
  return new Promise((resolve,reject) => {
    catalogPending.set(request,{resolve,reject});
    parent.postMessage({type:'grimorio-arena:catalog',request,operation,entry},'*');
  });
}
window.addEventListener('message',event => {
  const data = event.data;
  if (event.source !== parent || data?.type !== 'grimorio-arena:catalog-result') return;
  const pending = catalogPending.get(data.request);
  if (!pending) return;
  catalogPending.delete(data.request);
  if (data.error) pending.reject(Error(data.error));
  else if (Array.isArray(data.entries)) pending.resolve(data.entries);
  else pending.reject(Error('Resposta inválida do catálogo.'));
});

function catalogDraft(entry = {}) {
  return {...makeFighter(),campaign:'',favorite:false,...entry};
}
function catalogButton(label, action, cls = 'arena-quiet') {
  const button = arenaElement('button',cls,label);
  button.type = 'button';button.onclick = action;
  return button;
}
function updateCatalog(entries,message = '') {
  catalogEntries = entries;
  catalogLoaded = true;
  const filter = $('catalog-campaign'),selected = filter.value;
  const campaigns = [...new Set(entries.map(row => row.campaign).filter(Boolean))].sort((a,b) => a.localeCompare(b,'pt-BR'));
  filter.replaceChildren(arenaElement('option','','Todas'));
  filter.firstElementChild.value = '';
  for (const name of campaigns) {
    const option = arenaElement('option','',name);
    option.value = name; filter.append(option);
  }
  filter.value = campaigns.includes(selected) ? selected : '';
  $('catalog-status').textContent = message;
  renderCatalog();
}
function loadCatalog() {
  if (catalogLoaded) return Promise.resolve(true);
  if (catalogReading) return catalogReading;
  $('catalog-status').textContent = 'Carregando catálogo…';
  catalogReading = catalogRequest('list').then(entries => { updateCatalog(entries); return true; },
    error => { $('catalog-status').textContent = error.message; return false; }).finally(() => { catalogReading = null; });
  return catalogReading;
}
async function changeCatalog(action,entry,message) {
  try {
    updateCatalog(await catalogRequest(action,entry),message);
    return true;
  } catch (error) {
    $('catalog-status').textContent = error.message;
    return false;
  }
}
const foldCatalog = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');

function catalogPortrait(entry, label) {
  const art = arenaElement('span','arena-catalog-thumb');
  if (safePortrait(entry.img)) {
    const image = arenaElement('img');
    image.src = entry.img;image.alt = label || '';
    art.append(image);
  } else art.innerHTML = arenaSeal;
  return art;
}
function selectCatalogFighter(side,entry) {
  replaceTeamFighter(side,entry);
}
function catalogCard(entry) {
  const article = arenaElement('article','arena-catalog-card');
  const heading = arenaElement('div','arena-catalog-card-head'), identity = arenaElement('div');
  const title = arenaElement('h3','',entry.name);
  identity.append(title);
  if (entry.rank) identity.append(arenaElement('p','arena-hint',entry.rank));
  if (entry.campaign) identity.append(arenaElement('p','arena-hint',entry.campaign));
  const points = arenaElement('strong','arena-catalog-power',entry.power);
  points.dataset.tier = powerTier(entry.power)[0];
  points.setAttribute('aria-label','Poder ' + entry.power);
  heading.append(catalogPortrait(entry),identity,points);
  const buttons = arenaElement('div','arena-actions');
  for (const side of sides) {
    const select = catalogButton('Usar como ' + side,() => selectCatalogFighter(side,entry));
    select.dataset.side = side;buttons.append(select);
  }
  const favorite = catalogButton(entry.favorite ? '★' : '☆',() => changeCatalog('save',{...entry,favorite:!entry.favorite},'Favoritos atualizados.'),'arena-quiet arena-favorite-action');
  const favoriteLabel = (entry.favorite ? 'Desfavoritar ' : 'Favoritar ') + entry.name;
  favorite.setAttribute('aria-label',favoriteLabel);favorite.title = favoriteLabel;
  favorite.setAttribute('aria-pressed',String(entry.favorite));buttons.append(favorite);
  const options = arenaElement('details','arena-disclosure arena-catalog-options');
  options.innerHTML = '<summary><span>Opções</span><span class="arena-plus" aria-hidden="true"></span></summary>';
  const actions = arenaElement('div','arena-actions');
  actions.append(catalogButton('Editar',() => openCatalogEditor(catalogDraft(entry))),
    catalogButton('Duplicar',() => openCatalogEditor(catalogDraft({...entry,id:undefined,name:(entry.name.slice(0,91) + ' (cópia)')}))),
    catalogButton('Excluir',() => {
      if (confirm('Excluir ' + entry.name + ' do catálogo?')) void changeCatalog('delete',entry,'Combatente excluído.');
    }));
  options.append(actions);
  article.append(heading,buttons,options);
  return article;
}
function renderCatalog() {
  const query = foldCatalog($('catalog-search').value.trim()),campaign = $('catalog-campaign').value;
  const favorite = $('catalog-favorites').checked, sort = $('catalog-sort').value;
  const rows = catalogEntries.filter(row => foldCatalog(row.name).includes(query)&&(!campaign||row.campaign===campaign)&&(!favorite||row.favorite));
  rows.sort((a,b) => (sort === 'name' ? 0 : sort === 'power-asc' ? a.power-b.power : b.power-a.power) || a.name.localeCompare(b.name,'pt-BR'));
  $('catalog-list').replaceChildren(...(rows.length ? rows.map(catalogCard) :
    [arenaElement('p','arena-hint',catalogEntries.length ? 'Nenhum combatente corresponde aos filtros.' : 'Nenhum combatente cadastrado.')]));
}
function closeCatalogEditor() {
  catalogDraftEntry = null;
  $('catalog-editor').hidden = true;
}
function paintCatalogPortrait(entry) {
  $('catalog-portrait').replaceChildren(catalogPortrait(entry));
  $('catalog-remove').disabled = !entry.img;
}
function openCatalogEditor(entry) {
  $('catalog').open = true;
  void loadCatalog();
  catalogDraftEntry = entry;
  const editor = $('catalog-editor'),prefix = 'catalog-field-';
  editor.hidden = false;
  editor.innerHTML = '<div class="arena-section-head"><h3>' + (entry.id ? 'Editar combatente' : 'Cadastrar combatente') +
    '</h3><button type="button" class="arena-quiet" id="catalog-cancel">Fechar edição</button></div>' +
    '<div class="arena-catalog-portrait"><button type="button" class="arena-quiet" id="catalog-portrait" aria-label="Alterar retrato"></button>' +
    '<button type="button" class="arena-quiet" id="catalog-remove">Remover retrato</button></div>' + portraitInput(prefix) +
    '<div id="catalog-form"><div class="arena-fields">' + fighterInputs(prefix) +
    '<label for="catalog-field-campaign">Campanha de origem<input id="catalog-field-campaign" maxlength="100"></label>' +
    '<label class="arena-filter-check"><input type="checkbox" id="catalog-field-favorite"> Favorito</label></div>' +
    '<div id="catalog-traits"></div><div class="arena-actions"><button class="arena-primary" type="button" id="catalog-submit">Salvar no catálogo</button></div></div>';
  const at = key => $(prefix + key);
  for (const field of [...fighterFields,'campaign']) at(field).value = entry[field];
  at('name').required = at('power').required = true;
  at('favorite').checked = entry.favorite;
  const status = at('file-status');
  let portraitTicket = null;
  at('file').onchange = async () => {
    const file = at('file').files[0];
    at('file').value = '';
    if (!file) return;
    const request = portraitTicket = Symbol();
    const current = () => catalogDraftEntry === entry && portraitTicket === request;
    $('catalog-submit').disabled = true;
    try {
      const data = await preparePortrait(file);
      if (current()) { entry.img = data; paintCatalogPortrait(entry); status.textContent = ''; }
    } catch (error) { if (current()) status.textContent = error.message; }
    finally { if (current()) $('catalog-submit').disabled = false; }
  };
  $('catalog-remove').onclick = () => {
    portraitTicket = null;entry.img = '';paintCatalogPortrait(entry);$('catalog-submit').disabled = false;status.textContent = '';
  };
  $('catalog-portrait').onclick = () => at('file').click();
  $('catalog-cancel').onclick = closeCatalogEditor;
  $('catalog-submit').onclick = async () => {
    const saveButton = $('catalog-submit');
    if (saveButton.disabled || !at('name').reportValidity() || !at('power').reportValidity()) return;
    const draft = {...entry,...Object.fromEntries([...fighterFields,'campaign'].map(field => [field,at(field).value])),favorite:at('favorite').checked};
    saveButton.disabled = true;
    const saved = await changeCatalog('save',draft,'Combatente salvo no catálogo.');
    if (catalogDraftEntry !== entry) return;
    if (saved) { closeCatalogEditor(); $('catalog-new').focus?.({preventScroll:true}); }
    else { saveButton.disabled = false; revealAt('catalog'); }
  };
  $('catalog-form').onkeydown = event => {
    if (event.key === 'Enter' && event.target.matches('input:not([type=checkbox])')) {
      event.preventDefault();$('catalog-submit').click();
    }
  };
  paintCatalogPortrait(entry);
  fighterTraitEditor($('catalog-traits'),entry,()=>{},true);
  at('name').focus?.({preventScroll:true});
  revealAt('catalog-editor');
}
function startArenaCatalog() {
  $('catalog').ontoggle = () => { if ($('catalog').open) void loadCatalog(); };
  for (const id of ['catalog-search','catalog-campaign','catalog-sort','catalog-favorites']) $(id).oninput = renderCatalog;
  $('catalog-new').onclick = () => openCatalogEditor(catalogDraft());
  $('catalog-export').onclick = async () => {
    if (!await loadCatalog()) return;
    downloadArena('grimorio-catalogo-arena.json',JSON.stringify({version:1,combatants:catalogEntries},null,2),'application/json');
  };
  $('catalog-import').onclick = () => $('catalog-import-file').click();
  $('catalog-import-file').onchange = async () => {
    const input = $('catalog-import-file'),file = input.files[0];
    input.value = '';
    if (!file) return;
    $('catalog-status').textContent = 'Importando catálogo…';
    try {
      const data = JSON.parse(await file.text());
      await changeCatalog('import',data,'Catálogo importado. Os combatentes já cadastrados foram preservados.');
    } catch { $('catalog-status').textContent = 'O arquivo não é um backup JSON do catálogo.'; }
  };
}
`;
