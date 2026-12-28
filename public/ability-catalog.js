let catTab='Especialização';
function catalogKinds(a){return legendaryActive(a)?{...abilityKinds,'Lendário':legendaryAbilityKind}:abilityKinds}

function catalog(kind){
  const a=c(),kinds=catalogKinds(a);
  if(Object.hasOwn(kinds,kind))catTab=kind;
  if(!Object.hasOwn(kinds,catTab))catTab='Especialização';
  openModal('Adicionar habilidade','<div class="ability-catalog-layout"><div class="ability-catalog-tools">'+
    '<div class="cattabs'+(kinds['Lendário']?' four':'')+'" role="tablist" aria-label="Tipo de habilidade">'+
    Object.entries(kinds).map(([k,[,label,,tone]])=>'<button type="button" role="tab" class="cattab" data-act="cattab"'+
      ' data-ability-tone="'+tone+'" data-v="'+k+'" aria-controls="catlist" aria-selected="'+(k===catTab)+'">'+label+
      ' <span class="count" data-count="'+k+'"></span></button>').join('')+
    '</div><div class="filters"><input id="catq" placeholder="Buscar habilidade" aria-label="Buscar habilidade" autocomplete="off"></div>'+
    '<div class="skilltools"><label class="lockedtoggle"><input id="locked" type="checkbox"> Ver bloqueadas</label>'+
    (a.custom.length?button('custommanage','Gerenciar personalizadas','btn'):'')+
    button('custom',icon('plus')+'Personalizada','btn')+'</div></div><div id="catlist" class="ability-catalog-list" role="tabpanel" tabindex="0" aria-label="Habilidades do catálogo"></div></div>');
  catalogList();
}

function catalogCard(a,x,from='catalog',req=Rules.requirements(a,x)){
  const full=bookFull(x),managing=from==='manage',tone=abilityTone(x);
  const source=x.page?(x.src?x.src+', ':'')+'p. '+x.page:'';
  const learn=!managing&&!req.length?button('learn','Adicionar à ficha','btn catalog-learn',x.id):'';
  const description=(full?'<div class="booktext">'+esc(full)+'</div>':'<p>'+esc(x.description)+'</p>')+bookNotice(x);
  const requirements=(x.pre&&!full?'<small>Pré-requisito: '+esc(x.pre)+'</small>':'')+
    (req.length?'<small class="unmet">Falta: '+esc(req.join(', '))+'</small>':'');
  if(a.custom.includes(x)){
    const label=managing?(a.abilities.includes(x.id)?'Na ficha':'Fora da ficha'):'Personalizada';
    return '<div class="ability-row catalog-custom-row" data-ability-tone="'+tone+'"><details class="ability compact-ability">'+
      compactAbilitySummary(x,label,a)+'<div class="detail">'+(source?micro(esc(source)):'')+description+requirements+aptitudeDetails(a,x,{consult:true})+
      '<div class="detailacts">'+learn+customAbilityActions(x,from)+'</div></div></details></div>';
  }
  return '<div class="catalog'+(req.length?' locked':'')+'" data-ability-tone="'+tone+'">'+(source?micro(esc(source)):'')+
    '<h3>'+esc(x.name)+'</h3>'+description+requirements+learn+'</div>';
}

function customAbilityCatalog(a){
  const groups=groupAbilities(a.custom,x=>x.category,x=>({name:abilityKinds[x.category]?.[0]||x.category||'Personalizadas'}));
  openModal('Habilidades personalizadas','<div class="ability-catalog-layout"><div class="ability-catalog-tools">'+
    '<div class="skilltools">'+button('catalog','Voltar ao catálogo','btn')+'</div></div>'+
    '<div class="ability-catalog-list custom-catalog-list" role="region" tabindex="0" aria-label="Lista de habilidades personalizadas">'+
    (groups.length?groups.map(group=>'<section class="ability-subgroup" data-ability-tone="'+abilityTone(group.items[0])+'">'+
      '<h4>'+esc(group.name)+'</h4>'+group.items.map(x=>catalogCard(a,x,'manage')).join('')+'</section>').join(''):
      '<p class="empty">Nenhuma habilidade personalizada criada.</p>')+'</div></div>');
}

