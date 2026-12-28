/* Técnicas amaldiçoadas (Livro de Regras, p. 197–199): cadastro sem limite de técnicas, cada uma com o próprio
   Funcionamento Básico (parte narrativa e parte mecânica), atributo e feitiços.
   CD de técnica = 10 + metade do nível + modificador do atributo + treinamento (+ outros).
   Feitiços: 2 na criação, mais um em cada nível par e um extra nos níveis 10 e 20 (o Especialista em Técnica ganha um por nível).
   Acesso: níveis 0 e 1 até o 4º nível de personagem; um nível de feitiço a mais a cada aumento de treinamento. */
const spellCosts=[0,2,5,8,12,20]; // Livro de Regras v2.5.2, p. 199.
let techTab=null,domainTabFor=null;
// Fichas antigas tinham uma técnica só (a.technique e a.spells): viram a primeira aba.
function techList(a){
  if(!Array.isArray(a.techniques)){
    const old=Array.isArray(a.spells)?a.spells:[];
    a.techniques=old.length||a.technique?[{id:'tecnica-1',name:a.technique||'Técnica',basics:'',attr:'',spells:old}]:[];
    delete a.spells;
  }
  return a.techniques;
}
function techniqueSpells(t){
  const entries=(t.spells||[]).flatMap(spell=>[{spell,kind:spell.kind==='passive'?'passive':'active'},
    ...(Array.isArray(spell.variants)?spell.variants:[]).map(variant=>({spell:variant,kind:'variant',base:spell}))]);
  if(t.maximumSpell)entries.push({spell:t.maximumSpell,kind:'maximum'});
  return entries;
}
function allSpells(a){
  if(Rules.isRestricted(a))return [];
  return techList(a).flatMap(t=>techniqueSpells(t).map(({spell,kind,base})=>({...spell,kind,base,variantOf:base?.name,tech:t.name})));
}
function locateSpell(a,id){
  if(Rules.isRestricted(a))return null;
  for(const technique of techList(a)){
    const entry=techniqueSpells(technique).find(({spell})=>spell.id===id);
    if(entry)return {...entry,technique};
  }
  return null;
}
function findSpell(a,id){return locateSpell(a,id)?.spell||null}
function techActive(a){if(Rules.isRestricted(a))return null;const list=techList(a);return list.find(t=>t.id===techTab)||list[0]||null}
const classTechAttr={'Especialista em Técnica':'INT','Controlador':'SAB','Suporte':'SAB'};
function techAttr(a,t){return t?.attr||a.techniqueAttr||firstClassAttr(a)||(Rules.mod(a.attrs?.INT)>=Rules.mod(a.attrs?.SAB)?'INT':'SAB')}
// Adiantar a Evolução (Especialista em Técnica) adianta o acesso; na multiclasse vale o nível efetivo da especialização.
function spellAccess(a){const L=Number(a.level)||1,base=L>=17?5:L>=13?4:L>=9?3:L>=5?2:1,et=Rules.classLevel(a,'Especialista em Técnica')>=4?Rules.effLevel(a,'Especialista em Técnica'):0;return et?Math.max(base,et>=15?5:et>=11?4:et>=7?3:2):base}
function spellsExpected(a){
  const L=Math.min(20,Number(a.level)||1),has=id=>(a.abilities||[]).includes(id),e=Math.min(20,Rules.classLevel(a,'Especialista em Técnica')),parts=['2 iniciais, 1 por nível par, +1 nos níveis 10 e 20'];
  // Conjuração Aprimorada: o Especialista em Técnica ganha feitiço também nos níveis ímpares.
  let n=2+Math.floor(L/2)+(L>=10?1:0)+(L>=20?1:0)+(e?Math.floor((e-1)/2):0);if(e>2)parts.push('Conjuração Aprimorada');
  if(has('afinidade-com-tecnica')){n+=1+[5,10,15,20].filter(x=>L>=x).length;parts.push('Afinidade com Técnica')}
  if(originClan(a)==='Gojo'){n+=1+[5,10,15,20].filter(x=>L>=x).length;parts.push('Potencial Lendário')}
  if(a.origin==='Inato'){n+=1;parts.push('Marca Registrada')}
  return {n,parts};
}
const chosenFocus=(a,name)=>choiceList(a,'especialista-em-tecnica-foco-amaldicoado')[0]===name&&Rules.classLevel(a,'Especialista em Técnica')>=10;
// Bônus extras de CD e acerto de feitiços vindos de habilidades base.
function spellExtras(a){
  const L=Number(a.level)||1,bt=Rules.training(L),cd=[],hit=[];
  const im=['Lutador','Especialista em Combate'].filter(k=>Rules.classLevel(a,k)>=4).map(k=>2+[8,16].filter(n=>Rules.effLevel(a,k)>=n).length);if(im.length)cd.push([Math.max(...im),'Implemento Marcial']);
  if(chosenFocus(a,'Refino')){cd.push([Math.floor(bt/2),'Refino']);hit.push([Math.floor(bt/2),'Refino'])}
  if(Rules.classLevel(a,'Especialista em Técnica')>=20){cd.push([5,'O Honrado']);hit.push([5,'O Honrado'])}
  const bcd=buffSum(a,'cd');if(bcd)cd.push([bcd,'buffs e modificadores']);
  for(const effect of gearEffects(a))if(effect.t==='spellhit')hit.push([effect.v,effect.src]);
  return {cd,hit};
}
function techNumbers(a,t){
  const e=eff(a),attr=techAttr(a,t),L=Number(a.level)||1,m=Rules.mod(e.attrs?.[attr]),bt=Rules.training(L),x=spellExtras(a);
  const cd=10+Math.floor(L/2)+m+bt+x.cd.reduce((s,[v])=>s+v,0),hit=m+Math.floor(L/2)+bt+x.hit.reduce((s,[v])=>s+v,0);
  return {attr,mod:m,cd,hit,extras:x};
}
function spellLevel(value){
  // O editor já tratava um feitiço sem nível como nível 1. O custo usa o mesmo padrão.
  const level=typeof value==='number'||(typeof value==='string'&&value.trim())?Number(value):NaN;
  return Number.isInteger(level)&&level>=0&&level<spellCosts.length?level:1;
}
const spellLevels=[0,1,2,3,4,5];
const passiveSpellCost=level=>2*spellLevel(level);
function maximumAccessError(a){
  const access=techniqueUnlock(a,'maximum');return access.allowed?'':access.message;
}
const maximumCooldown=a=>6-Math.floor(Rules.training(a.level)/2);
function passiveSpellReduction(a){
  const spells=Array.isArray(a.techniques)?a.techniques.flatMap(t=>t.spells||[]):Array.isArray(a.spells)?a.spells:[];
  return spells.reduce((total,spell)=>total+(spell.kind==='passive'?passiveSpellCost(spell.level):0),0);
}
function spellPricing(a,level,mark,baseLevel=level){
  level=spellLevel(level);
  const base=spellCosts[level];
  if(level===0)return {base,cost:base,discounts:[]};
  const discounts=[];
  const discountLevel=spellLevel(baseLevel);
  if(discountLevel>=1&&discountLevel<=3&&Rules.classLevel(a,'Especialista em Técnica')>=20)
    discounts.push({name:'O Honrado',amount:Math.floor(base/2),apply:value=>Math.ceil(value/2)});
  if(chosenFocus(a,'Economia'))discounts.push({name:'Economia',amount:2,apply:value=>value-2});
  if(a.origin==='Inato'&&mark)discounts.push({name:'Marca Registrada',amount:1,apply:value=>value-1});
  // A ordem é medida sobre o custo-base. Em empate, O Honrado vem primeiro.
  discounts.sort((a,b)=>b.amount-a.amount);
  const reduced=discounts.reduce((value,discount)=>discount.apply(value),base);
  return {base,cost:Math.max(1,reduced),discounts:discounts.map(d=>d.name)};
}
function spellCost(a,level,mark){return spellPricing(a,level,mark).cost}
function spellEntryPricing(a,kind,level,mark,base){
  if(kind==='maximum')return {base:25,cost:25,discounts:[]};
  if(kind==='passive')return {base:passiveSpellCost(level),cost:passiveSpellCost(level),discounts:[]};
  return spellPricing(a,level,base?base.signature:mark,base?spellLevel(base.level):level);
}
function spellPricingHint({base,discounts}){
  return discounts.length?'Custo-base: '+base+' PE. Descontos: '+discounts.join(', ')+'.':'';
}
function spellHealingCost(a,x,kind,base,soul=soulState(a)){
  return spellEntryPricing(a,kind,x.level,x.signature,base).cost+soul.cost;
}
function spellTemporaryHealing(a,id){
  const entry=locateSpell(a,id);
  if(!entry?.spell.tempHeal||entry.kind==='passive')return null;
  const {spell,kind,base}=entry;
  if(kind==='maximum'){
    const error=maximumAccessError(a);
    if(error)throw Error(error);
  }
  return {...spell.tempHeal,name:spell.name,temporary:true,peCost:spellHealingCost(a,spell,kind,base)};
}
function spellRollControls(a,x,kind,base,soul){
  if(kind==='passive')return '';
  const attack=x.attack?rollControls(x,true):'';
  if(!x.tempHeal)return attack;
  const cost=spellHealingCost(a,x,kind,base,soul);
  return attack+button('spelltempheal',pricedRollLabel(a,'Rolar PV temporários',cost),'add',x.id);
}
function spellActions(a,x,kind,base,soul,allowVariant=false){
  const rolls=spellRollControls(a,x,kind,base,soul);
  const tools=button('spelledit',icon('edit')+'Editar','skill-book-quiet',x.id)+
    (kind==='active'||kind==='passive'?button('spellcopy','Duplicar','skill-book-quiet',x.id):'')+
    (allowVariant?button('spellvariant',icon('plus')+'Criar feitiço variante','skill-book-quiet',x.id):'')+
    button('buffnew',icon('sparkles')+'Criar buff','skill-book-quiet','Técnica|'+x.name,'Criar um buff a partir de '+x.name)+
    button('spellremove','Remover','linkbtn',x.id);
  return bookCardActions(rolls,tools);
}
const spellExtraFields=[['area','Área de efeito'],['duration','Duração'],['resistance','Teste de resistência'],['conditions','Condições'],['requirements','Requisitos']];
function spellDetails(x,passive,meta,hint){
  return bookFacts([...meta,...spellExtraFields.map(([key,label])=>[label,x[key]]),
    ['Dano',!passive&&x.attack?damagePreview(x.attack):''],
    ['PV temporários',!passive&&x.tempHeal?healingFormula(x.tempHeal):''],
    ['Efeito adicional',!passive&&x.attack?.effect||'']])+
    (hint?'<p class="sectionhint">'+esc(hint)+'</p>':'')+
    (x.description?(passive?'<h4 class="skill-book-effect-title">Efeito permanente</h4>':'')+'<p class="skill-book-text">'+esc(x.description)+'</p>':'');
}
function spellRow(a,x,soul,kind='active',base=null,state=null){
  const level=spellLevel(x.level),mark=kind!=='passive'&&a.origin==='Inato'&&(base?base.signature:x.signature);
  const pricing=spellEntryPricing(a,kind,level,mark,base),{cost}=pricing;
  const passive=kind==='passive',displayCost=passive?(cost?'−'+cost:'0')+' PE':cost+(soul.cost?' + '+soul.cost+' alma = '+(cost+soul.cost):'')+' PE';
  const meta=[[passive?'PE máximo':'Custo',displayCost],['Alcance',x.range],['Ação',x.action]];
  const variants=!base&&x.variants?.length,labels=[passive?displayCost+' máx.':displayCost,passive?'':x.action,
    !passive&&x.tempHeal?'Cura temporária':'',variants?variants+(variants===1?' variante':' variantes'):'',mark?'Marca Registrada':'',level>spellAccess(a)?'Acima do acesso':''];
  return bookCard({id:x.id,name:x.name,symbol:passive?'shield':base?'layers':'bolt',level:'Nível '+level,
    kind:passive?'Passivo':base?'Variante de '+base.name:'',tone:'level-'+level,labels,
    favorite:bookFavorite({record:x}),open:state?.open.has(x.id),
    attrs:sheetEntryAttr('spell',x.id)+' data-spell-id="'+esc(x.id)+'" data-name="'+esc(fold(x.name+(base?' '+base.name:'')))+'"',
    detail:spellDetails(x,passive,meta,spellPricingHint(pricing))+spellActions(a,x,kind,base,soul,kind==='active'&&level<5)});
}
const domainTabKey=a=>a.id+'/'+(isMutant(a)?activeCoreId(a):'personagem');
const hasDomainTab=a=>Boolean(a.domains?.[0])&&techList(a).length>0;
function selectDomainTab(a){domainTabFor=domainTabKey(a)}
function focusSelectedTechTab(){$('#tech-tablist [aria-selected="true"]')?.focus?.()}

