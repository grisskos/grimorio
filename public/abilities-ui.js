const abilityKinds={
  'Especialização':['Habilidades de especialização','Especialização','scroll','specialization'],
  'Aptidão':['Aptidões amaldiçoadas','Aptidões','flame','aptitude'],
  'Talento':['Talentos','Talentos','star','talent']
};
const legendCats=['Melhoria','Lendária','Ápice'];
const legendGroups=['Melhorias superiores','Habilidades lendárias','Habilidades ápice'];
const abilityGroupOrder={
  'Aptidão':['Aura','Controle e Leitura','Domínio','Barreira','Energia Reversa','Especiais'],
  'Talento':['Gerais','De origem','Guia do Narrador'],
  'Lendário':legendGroups
};
const legendaryAbilityKind=['Níveis lendários','Lendárias','crown','legendary'];
const abilityLevel=x=>Number(x.level)||1;
const abilityRef=x=>x.favoriteId||x.id;
const abilityTone=x=>abilityKinds[x.category]?.[3]||(legendCats.includes(x.category)?'legendary':
  ({Origem:'origin',Base:'base',Personalizada:'custom'}[x.category]||'base'));

function abilitySubgroup(a,x){
  if(x.category==='Origem')return 'Origem';
  if(x.category==='Base'||x.category==='Especialização')return x.className||a.className||'';
  if(legendCats.includes(x.category))return x.group||legendGroups[legendCats.indexOf(x.category)];
  return x.group||(x.category!=='Personalizada'&&a.custom.includes(x)?'Personalizadas':'');
}

function groupAbilities(items,key,label){
  const groups=new Map();
  for(const item of items){
    const id=key(item);
    if(!groups.has(id))groups.set(id,{id,...label(item),items:[]});
    groups.get(id).items.push(item);
  }
  return [...groups.values()];
}

function sortAbilityGroups(groups,order){
  const orderOf=label=>order?.includes(label)?order.indexOf(label):Infinity;
  return groups.sort((a,b)=>(orderOf(a.name)-orderOf(b.name))||a.name.localeCompare(b.name,'pt-BR')||
    (a.level||0)-(b.level||0));
}

function orderedAbilityFavorites(a,entries){
  if(!Array.isArray(a.abilityFavorites))return [];
  const available=entries instanceof Map?entries:new Set(entries.map(abilityRef));
  return [...new Set(a.abilityFavorites)].filter(ref=>available.has(ref));
}

// Remove referências quando uma mudança efetiva tira a habilidade da ficha.
function pruneAbilityFavorites(a){
  if(!a.abilityFavorites?.length)return;
  const favorites=orderedAbilityFavorites(a,known(a));
  if(favorites.length!==a.abilityFavorites.length)a.abilityFavorites=favorites;
}

function moveAbilityFavorite(ordered,source,target,after=false){
  if(source===target||!ordered.includes(source)||!ordered.includes(target))return ordered;
  const next=ordered.filter(ref=>ref!==source);
  next.splice(next.indexOf(target)+Number(after),0,source);
  return next.every((ref,i)=>ref===ordered[i])?ordered:next;
}

const openAbilityRows=new Map();
let abilityView=null,draggedAbility=null;
function abilityPrefsKey(a){
  const owner=typeof account==='string'?account:'';
  return 'grimorio-ability-sections:'+JSON.stringify([owner,gmEdit?.key||a.id]);
}
function abilityPrefs(key){
  try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
}
function abilityCategoryOpen(view,id,initial){
  const saved=abilityPrefs(view.prefs);
  return typeof saved[id]==='boolean'?saved[id]:initial;
}

function favoriteLabel(x,on){return (on?'Remover dos favoritos: ':'Adicionar aos favoritos: ')+x.name}
function favoriteStar(x,on){
  const ref=abilityRef(x),label=favoriteLabel(x,on);
  return ref?'<button type="button" class="ability-star" data-act="abilityfavorite" data-v="'+esc(ref)+
    '" aria-label="'+esc(label)+'" title="'+esc(label)+'" aria-pressed="'+on+'">'+icon('star')+'</button>':'';
}
const abilityDisclosure='<span class="ability-disclosure" aria-hidden="true"></span>';

