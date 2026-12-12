const pageNames={registro:'Registro',equipamentos:'Equipamentos',tecnica:'Técnica',dominio:'Técnica',marcial:'Técnica marcial',invocacoes:'Invocações'};
function characterPage(){
  if(!state.sheets.length)return '';
  const [slug,id]=location.hash.slice(1).split('/');
  if(!Object.hasOwn(pageNames,slug))return '';
  if(id&&state.active!==id){if(!state.sheets.some(a=>a.id===id))return '';state.active=id;lastRoll=null;save()}
  return Rules.isRestricted(c())&&['tecnica','dominio'].includes(slug)?pageNames.marcial:pageNames[slug];
}
function pageLink(a,slug,label,cls='btn pagelink'){return '<a class="'+cls+'" href="#'+slug+'/'+encodeURIComponent(a.id)+'">'+label+'</a>'}
// Páginas do personagem: a técnica marcial aparece para o Restringido ou com a regra da casa ligada.
function pageLinks(a,current){
  const pages=[['registro','Registro'],['equipamentos','Equipamentos'],...(!Rules.isRestricted(a)?[['tecnica','Técnica']]:[]),
    ...(martialAllowed(a)?[['marcial','Técnica marcial']]:[]),['invocacoes','Invocações']];
  return pages.filter(([slug])=>slug!==current).map(([slug,label])=>pageLink(a,slug,label)).join('');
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
  const status=used>max?'Acima do máximo':over?'Sobrecarregado':'Dentro do limite';
  return panel(title('layers','Capacidade de carga')+'<div class="loadsummary"><b>'+fmt(used)+' <small>/ '+fmt(limit)+' espaços</small></b><span class="tag">'+status+'</span></div><div class="track"><i style="width:'+Math.min(100,used/Math.max(1,limit)*100)+'%"></i></div>'+stat('FOR','Modificador de Força',sign(Rules.mod(a.attrs.FOR)))+stat('layers','Máximo com sobrecarga',fmt(max)+' espaços')+'<p class="sectionhint">Deslocamento atual: '+fmt(movement(a,load))+' m. Acima do limite de 8 + 2 × modificador de Força, a CA cai em 5 e o deslocamento diminui 4,5 m. Livro, p. 129.</p>');
}
const domainAllowed=a=>!Rules.isRestricted(a)&&Number(a?.level)>=8&&techList(a).length>0;
const domainEffectLimit=4;
const domainGuaranteed=domain=>domain.guaranteed??{description:domain.effect||''};
const domainFieldIcons={cost:'bolt',area:'layers',duration:'clock'};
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
  if(!domainAllowed(a))return '';
  const all=a.domains||[],x=all[0];
  if(!x)return '';
  const archive=all.length>1?'<details class="domain-archive"><summary>Registros anteriores ('+(all.length-1)+')</summary>'+
    all.slice(1).map(y=>'<details><summary>'+esc(y.name||'Expansão sem nome')+'</summary><div class="domain-content">'+domainDetails(y)+'</div></details>').join('')+'</details>':'';
  return '<article class="panel domain-card"><div class="domain-hero">'+
    '<div class="domain-heading"><p class="domain-kicker">'+icon('layers')+'Expansão de domínio</p><h2>'+esc(x.name||'Expansão sem nome')+'</h2></div>'+
    button('domainedit',icon('edit')+'Editar expansão','btn domain-edit')+'</div>'+
    '<div class="domain-content">'+domainDetails(x)+archive+'</div></article>';
}
function domainEffectFields(prefix,effect={}){
  return field('Nome',prefix+'Name',effect.name||'','text','maxlength="100"')+
    '<label>Descrição<textarea name="'+prefix+'Description" maxlength="6000">'+esc(effect.description)+'</textarea></label>';
}
function domainForm(a){
  if(!domainAllowed(a))return;
  const x=a.domains?.[0]||{};
  openModal(x.name?'Editar expansão':'Adicionar expansão','<form class="form domain-editor" id="domainform">'+
    field('Nome da expansão','name',x.name||'','text','maxlength="100" required')+
    '<div class="domain-editor-meta">'+sections['Expansão de domínio'].fields.map(([k,t])=>field(t,k,x[k]||'','text','maxlength="160"')).join('')+'</div>'+
    '<label>Descrição do domínio<textarea name="description" maxlength="6000">'+esc(x.description)+'</textarea></label>'+
    '<fieldset class="domain-editor-effects"><legend>Efeitos opcionais</legend><div class="form topgap">'+
    Array.from({length:domainEffectLimit},(_,index)=>{
      const effect=x.effects?.[index]||{};
      return '<details'+(effect.name||effect.description?' open':'')+'><summary>'+esc(effect.name||'Efeito '+(index+1))+'</summary>'+
        '<div class="form topgap">'+domainEffectFields('effect'+index,effect)+'</div></details>';
    }).join('')+'</div></fieldset>'+
    '<fieldset class="domain-editor-guaranteed"><legend>Acerto garantido</legend><div class="form topgap">'+domainEffectFields('guaranteed',domainGuaranteed(x))+'</div></fieldset>'+
    '<button class="add">Salvar expansão</button></form>');
}
document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='domainform')return;e.preventDefault();const a=c();if(!domainAllowed(a))return;
  const data=Object.fromEntries(new FormData(f)),value=k=>String(data[k]||'').trim();
  if(!value('name'))return;
  const effect=prefix=>({name:value(prefix+'Name'),description:value(prefix+'Description')});
  const rows=a.domains||[],record={...rows[0],id:rows[0]?.id||uid(),name:value('name'),description:value('description'),
    cost:value('cost'),area:value('area'),duration:value('duration'),
    effects:Array.from({length:domainEffectLimit},(_,index)=>effect('effect'+index)),guaranteed:effect('guaranteed')};
  delete record.effect;
  rows[0]=record;a.domains=rows;selectDomainTab(a);save();dialog.close();render();focusSelectedTechTab();notify('Expansão salva');
});
function renderCharacterPage(a,page){
  if(page==='Registro')return renderRegistry(a);
  if(page==='Técnica marcial')return renderMartialPage(a);
  if(page==='Invocações')return renderSummonsPage(a);
  if(page==='Técnica')return renderTechniquePage(a);
  const gear=page==='Equipamentos',heading=gear?'Equipamentos':'Técnica';
  $('#main').innerHTML='<div class="intro"><div><div class="eyebrow">'+esc(a.name)+'</div><h1>'+heading+'</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,gear?'equipamentos':'tecnica')+'</div></div><div class="booklayout"><div class="col">'+loadPanel(a)+wornPanel(a)+'</div><div class="col"><section class="panel pad">'+sectionBody(a,page)+'</section></div></div>';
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
  const soulBase=soulBonuses?fixedSoulLimit(soulBonuses):Math.max(1,base.pv+(Number(a.soulAdjust)||0)+buffSum(primary,'soulmax'));
  const {max:soul,value:soulCurrent}=soulBounds(a,soulBase);
  const soulCondition=soulStatus(soulCurrent,soul);
  const fragile=soulCondition.conds.includes('Fragilizado'),{shield,uniform}=wornGear(a);
  const shieldRd=fragile||!shield?0:shieldStats(shield).rd;
  const armorRd=fragile||!uniform?0:uniformStats(uniform).rd;
  const rdBonus=fragile?0:buffSum(a,'rd');
  return {...r,defense:r.defense-load.defensePenalty+armorDefense(a),soul,soulBonuses,soulStatus:soulCondition,
    pv:Math.max(0,pool.pv-(a.soulWound||0)),pe:Math.max(0,pool.pe-(Rules.isRestricted(primary)?0:passiveSpellReduction(primary))),
    resourceLabel:pool.resourceLabel,stamina:pool.stamina,
    rd:shieldRd+armorRd+rdBonus,shieldRd,armorRd,rdBonus,fragile,
    attention:10+skillTotal(a,'Percepção')+buffSum(a,'attention'),
    movement:movement(a,load),movementPenalty:load.movementPenalty,initiative:Rules.mod(e.attrs?.DES)+buffSum(a,'initiative')};
}
let cardTimer,scrambleTimer,kokusenAnimation;
// Linhas de foco de mangá atrás do resultado; raios no crítico natural; rachadura no desastre.
const burstLines=(()=>{let d='';for(let i=0;i<52;i++){const ang=i/52*Math.PI*2+(i%5)*.013,inner=24+(i*37%13)*2.6,outer=150,w=i%4?1:2.1,ca=Math.cos(ang),sa=Math.sin(ang),k=.6,ox=100+ca*outer,oy=60+sa*outer*k,ix=100+ca*inner,iy=60+sa*inner*k,px=-sa*w,py=ca*w;d+='M'+(ox+px).toFixed(1)+' '+(oy+py).toFixed(1)+'L'+ix.toFixed(1)+' '+iy.toFixed(1)+'L'+(ox-px).toFixed(1)+' '+(oy-py).toFixed(1)+'Z'}return '<svg class="burst" viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="'+d+'"/></svg>'})();
const boltSvg='<svg class="bolts" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true"><path d="M2 16 40 38 30 44 74 64 62 70 104 92"/><path d="M198 8 162 32 174 38 132 56 144 62 104 82"/><path d="M196 114 156 90 164 84 128 72"/><path d="M6 108 46 88 38 82 76 66"/></svg>';
const crackSvg='<svg class="crack" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true"><path d="M118 0 108 26 120 38 100 60 112 72 96 120"/><path d="M108 26 92 30M100 60 82 58M112 72 128 80"/></svg>';
function rollTone(h){if(h?.kokusen)return 'kokusen';if(!h?.face||(h.sides&&h.sides!==20))return '';if(h.face===20)return 'crit';if(h.face===1)return 'fumble';if(h.critFrom&&h.face>=h.critFrom)return 'critrange';return ''}
function showRoll(a,h){
  const card=$('#rollcard'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches,tone=rollTone(h);
  clearTimeout(cardTimer);clearInterval(scrambleTimer);
  kokusenAnimation?.cancel();
  card.hidden=false;card.className='';void card.offsetWidth;
  const tag=tone==='kokusen'?'Kokusen':tone==='crit'?'Crítico natural':tone==='fumble'?'Desastre':tone==='critrange'?'Margem de crítico':'';
  card.innerHTML=burstLines+(['crit','kokusen'].includes(tone)?boltSvg:'')+(tone==='fumble'?crackSvg:'')+button('dismissroll',icon('x'),'dismiss','','Fechar resultado')+
    (a?'<div class="rollwho">'+esc(a.name)+' rolou</div>':'')+'<h3>'+esc(h.name)+'</h3><div class="rollface"><span class="rolldie" aria-hidden="true">'+resultDie(h.sides,h.face)+'</span><strong class="rollnum" aria-hidden="true">'+esc(h.total)+'</strong></div>'+
    (tag?'<div class="rolltag">'+tag+'</div>':'')+'<div class="formula">'+esc(h.expr)+'</div><span class="sr-only">Total '+esc(h.total)+'</span>';
  card.classList.add('rolling');if(tone)card.classList.add(tone);
  const num=card.querySelector('.rollnum'),face=card.querySelector('.die-face'),land=()=>{
    num.textContent=h.total;if(face)face.textContent=h.face;card.classList.add('landed');
    if(tone==='kokusen'&&!calm)kokusenAnimation=card.animate?.([
      {transform:'scale(.96)',filter:'brightness(.65)'},
      {transform:'translateX(5px) scale(1.025)',filter:'brightness(1.55)',offset:.23},
      {transform:'translateX(-3px) scale(1.01)',offset:.43},
      {transform:'translateX(0) scale(1)',filter:'brightness(1)'}
    ],{duration:700,easing:'ease-out'});
  };
  if(tone==='kokusen')card.classList.add('crit');
  if(calm)land();else{
    const sides=h.sides||0,lo=sides?h.total-h.face+1:Math.max(0,Math.floor(h.total*.5)),hi=sides?h.total-h.face+sides:Math.ceil(h.total*1.5)+3;
    let n=0;scrambleTimer=setInterval(()=>{num.textContent=lo+Math.floor(Math.random()*(hi-lo+1));if(face)face.textContent=1+Math.floor(Math.random()*(sides||20));if(++n>=12){clearInterval(scrambleTimer);land()}},45);
  }
  cardTimer=setTimeout(()=>card.hidden=true,tone?11000:8000);
}
$('#rollcard').addEventListener('mouseenter',()=>clearTimeout(cardTimer));
$('#rollcard').addEventListener('mouseleave',()=>{clearTimeout(cardTimer);cardTimer=setTimeout(()=>$('#rollcard').hidden=true,4000)});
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
  if(act==='entryconfirm'){const k=sections[characterPage()].key;c()[k]=c()[k].filter(x=>x.id!==b.dataset.v);save();dialog.close();render()}
});
document.addEventListener('input',e=>{
  if(e.target.id!=='entrysearch')return;
  const q=fold(e.target.value.trim()),rows=[...document.querySelectorAll('.entryrow')];
  rows.forEach(el=>el.hidden=!fold(el.dataset.name).includes(q));document.querySelectorAll('.gearsection').forEach(sec=>sec.hidden=![...sec.querySelectorAll('.entryrow')].some(el=>!el.hidden));$('#nomatch').hidden=!rows.length||rows.some(el=>!el.hidden);
});