function techTabs(a,showDomain){
  const list=techList(a),cur=techActive(a);
  const tabs=list.map(t=>{
    const selected=!showDomain&&t===cur,id=esc(t.id);
    return '<button type="button" role="tab" id="tech-tab-'+id+'" aria-controls="tech-view" tabindex="'+(selected?0:-1)+'" class="techtab skill-book-tab" data-act="techtab" data-v="'+id+'" aria-selected="'+selected+'"'+bookColorStyle('technique',t)+'>'+bookSymbol('technique',t)+'<span>'+esc(t.name||'Sem nome')+'</span><small>'+(t.spells||[]).length+'</small></button>';
  }).join('');
  const domain=hasDomainTab(a)?'<button type="button" role="tab" id="tech-domain-tab" aria-controls="tech-view" tabindex="'+(showDomain?0:-1)+'" class="techtab skill-book-tab domain-tab" data-act="techdomain" aria-selected="'+showDomain+'"'+bookColorStyle('domain',a.domains[0])+'>'+bookSymbol('domain',a.domains[0])+'<span>Expansão de domínio</span></button>':'';
  const addDomain=domainAllowed(a)&&!domain?button('domainedit',icon('plus')+'Adicionar expansão','add domain-add'):'';
  return '<div class="tech-nav skill-book-nav"><div class="techtabs" id="tech-tablist" role="tablist" aria-label="Técnicas e expansão de domínio">'+tabs+domain+'</div>'+
    '<div class="tech-nav-actions">'+
    button('technew',icon('plus')+'Nova técnica','techadd')+addDomain+'</div></div>'+
    (list.length&&!domain&&!addDomain?'<p class="sectionhint">'+esc(techniqueUnlock(a,'incomplete').message)+'</p>':'');
}
function techHeader(a,t,n,{showDomain=false,actions=''}={}){
  const exp=spellsExpected(a),total=techList(a).reduce((sum,t)=>sum+(t.spells?.length||0),0),acc=spellAccess(a);
  const formula=extras=>'metade do nível + '+esc(Rules.attrs[n.attr])+' '+sign(n.mod)+' + treinamento'+extras.map(([value,label])=>' + '+esc(label)+' '+value).join('');
  return bookHero({kind:'technique',title:t.name||'Técnica sem nome',label:showDomain?'Técnica de referência':'Técnica amaldiçoada',actions,record:t,
    metrics:bookMetrics([['Atributo',esc(Rules.attrs[n.attr])],['CD da técnica',String(n.cd)+extPill(a,'cd')],
      ['Acerto de feitiço',sign(n.hit)],['Níveis liberados','0 a '+acc]]),body:
    bookCapacity('Espaços de feitiços na ficha',total,exp.n)+
    bookDisclosure('Cálculos e espaços','<p class="sectionhint">CD · 10 + '+formula(n.extras.cd)+'.</p><p class="sectionhint">Acerto · '+formula(n.extras.hit)+'.</p>'+
      '<p class="sectionhint">Somando todas as técnicas · '+esc(exp.parts.join(', '))+'.</p>','skill-book-note')+
    (showDomain?'':bookProse('Funcionamento básico',t.basics,'Descreva a técnica que dá origem aos feitiços.'))});
}
function maximumSpellPanel(a,t,soul){
  const x=t.maximumSpell,locked=maximumAccessError(a);
  if(locked||!x)return '<section class="skill-book-special skill-book-maximum skill-book-special-empty"><div>'+icon('orbit')+
    '<h3>Técnica Máxima</h3></div>'+(locked?'<p>'+esc(locked)+'</p>'+(x?bookDisclosure(x.name||'Registro salvo','<p class="sectionhint">'+esc(x.description||'')+'</p>'):''):button('spellmaximum',icon('plus')+'Adicionar técnica máxima','skill-book-quiet')+'<p class="sectionhint">'+esc(techniqueUnlock(a,'maximum').message)+'</p>')+'</section>';
  const cost=spellEntryPricing(a,'maximum').cost,displayCost=cost+(soul.cost?' + '+soul.cost+' alma = '+(cost+soul.cost):'')+' PE';
  const stats=[['Custo',displayCost],['Recarga',maximumCooldown(a)+' rodadas'],['Alcance',x.range],['Ação',x.action]];
  return '<section class="skill-book-special skill-book-maximum"'+bookColorStyle('maximum',x)+'>'+bookFavorite({record:x},'spellfavorite')+
    '<details class="maximum-card entryrow skill-book-disclosure" data-book-special="'+esc(x.id)+'"'+sheetEntryAttr('spell',x.id)+' data-spell-id="'+esc(x.id)+'"><summary class="skill-book-banner">'+
    bookCoverArt(x)+'<span class="skill-book-mark">'+bookSymbol('maximum',x)+'</span><span class="skill-book-identity"><span class="skill-book-label">Técnica Máxima</span><strong>'+esc(x.name)+'</strong>'+
    '<span class="skill-book-special-cost">'+esc(displayCost)+'</span>'+(x.description?'<span class="skill-book-teaser">'+esc(x.description)+'</span>':'')+'</span>'+bookExpandMark()+'</summary>'+
    '<div class="skill-book-card-body"><p class="sectionhint">'+esc(techniqueUnlock(a,'maximum').message)+'</p>'+spellDetails(x,false,stats,'')+spellActions(a,x,'maximum',null,soul)+'</div></details></section>';
}
function spellLibrary(a,t,soul){
  const entries=techniqueSpells(t).filter(entry=>entry.kind!=='maximum').map(({spell,kind,base})=>({record:spell,category:kind,base,
    level:spellLevel(spell.level),search:fold([spell.name,spell.description,base?.name].filter(Boolean).join(' '))}));
  return {scope:bookLibraryScope(a,'technique',t.id),title:'Biblioteca de feitiços',entries,levels:spellLevels,nested:true,
    extra:t.maximumSpell&&!maximumAccessError(a)?[{record:t.maximumSpell}]:[],
    categories:[['','Todas as categorias'],['active','Ativos'],['passive','Passivos'],['variant','Variantes']],
    actions:button('spellnew',icon('plus')+'Adicionar feitiço','add')+button('spellpassive',icon('plus')+'Adicionar passivo','btn'),
    note:soul.cost?'<p class="rstatus soul">'+esc(soul.label)+': cada conjuração custa +'+soul.cost+' '+costUnit(a)+'.</p>':'',
    empty:'Esta técnica ainda não tem feitiços cadastrados.',row:({record,category,base},state)=>spellRow(a,record,soul,category,base,state)};
}
function renderTechniquePage(a){
  const t=techActive(a);if(t)techTab=t.id;
  const intro=sheetSubnav(a,'tecnica')+'<div class="intro skill-book-intro"><div><div class="eyebrow">'+esc(a.name)+'</div><h1>Técnica</h1></div></div>';
  if(!t){
    const text=a.origin==='Sem Técnica'?'Sem Técnica: no 4º nível, o Novo Estilo da Sombra vale como técnica (p. 38). Se a sua mesa permitir, crie mesmo assim.':
      'Crie a técnica do personagem: o Funcionamento Básico vem primeiro e define os feitiços (p. 197).';
    $('#main').innerHTML=intro+'<section class="panel pad emptystate">'+icon('bolt')+'<p>'+text+'</p>'+button('technew',icon('plus')+'Criar técnica','add')+'</section>';
    return;
  }
  const showDomain=hasDomainTab(a)&&domainTabFor===domainTabKey(a);
  const nav=intro+techTabs(a,showDomain),n=techNumbers(a,t);
  if(showDomain){
    $('#main').innerHTML=nav+'<div id="tech-view" role="tabpanel" aria-labelledby="tech-domain-tab" class="skill-book">'+domainPanel(a)+techHeader(a,t,n,{showDomain:true})+'</div>';
    bookKeepTabInView('tech-tablist');
    return;
  }
  const soul=soulState(a);
  const library=spellLibrary(a,t,soul);
  const actions=button('techedit',icon('edit')+'Editar técnica','skill-book-quiet',t.id);
  $('#main').innerHTML=nav+'<div id="tech-view" role="tabpanel" aria-labelledby="tech-tab-'+esc(t.id)+'" class="skill-book">'+techHeader(a,t,n,{actions})+bookLibrary(library)+maximumSpellPanel(a,t,soul)+'</div>';
  bookKeepTabInView('tech-tablist');
  bindBookLibrary(library);
}
function techniqueForm(a,t){
  const attr=techAttr(a,t),name=t?.name||(!techList(a).length?a.technique:'')||'';
  openModal(t?'Editar técnica':'Nova técnica','<form class="form" id="techform" data-id="'+esc(t?.id||'')+'">'+
    '<div class="fgrid">'+field('Nome da técnica','name',name,'text','required maxlength="80" placeholder="Ex.: Boneco de Palha"')+
    '<label>Atributo da técnica<select name="attr">'+Object.entries(Rules.attrs).map(([key,value])=>'<option value="'+key+'" '+(key===attr?'selected':'')+'>'+esc(value)+'</option>').join('')+'</select></label></div>'+
    '<label>Funcionamento básico<textarea name="basics" rows="5" maxlength="8000" placeholder="Conceito, benefícios e limitações da técnica">'+esc(t?.basics||'')+'</textarea></label>'+
    '<p class="sectionhint">Os feitiços seguem o funcionamento básico (p. 197). Benefícios devem ser simples e combinar com a técnica. Limitações podem fortalecê-los (p. 198).</p>'+
    bookColorEditor('technique',t)+bookArtworkEditor('technique',t)+
    '<div class="entryactions"><button class="add">Salvar técnica</button>'+(t?button('techremove',icon('trash')+'Remover técnica','skill-book-quiet',t.id):'')+'</div></form>');
}
function spellHealingEditor(x){
  return '<label class="carrycheck"><input type="checkbox" name="enableTempHeal"'+(x.tempHeal?' checked':'')+'> Cura temporária · somente PV temporários</label>'+
    '<fieldset class="form" data-temp-heal'+(x.tempHeal?'':' hidden disabled')+'><legend>Cura temporária</legend>'+
    '<p class="sectionhint">'+tempHealingHint+' A rolagem desconta o custo do feitiço em PE.</p>'+healingFields(x.tempHeal||{})+'</fieldset>';
}
function spellForm(id,requestedKind='active'){
  const a=c(),found=id?locateSpell(a,id):null;
  const creatingVariant=requestedKind==='variant',copy=requestedKind==='copy',t=found?.technique||techActive(a);
  if(!t||(id&&!found))return;
  if(creatingVariant&&(found?.kind!=='active'||spellLevel(found.spell.level)>=5))return;
  if(copy&&!['active','passive'].includes(found?.kind))return;
  if(requestedKind==='maximum'&&t.maximumSpell)return;
  const base=creatingVariant?found.spell:found?.base;
  const x=creatingVariant?{...base,id:'',name:base.name.slice(0,85)+' · Variante',level:spellLevel(base.level)+1}:
    copy?{...found.spell,id:'',name:found.spell.name.slice(0,90)+' · Cópia',signature:false}:found?.spell||{};
  const kind=creatingVariant?'variant':found?.kind||requestedKind,passive=kind==='passive',maximum=kind==='maximum';
  if(maximum){const error=maximumAccessError(a);if(error){notify(error);return}}
  const acc=spellAccess(a),lv=spellLevel(x.level),choices=base?spellLevels.filter(n=>n>spellLevel(base.level)):spellLevels;
  const pricing=spellEntryPricing(a,kind,lv,x.signature,base),hint=spellPricingHint(pricing);
  const label={active:'feitiço',variant:'feitiço variante',passive:'feitiço passivo',maximum:'técnica máxima'}[kind];
  const context=base?'<p class="sectionhint">Variante de <b>'+esc(base.name)+'</b> · nível '+spellLevel(base.level)+'. Revise os efeitos e os dados para o novo nível.</p>':
    maximum?'<p class="sectionhint">Recarga de '+maximumCooldown(a)+' rodadas.</p>':'';
  openModal((x.id?'Editar ':'Adicionar ')+label,'<form class="form" id="spellform" data-id="'+esc(x.id||'')+'" data-technique="'+esc(t.id)+'" data-kind="'+kind+'" data-base="'+esc(base?.id||'')+'">'+context+field('Nome','name',x.name||'','text','required maxlength="100"')+
    '<div class="fgrid">'+(maximum?'':'<label>Nível do feitiço<select name="level">'+choices.map(n=>'<option value="'+n+'" '+(n===lv?'selected':'')+'>Nível '+n+(n>acc?' (acima do seu acesso)':'')+'</option>').join('')+'</select></label>')+
    field(passive?'Redução de PE máximo':'Custo automático (PE)','cost',pricing.cost,'number','readonly aria-describedby="spell-pricing"')+
    (passive?'':field('Alcance','range',x.range||'','text','maxlength="60"')+field('Ação','action',x.action||'','text','maxlength="60"'))+'</div>'+
    (kind==='active'&&a.origin==='Inato'?'<label class="carrycheck"><input type="checkbox" name="signature" '+(x.signature?'checked':'')+'> Marca Registrada (−1 PE)</label>':'')+
    '<p class="sectionhint" id="spell-pricing"'+(hint?'':' hidden')+'>'+esc(hint)+'</p>'+
    '<label>Descrição e efeitos<textarea name="description" maxlength="6000">'+esc(x.description||'')+'</textarea></label>'+
    bookDisclosure('Outros detalhes','<div class="fgrid">'+spellExtraFields.map(([key,label])=>field(label,key,x[key]||'','text','maxlength="160"')).join('')+'</div>')+
    (maximum?bookColorEditor('maximum',x)+bookArtworkEditor('maximum',x):'')+
    (passive?'':spellRollEditor(a,x)+spellHealingEditor(x))+'<p class="spell-form-error" role="alert"></p><button class="add">Salvar</button></form>');
  const f=$('#spellform');if(!passive&&!x.attack)f.elements.attackAttr.value=techAttr(a,t);
}
function techSave(){reconcile(c());save()}
document.addEventListener('change',e=>{
  const f=e.target.form;
  if(f?.id==='spellform'&&['level','signature'].includes(e.target.name)){
    const a=c(),base=f.dataset.base?findSpell(a,f.dataset.base):null;
    const pricing=spellEntryPricing(a,f.dataset.kind,f.elements.level.value,f.elements.signature?.checked,base);
    const hint=f.querySelector('#spell-pricing');
    f.elements.cost.value=pricing.cost;
    hint.textContent=spellPricingHint(pricing);
    hint.hidden=!hint.textContent;
  }
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='techtab'){techTab=v;domainTabFor=null;render();focusSelectedTechTab()}
  if(act==='techdomain'&&a&&hasDomainTab(a)){selectDomainTab(a);render();focusSelectedTechTab()}
  if(act==='technew'&&a&&!Rules.isRestricted(a))techniqueForm(a);
  if(act==='techedit'&&a&&!Rules.isRestricted(a)){
    const t=techList(a).find(x=>x.id===v);if(t)techniqueForm(a,t);
  }
  if(act==='techremove'){const t=techList(a).find(x=>x.id===v);if(t)openModal('Remover técnica','<p>Remover '+esc(t.name||'esta técnica')+(t.spells?.length?' e os '+t.spells.length+' feitiços dela':'')+'? Isso não pode ser desfeito.</p><div class="entryactions">'+button('close','Voltar')+button('techconfirm','Remover técnica','add',t.id)+'</div>')}
  if(act==='techconfirm'){a.techniques=techList(a).filter(x=>x.id!==v);techTab=null;domainTabFor=null;techSave();dialog.close();render();notify('Técnica removida')}
  if(act==='spellnew'||act==='spelledit')spellForm(v);
  if(act==='spellcopy')spellForm(v,'copy');
  if(act==='spellvariant')spellForm(v,'variant');
  if(act==='spellpassive')spellForm('','passive');
  if(act==='spellmaximum')spellForm('','maximum');
  if(act==='spellfavorite'){
    const found=locateSpell(a,v);if(found?.kind!=='maximum'||maximumAccessError(a))return;
    const entry=found.spell,wasOpen=Boolean(document.querySelector('[data-book-special]')?.open);
    if(entry.favorite)delete entry.favorite;else entry.favorite=true;
    save();render();const special=document.querySelector('[data-book-special]');if(special)special.open=wasOpen;
    document.querySelector('[data-act="spellfavorite"]')?.focus?.({preventScroll:true});
  }
  if(act==='spellremove'){
    const x=findSpell(a,v);
    if(x)openModal('Remover feitiço','<p>Retirar '+esc(x.name)+' desta técnica?'+(x.variants?.length?' As variantes vinculadas também serão removidas.':'')+'</p>'+
      '<div class="entryactions">'+button('close','Voltar')+button('spellconfirm','Remover','add',x.id)+'</div>');
  }
  if(act==='spellconfirm'){
    const found=locateSpell(a,v);if(!found)return;
    const {technique,kind,base}=found;
    if(kind==='maximum')delete technique.maximumSpell;
    else if(base)base.variants=base.variants.filter(x=>x.id!==v);
    else technique.spells=technique.spells.filter(x=>x.id!==v);
    techSave();dialog.close();render();
  }
});
document.addEventListener('keydown',e=>{
  const tab=e.target.closest?.('#tech-tablist [role="tab"],#martial-tablist [role="tab"]');
  if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')],index=tabs.indexOf(tab);
  const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
  e.preventDefault();tabs[next].click();
});
document.addEventListener('submit',e=>{
  if(e.target.id==='techform'){
    e.preventDefault();const a=c(),f=e.target;if(!a||Rules.isRestricted(a)||bookArtworkPending(f))return;
    const d=Object.fromEntries(new FormData(f)),list=techList(a),old=list.find(t=>t.id===f.dataset.id);
    const name=String(d.name||'').trim().slice(0,80);
    if(!name||!Object.hasOwn(Rules.attrs,d.attr)||(f.dataset.id&&!old))return;
    const entry={name,attr:d.attr,basics:String(d.basics||'').trim().slice(0,8000)};
    const t=old||{id:uid(),spells:[]};Object.assign(t,entry);if(!old)list.push(t);
    bookStoreColor(t,d.themeColor,'technique');
    bookStoreArtwork(f,t,d);
    techTab=t.id;domainTabFor=null;techSave();dialog.close();render();focusSelectedTechTab();return;
  }
  const f=e.target;if(f.id!=='spellform')return;e.preventDefault();
  const a=c();if(Rules.isRestricted(a))return;
  const t=techList(a).find(item=>item.id===f.dataset.technique);if(!t)return;
  const found=f.dataset.id?techniqueSpells(t).find(x=>x.spell.id===f.dataset.id):null;
  if(f.dataset.id&&!found){notify('Este feitiço não está mais nesta técnica.');return}
  const kind=found?.kind||f.dataset.kind||'active';
  const old=found?.spell,base=found?.base||(kind==='variant'?t.spells?.find(x=>x.id===f.dataset.base&&x.kind!=='passive'):null);
  const fail=message=>{f.querySelector('.spell-form-error').textContent=message};
  const d=Object.fromEntries(new FormData(f)),level=spellLevel(d.level);
  const entry={name:(d.name||'').trim(),range:(d.range||'').trim(),action:(d.action||'').trim(),description:(d.description||'').trim()};
  if(!entry.name)return;
  for(const [key] of spellExtraFields)if(typeof d[key]==='string'&&(d[key].trim()||old?.[key]))entry[key]=d[key].trim().slice(0,160);
  if(kind==='variant'&&(!base||!String(d.level??'').trim()||!spellLevels.includes(Number(d.level))||level<=spellLevel(base.level))){
    fail('Escolha um nível superior ao do feitiço-base, até o nível 5.');return;
  }
  if(old?.variants?.some(variant=>spellLevel(variant.level)<=level)){
    fail('Ajuste as variantes antes de elevar este feitiço ao mesmo nível ou acima delas.');return;
  }
  if(kind==='maximum'){
    if(bookArtworkPending(f))return;
    const error=maximumAccessError(a);
    if(error){fail(error);return}
    if(!old&&t.maximumSpell){fail('Esta técnica já tem uma Técnica Máxima.');return}
  }
  if(kind!=='maximum')entry.level=level;
  if(kind==='passive')entry.kind='passive';
  else{
    if(d.enableTempHeal){
      try{entry.tempHeal=readHealingFields(d)}catch(err){fail(err.message);return}
      if(entry.tempHeal.formula.length>160){fail('Use até 160 caracteres na fórmula de cura.');return}
    }else if(old?.tempHeal)entry.tempHeal=null;
    try{entry.attack=f.elements.enableAttack?.checked?formAttack(f,true):null}catch(err){f.querySelector('.attackerror').textContent=err.message;return}
    if(kind==='active')entry.signature=a.origin==='Inato'&&!!f.elements.signature?.checked;
    entry.cost=spellEntryPricing(a,kind,level,entry.signature,base).cost;
  }
  if(entry.signature)for(const technique of techList(a))for(const spell of technique.spells||[]){
    if(spell!==old&&spell.signature){spell.signature=false;spell.cost=spellCost(a,spell.level,false)}
  }
  const id=old?.id||uid();
  if(old)Object.assign(old,entry);
  else if(kind==='maximum')t.maximumSpell={...entry,id};
  else if(base)(base.variants??=[]).push({...entry,id});
  else (t.spells??=[]).push({...entry,id});
  if(kind==='maximum'){bookStoreColor(t.maximumSpell,d.themeColor,'maximum');bookStoreArtwork(f,t.maximumSpell,d)}
  techSave();dialog.close();render();notify('Feitiço salvo');
  bookJumpTo(id);
});