function abilityOrderButtons(view,x){
  if(view.favorites.length<2)return '';
  const ref=abilityRef(x),at=view.favorites.indexOf(ref);
  const move=(step,label,disabled)=>'<button type="button" class="btn small" data-act="abilitymove" data-v="'+esc(ref)+
    '" data-step="'+step+'" aria-label="'+esc(label+' '+x.name+' nos favoritos')+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  return '<div class="entryactions ability-order" role="group" aria-label="Ordem nos favoritos">'+
    move(-1,'Subir',at===0)+move(1,'Descer',at===view.favorites.length-1)+'</div>';
}

function renderAbilityDetail(view,x,place){
  const a=view.sheet,ck=choiceKey(x),favorite=place==='favorite';
  const req=Rules.requirements(a,x),full=bookFull(x),counter=abilityCounter(a,ck),rule=ChoiceRules[ck];
  const need=rule&&(!rule.mode||rule.mode==='pick')?rule.count(a,ruleLevel(a,ck))-choiceList(a,ck).length:0;
  const pick=x.pick&&a.abilities.includes(x.id)?'<p class="pickline">'+(x.pick==='attr'?'Atributo escolhido: ':'Perícia escolhida: ')+
    inl('pick:'+x.id,esc(x.pick==='attr'?(Rules.attrs[(a.picks||{})[x.id]]||'escolher'):(skillLabel(a,(a.picks||{})[x.id])||'escolher')),'pickval','',place)+'</p>':'';
  return '<p class="ability-detail-meta">'+esc(abilityMeta(x))+
    (counter?' · <span class="ability-use-count">'+availableAbilityUses(counter)+'/'+counter.max+' usos</span>':'')+
    (need>0?' · <span class="abpend">'+(need===1?'1 escolha':need+' escolhas')+'</span>':'')+'</p>'+
    abilityText(x,full)+aptitudeDetails(a,x)+mechanicalAbilityDetails(a,x)+pick+choiceBlock(a,x,favorite?'-favorite':'')+
    (x.pre&&!full?'<p class="prereq">Pré-requisito: '+esc(x.pre)+'</p>':'')+
    (req.length?'<p class="unmet">Falta: '+esc(req.join(', '))+'</p>':'')+abilityUseControls(ck,counter)+
    '<div class="detailacts">'+(aptitudeProgress(x)?(req.length?'':button('aptitudebuff',icon('sparkles')+'Criar / revisar buff','btn small',x.id)):
      button('buffnew',icon('sparkles')+'Criar buff','btn small','Habilidade|'+x.name,'Criar um buff a partir de '+x.name))+
    (x.originCustom?button('cotraitedit',icon('edit')+'Editar','btn small',x.tid)+button('cotraitremove','Remover','btn small quiet',x.tid):'')+
    (!['Base','Origem'].includes(x.category)?button('forget','Retirar da ficha','btn small quiet',x.id):'')+
    (view.custom.has(x)?customAbilityActions(x,'sheet'):'')+'</div>'+(favorite?abilityOrderButtons(view,x):'');
}

function compactAbilitySummary(x,meta='',a=c(),status=''){
  const progress=aptitudeProgress(x);
  return '<summary><span><strong>'+esc(x.name)+'</strong>'+
    (meta||progress?'<small class="ability-summary-meta">'+esc(progress?'Aptidão personalizada'+(meta?' · '+meta:''):meta)+'</small>':'')+status+'</span>'+
    (x.category!=='Origem'||abilityLevel(x)>1?'<span class="ability-level">NV. '+(progress?aptitudeRankBadge(a,x):abilityLevel(x))+'</span>':'')+
    abilityDisclosure+'</summary>';
}

