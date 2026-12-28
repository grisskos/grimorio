const pageNames={registro:'Registro',equipamentos:'Equipamentos',tecnica:'Técnica',dominio:'Técnica',marcial:'Técnica marcial',invocacoes:'Invocações'};
function characterPage(){
  if(!state.sheets.length)return '';
  const [slug,id]=location.hash.slice(1).split('/');
  if(!Object.hasOwn(pageNames,slug))return '';
  if(id&&state.active!==id){if(!state.sheets.some(a=>a.id===id))return '';state.active=id;lastRoll=null;save()}
  return Rules.isRestricted(c())&&['tecnica','dominio'].includes(slug)?pageNames.marcial:pageNames[slug];
}
// Páginas do personagem: a técnica marcial aparece para o Restringido ou com a regra da casa ligada.
function pageLinks(a,current='ficha'){
  const pages=[['ficha','Visão geral'],['registro','Registro'],['equipamentos','Equipamentos'],...(!Rules.isRestricted(a)?[['tecnica','Técnica']]:[]),
    ...(martialAllowed(a)?[['marcial','Técnica marcial']]:[]),['invocacoes','Invocações']];
  return pages.map(([slug,label])=>'<a class="pagelink" href="#'+(slug==='ficha'?slug:slug+'/'+encodeURIComponent(a.id))+'"'+
    (slug===current?' aria-current="page"':'')+'>'+label+'</a>').join('');
}
const fmt=v=>Number(v).toLocaleString('pt-BR',{maximumFractionDigits:2});
function inventory(a){
  const limit=Math.max(0,8+2*Rules.mod(a.attrs.FOR));
  const used=(a.gear||[]).reduce((sum,x)=>sum+(x.carried===false?0:Number(x.qty??1)*Number(x.slots??1)),0);
  const overloaded=used>limit;
  return {used,limit,max:limit*2,overloaded,defensePenalty:overloaded?5:0,movementPenalty:overloaded?4.5:0};
}
function loadPanel(a){
  const load=inventory(a),{used,limit,max,overloaded:over}=load;
  const status=used>max?'Acima do máximo':over?'Sobrecarregado':'Dentro do limite',tone=used>max?'over':over?'heavy':'normal';
  const fill=max?Math.min(100,Math.max(0,used/max*100)):used>0?100:0;
  return '<section class="panel pad arsenal-load" data-load="'+tone+'"><h2>Capacidade de carga</h2><div class="arsenal-load-total"><strong>'+fmt(used)+'</strong><span>espaços utilizados</span></div>'+
    '<p class="arsenal-load-state">'+status+'</p><div class="arsenal-meter" aria-hidden="true"><span style="width:'+fill+'%"></span><i></i></div>'+
    '<div class="arsenal-meter-labels"><span>0</span><span>'+fmt(limit)+' normal</span><span>'+fmt(max)+' máximo</span></div><dl class="arsenal-readouts">'+
    [['Espaços livres',fmt(Math.max(0,limit-used))],['Força',sign(Rules.mod(a.attrs.FOR))],['Deslocamento',fmt(movement(a,load))+' m'],
      ...(over?[['Penalidade de CA',sign(-load.defensePenalty)],['Penalidade de deslocamento',fmt(-load.movementPenalty)+' m']]:[])].map(([label,value])=>
      '<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
    bookDisclosure('Regra de carga','<p class="sectionhint">A capacidade normal é 8 + 2 × modificador de Força. O máximo é o dobro. Acima da capacidade normal, a CA cai em 5 e o deslocamento diminui 4,5 m (p. 129).</p>')+'</section>';
}
const domainStages=['incomplete','complete','barrierless'];
const domainStage=x=>domainStages.includes(x?.stage)?x.stage:'incomplete';
const domainAllowed=a=>techList(a).length>0&&domainStages.some(stage=>techniqueUnlock(a,stage).allowed);
const domainEffectLimit=4;
const domainGuaranteed=domain=>domain.guaranteed??{description:domain.effect||''};
const domainFieldIcons={cost:'bolt',area:'layers',duration:'clock'};
const domainGeometry='<svg class="skill-book-domain-geometry" viewBox="0 0 400 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">'+
  '<g transform="translate(285 120)"><circle r="28"/><circle r="56"/><circle r="84"/><circle r="111" stroke-dasharray="2 6"/>'+
  '<path d="M0-96 83 48h-166zM0 96l-83-48 83-48 83 48zM-111 0h20m182 0h20M0-120v16m0 208v16"/></g></svg>';
function domainDetails(domain){
  const meta=sections['Expansão de domínio'].fields.filter(([key])=>domain[key])
    .map(([key,label])=>'<div><dt>'+icon(domainFieldIcons[key])+esc(label)+'</dt><dd>'+esc(domain[key])+'</dd></div>').join('');
  const effects=(domain.effects||[]).slice(0,domainEffectLimit).map((effect,index)=>{
    if(!effect?.name&&!effect?.description)return '';
    return '<li class="domain-effect">'+icon('sparkles')+'<div><h4>'+esc(effect.name||'Efeito '+(index+1))+'</h4>'+
      (effect.description?'<p class="domain-prose">'+esc(effect.description)+'</p>':'')+'</div></li>';
  }).join('');
  const guaranteed=domainGuaranteed(domain);
  return (meta?'<dl class="domain-metrics">'+meta+'</dl>':'')+
    (domain.description?'<section class="domain-description"><h3>Descrição</h3><p class="domain-prose">'+esc(domain.description)+'</p></section>':'')+
    (effects?'<section class="domain-effects"><h3>Efeitos</h3><ul>'+effects+'</ul></section>':'')+
    (guaranteed.name||guaranteed.description?'<section class="domain-guaranteed">'+
      '<div class="domain-guaranteed-label">'+icon('target')+'<h3>Acerto garantido</h3></div>'+
      (guaranteed.name?'<h4>'+esc(guaranteed.name)+'</h4>':'')+
      (guaranteed.description?'<p class="domain-prose">'+esc(guaranteed.description)+'</p>':'')+'</section>':'');
}
function domainPanel(a){
  const all=a.domains||[],x=all[0];
  if(!x)return '';
  const stage=domainStage(x),access=techniqueUnlock(a,stage);
  const archive=all.length>1?bookDisclosure('Registros anteriores ('+(all.length-1)+')',
    all.slice(1).map(y=>bookDisclosure(y.name||'Expansão sem nome','<div class="domain-content">'+domainDetails(y)+'</div>')).join(''),'domain-archive'):'';
  return '<article class="panel domain-card" data-book-kind="domain"'+bookColorStyle('domain',x)+'><div class="skill-book-banner">'+
    (bookCoverArt(x)||domainGeometry)+'<div class="skill-book-mark">'+bookSymbol('domain',x)+'</div><div class="skill-book-identity"><p class="skill-book-label">Expansão de domínio</p><h2>'+esc(x.name||'Expansão sem nome')+'</h2></div>'+
    (domainAllowed(a)?button('domainedit',icon('edit')+'Editar expansão','skill-book-quiet'):'')+'</div>'+
    '<div class="domain-content"><p class="sectionhint">'+esc(techniqueUnlocks[stage].label)+' · '+esc(access.message)+'</p>'+domainDetails(x)+archive+'</div></article>';
}
function domainEffectFields(prefix,effect={}){
  return field('Nome',prefix+'Name',effect.name||'','text','maxlength="100"')+
    '<label>Descrição<textarea name="'+prefix+'Description" maxlength="6000">'+esc(effect.description)+'</textarea></label>';
}
function domainForm(a){
  if(!domainAllowed(a))return;
  const x=a.domains?.[0]||{};
  openModal(x.name?'Editar expansão':'Adicionar expansão','<form class="form domain-editor" id="domainform">'+
    '<label>Estágio<select name="stage">'+domainStages.map(stage=>{
      const access=techniqueUnlock(a,stage);return '<option value="'+stage+'"'+(stage===domainStage(x)?' selected':'')+(access.allowed?'':' disabled')+'>'+esc(techniqueUnlocks[stage].label+(access.allowed?'':' · bloqueado'))+'</option>';
    }).join('')+'</select></label><p class="sectionhint">'+domainStages.map(stage=>esc(techniqueUnlocks[stage].label+' · '+techniqueUnlock(a,stage).message)).join('<br>')+'</p>'+
    field('Nome da expansão','name',x.name||'','text','maxlength="100" required')+
    '<div class="domain-editor-meta">'+sections['Expansão de domínio'].fields.map(([k,t])=>field(t,k,x[k]||'','text','maxlength="160"')).join('')+'</div>'+
    '<label>Descrição do domínio<textarea name="description" maxlength="6000">'+esc(x.description)+'</textarea></label>'+
    bookColorEditor('domain',x)+bookArtworkEditor('domain',x)+
    '<fieldset class="domain-editor-effects"><legend>Efeitos opcionais</legend><div class="form topgap">'+
    Array.from({length:domainEffectLimit},(_,index)=>{
      const effect=x.effects?.[index]||{};
      return '<details class="skill-book-disclosure"'+(effect.name||effect.description?' open':'')+'><summary><span>'+esc(effect.name||'Efeito '+(index+1))+'</span>'+bookExpandMark()+'</summary>'+
        '<div class="form topgap">'+domainEffectFields('effect'+index,effect)+'</div></details>';
    }).join('')+'</div></fieldset>'+
    '<fieldset class="domain-editor-guaranteed"><legend>Acerto garantido</legend><div class="form topgap">'+domainEffectFields('guaranteed',domainGuaranteed(x))+'</div></fieldset>'+
    '<button class="add">Salvar expansão</button></form>');
}
document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='domainform')return;e.preventDefault();const a=c();if(!domainAllowed(a)||bookArtworkPending(f))return;
  const data=Object.fromEntries(new FormData(f)),value=k=>String(data[k]||'').trim();
  const stage=value('stage')||domainStage(a.domains?.[0]);
  if(!value('name'))return;
  if(!domainStages.includes(stage)||!techniqueUnlock(a,stage).allowed){notify('Escolha um estágio de expansão disponível.');return}
  const effect=prefix=>({name:value(prefix+'Name'),description:value(prefix+'Description')});
  const rows=a.domains||[],record={...rows[0],id:rows[0]?.id||uid(),name:value('name'),description:value('description'),
    stage,cost:value('cost'),area:value('area'),duration:value('duration'),
    effects:Array.from({length:domainEffectLimit},(_,index)=>effect('effect'+index)),guaranteed:effect('guaranteed')};
  delete record.effect;
  bookStoreColor(record,data.themeColor,'domain');
  bookStoreArtwork(f,record,data);
  rows[0]=record;a.domains=rows;selectDomainTab(a);save();dialog.close();render();focusSelectedTechTab();notify('Expansão salva');
});
function renderCharacterPage(a,page){
  if(page==='Registro')return renderRegistry(a);
  if(page==='Técnica marcial')return renderMartialPage(a);
  if(page==='Invocações')return renderSummonsPage(a);
  if(page==='Técnica')return renderTechniquePage(a);
  if(page==='Equipamentos')return renderArsenal(a);
}
window.addEventListener('hashchange',()=>{
  if(gmEdit?.inlineRelations){gmExit();return}
  if(gmView)return;
  dialog.close();
  const destination=takeSheetDestination(location.hash);
  if(destination){prepareSheetDestination(destination);render();revealSheetEntry(destination.key);return}
  const keepBuff=buffEditing&&tab==='Buffs';
  if(!keepBuff)tab='Habilidades';
  inlineKey=null;render();
  if(keepBuff){const f=$('#buffform');f?.scrollIntoView({block:'center'});f?.elements.name.focus({preventScroll:true})}
  else window.scrollTo(0,0);
});
function liveResources(a){
  const e=eff(a),r=Rules.resources(e),load=inventory(a);
  const primary=primaryCoreSheet(a),primaryEffective=primary===a?e:eff(primary);
  const pool=primary===a?r:Rules.resources(primaryEffective);
  const base=primaryEffective===primary?pool:Rules.resources(primary);
  const soulBonuses=house(a,'lockedSoul')?legendarySoulEffects(primary):null;
  const soulBase=soulBonuses?fixedSoulLimit(soulBonuses,a):Math.max(1,base.pv+(Number(a.soulAdjust)||0)+buffSum(primary,'soulmax'));
  const {max:soul,value:soulCurrent}=soulBounds(a,soulBase);
  const soulCondition=soulStatus(soulCurrent,soul);
  const fragile=soulCondition.conds.includes('Fragilizado'),{shield,uniforms}=wornGear(a);
  const shieldRd=fragile||!shield?0:shieldStats(shield).rd;
  const armorRd=fragile?0:uniforms.reduce((n,x)=>n+uniformStats(x,a).rd,0);
  const rdBonus=fragile?0:buffSum(a,'rd');
  return {...r,defense:r.defense-load.defensePenalty+armorDefense(a),soul,soulBonuses,soulStatus:soulCondition,
    pv:Math.max(0,pool.pv-(a.soulWound||0)),pe:Math.max(0,pool.pe-(Rules.isRestricted(primary)?0:passiveSpellReduction(primary))),
    resourceLabel:pool.resourceLabel,stamina:pool.stamina,
    rd:shieldRd+armorRd+rdBonus,shieldRd,armorRd,rdBonus,fragile,
    attention:10+skillTotal(a,'Percepção')+buffSum(a,'attention'),
    movement:movement(a,load),movementPenalty:load.movementPenalty,initiative:Rules.mod(e.attrs?.DES)+buffSum(a,'initiative')};
}
const sections={
  'Expansão de domínio':{key:'domains',label:'Domínio',add:'Adicionar expansão',icon:'layers',fields:[['cost','Custo em PE'],['area','Área'],['duration','Duração']]},
  'Equipamentos':{key:'gear',label:'Equipamento',add:'Adicionar item',icon:'shield',fields:[['qty','Quantidade'],['slots','Espaços por unidade'],['grade','Grau'],['kind','Categoria'],['effect','Dano ou bônus']]}
};
function sectionBody(a,section){
  if(section==='Equipamentos')return gearBody(a);
  const soul=soulState(a),extra=def=>def.key==='spells'&&soul.cost;
  const def=sections[section],rows=(a[def.key]||[]).map(x=>def.key==='spells'&&x.signature?{...x,cost:spellCost(a,Number(x.level),true)}:x).map(x=>extra(def)&&x.cost!==undefined&&x.cost!==''?{...x,cost:x.cost+' +'+soul.cost+' alma = '+(Number(x.cost)+soul.cost)}:x);
  const head='<h3>'+({'Técnica':'Feitiços','Equipamentos':'Inventário','Expansão de domínio':'Expansões'}[section])+'</h3>';
  return '<div class="skilltools">'+head+button('entrynew',icon('plus')+''+def.add,'add')+'</div>'+(extra(def)?'<p class="rstatus soul">'+esc(soul.label)+': cada habilidade custa +'+soul.cost+' '+costUnit(a)+'.</p>':'')+'<div class="filters"><input id="entrysearch" aria-label="Buscar na lista" placeholder="Buscar '+({'Técnica':'feitiço','Equipamentos':'equipamento','Expansão de domínio':'expansão'}[section])+'"></div><p id="nomatch" class="empty" hidden>Nenhum resultado encontrado.</p>'+ (rows.length?rows.map(x=>'<details class="ability entryrow" data-name="'+esc(x.name.toLocaleLowerCase())+'"><summary><span class="iconbox">'+icon(def.icon)+'</span><strong>'+esc(x.name)+'</strong>'+(section==='Equipamentos'?'<small>'+((x.carried===false)?'Guardado':fmt(Number(x.slots??1)*Number(x.qty??1))+' esp.')+'</small>':'')+'</summary><div class="detail"><div class="entrymeta">'+def.fields.filter(([k])=>x[k]).map(([k,t])=>'<span>'+t+' <b>'+esc(x[k])+'</b></span>').join('')+'</div><p class="entrydesc">'+esc(x.description)+'</p><div class="entryactions">'+(def.key==='spells'&&x.attack?rollControls(x,true):'')+(def.key==='spells'?button('buffnew',icon('sparkles')+'Criar buff','btn','Técnica|'+x.name,'Criar um buff a partir de '+x.name):'')+button('entryedit','Editar','',x.id)+button('entryremove','Remover','',x.id)+'</div></div></details>').join(''):'<p class="empty">'+({'Técnica':'Cadastre os feitiços, custos e efeitos da sua técnica.','Expansão de domínio':'Registre a área, a duração e os efeitos da sua expansão.','Equipamentos':'Adicione as armas, ferramentas e itens que o personagem carrega.'}[section])+'</p>');
}
function entryForm(id){
  if(characterPage()==='Equipamentos')return gearForm(id);
  const def=sections[characterPage()],x=(c()[def.key]||[]).find(o=>o.id===id)||{};
  openModal(x.id?'Editar '+def.label.toLowerCase():def.add,'<form class="form" id="entryform" data-id="'+esc(x.id||'')+'">'+field('Nome','name',x.name||'','text','required maxlength="100"')+'<div class="fgrid">'+def.fields.map(([k,t])=>{if(k==='grade')return select(t,k,['Sem grau','4º grau','3º grau','2º grau','1º grau','Grau especial'],x.grade||'Sem grau');
if(def.key==='spells'&&k==='level')return select(t,k,['1','2','3','4','5'],String(Number(x.level)||1));
if(def.key==='spells'&&k==='cost')return field('Custo automático (PE)',k,spellCost(c(),Number(x.level)>=1&&Number(x.level)<=5?Number(x.level):1,x.signature),'number','readonly');
if(k==='slots')return field(t,k,x.slots??1,'number','min="0" max="999" step="0.5" required');return field(t,k,x[k]??(k==='qty'?1:''),k==='qty'?'number':'text',k==='qty'?'min="1" max="999" required':'maxlength="160"')}).join('')+'</div>'+(def.key==='spells'&&c().origin==='Inato'?'<label class="carrycheck"><input type="checkbox" name="signature" '+(x.signature?'checked':'')+'> Marca Registrada (−1 PE)</label>':'')+(def.key==='gear'?'<label class="carrycheck"><input type="checkbox" name="carried" '+(x.carried!==false?'checked':'')+'> Carregado pelo personagem</label><p class="sectionhint">Padrão 1 espaço · consumível 0,5 · item pesado 2 · arma massiva 4. Itens guardados fora da mochila ficam fora da soma.</p><p id="carryerror" role="alert"></p>':'')+'<label>Descrição e efeitos<textarea name="description" maxlength="6000">'+esc(x.description)+'</textarea></label>'+(def.key==='spells'?spellRollEditor(c(),x):'')+'<button class="add">Salvar</button></form>');
}
document.addEventListener('submit',e=>{
  if(e.target.id!=='entryform')return;e.preventDefault();
  const a=c(),def=sections[characterPage()],f=e.target,entry=Object.fromEntries(new FormData(f));entry.name=entry.name.trim();if(!entry.name)return;
  const rows=a[def.key]||[],existing=rows.find(x=>x.id===f.dataset.id);
  if(def.key==='spells'){
    try{entry.attack=f.elements.enableAttack?.checked?formAttack(f,true):null}catch(err){f.querySelector('.attackerror').textContent=err.message;return}
    for(const k of ['enableAttack','attackAttr','damageAttr','hitExtras','damagePool','effectName','abilityPool','lowRoll','explode'])delete entry[k];
    entry.signature=Boolean(f.elements.signature?.checked);
    if(entry.signature)for(const other of rows)if(other!==existing&&other.signature){other.signature=false;other.cost=spellCost(a,other.level,false)}
    entry.cost=spellCost(a,Number(entry.level),entry.signature);
  }
  if(def.key==='gear'){
    entry.carried=f.elements.carried.checked;entry.slots=Number(entry.slots);entry.qty=Number(entry.qty);
    const old=inventory(a),next=inventory({...a,gear:[...rows.filter(x=>x!==existing),entry]});
    if(next.used>next.max&&next.used>old.used){$('#carryerror').textContent='Carga de '+fmt(next.used)+' espaços acima do máximo de '+fmt(next.max)+'. Reduza a quantidade ou desmarque “Carregado pelo personagem”.';return}
  }
  if(existing)Object.assign(existing,entry);else rows.push({...entry,id:uid()});a[def.key]=rows;save();dialog.close();render();
});
function summary(a){
  const r=liveResources(a),box=(value,max)=>({value:clamp(value,0,max),max});
  const resourceBox=t=>({value:resCurrent(a,t,r),max:r[t],temp:tempOf(a,t)});
  return {id:a.id,name:a.name,kind:a.kind,cls:classLabel(a),level:Number(a.level)||1,ca:r.defense,thumb:thumbOf(a.id)||undefined,
    pv:resourceBox('pv'),pe:resourceBox('pe'),soul:box(r.soulStatus.cur,r.soul),death:a.deathSaves?.dead,
    ...(r.soulBonuses?{soulAbilities:r.soulBonuses.map(x=>x.id)}:{}),
    ...(r.stamina!=null?{stamina:resourceBox('stamina')}:{}),
    energyLabel:r.resourceLabel,history:a.history.filter(Boolean).slice(0,5).map(h=>({...h,expr:String(h.expr??'').slice(0,150)}))};
}
const masterPage=document.body?.dataset?.page==='master';
let permitted=false,authenticated=false,gmView=false,gmLoading=false,gmGeneration=0,gmEdit=null;
function navMode(master){gmView=master;gmGeneration++;document.querySelector('[data-act="sheet"]')?.classList.toggle('active',!master);$('#gmnav').classList.toggle('active',master||masterPage);trackPlayerEncounter();if(!master)trackGmEncounter()}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act;
  if(act==='dice'&&!gmView&&characterPage()){location.hash='ficha';requestAnimationFrame(()=>$('#roller .dicecard')?.scrollIntoView({block:'center'}))}
  if(act==='dismissroll')$('#rollcard').hidden=true;
  if(act==='domainedit')domainForm(c());
  if(act==='entrynew'||act==='entryedit')entryForm(b.dataset.v);
  if(act==='entryremove'){const def=sections[characterPage()],row=c()[def.key].find(x=>x.id===b.dataset.v);openModal('Remover '+def.label.toLowerCase(),'<p>Retirar '+esc(row.name)+' desta ficha?</p><div class="entryactions">'+button('close','Voltar')+button('entryconfirm','Remover','add',row.id)+'</div>')}
  if(act==='entryconfirm'){const k=sections[characterPage()].key,a=c();a[k]=a[k].filter(x=>x.id!==b.dataset.v);if(k==='gear'){syncUniformSlots(a);reconcile(a)};save();dialog.close();render()}
});
document.addEventListener('input',e=>{
  if(e.target.id!=='entrysearch')return;
  const q=fold(e.target.value.trim()),rows=[...document.querySelectorAll('.entryrow')];
  rows.forEach(el=>el.hidden=!fold(el.dataset.name).includes(q));document.querySelectorAll('.gearsection').forEach(sec=>sec.hidden=![...sec.querySelectorAll('.entryrow')].some(el=>!el.hidden));$('#nomatch').hidden=!rows.length||rows.some(el=>!el.hidden);
});

