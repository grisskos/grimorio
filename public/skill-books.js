const bookThemes={technique:'#E45463',maximum:'#D9B66E',domain:'#E45463',martial:'#CB754C'};
const bookIcons={technique:'bolt',maximum:'orbit',domain:'layers',martial:'swords'};
const bookColorPalette=['#E45463','#D9B66E','#8FA9EB','#80C5AC','#B99AE5','#A6AFBF'];
const bookHex=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toUpperCase():'';
const bookColor=(kind,record)=>bookHex(record?.themeColor)||bookThemes[kind];
const bookColorStyle=(kind,record)=>' style="--book-color:'+bookColor(kind,record)+'"';
const bookSymbols={wind:['Vento','DES'],fire:['Fogo','flame'],water:['Água','water'],lightning:['Raio','bolt'],
  blood:['Sangue','blood'],shadow:['Sombra','moon'],ice:['Gelo','ice'],gravity:['Gravidade','orbit'],
  eye:['Olho','SAB'],star:['Estrela','star'],sword:['Espada','sword'],hand:['Mão','hand'],
  barrier:['Barreira','shield'],gem:['Cristal','gem'],spark:['Centelha','sparkles'],combat:['Combate','swords']};
const bookCustomIcons={water:'<path d="M2 10q2.5-4 5 0t5 0 5 0 5 0M2 16q2.5-4 5 0t5 0 5 0 5 0"/>',
  blood:'<path d="M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12zM8 16a4 4 0 0 0 3 3"/>',
  ice:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M8 4l4 4 4-4M8 20l4-4 4 4M3 11l5-1-1-5m10 14-1-5 5-1M3 13l5 1-1 5m10-14-1 5 5 1"/>',
  hand:'<path d="M7 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-3l-3-4a1.7 1.7 0 0 1 2.5-2l1.5 1.5"/>'};
const maxBookCoverLength=96000;
const bookCover=({bookCover:value}={})=>typeof value==='string'&&value.length<=maxBookCoverLength?safePortrait(value):null;
const bookArtworkJobs=new WeakMap();

function bookSymbol(kind,record){
  const name=Object.hasOwn(bookSymbols,record?.bookSymbol)?bookSymbols[record.bookSymbol][1]:bookIcons[kind];
  return Object.hasOwn(bookCustomIcons,name)?'<svg aria-hidden="true" class="ico" viewBox="0 0 24 24">'+bookCustomIcons[name]+'</svg>':icon(name);
}
function bookCoverArt(record){
  const source=bookCover(record);
  return source?'<img class="skill-book-cover" src="'+esc(source)+'" alt="">':'';
}

function bookHero({kind,title,label,actions='',metrics='',body='',record={}}){
  return '<section class="skill-book-hero" data-book-kind="'+kind+'"'+bookColorStyle(kind,record)+'>'+
    '<div class="skill-book-banner">'+bookCoverArt(record)+'<div class="skill-book-mark">'+bookSymbol(kind,record)+'</div>'+
    '<div class="skill-book-identity"><p class="skill-book-label">'+esc(label)+'</p><h2>'+esc(title)+'</h2></div>'+actions+'</div>'+metrics+body+'</section>';
}