function abilityRow(view,x,place){
  const ck=choiceKey(x),ref=abilityRef(x),favorite=place==='favorite',rowKey=place+'/'+(ref||ck);
  const editing=Boolean(x.id)&&inlineKey==='pick:'+x.id&&(inlineAbilityPlace||'sheet')===place;
  const forced=keepOpen===ck||Boolean(x.id)&&keepOpen===x.id;
  const open=view.expanded.has(rowKey)||editing||forced&&!favorite;
  const lazy=favorite||x.originCustom||view.custom.has(x);
  const detail=open||!lazy?renderAbilityDetail(view,x,place):'';
  const counter=abilityCounter(view.sheet,ck),active=view.activeEffects.has(x.id);
  const effects=mechanicsEnabled(view.sheet,'effects')?x.mechanicalEffects||[]:[];
  const effect=effects.length===1?effects[0]:null;
  const cues=[counter?availableAbilityUses(counter)+'/'+counter.max+' usos':'',active?'Efeito ativo':'',
    effect?mechanicalTriggers[effect.trigger]:'',effect?.cost?effect.cost+' '+costUnit(view.sheet):''].filter(Boolean);
  return '<div class="ability-row" data-ability-tone="'+abilityTone(x)+'" data-ability-ref="'+esc(ref)+'"'+
    (favorite&&view.favorites.length>1?' draggable="true"':'')+'>'+favoriteStar(x,view.favorites.includes(ref))+
    '<details class="ability compact-ability" data-key="'+esc(ck)+'" data-ability-place="'+place+
    '" data-ability-row="'+esc(rowKey)+'"'+(!favorite?sheetEntryAttr('ability',ck):'')+(open?' open':'')+
    '>'+compactAbilitySummary(x,favorite?x.category:'',view.sheet,cues.length?'<small class="ability-session-cues">'+cues.map(esc).join(' · ')+'</small>':'')+'<div class="detail">'+detail+'</div></details></div>';
}

function abilityCategory(view,{id,title,iconName,items,tone,kind,empty,order,subtitle,intro='',initial=items.length>0}){
  const favorite=id==='favorites';
  const groups=favorite||id==='custom-origin'?[{name:'',items}]:sortAbilityGroups(groupAbilities(items,x=>abilitySubgroup(view.sheet,x),
    x=>({name:abilitySubgroup(view.sheet,x)})),order);
  const content=groups.map(group=>'<div class="ability-subgroup">'+(group.name?'<h4'+
    (group.name==='Origem'?' data-ability-tone="origin"':'')+'>'+esc(group.name)+'</h4>':'')+
    (favorite?group.items:group.items.sort((a,b)=>abilityLevel(a)-abilityLevel(b))).map(x=>abilityRow(view,x,favorite?'favorite':'sheet')).join('')+'</div>').join('');
  return '<section class="ability-group'+(kind?' ability-group-add':'')+'" data-ability-tone="'+tone+'"><details class="ability-category"'+
    ' data-ability-category="'+id+'" data-default-open="'+initial+'"'+(abilityCategoryOpen(view,id,initial)?' open':'')+
    '><summary><span class="ability-category-icon">'+icon(iconName)+'</span><span><span class="ability-category-title">'+esc(title)+
    '</span>'+(subtitle?'<small class="ability-summary-meta">'+esc(subtitle)+'</small>':'')+'</span><span class="ability-count">'+
    items.length+'</span>'+abilityDisclosure+'</summary><div class="ability-category-body">'+intro+
    (items.length?content:'<p class="empty">'+esc(empty)+'</p>')+'</div></details>'+
    (kind?button('catalog',icon('plus'),'ability-add',kind,'Adicionar em '+title.toLowerCase()):'')+'</section>';
}

function favoritesCategory(view){
  if(!view.favorites.length)return '';
  return abilityCategory(view,{id:'favorites',title:'Favoritos',iconName:'star',tone:'favorites',
    items:view.favorites.map(ref=>view.entries.get(ref))});
}

