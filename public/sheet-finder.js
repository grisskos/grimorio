const sheetEntryTypes={
  attack:{label:'Ataque',icon:'swords',tab:'Ataques'},
  heal:{label:'Cura',icon:'heart',tab:'Ataques'},
  spell:{label:'Feitiço',icon:'bolt',page:'tecnica'},
  ability:{label:'Habilidade',icon:'scroll',tab:'Habilidades'},
  gear:{label:'Equipamento',icon:'layers',page:'equipamentos'},
  buff:{label:'Buff',icon:'sparkles',tab:'Buffs'},
  skill:{label:'Perícia',icon:'list',tab:'Perícias'}
};
const sheetEntryKey=(kind,id)=>kind+':'+id;
const sheetEntryAttr=(kind,id)=>' data-sheet-entry="'+esc(sheetEntryKey(kind,id))+'"';
const maxSheetPins=8;
const sheetPins=a=>Array.isArray(a.sheetPins)?a.sheetPins:[];

function sheetEntryIndex(a,keys){
  const requested=keys&&new Set(keys),kinds=requested&&new Set(keys.map(key=>key.split(':',1)[0])),index=new Map();
  let soul;
  function add(kind,rows,details=()=>({})){
    if(kinds&&!kinds.has(kind))return;
    const type=sheetEntryTypes[kind];
    for(const row of rows()){
      const extra=details(row),id=extra.id??row.id,name=extra.name??row.name;
      if(typeof id!=='string'||!id||id.length>160||typeof name!=='string'||!name.trim())continue;
      const key=sheetEntryKey(kind,id);
      if(index.has(key)||(requested&&!requested.has(key)))continue;
      const entry={...type,...extra,key,kind,id,name,description:extra.description??row.description};
      entry.matchName=fold(name);
      entry.matchText=entry.matchName+' '+fold([entry.label,entry.meta,entry.description,entry.aliases].filter(Boolean).join(' '));
      index.set(key,entry);
    }
  }
  add('attack',()=>a.attacks||[],x=>({roll:x.attack?['strike','a:'+x.id,'Rolar acerto',x.attack.peCost]:null}));
  add('heal',()=>a.heals||[],x=>({roll:['healingroll',x.id,x.temporary?'Rolar PV temporários':'Rolar cura',x.peCost]}));
  if(!Rules.isRestricted(a))add('spell',()=>techList(a).flatMap(t=>techniqueSpells(t).map(entry=>({...entry,technique:t})))
    .filter(x=>x.kind!=='maximum'||!maximumAccessError(a)),({spell,kind,base,technique})=>({id:spell.id,name:spell.name,
      description:spell.description,technique:technique.id,meta:[technique.name,kind==='variant'?'Variante de '+base.name:
        kind==='passive'?'Passivo':kind==='maximum'?'Técnica Máxima':'Nível '+spellLevel(spell.level)].filter(Boolean).join(' · '),
      roll:kind==='passive'?null:spell.attack?['strike','s:'+spell.id,'Rolar acerto']:
        spell.tempHeal?['spelltempheal',spell.id,'Rolar PV temporários',spellHealingCost(a,spell,kind,base,soul??=soulState(a))]:null}));
  add('ability',()=>known(a),x=>({id:choiceKey(x),meta:x.className||x.category}));
  add('gear',()=>a.gear||[],x=>({meta:gearTypeInfo(typeOf(x))[1],aliases:x.effect,
    roll:typeOf(x)==='arma'&&x.carried!==false&&x.showAttack!==false?['wstrike',x.id,'Rolar acerto',x.peCost]:null}));
  add('buff',()=>a.buffs||[],x=>({description:x.note,meta:x.source}));
  add('skill',()=>Rules.skills,x=>({id:x.name,name:skillLabel(a,x.name),meta:x.attr,aliases:x.name,
    roll:canRollSkill(a,x)?['skill',x.name,'Rolar perícia']:null}));
  return index;
}

function searchSheetEntries(index,query,kind=''){
  const cleaned=fold(query).trim(),words=cleaned.split(/\s+/).filter(Boolean);
  const matches=[];
  for(const entry of index.values()){
    if(kind&&entry.kind!==kind)continue;
    if(!cleaned){matches.push({entry,rank:0});continue}
    const {matchName:name,matchText:text}=entry;
    if(!words.every(word=>text.includes(word)))continue;
    const rank=name===cleaned?0:name.startsWith(cleaned)?1:name.includes(cleaned)?2:words.every(word=>name.includes(word))?3:4;
    matches.push({entry,rank});
  }
  return matches.sort((x,y)=>x.rank-y.rank).map(x=>x.entry);
}