function bookArtworkEditor(kind,record={}){
  const preview=bookCover(record);
  return '<fieldset class="skill-book-artwork" data-book-artwork="'+kind+'"><legend>Símbolo e capa</legend><div class="skill-book-artwork-fields">'+
    '<label>Símbolo<select name="bookSymbol"><option value="">Padrão</option>'+Object.entries(bookSymbols).map(([key,[label]])=>
      '<option value="'+key+'"'+(record.bookSymbol===key?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>'+
    '<span class="skill-book-icon-preview" data-book-art-symbol>'+bookSymbol(kind,record)+'</span>'+
    '<label>Capa opcional<input type="file" data-book-file accept="image/jpeg,image/png,image/webp,image/gif"></label></div>'+
    '<img data-book-art-preview alt="Prévia da capa"'+(preview?' src="'+esc(preview)+'"':' hidden')+'>'+
    '<button type="button" class="skill-book-quiet" data-book-remove-cover'+(preview?'':' hidden')+'>Remover capa</button><p class="sectionhint" data-book-art-status role="status"></p></fieldset>';
}
function paintBookArtwork(editor,source){
  const image=editor.querySelector('[data-book-art-preview]');
  if(source){image.src=source;image.hidden=false}else{image.removeAttribute('src');image.hidden=true}
  editor.querySelector('[data-book-remove-cover]').hidden=!source;
}
async function chooseBookCover(input){
  const editor=input.closest('[data-book-artwork]'),file=input.files?.[0];if(!file)return;
  const status=editor.querySelector('[data-book-art-status]'),submit=input.form.querySelector('button[type="submit"],button.add:not([type])');
  const old=bookArtworkJobs.get(editor)?.source;
  const job={pending:true,source:old};bookArtworkJobs.set(editor,job);
  if(submit)submit.disabled=true;
  status.textContent='Preparando a capa…';
  try{
    let source=null;
    for(const size of [600,400,250]){
      source=bookCover({bookCover:await shrinkPortrait(file,size)});
      if(!editor.isConnected||bookArtworkJobs.get(editor)!==job)return;
      if(source)break;
    }
    if(!source)throw Error('Escolha uma imagem menor para a capa.');
    job.source=source;paintBookArtwork(editor,source);status.textContent='';
  }catch(error){if(bookArtworkJobs.get(editor)===job)status.textContent=error.message}
  finally{if(bookArtworkJobs.get(editor)===job){job.pending=false;if(submit)submit.disabled=false}}
}
function bookArtworkPending(form){return bookArtworkJobs.get(form.querySelector?.('[data-book-artwork]'))?.pending===true}
function bookStoreArtwork(form,record,data){
  if(typeof data.bookSymbol==='string'){
    if(Object.hasOwn(bookSymbols,data.bookSymbol))record.bookSymbol=data.bookSymbol;
    else if(!data.bookSymbol)delete record.bookSymbol;
  }
  const source=bookArtworkJobs.get(form.querySelector?.('[data-book-artwork]'))?.source;
  if(source===null)delete record.bookCover;else if(source)record.bookCover=source;
}
document.addEventListener('change',event=>{
  const input=event.target;if(input.matches?.('[data-book-file]'))void chooseBookCover(input);
  if(!input.matches?.('[data-book-artwork] select[name="bookSymbol"]'))return;
  const editor=input.closest('[data-book-artwork]');editor.querySelector('[data-book-art-symbol]').innerHTML=bookSymbol(editor.dataset.bookArtwork,{bookSymbol:input.value});
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-book-remove-cover]');if(!button)return;
  const editor=button.closest('[data-book-artwork]');
  bookArtworkJobs.set(editor,{source:null});paintBookArtwork(editor,null);
  editor.querySelector('[data-book-file]').value='';editor.querySelector('[data-book-art-status]').textContent='';
  const submit=button.form.querySelector('button[type="submit"],button.add:not([type])');if(submit)submit.disabled=false;
});

function bookColorEditor(kind,record){
  return hexColorEditor({value:bookColor(kind,record),fallback:bookThemes[kind],legend:'Cor da habilidade',sample:icon(bookIcons[kind])});
}
function hexColorEditor({value,fallback,legend,sample}){
  const color=bookHex(value)||fallback;
  return '<fieldset class="skill-book-color-editor" data-book-color="'+fallback+'" style="--book-color:'+color+'"><legend>'+esc(legend)+'</legend>'+
    '<div class="skill-book-color-edit"><label>Seletor de cor<input type="color" data-book-picker value="'+color+'"></label>'+
    '<label>Código HEX<input name="themeColor" data-book-hex value="'+color+'" pattern="#[0-9a-fA-F]{6}" maxlength="7" autocomplete="off" spellcheck="false" placeholder="#RRGGBB"></label>'+
    '<div class="skill-book-color-sample">'+sample+'<span>Prévia</span></div></div>'+
    '<div class="skill-book-palette" aria-label="Cores predefinidas">'+bookColorPalette.map(preset=>'<button type="button" data-book-preset="'+preset+'" style="--swatch:'+preset+'" aria-label="Usar '+preset+'" title="'+preset+'"></button>').join('')+
    '<button type="button" class="skill-book-quiet" data-book-reset>Restaurar cor padrão</button></div>'+
    '<p class="sectionhint" data-book-color-status role="status"></p></fieldset>';
}

function bookStoreColor(record,value,kind){
  const color=bookHex(value);if(!color)return;
  if(color===bookThemes[kind])delete record.themeColor;else record.themeColor=color;
}
function paintBookColor(editor,value,writeText){
  const color=bookHex(value),text=editor.querySelector('[data-book-hex]'),status=editor.querySelector('[data-book-color-status]');
  if(!color){text.setAttribute('aria-invalid','true');status.textContent='Use seis dígitos precedidos de #.';return}
  text.removeAttribute('aria-invalid');status.textContent='';
  if(writeText)text.value=color;
  editor.querySelector('[data-book-picker]').value=color.toLowerCase();
  editor.style.setProperty('--book-color',color);
}
document.addEventListener('input',event=>{
  const input=event.target;
  if(!input.matches?.('[data-book-hex],[data-book-picker]'))return;
  paintBookColor(input.closest('[data-book-color]'),input.value,input.matches('[data-book-picker]'));
});
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-book-preset],[data-book-reset]');if(!button)return;
  const editor=button.closest('[data-book-color]');
  paintBookColor(editor,button.dataset.bookPreset||editor.dataset.bookColor,true);
});

