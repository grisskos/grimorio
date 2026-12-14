const arsenalDefaults={search:'',category:'',grade:'',favorites:false,inUse:false,destroyed:false};
const arsenalModeKey='grimorio-arsenal-visao';
let arsenalMode='list';
try{if(localStorage.getItem(arsenalModeKey)==='gallery')arsenalMode='gallery'}catch{}
let arsenalView=null;
const gearImageDrafts=new WeakMap(),gearImageCache=new Map(),gearImageUploads=new Set();
const validArsenalImage=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const gearImagePath=(id,key)=>'/api/gear-images?id='+id+(key?'&key='+encodeURIComponent(key):'');
let gearImageObserver;

function gearArt(x,css=''){
  return validArsenalImage(x.gearImage)?'<img class="'+css+'" data-gear-image="'+x.gearImage+'" alt="" decoding="async" loading="lazy">':'';
}
function showGearImage(img){
  if(img.src||!img.isConnected||!authenticated||!validArsenalImage(img.dataset.gearImage))return;
  const id=img.dataset.gearImage,key=gmEdit?.key||'',scope=(key.split('/')[1]||encodeURIComponent(account))+'/'+id;
  if(!gearImageCache.has(scope)){
    const pending=apiFetch(gearImagePath(id,key),{cache:'default'}).then(async response=>{
      if(!response.ok)throw Error();return URL.createObjectURL(await response.blob());
    }).catch(()=>{gearImageCache.delete(scope);return null});
    gearImageCache.set(scope,pending);
  }
  gearImageCache.get(scope).then(url=>{if(url&&img.isConnected&&img.dataset.gearImage===id)img.src=url});
}
function watchGearImages(root){
  if(!root?.querySelectorAll||typeof IntersectionObserver==='undefined')return;
  gearImageObserver??=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting&&entry.target.isConnected)continue;
      gearImageObserver.unobserve(entry.target);showGearImage(entry.target);
    }
  },{rootMargin:'100px'});
  for(const image of root.querySelectorAll('[data-gear-image]'))if(!image.src)gearImageObserver.observe(image);
}
window.addEventListener('pagehide',event=>{if(!event.persisted)for(const image of gearImageCache.values())image.then(url=>{if(url)URL.revokeObjectURL(url)})});

const gearCanTheme=x=>typeOf(x)==='amaldicoada'||typeOf(x)==='artifact'||Equip.gradeIndex(x.grade)===5;
const gearDefaultColor=x=>typeOf(x)==='artifact'?'#D9B66E':'#A886E5';
function gearAppearanceFields(x){
  const kind=gearTypeInfo(typeOf(x));
  const sample='<span class="arsenal-color-preview">'+icon(kind[3])+'<span><small>'+esc(kind[1])+'</small><strong>'+esc(x.name||'Novo equipamento')+'</strong></span></span>';
  return bookDisclosure('Aparência e procedência','<div class="arsenal-editor-art"><label>Imagem opcional<input type="file" data-gear-file accept="image/jpeg,image/png,image/webp,image/gif"></label>'+
    '<div data-gear-preview>'+gearArt(x,'arsenal-form-preview')+'</div>'+button('gearclearimage','Remover imagem','skill-book-quiet')+
    '<p class="sectionhint" role="status" data-gear-image-status></p></div>'+
    '<label>Origem<textarea name="gearOrigin" rows="2" maxlength="1000">'+esc(x.gearOrigin)+'</textarea></label>'+
    '<label>História<textarea name="gearHistory" rows="3" maxlength="6000">'+esc(x.gearHistory)+'</textarea></label>'+
    '<div data-gear-theme'+(gearCanTheme(x)?'':' hidden')+'>'+hexColorEditor({value:x.gearColor,fallback:gearDefaultColor(x),legend:'Cor temática',sample})+'</div>','arsenal-appearance-form');
}
function releaseGearImage(form){
  const job=gearImageDrafts.get(form);if(job?.preview)URL.revokeObjectURL(job.preview);
  gearImageDrafts.delete(form);
}
dialog.addEventListener('close',()=>{const form=$('#gearform');if(!dialog.open&&form)releaseGearImage(form)});
async function chooseGearImage(input){
  const form=input.form,file=input.files?.[0];if(!form||!file)return;
  const status=form.querySelector('[data-gear-image-status]'),submit=form.querySelector('[type="submit"]');
  const old=gearImageDrafts.get(form),job={pending:true,blob:old?.blob,preview:old?.preview,clear:old?.clear};gearImageDrafts.set(form,job);
  if(submit)submit.disabled=true;status.textContent='Preparando imagem…';
  try{
    let blob;
    for(const side of [690,470,300]){
      const data=await shrinkPortrait(file,side);
      if(!form.isConnected||gearImageDrafts.get(form)!==job)return;
      const [header,encoded]=data.split(',');
      const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));
      if(bytes.length<=120000){blob=new Blob([bytes],{type:header.startsWith('data:image/webp')?'image/webp':'image/jpeg'});break}
    }
    if(!blob)throw Error('Escolha uma imagem menor.');
    if(job.preview)URL.revokeObjectURL(job.preview);
    job.blob=blob;job.clear=false;job.preview=URL.createObjectURL(blob);
    const image=document.createElement('img');image.src=job.preview;image.alt='Prévia';image.className='arsenal-form-preview';
    form.querySelector('[data-gear-preview]').replaceChildren(image);status.textContent='';
  }catch(error){if(gearImageDrafts.get(form)===job)status.textContent=error.message}
  finally{if(gearImageDrafts.get(form)===job){job.pending=false;if(submit)submit.disabled=false}}
}
async function uploadGearImage(blob,previous){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
  const id=Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
  const key=gmEdit?.key||'',scope=(key.split('/')[1]||encodeURIComponent(account))+'/'+id;
  if(id===previous||gearImageUploads.has(scope))return id;
  const response=await apiFetch(gearImagePath(id,key),{method:'PUT',headers:{'Content-Type':blob.type,'X-Grimorio-Account':account},body:blob});
  if(!response.ok)throw Error('Não foi possível salvar a imagem. Tente novamente.');
  gearImageUploads.add(scope);return id;
}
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
function arsenalInUse(x){return Object.keys(gearModifierModes).some(mode=>gearModeActive(x,mode))}
function arsenalMatches(x,state){
  const name=fold(x.name),type=typeOf(x),grade=Equip.gradeIndex(x.grade);
  const legacyCursed=grade>0&&['arma','armadura','escudo','item'].includes(type);
  return fold(state.search).trim().split(/\s+/).every(word=>name.includes(word))&&
    (!state.category||type===state.category||state.category==='amaldicoada'&&legacyCursed)&&
    (!state.grade||String(grade)===state.grade)&&(!state.favorites||x.favorite===true)&&
    (!state.inUse||arsenalInUse(x))&&(!state.destroyed||gearDestroyed(x));
}
function arsenalFavorite(x){
  const on=x.favorite===true,label=(on?'Retirar dos favoritos · ':'Favoritar · ')+x.name;
  return '<button type="button" class="arsenal-star" data-act="arsenalfavorite" data-v="'+esc(x.id)+'" aria-pressed="'+on+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+icon('star')+'</button>';
}
function arsenalRows(a){
  const state=arsenalState(a),items=(a.gear||[]).filter(x=>arsenalMatches(x,state));
  const inventory=gearTypes.filter(([id])=>id!=='artifact').map(([type,,plural])=>{
    const rows=items.filter(x=>typeOf(x)===type);
    return rows.length?'<section class="arsenal-group"><h3>'+plural+' <small>'+rows.length+'</small></h3><div class="arsenal-cards">'+rows.map(x=>gearRow(a,x)).join('')+'</div></section>':'';
  }).join('');
  const artifacts=items.filter(x=>typeOf(x)==='artifact');
  const vault=artifacts.length||!state.category||state.category==='artifact';
  return (inventory?'<div class="arsenal-inventory-groups">'+inventory+'</div>':'')+(!items.length&&a.gear?.length?'<p class="empty" role="status">Nenhum equipamento corresponde aos filtros.</p>':'')+
    (vault?'<section class="arsenal-vault"><div class="arsenal-vault-head"><div>'+icon('gem')+'<h3>Artefatos</h3></div>'+
      button('arsenalnewartifact',icon('plus')+'Adicionar artefato','skill-book-quiet')+'</div>'+
      (artifacts.length?'<div class="arsenal-cards">'+artifacts.map(x=>gearRow(a,x)).join('')+'</div>':!a.gear?.some(x=>typeOf(x)==='artifact')?'<p class="empty">Nenhum artefato registrado.</p>':'')+'</section>':'');
}