function sessionShortcuts(a){
  const pins=sheetPins(a);
  if(!pins.length)return '';
  const index=sheetEntryIndex(a,pins),entries=pins.map(key=>index.get(key)).filter(Boolean);
  if(!entries.length)return '';
  return '<section class="sheet-shortcuts" aria-label="Atalhos da sessão"><div class="sheet-shortcut-head"><h2>Atalhos</h2>'+
    button('sheetfind','Organizar','linkbtn','pins','Organizar atalhos')+'</div><div class="sheet-shortcut-list">'+entries.map(entry=>{
    const open=button('sheetopen',icon(entry.icon)+'<span>'+esc(entry.name)+'</span>','sheet-shortcut-name',entry.key,'Abrir '+entry.name);
    const cost=entry.roll?.[3]>0?entry.roll[3]+' '+resWords(a,'pe').short:'';
    const roll=entry.roll?button(entry.roll[0],icon('dice')+(cost?'<small>'+esc(cost)+'</small>':''),'sheet-shortcut-roll',entry.roll[1],
      [entry.roll[2]+' · '+entry.name,cost].filter(Boolean).join(' · ')):'';
    return '<div class="sheet-shortcut">'+open+roll+'</div>';
  }).join('')+'</div></section>';
}

let sheetFinder=null,sheetDestination=null;

function activeSheetFinder(){
  return Boolean(sheetFinder&&dialog.open&&$('#sheetfinder')&&c()===sheetFinder.sheet);
}

function openSheetFinder(a,mode=''){
  if(!a||gmView||dialog.open)return;
  sheetFinder={sheet:a,index:sheetEntryIndex(a)};
  openModal('Buscar na ficha','<div id="sheetfinder"><div class="sheet-finder-fields">'+
    '<label class="sheet-finder-query"><span class="sr-only">Buscar por nome ou descrição</span>'+icon('search')+
    '<input type="search" id="sheetfinder-query" placeholder="Nome ou descrição" autocomplete="off" maxlength="120"></label>'+
    '<label><span class="sr-only">Tipo de registro</span><select id="sheetfinder-kind"><option value="">Todos os tipos</option>'+
    '<option value="pins"'+(mode==='pins'?' selected':'')+'>Atalhos fixados</option>'+
    Object.entries(sheetEntryTypes).filter(([key])=>key!=='spell'||!Rules.isRestricted(a)).map(([key,type])=>'<option value="'+key+'">'+type.label+'</option>').join('')+'</select></label></div>'+
    '<p class="sheet-finder-status" id="sheetfinder-status" role="status"></p><ul id="sheetfinder-results" class="sheet-finder-results"></ul></div>');
  paintSheetFinder();$('#sheetfinder-query')?.focus?.();
}

function paintSheetFinder(){
  if(!activeSheetFinder())return;
  const {index,sheet}=sheetFinder,query=$('#sheetfinder-query').value||'',kind=$('#sheetfinder-kind').value||'';
  const pins=sheetPins(sheet),showPins=kind==='pins';
  const pinnedEntries=showPins?pins.map(key=>[key,index.get(key)]):[];
  const all=showPins&&!query.trim()?pinnedEntries.map(([key,entry])=>entry||{key,name:'Atalho indisponível',icon:'star',label:'Atalho salvo',missing:true}):
    searchSheetEntries(showPins?new Map(pinnedEntries.filter(([,entry])=>entry)):index,query,showPins?'':kind);
  const shown=all.slice(0,18);
  $('#sheetfinder-status').textContent=showPins&&!query.trim()?(pins.length?'Atalhos fixados · '+pins.length+'/'+maxSheetPins:'Nenhum atalho fixado.'):
    !all.length?'Nenhum resultado.':all.length>shown.length?'Mostrando '+shown.length+' de '+all.length+' · refine a busca.':
    !query.trim()&&!kind?'Use a estrela para fixar um atalho.':all.length+(all.length===1?' resultado':' resultados');
  $('#sheetfinder-results').innerHTML=shown.map(entry=>{
    const pinned=pins.includes(entry.key),name='<strong>'+esc(entry.name)+'</strong><small>'+esc([entry.label,entry.meta].filter(Boolean).join(' · '))+'</small>';
    const open=entry.missing?'<span class="sheet-finder-item">'+icon(entry.icon)+'<span>'+name+'</span></span>':
      button('sheetopen',icon(entry.icon)+'<span>'+name+'</span>','sheet-finder-item',entry.key);
    const title=pinned?'Desafixar '+entry.name:'Fixar '+entry.name;
    return '<li>'+open+'<button type="button" class="sheet-pin" data-act="sheetpin" data-v="'+esc(entry.key)+'" aria-pressed="'+pinned+'" title="'+esc(title)+'" aria-label="'+esc(title)+'">'+icon('star')+'</button></li>';
  }).join('');
}