function bookMetrics(values){
  return '<dl class="skill-book-metrics">'+values.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}

function bookCapacity(label,used,limit){
  const balance=limit-used,caption=balance<0?Math.abs(balance)+' acima do limite':balance+(balance===1?' livre':' livres');
  return '<div class="skill-book-capacity"><span>'+esc(label)+' <small>'+caption+'</small></span><strong>'+used+' <small>/ '+limit+'</small></strong>'+
    '<progress max="'+Math.max(1,limit)+'" value="'+Math.min(used,limit)+'" aria-label="'+esc(label)+'" aria-valuetext="'+used+' de '+limit+' utilizados"></progress></div>';
}

function bookDisclosure(label,body,cls=''){
  return '<details class="skill-book-disclosure '+cls+'"><summary><span>'+esc(label)+'</span>'+bookExpandMark()+'</summary>'+body+'</details>';
}

function bookExpandMark(){
  return '<span class="skill-book-expand" aria-hidden="true">'+icon('plus')+icon('minus')+'</span>';
}

function bookProse(label,text,empty=''){
  if(!String(text||'').trim())return empty?'<div class="skill-book-prose"><h3>'+esc(label)+'</h3><p class="sectionhint">'+esc(empty)+'</p></div>':'';
  const content='<p class="skill-book-text">'+esc(text)+'</p>';
  return text.length>700||text.split('\n').length>7?bookDisclosure(label,content,'skill-book-prose'):
    '<div class="skill-book-prose"><h3>'+esc(label)+'</h3>'+content+'</div>';
}

function bookFacts(facts){
  const values=facts.filter(([,value])=>value!=null&&String(value).trim());
  return values.length?'<div class="skill-book-facts">'+values.map(([label,value])=>'<span>'+esc(label)+' <b>'+esc(value)+'</b></span>').join('')+'</div>':'';
}

function bookCard({id,name,symbol,level,tone='',labels=[],kind,detail,attrs='',favorite='',open=false}){
  return '<article class="skill-book-card" data-book-tone="'+esc(tone)+'">'+favorite+
    '<details class="skill-book-disclosure entryrow" data-book-entry="'+esc(id)+'"'+attrs+(open?' open':'')+'><summary>'+
    '<span class="skill-book-card-icon">'+icon(symbol)+'</span><span class="skill-book-card-heading"><strong>'+esc(name||'Sem nome')+'</strong>'+
    '<span class="skill-book-card-meta"><span class="skill-book-level">'+esc(level)+'</span>'+[kind,...labels].filter(Boolean).map(label=>'<span>'+esc(label)+'</span>').join('')+'</span></span>'+bookExpandMark()+'</summary>'+
    '<div class="skill-book-card-body">'+detail+'</div></details></article>';
}

function bookCardActions(rolls,tools){
  return (rolls?'<div class="entryactions skill-book-rolls">'+rolls+'</div>':'')+'<div class="entryactions skill-book-admin">'+tools+'</div>';
}

const skillLibraryStates=new Map();
function bookLibraryScope(a,kind,id){
  return JSON.stringify([gmEdit?.key||account,a.id,a.coreId||'primary',kind,id]);
}
function bookLibraryState(scope){
  if(!skillLibraryStates.has(scope)){
    if(skillLibraryStates.size>=32)skillLibraryStates.delete(skillLibraryStates.keys().next().value);
    skillLibraryStates.set(scope,{query:'',level:'',category:'',favorites:false,open:new Set(),branches:new Set(),quick:false});
  }
  return skillLibraryStates.get(scope);
}