function abilitiesBody(a){
  const list=known(a),progress=abilityProgress(a),prefs=abilityPrefsKey(a),scope=prefs+'/'+activeCoreId(a);
  if(!openAbilityRows.has(scope))openAbilityRows.set(scope,new Set());
  const entries=new Map(list.filter(abilityRef).map(x=>[abilityRef(x),x]));
  const activeEffects=new Set(buffList(a).map(b=>b.mechanical?.ability||b.aptitude?.id).filter(Boolean));
  const view={sheet:a,prefs,scope,entries,activeEffects,custom:new Set(a.custom),expanded:openAbilityRows.get(scope),favorites:orderedAbilityFavorites(a,entries)};
  abilityView=view;
  const legend=list.filter(x=>legendCats.includes(x.category)),custom=list.filter(x=>x.category==='Personalizada');
  const group=(id,title,iconName,tone,items,empty,kind,order)=>abilityCategory(view,{id,title,iconName,tone,items,empty,kind,order});
  const selectable=(kind,empty)=>{
    const [title,,iconName,tone]=abilityKinds[kind];
    return group(tone,title,iconName,tone,list.filter(x=>x.category===kind),empty,kind,abilityGroupOrder[kind]);
  };
  return '<div class="ability-view" data-ability-view="'+esc(scope)+'"><div data-ability-favorites>'+favoritesCategory(view)+'</div>'+abilityProgressCard(a,progress)+bookPanel()+
    '<div class="skilltools ability-toolbar"><span class="count">'+list.length+' '+(list.length===1?'habilidade':'habilidades')+' na ficha</span>'+
    button('catalog',icon('plus')+'Adicionar','add')+'</div>'+
    (a.origin===CUSTOM_ORIGIN?abilityCategory(view,{id:'custom-origin',title:originLabel(a),iconName:'user',tone:'origin',
      subtitle:customOrigin(a).name?'Origem personalizada':'',intro:customOriginDetails(a),initial:false,
      items:list.filter(x=>x.originCustom),empty:'Nenhuma característica disponível neste nível.'}):'')+
    group('base','Habilidades base','layers','base',list.filter(x=>x.category==='Base'||x.category==='Origem'&&!x.originCustom),
      'Nenhuma habilidade base neste nível.',null,['Origem'])+
    selectable('Especialização','Nenhuma habilidade de especialização escolhida.')+
    selectable('Aptidão',a.className==='Restringido'?'Restringidos não recebem aptidões amaldiçoadas.':'Nenhuma aptidão escolhida.')+
    selectable('Talento','Nenhum talento escolhido.')+
    (legendaryActive(a)||legend.length?group('legendary','Níveis lendários','crown','legendary',legend,
      'Melhorias superiores chegam nos níveis ímpares a partir do 21º; habilidades lendárias, nos pares a partir do 22º.',
      legendaryActive(a)?'Lendário':null,legendGroups):'')+
    (custom.length?group('custom','Personalizadas','edit','custom',custom,'Nenhuma habilidade personalizada.'): '')+
    levelHistory(a,progress)+'<span class="sr-only" data-ability-feedback role="status"></span></div>';
}

function abilityViewFor(target){
  const root=target.closest?.('[data-ability-view]');
  return root&&abilityView&&root.dataset.abilityView===abilityView.scope&&abilityView.sheet===c()?root:null;
}

function applyAbilityFavorites(root,view,next,ref,focusAction){
  const status=root.querySelector('[data-ability-feedback]'),x=view.entries.get(ref);
  if(!x||next===view.favorites)return;
  view.favorites=next;
  view.sheet.abilityFavorites=next;
  save();
  const slot=root.querySelector('[data-ability-favorites]'),inFavorites=slot.contains(document.activeElement);
  slot.innerHTML=favoritesCategory(view);
  const stars=[...root.querySelectorAll('[data-act="abilityfavorite"]')].filter(el=>el.dataset.v===ref),on=next.includes(ref);
  const label=favoriteLabel(x,on);
  for(const star of stars){star.setAttribute('aria-pressed',String(on));star.setAttribute('aria-label',label);star.title=label}
  if(inFavorites){
    const move=focusAction&&[...slot.querySelectorAll('[data-act="abilitymove"]:not([disabled])')].find(el=>
      el.dataset.v===ref&&el.dataset.step===focusAction);
    const visible=stars.find(star=>star.getClientRects().length);
    (move||visible||slot.querySelector('summary')||root.querySelector('.ability-toolbar button'))?.focus({preventScroll:true});
  }
  status.textContent=focusAction?x.name+' · posição '+(next.indexOf(ref)+1)+' de '+next.length:
    x.name+(on?' foi adicionada aos favoritos.':' foi removida dos favoritos.');
}

