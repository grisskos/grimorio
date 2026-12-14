const arsenalDefaults={search:'',category:'',grade:'',favorites:false,inUse:false,destroyed:false};
const arsenalModeKey='grimorio-arsenal-visao';
let arsenalMode='list';
try{if(localStorage.getItem(arsenalModeKey)==='gallery')arsenalMode='gallery'}catch{}
let arsenalView=null;
function arsenalState(a){
  const scope=JSON.stringify([gmEdit?.key||'',a.id,a.coreId||'primary']);
  if(arsenalView?.scope!==scope)arsenalView={scope,...arsenalDefaults,open:new Set()};
  return arsenalView;
}

function arsenalFilters(a){
  const state=arsenalState(a);
  return '<div class="arsenal-toolbar"><label class="arsenal-search">'+icon('search')+'<span class="sr-only">Buscar equipamento pelo nome</span><input type="search" data-arsenal-filter="search" value="'+esc(state.search)+'" placeholder="Buscar por nome"></label>'+
    '<label><span class="sr-only">Categoria</span><select data-arsenal-filter="category">'+optionList([['','Todas as categorias'],...gearTypes.map(([id,,label])=>[id,label])],state.category)+'</select></label>'+
    '<label><span class="sr-only">Grau</span><select data-arsenal-filter="grade">'+optionList([['','Todos os Graus'],...Equip.grades.map((grade,index)=>[String(index),grade])],state.grade)+'</select></label>'+
    '<div class="arsenal-filter-checks">'+[['favorites','Favoritos'],['inUse','Em uso'],['destroyed','Destruídos']].map(([key,label])=>
      '<label><input type="checkbox" data-arsenal-filter="'+key+'"'+(state[key]?' checked':'')+'>'+label+'</label>').join('')+'</div>'+
    '<div class="arsenal-view-switch" role="group" aria-label="Visualização do inventário">'+[['list','Lista'],['gallery','Galeria']].map(([mode,label])=>
      '<button type="button" data-act="arsenalmode" data-v="'+mode+'" class="skill-book-quiet" aria-pressed="'+(arsenalMode===mode)+'">'+label+'</button>').join('')+'</div></div>';
}
function arsenalInUse(x){return x.carried!==false&&x.equipped===true}
function arsenalIsDestroyed(x){return typeOf(x)==='artifact'&&x.artifact?.cracks===5}
function arsenalMatches(x,state){
  const name=fold(x.name);
  return fold(state.search).trim().split(/\s+/).every(word=>name.includes(word))&&
    (!state.category||typeOf(x)===state.category||state.category==='amaldicoada'&&Equip.gradeIndex(x.grade)>0)&&
    (!state.grade||String(Equip.gradeIndex(x.grade))===state.grade)&&(!state.favorites||x.favorite===true)&&
    (!state.inUse||arsenalInUse(x))&&(!state.destroyed||arsenalIsDestroyed(x));
}
function arsenalFavorite(x){
  const on=x.favorite===true,label=(on?'Retirar dos favoritos · ':'Favoritar · ')+x.name;
  return '<button type="button" class="arsenal-star" data-act="arsenalfavorite" data-v="'+esc(x.id)+'" aria-pressed="'+on+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+icon('star')+'</button>';
}
function arsenalRows(a){
  const state=arsenalState(a),items=(a.gear||[]).filter(x=>arsenalMatches(x,state));
  if(!items.length)return '<p class="empty" role="status">'+(a.gear?.length?'Nenhum equipamento corresponde aos filtros.':'O inventário está vazio.')+'</p>';
  return gearTypes.map(([type,,plural])=>{
    const rows=items.filter(x=>typeOf(x)===type);
    return rows.length?'<section class="arsenal-group"><h3>'+plural+' <small>'+rows.length+'</small></h3><div class="arsenal-cards">'+rows.map(x=>gearRow(a,x)).join('')+'</div></section>':'';
  }).join('');
}

function renderArsenal(a){
  $('#main').innerHTML='<div class="arsenal-page"><div class="intro arsenal-intro"><div><div class="eyebrow">'+esc(a.name)+
    '</div><h1>Equipamentos</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,'equipamentos')+
    '</div></div><div class="arsenal-layout"><aside class="arsenal-sidebar" aria-label="Arsenal em uso e carga">'+wornPanel(a)+loadPanel(a)+
    '</aside><section class="panel pad arsenal-inventory" data-arsenal-mode="'+arsenalMode+'" aria-label="Inventário">'+gearBody(a)+'</section></div></div>';
}
function focusArsenalItem(id){
  const a=c();if(!a||!(a.gear||[]).some(x=>x.id===id))return false;
  const find=()=>[...document.querySelectorAll('#main .gearrow')].find(node=>node.dataset.id===id);
  let row=find();
  if(!row&&Object.keys(arsenalDefaults).some(key=>arsenalState(a)[key]!==arsenalDefaults[key])){
    Object.assign(arsenalState(a),arsenalDefaults);render();row=find();
  }
  if(!row)return false;
  arsenalState(a).open.add(id);row.open=true;row.querySelector('summary')?.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});return true;
}
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');
  if(control?.dataset.act==='arsenaljump')focusArsenalItem(control.dataset.v);
  if(control?.dataset.act==='arsenalmode'&&['list','gallery'].includes(control.dataset.v)&&arsenalMode!==control.dataset.v){
    arsenalMode=control.dataset.v;try{localStorage.setItem(arsenalModeKey,arsenalMode)}catch{}
    const inventory=control.closest('.arsenal-inventory');inventory.dataset.arsenalMode=arsenalMode;
    for(const button of inventory.querySelectorAll('[data-act="arsenalmode"]'))button.setAttribute('aria-pressed',String(button.dataset.v===arsenalMode));
  }
  if(control?.dataset.act==='arsenalfavorite'){
    const a=c(),item=a?.gear?.find(x=>x.id===control.dataset.v);if(!item)return;
    if(item.favorite)delete item.favorite;else item.favorite=true;
    save();render();
    [...document.querySelectorAll('.arsenal-star')].find(node=>node.dataset.v===item.id)?.focus({preventScroll:true});
  }
});
function changeArsenalFilter(input){
  const key=input.dataset?.arsenalFilter,a=c();if(!a||!Object.hasOwn(arsenalDefaults,key))return;
  const state=arsenalState(a);state[key]=input.type==='checkbox'?input.checked:input.value;
  const rows=$('#arsenal-results');if(rows)rows.innerHTML=arsenalRows(a);
}
document.addEventListener('input',event=>{if(event.target.dataset?.arsenalFilter==='search')changeArsenalFilter(event.target)});
document.addEventListener('change',event=>{if(event.target.dataset?.arsenalFilter&&event.target.dataset.arsenalFilter!=='search')changeArsenalFilter(event.target)});
document.addEventListener('toggle',event=>{
  const row=event.target,a=c();if(!a||!row.isConnected||!row.matches?.('.gearrow'))return;
  const state=arsenalState(a);if(row.open)state.open.add(row.dataset.id);else state.open.delete(row.dataset.id);
},true);