function renderArsenal(a){
  $('#main').innerHTML='<div class="arsenal-page"><div class="intro arsenal-intro"><div><div class="eyebrow">'+esc(a.name)+
    '</div><h1>Equipamentos</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,'equipamentos')+
    '</div></div><div class="arsenal-layout"><aside class="arsenal-sidebar" aria-label="Arsenal em uso e carga">'+wornPanel(a)+loadPanel(a)+
    '</aside><section class="panel pad arsenal-inventory" data-arsenal-mode="'+arsenalMode+'" aria-label="Inventário">'+gearBody(a)+'</section></div></div>';
  watchGearImages($('#main'));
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
  if(control?.dataset.act==='gearclearimage'){
    const form=control.form;if(!form)return;
    releaseGearImage(form);gearImageDrafts.set(form,{clear:true});
    form.querySelector('[data-gear-preview]').replaceChildren();form.querySelector('[data-gear-file]').value='';
    form.querySelector('[data-gear-image-status]').textContent='A imagem será removida ao salvar.';
    form.querySelector('[type="submit"]').disabled=false;
  }
  if(control?.dataset.act==='arsenaljump')focusArsenalItem(control.dataset.v);
  if(control?.dataset.act==='arsenalnewartifact'){gearDraftType='artifact';gearForm()}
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
  watchGearImages(rows);
}
document.addEventListener('input',event=>{if(event.target.dataset?.arsenalFilter==='search')changeArsenalFilter(event.target)});
document.addEventListener('change',event=>{
  const input=event.target;
  if(input.dataset?.arsenalFilter&&input.dataset.arsenalFilter!=='search')changeArsenalFilter(input);
  if(input.matches?.('[data-gear-file]'))void chooseGearImage(input);
  if(input.form?.id==='gearform'&&input.name==='grade'){
    const theme=input.form.querySelector('[data-gear-theme]'),editor=input.form.querySelector('[data-gear-mod-editor]');
    const themed=gearCanTheme({type:input.form.dataset.type,grade:input.value});
    if(theme)theme.hidden=!themed;
    if(editor)editor.hidden=!themed&&!editor.querySelector('[data-gear-mod]');
  }
});
document.addEventListener('toggle',event=>{
  const row=event.target,a=c();if(!a||!row.isConnected||!row.matches?.('.gearrow'))return;
  const state=arsenalState(a);if(row.open)state.open.add(row.dataset.id);else state.open.delete(row.dataset.id);
},true);