function bookSelect(label,name,value,options){
  return '<label><span class="sr-only">'+esc(label)+'</span><select name="'+name+'">'+options.map(([key,text])=>
    '<option value="'+esc(key)+'"'+(String(key)===value?' selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>';
}
function bookFavorite(entry,act=''){
  const label=(entry.record.favorite?'Retirar dos favoritos · ':'Favoritar · ')+(entry.record.name||'Sem nome');
  const attr=act?' data-act="'+act+'" data-v="'+esc(entry.record.id)+'"':' data-book-favorite="'+esc(entry.record.id)+'"';
  return '<button type="button" class="skill-book-star"'+attr+' aria-pressed="'+(entry.record.favorite===true)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('star')+'</button>';
}
function bookQuickLinks(config,state){
  const entries=[...config.entries,...(config.extra||[])].filter(entry=>entry.record.favorite===true);
  return entries.length?'<details class="skill-book-disclosure skill-book-quick" data-book-quick'+(state.quick?' open':'')+'><summary><span>'+icon('star')+'Favoritos</span>'+bookExpandMark()+'</summary><div class="skill-book-quick-links">'+
    entries.map(({record})=>'<button type="button" class="skill-book-quiet" data-book-jump="'+esc(record.id)+'">'+esc(record.name||'Sem nome')+'</button>').join('')+'</div></details>':'';
}
function bookVisibleEntries(config,state){
  const words=fold(state.query).trim().split(/\s+/).filter(Boolean);
  return config.entries.filter(entry=>(!state.level||String(entry.level)===state.level)&&
    (!state.category||entry.category===state.category)&&(!state.favorites||entry.record.favorite===true)&&
    words.every(word=>entry.search.includes(word)));
}
function bookResults(config,state){
  const entries=bookVisibleEntries(config,state);
  const row=entry=>config.row(entry,state);
  if(!entries.length)return '<p class="empty" role="status">'+(config.entries.length?'Nenhuma habilidade corresponde aos filtros.':esc(config.empty))+'</p>';
  if(!config.levels.length)return entries.map(row).join('');
  const nested=config.nested&&!state.query.trim()&&!state.level&&!state.category&&!state.favorites;
  const variants=new Map();
  if(nested)for(const entry of entries){
    if(!entry.base)continue;
    if(!variants.has(entry.base))variants.set(entry.base,[]);
    variants.get(entry.base).push(entry);
  }
  const baseRow=entry=>{
    const children=variants.get(entry.record);
    if(!children?.length)return row(entry);
    const id=entry.record.id,count=children.length;
    return row(entry)+'<details class="skill-book-variants skill-book-disclosure" data-book-branch="'+esc(id)+'"'+(state.branches.has(id)?' open':'')+'><summary><span>'+count+
      (count===1?' variante':' variantes')+' de '+esc(entry.record.name)+'</span>'+bookExpandMark()+'</summary>'+
      '<div>'+children.sort((a,b)=>a.level-b.level).map(row).join('')+'</div></details>';
  };
  return config.levels.map(level=>{
    const rows=entries.filter(entry=>entry.level===level&&(!nested||!entry.base));
    return rows.length?'<section class="skill-book-level-group" data-book-tone="level-'+level+'"><h4>Nível '+level+'</h4>'+rows.map(baseRow).join('')+'</section>':'';
  }).join('');
}
function bookLibrary(config){
  const state=bookLibraryState(config.scope);
  return '<section class="panel pad skill-book-library" id="skill-library"><div class="skill-book-library-head"><h3>'+esc(config.title)+'</h3><div class="entryactions">'+config.actions+'</div></div>'+
    (config.note||'')+'<div class="skill-book-toolbar"><label class="skill-book-search"><span class="sr-only">Buscar habilidades</span>'+icon('search')+
    '<input name="query" type="search" maxlength="120" placeholder="Buscar por nome ou descrição" value="'+esc(state.query)+'"></label>'+
    (config.levels.length?bookSelect('Nível da habilidade','level',state.level,[['','Todos os níveis'],...config.levels.map(level=>[level,'Nível '+level])]):'')+
    bookSelect('Categoria da habilidade','category',state.category,config.categories)+
    '<label class="skill-book-favorite-filter"><input type="checkbox" name="favorites"'+(state.favorites?' checked':'')+'> Só favoritos</label>'+
    '<div class="skill-book-tools"><button type="button" class="skill-book-quiet" data-book-open="1">'+icon('plus')+'Expandir</button><button type="button" class="skill-book-quiet" data-book-open="0">'+icon('minus')+'Recolher</button></div></div>'+
    '<div data-book-links>'+bookQuickLinks(config,state)+'</div><div data-book-results>'+bookResults(config,state)+'</div></section>';
}
function bookRevealEntry(row,{focus=true}={}){
  if(!row)return;
  if(row.matches('details'))row.open=true;
  const branch=row.closest('[data-book-branch]');if(branch)branch.open=true;
  row.classList.add('sheet-entry-found');
  if(focus){const target=row.querySelector('summary,h3,h4,button')||row;if(!target.matches('summary,button'))target.tabIndex=-1;target.focus({preventScroll:true})}
  row.scrollIntoView({block:'nearest'});
}
function bookKeepTabInView(id){
  const list=document.getElementById?.(id);
  if(!list||!(list.scrollWidth>list.clientWidth))return;
  const tab=list.querySelector('[aria-selected="true"]');if(!tab)return;
  const bounds=list.getBoundingClientRect(),item=tab.getBoundingClientRect();
  if(item.left<bounds.left)list.scrollLeft+=item.left-bounds.left-3;
  if(item.right>bounds.right)list.scrollLeft+=item.right-bounds.right+3;
}
window.addEventListener('resize',()=>{
  bookKeepTabInView('tech-tablist');
  bookKeepTabInView('martial-tablist');
});
function bookJumpTo(id){
  const root=$('#skill-library');
  if(!root?.dispatchEvent)return;
  root.dispatchEvent(new CustomEvent('book-jump',{detail:id}));
}
function bindBookLibrary(config){
  const root=$('#skill-library'),state=bookLibraryState(config.scope);
  if(!root)return;
  const results=root.querySelector('[data-book-results]'),links=root.querySelector('[data-book-links]');
  const redraw=()=>{results.innerHTML=bookResults(config,state);links.innerHTML=bookQuickLinks(config,state)};
  const resetFilters=()=>{
    Object.assign(state,{query:'',level:'',category:'',favorites:false});
    for(const key of ['query','level','category']){const control=root.querySelector('[name="'+key+'"]');if(control)control.value=''}
    root.querySelector('[name="favorites"]').checked=false;
    redraw();
  };
  const jump=id=>{
    const find=()=>[...results.querySelectorAll('[data-book-entry]')].find(row=>row.dataset.bookEntry===id);
    let row=find();
    if(!row&&config.entries.some(entry=>entry.record.id===id)){resetFilters();row=find()}
    row??=[...document.querySelectorAll('[data-book-special],[data-spell-id]')].find(record=>(record.dataset.bookSpecial||record.dataset.spellId)===id);
    bookRevealEntry(row);
  };
  root.addEventListener('book-jump',event=>jump(event.detail));
  const filter=event=>{
    const {name,value,checked}=event.target;
    if(!['query','level','category','favorites'].includes(name))return;
    state[name]=name==='favorites'?checked:value;
    results.innerHTML=bookResults(config,state);
  };
  root.addEventListener('input',event=>{if(event.target.name==='query')filter(event)});
  root.addEventListener('change',event=>{if(event.target.name!=='query')filter(event)});
  root.addEventListener('toggle',event=>{
    const row=event.target;if(!row.isConnected)return;
    if(row.hasAttribute('data-book-quick'))state.quick=row.open;
    for(const [id,group] of [[row.dataset.bookEntry,state.open],[row.dataset.bookBranch,state.branches]]){
      if(id!=null){if(row.open)group.add(id);else group.delete(id)}
    }
  },true);
  root.addEventListener('click',event=>{
    const control=event.target.closest('button');if(!control)return;
    const {bookJump,bookOpen,bookFavorite:id}=control.dataset;
    if(bookJump!=null){jump(bookJump);return}
    if(bookOpen!=null){for(const detail of results.querySelectorAll('[data-book-branch],[data-book-entry]'))detail.open=bookOpen==='1';return}
    if(id==null)return;
    const entry=config.entries.find(x=>x.record.id===id);if(!entry)return;
    if(entry.record.favorite)delete entry.record.favorite;else entry.record.favorite=true;
    save();redraw();
    ([...results.querySelectorAll('[data-book-favorite]')].find(button=>button.dataset.bookFavorite===id)||root.querySelector('[name="favorites"]'))?.focus();
  });
}