function toggleSheetPin(key){
  if(!activeSheetFinder())return;
  const {sheet,index}=sheetFinder,pins=sheetPins(sheet),on=pins.includes(key);
  if(!on&&(!index.has(key)||pins.length>=maxSheetPins)){
    $('#sheetfinder-status').textContent='O limite é de '+maxSheetPins+' atalhos. Desafixe um antes de adicionar outro.';return;
  }
  sheet.sheetPins=on?pins.filter(pin=>pin!==key):[...pins,key];
  save();paintSheetFinder();
  const dock=$('#sheet-shortcuts');if(dock)dock.innerHTML=sessionShortcuts(sheet);
  const status=$('#sheetfinder-status');
  status.textContent=(on?'Atalho removido. ':'Atalho fixado. ')+status.textContent;
  const focus=[...document.querySelectorAll('#sheetfinder-results [data-act="sheetpin"]')].find(button=>button.dataset.v===key)||$('#sheetfinder-query');
  focus?.focus?.();
}

function revealSheetEntry(key){
  if(key.startsWith('gear:')&&focusArsenalItem(key.slice(5)))return;
  if(key.startsWith('spell:')&&$('#skill-library')?.dispatchEvent){bookJumpTo(key.slice(6));return}
  const matches=[...document.querySelectorAll('#main [data-sheet-entry]')].filter(node=>node.dataset.sheetEntry===key);
  const current=matches.find(node=>node.getClientRects?.().length)||matches.find(node=>node.closest('[data-skill-section]')?.dataset.skillSection!=='favorites')||matches[0];
  if(!current)return;
  revealAbilityCategory(current);
  const skills=current.closest('[data-skill-section]');if(skills)skills.open=true;
  if(current.tagName==='DETAILS')current.open=true;
  current.classList.add('sheet-entry-found');
  const target=current.querySelector('.skill-name')||current.querySelector('summary,h3,h4,button:not([disabled])')||current;
  if(!target.matches('summary,button'))target.tabIndex=-1;
  target.focus({preventScroll:true});
  current.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}

function prepareSheetDestination(entry){
  inlineKey=null;
  if(entry.tab){tab=entry.tab;skillTrainingFor=null;search='';skillFilter='all';if(tab==='Buffs')buffEditing=null}
  if(entry.technique){techTab=entry.technique;domainTabFor=null}
}

function takeSheetDestination(hash){
  const destination=sheetDestination;sheetDestination=null;
  return destination?.hash===hash&&destination.sheet===c()?.id?destination.entry:null;
}

function openSheetEntry(a,key){
  const entry=(activeSheetFinder()?sheetFinder.index:sheetEntryIndex(a,[key])).get(key);
  if(!entry)return;
  if(dialog.open)dialog.close();
  const page=characterPage(),hash=entry.page?'#'+entry.page+'/'+encodeURIComponent(a.id):'#ficha';
  if((entry.page&&location.hash!==hash)||(!entry.page&&page)){
    sheetDestination={hash,entry,sheet:a.id};location.hash=hash;return;
  }
  prepareSheetDestination(entry);render();revealSheetEntry(entry.key);
}

document.addEventListener('click',e=>{
  const control=e.target.closest('[data-act]');if(!control)return;
  const {act,v}=control.dataset,a=c();
  if(act==='sheetfind'&&a)openSheetFinder(a,v);
  if(act==='sheetpin')toggleSheetPin(v);
  if(act==='sheetopen'&&a&&!gmView)openSheetEntry(a,v);
});
dialog.addEventListener('close',()=>{if(!dialog.open)sheetFinder=null});
document.addEventListener('input',e=>{if(e.target.id==='sheetfinder-query')paintSheetFinder()});
document.addEventListener('change',e=>{if(e.target.id==='sheetfinder-kind')paintSheetFinder()});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&['k','K'].includes(e.key)&&c()&&!gmView&&!dialog.open&&
    !e.target.closest?.('input,textarea,select,[contenteditable]')){
    e.preventDefault();openSheetFinder(c());return;
  }
  if(!activeSheetFinder())return;
  const results=[...document.querySelectorAll('#sheetfinder-results [data-act="sheetopen"]')];
  if(!results.length)return;
  if(e.target.id==='sheetfinder-query'&&e.key==='Enter'&&!e.isComposing){e.preventDefault();results[0].click();return}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const index=results.indexOf(e.target);
  if(index<0&&e.target.id!=='sheetfinder-query')return;
  e.preventDefault();
  if(e.key==='ArrowUp'&&index<=0)$('#sheetfinder-query').focus();
  else results[Math.min(results.length-1,index+(e.key==='ArrowDown'?1:-1))].focus();
});