function catalogMatches(a,kinds,query){
  const lists=new Map(Object.keys(kinds).map(kind=>[kind,{available:0,items:[]}]));
  const learned=new Set(a.abilities),classes=new Map();
  for(const pool of [Rules.abilities,a.custom])for(const ability of pool){
    const kind=legendCats.includes(ability.category)?'Lendário':ability.category,list=lists.get(kind);
    if(!list||learned.has(ability.id)||!fold(ability.name).includes(query))continue;
    if(ability.className){
      const cls=ability.className;
      if(!classes.has(cls))classes.set(cls,Rules.classLevel(a,cls)>0);
      if(!classes.get(cls))continue;
    }
    const req=Rules.requirements(a,ability);
    list.items.push({ability,req});
    if(!req.length)list.available++;
  }
  return lists;
}

function catalogGroups(a,rows,kind){
  const nameFor=x=>abilitySubgroup(a,x.ability),levelFor=x=>abilityLevel(x.ability);
  return sortAbilityGroups(groupAbilities(rows,x=>JSON.stringify([nameFor(x),levelFor(x)]),
    x=>({name:nameFor(x),level:levelFor(x)})),abilityGroupOrder[kind]);
}

function catalogGroupHtml(a,group,kind){
  const tone=catalogKinds(a)[kind][3],level=group.level;
  return '<section class="catgroup" data-ability-tone="'+tone+'"><h4 class="catalog-level-heading">'+
    '<span class="catalog-level-number" aria-hidden="true">'+String(level).padStart(2,'0')+'</span>'+
    '<span><span class="catalog-level-title">Habilidades de '+level+'º nível</span>'+
    (group.name?'<span class="catalog-level-subtitle">'+esc(group.name)+'</span>':'')+'</span>'+
    '<span class="ability-count" aria-label="'+group.items.length+' habilidades">'+group.items.length+'</span></h4>'+
    group.items.map(({ability,req})=>catalogCard(a,ability,'catalog',req)).join('')+'</section>';
}

function catalogEmpty(a,kinds,lists,query,locked){
  const others=[...lists].filter(([kind])=>kind!==catTab).map(([kind,list])=>[kind,locked?list.items.length:list.available])
    .filter(([,count])=>count);
  const restricted=catTab==='Aptidão'&&a.className==='Restringido';
  const message=query?'Nenhum resultado em '+kinds[catTab][1].toLowerCase()+'.':
    restricted?'Restringidos não recebem aptidões amaldiçoadas.':
    catTab==='Lendário'&&a.level<21?'As melhorias superiores começam no 21º nível.':'Nenhuma habilidade disponível agora.';
  return '<p class="empty">'+message+(locked||restricted?'':' Marque “Ver bloqueadas” para ver as que ainda têm requisitos.')+'</p>'+
    (others.length?'<div class="entryactions">'+others.map(([kind,n])=>button('cattab',kinds[kind][1]+' ('+n+')','',kind)).join('')+'</div>':'');
}

function catalogList({resetScroll=false}={}){
  const a=c(),kinds=catalogKinds(a),query=fold($('#catq').value.trim()),locked=$('#locked').checked;
  const lists=catalogMatches(a,kinds,query);
  document.querySelectorAll('.cattab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.v===catTab)));
  document.querySelectorAll('.ability-catalog-tools [data-count]').forEach(el=>{el.textContent=lists.get(el.dataset.count).available});
  const rows=lists.get(catTab).items.filter(row=>locked||!row.req.length),host=$('#catlist');
  const scroll=resetScroll?0:host.scrollTop;
  host.innerHTML=rows.length?catalogGroups(a,rows,catTab).map(group=>catalogGroupHtml(a,group,catTab)).join(''):
    catalogEmpty(a,kinds,lists,query,locked);
  host.scrollTop=scroll;
}

document.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||!event.target.matches?.('.cattab'))return;
  const tabs=[...event.target.parentElement.querySelectorAll('.cattab')],index=tabs.indexOf(event.target);
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+tabs.length+(event.key==='ArrowRight'?1:-1))%tabs.length;
  event.preventDefault();
  tabs[next].click();
  tabs[next].focus();
});