function revealAbilityCategory(target){
  const category=target?.closest?.('[data-ability-category]');
  if(category)category.open=true;
}

document.addEventListener('toggle',event=>{
  const el=event.target,root=abilityViewFor(el);
  if(!root||!el.isConnected)return;
  if(el.dataset.abilityCategory){
    const key=el.dataset.abilityCategory,prefsKey=abilityView.prefs;
    if(abilityCategoryOpen(abilityView,key,el.dataset.defaultOpen==='true')===el.open)return;
    try{localStorage.setItem(prefsKey,JSON.stringify({...abilityPrefs(prefsKey),[key]:el.open}))}catch{}
  }
  if(el.dataset.abilityRow){
    const expanded=abilityView.expanded;
    if(el.open){
      expanded.add(el.dataset.abilityRow);
      const detail=el.querySelector(':scope > .detail');
      if(!detail.firstElementChild){
        const ability=abilityView.entries.get(el.parentElement.dataset.abilityRef);
        if(ability)detail.innerHTML=renderAbilityDetail(abilityView,ability,el.dataset.abilityPlace);
      }
    }else{
      expanded.delete(el.dataset.abilityRow);
      if(keepOpen===el.dataset.key)keepOpen=null;
    }
  }
},true);

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-act]'),act=button?.dataset.act;
  if(act!=='abilityfavorite'&&act!=='abilitymove')return;
  const root=abilityViewFor(button),ref=button.dataset.v,view=abilityView;
  if(!root||!view.entries.has(ref))return;
  const current=view.favorites;
  if(act==='abilityfavorite'){
    applyAbilityFavorites(root,view,current.includes(ref)?current.filter(id=>id!==ref):[...current,ref],ref);
  }else{
    const step=Number(button.dataset.step),target=current[current.indexOf(ref)+step];
    if(target)applyAbilityFavorites(root,view,moveAbilityFavorite(current,ref,target,step>0),ref,button.dataset.step);
  }
});

function favoriteDropTarget(event){
  const row=event.target.closest?.('[data-ability-favorites] [data-ability-ref]');
  return row&&abilityViewFor(row)?row:null;
}
document.addEventListener('dragstart',event=>{
  const row=favoriteDropTarget(event);
  if(!row?.draggable||!event.dataTransfer)return;
  draggedAbility=row.dataset.abilityRef;
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',draggedAbility);
});
document.addEventListener('dragover',event=>{
  if(!draggedAbility)return;
  const row=favoriteDropTarget(event);
  if(!row||row.dataset.abilityRef===draggedAbility)return;
  event.preventDefault();
  if(event.dataTransfer)event.dataTransfer.dropEffect='move';
  row.dataset.abilityDrop=dropAfter(event,row)?'after':'before';
});
function dropAfter(event,row){
  const box=row.querySelector('summary').getBoundingClientRect();
  return event.clientY>box.top+box.height/2;
}
document.addEventListener('dragleave',event=>{
  const row=favoriteDropTarget(event);
  if(row&&!row.contains(event.relatedTarget))delete row.dataset.abilityDrop;
});
document.addEventListener('drop',event=>{
  const row=favoriteDropTarget(event),ref=draggedAbility;
  if(!row||!ref)return;
  event.preventDefault();
  clearAbilityDrag();
  const next=moveAbilityFavorite(abilityView.favorites,ref,row.dataset.abilityRef,dropAfter(event,row));
  applyAbilityFavorites(abilityViewFor(row),abilityView,next,ref,'drag');
});
function clearAbilityDrag(){
  draggedAbility=null;
  document.querySelectorAll('[data-ability-drop]').forEach(row=>delete row.dataset.abilityDrop);
}
document.addEventListener('dragend',clearAbilityDrag);
