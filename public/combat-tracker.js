let gmEncounter=null,playerEncounter=null;

function encounterSeconds(view){
  const start=view?.combat?.startsAt;
  return start?Math.max(0,Math.ceil((start-(Date.now()+view.offset))/1000)):0;
}

function setEncounter(view,data){
  const previous=view.combat?.id;
  view.combat=data.combat;view.revision=data.revision??null;
  view.offset=Number(data.serverNow||Date.now())-Date.now();
  if(previous!==view.combat?.id)view.draft=null;
  view.loaded=true;
}

function combatRequest(body){
  return {method:'POST',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},body:JSON.stringify(body)};
}

function gmCombatPanel(view){
  if(!view.loaded)return '<h2>Combate da mesa</h2><p class="sectionhint">'+esc(view.error||'Consultando o combate…')+'</p>';
  const e=view.combat,ready=e?.phase==='initiative',seconds=encounterSeconds(view);
  const error=view.error?'<p class="attackerror" role="status">'+esc(view.error)+'</p>':'';
  if(!e){
    const sheets=gmVisible(),selected=sheets.filter(s=>gmSelected.has(s.key)).length,count=selected||sheets.length;
    const roster=count+(count===1?' ficha':' fichas')+(selected?(count===1?' selecionada':' selecionadas'):(count===1?' vinculada':' vinculadas'));
    return '<div class="encounter-heading"><div><h2>Combate da mesa</h2><p class="sectionhint">'+roster+
      '</p></div>'+button('encounterstart',icon('dice')+'Pedir iniciativa','add')+'</div>'+error;
  }
  const canBegin=e.ready===e.total&&e.total>0&&!e.entries.some(entry=>entry.tiePending);
  const status=ready?e.ready+'/'+e.total+' iniciativas registradas':seconds?'Começa em '+seconds+' s':'Rodada '+e.round+' · Turno '+(e.turn+1)+'/'+e.total;
  const initiativeBtns=button('encounternpc','Adicionar NPC','btn small')+
    '<a class="btn small" target="_blank" rel="noopener" href="/mestre/maldicoes/?table='+encodeURIComponent(view.table)+'">Criaturas</a>'+
    (canBegin?button('encounterbegin','Começar rodada 1','add small'):'');
  const turnBtns=seconds?'':((e.round>1||e.turn>0)?button('encounterprevious','Turno anterior','btn small'):'')+
    button('encounternext','Próximo turno','add small');
  const sheets=new Map(gmVisible().map(sheet=>[sheet.key,sheet]));
  const order=e.entries.map(entry=>{
    const tied=entry.roll&&e.entries.filter(other=>other.roll?.total===entry.roll.total&&other.roll.dex===entry.roll.dex).length>1;
    const current=!ready&&!seconds&&e.current?.id===entry.id;
    const sheet=sheets.get(entry.key),name=sheet?gmName(sheet):entry.name;
    const tags=sheet?gmTags({...sheet,soul:gmSoulSummary(sheet,gmCampaign(entry.key))}):'';
    const latest=sheet?.history?.[0],kokusen=latest&&rollTone(latest)==='kokusen';
    const score=entry.roll?'<strong class="encounter-score">'+esc(entry.roll.total)+'</strong><small>DES '+sign(entry.roll.dex)+'</small>':
      '<span class="encounter-pending">Aguardando</span>';
    const tools=ready?'<div class="encounter-row-actions">'+
      button('encounterscore','Definir','btn quiet small',entry.id,'Definir iniciativa de '+entry.name)+
      (tied?button('encountertie',entry.tie==null?'Desempate':'Posição '+entry.tie,'btn small',entry.id,'Desempate de '+entry.name):'')+
      button('encounterremove',icon('x'),'iconbtn',entry.id,'Retirar '+entry.name+' do combate')+'</div>':'';
    return '<li class="encounter-entry'+(current?' is-current':'')+'"'+(current?' aria-current="step"':'')+'><div class="gm-turn-identity">'+
      (sheet?gmThumb(sheet):'')+'<div class="encounter-entry-name"><b>'+esc(name)+'</b>'+
      (entry.instance?'<a target="_blank" rel="noopener" href="/mestre/maldicoes/?table='+encodeURIComponent(view.table)+'&instance='+encodeURIComponent(entry.instance)+'">'+(entry.hidden?'Oculto · ':'')+'Abrir criatura</a>':entry.npc?'<small>NPC</small>':'')+(current?'<small>Em turno</small>':'')+'</div><div class="encounter-result">'+score+'</div></div>'+
      tags+(kokusen?'<span class="gm-kokusen">KOKUSEN</span>':'')+tools+'</li>';
  }).join('');
  return '<div class="encounter-heading"><div><h2>Combate da mesa</h2><p class="encounter-state" role="status">'+esc(status)+'</p></div><div class="encounter-actions">'+
    (ready?initiativeBtns:turnBtns)+button('encounterend','Encerrar','btn quiet small')+'</div></div>'+error+
    (ready&&e.entries.some(entry=>entry.tiePending)?'<p class="sectionhint">Em empate de total e Destreza, peça nova rolagem e informe as posições do desempate.</p>':'')+
    (order?'<ol class="encounter-order">'+order+'</ol>':'<p class="empty">Adicione um NPC para começar a ordem de iniciativa.</p>');
}

function paintGmEncounter(){
  const el=$('#gmcombat');if(!el)return;
  const view=gmEncounter;
  if(typeof paintGmCombatStatus==='function')paintGmCombatStatus(gmView?view:null);
  if(!view||!gmView){el.hidden=true;return}
  el.hidden=false;
  view.paintedSecond=encounterSeconds(view);
  const html=gmCombatPanel(view);
  if(view.painted===el&&view.html===html)return;
  const focus=el.contains(document.activeElement)?document.activeElement.dataset:null;
  const scroll=el.querySelector('.encounter-order')?.scrollLeft||0;
  el.innerHTML=html;view.painted=el;view.html=html;
  const order=el.querySelector('.encounter-order'),active=order?.querySelector('.is-current');
  if(order)order.scrollLeft=scroll;
  if(active){
    const area=order.getBoundingClientRect(),row=active.getBoundingClientRect();
    if(row.right>area.right)order.scrollLeft+=row.right-area.right;
    else if(row.left<area.left)order.scrollLeft-=area.left-row.left;
  }
  if(focus?.act){
    const next=[...el.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focus.act&&b.dataset.v===focus.v);
    next?.focus({preventScroll:true});
  }
}

async function refreshGmEncounter(view=gmEncounter){
  if(!view||view.loading||view.saving||!gmView||document.hidden||globalThis.navigator?.onLine===false)return;
  view.loading=true;view.pendingRead=null;view.polledAt=Date.now();const version=view.version;
  try{
    const response=await apiFetch('/api/master/combat?table='+encodeURIComponent(view.table),{cache:'no-store'});
    if(!response.ok)throw Error();
    const data=await response.json();
    if(gmEncounter===view&&gmView&&!view.saving&&view.version===version){setEncounter(view,data);view.error='';paintGmEncounter()}
  }catch{
    if(gmEncounter===view&&!view.loaded){view.error='Não foi possível carregar o combate da mesa.';paintGmEncounter()}
  }finally{view.loading=false}
}

function trackGmEncounter(){
  const table=gmView&&permitted&&gmData.mesas.tables.find(t=>t.id===gmFilter);
  if(!table){gmEncounter=null;paintGmEncounter();globalThis.combatLive?.sync();return}
  if(gmEncounter?.table!==table.id||gmEncounter.owner!==account){
    gmEncounter={table:table.id,owner:account,loaded:false};paintGmEncounter();refreshGmEncounter();
  }else paintGmEncounter();
  globalThis.combatLive?.sync();
}

async function saveGmEncounter(action,values={},form=null){
  const view=gmEncounter;
  if(!view?.loaded||view.saving||!gmView||gmFilter!==view.table)return;
  const path='/api/master/combat?table='+encodeURIComponent(view.table);
  const data={action,combat:view.combat?.id,revision:form?form.dataset.revision:view.revision,...values};
  view.saving=true;view.error='';view.version=(view.version||0)+1;
  const submit=form?.querySelector('button[type="submit"]');if(submit)submit.disabled=true;
  let reload=false;
  try{
    const response=await apiFetch(path,combatRequest(data)),result=await response.json();
    if(gmEncounter!==view||!gmView)return;
    if(!response.ok){reload=response.status===409;throw Error(result.error||'Não foi possível atualizar o combate.')}
    setEncounter(view,result);
    if(form&&dialog.open&&$('#encounterform')===form)dialog.close();
  }catch(err){
    if(gmEncounter===view){
      view.error=err.message||'Não foi possível atualizar o combate.';
      if(form&&dialog.open&&$('#encounterform')===form)form.querySelector('[role="alert"]').textContent=reload?
        'O combate mudou. Feche a janela e abra esta ação novamente.':view.error;
    }
  }finally{
    if(submit)submit.disabled=false;
    view.saving=false;paintGmEncounter();
    if(reload&&gmEncounter===view)refreshGmEncounter(view);
  }
}

function encounterForm(action,participant=''){
  const view=gmEncounter,e=view?.combat;if(!gmView||!e)return;
  const entry=e.entries.find(row=>row.id===participant);
  if(['score','tie'].includes(action)&&!entry)return;
  const scoreInput=label=>field(label,'total',entry?.roll?.total??'','number','required min="-100000" max="100000" step="1"');
  const dex=field('Modificador de Destreza','dex',entry?.roll?.dex??0,'number','required min="-100000" max="100000" step="1"');
  const titles={npc:'Adicionar NPC',score:'Definir iniciativa',tie:'Desempatar iniciativa',end:'Encerrar combate'};
  let body='';
  if(action==='npc')body=field('Nome do NPC','name','','text','required maxlength="72"')+scoreInput('Iniciativa')+dex;
  if(action==='score')body=scoreInput('Iniciativa')+dex;
  if(action==='tie')body='<p>Peça uma nova rolagem aos personagens empatados e informe a posição deste participante no grupo. A posição 1 age primeiro.</p>'+
    field('Posição no desempate','total',entry.tie??'','number','required min="1" max="60" step="1"');
  if(action==='end')body='<p>Encerrar o combate atual desta mesa?</p>';
  openModal(titles[action]+(entry?' · '+entry.name:''),'<form class="form" id="encounterform" data-table="'+esc(view.table)+
    '" data-combat="'+esc(e.id)+'" data-revision="'+esc(view.revision)+'" data-action="'+action+'" data-participant="'+esc(participant)+'">'+body+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">'+(action==='end'?'Encerrar combate':'Salvar')+'</button></div></form>');
}

function playerEncounterMatches(view){
  return view&&playerEncounter===view&&authenticated&&!gmEdit&&!gmView&&c()?.id===view.sheet&&account===view.owner;
}

function paintPlayerEncounter(){
  const el=$('#playercombat'),view=playerEncounter;
  if(!view){el.hidden=true;return}
  const row=$('#combat-initiative');
  const e=playerEncounterMatches(view)?view.combat:null;
  const pending=e?.phase==='initiative'&&!e.mine.roll,active=e?.phase==='active',sending=pending&&view.sending;
  const seconds=encounterSeconds(view),ownTurn=active&&!seconds&&e.current?.id===e.mine.id;
  const initiative=e?.mine.roll?'Iniciativa registrada · '+e.mine.roll.total:
    pending?(sending?'Enviando iniciativa…':'O mestre pediu sua iniciativa.'):'Iniciativa';
  const action=pending&&view.draft&&!sending?'Reenviar iniciativa':'Rolar iniciativa';
  const error=pending?view.error||'':'';
  const turn=active?(seconds?'Combate começa em '+seconds+' s':'Rodada '+e.round+(ownTurn?' · Sua vez':e.current?' · Turno de '+e.current.name:'')):'';
  view.paintedSecond=seconds;

  if(row){
    const label=row.querySelector('.initiative-label'),notice=row.querySelector('.initiative-error'),roll=row.querySelector('button');
    const modifier=roll.querySelector('.initiative-modifier'),cta=roll.querySelector('.initiative-action');
    const rollLabel=pending?action:'Rolar iniciativa '+roll.querySelector('.initiative-value').textContent;
    const status=$('#combat-turn');
    row.classList.toggle('is-requested',pending);
    row.classList.toggle('is-registered',Boolean(e?.mine.roll));
    if(label.textContent!==initiative)label.textContent=initiative;
    if(notice.textContent!==error)notice.textContent=error;
    notice.hidden=!error;
    roll.classList.toggle('add',pending);
    roll.classList.toggle('statroll',!pending);
    if(roll.title!==rollLabel){roll.title=rollLabel;roll.setAttribute('aria-label',rollLabel)}
    if(sending)roll.setAttribute('aria-disabled','true');else roll.removeAttribute('aria-disabled');
    modifier.hidden=pending;
    cta.hidden=!pending;
    if(cta.textContent!==action)cta.textContent=action;
    if(status.textContent!==turn)status.textContent=turn;
    status.hidden=!active;
    status.classList.toggle('is-turn',ownTurn);
  }

  if(row||(!pending&&!active)){el.hidden=true;return}
  const html='<div role="status"><strong>'+esc(turn||initiative)+'</strong>'+(error?'<small>'+esc(error)+'</small>':'')+'</div>'+
    (pending&&!sending?button('encounterroll',icon('dice')+action,'add small'):'');
  el.hidden=false;
  if(view.painted===el&&view.html===html)return;
  view.painted=el;view.html=html;el.classList.toggle('is-turn',ownTurn);el.innerHTML=html;
}

function rememberEncounterInitiative(view,animate=false){
  const e=view.combat,roll=e?.mine.roll;
  if(!roll?.face||account!==view.owner||!authenticated)return;
  const sheet=state.sheets.find(a=>a.id===view.sheet);
  if(!sheet||sheet.history.some(h=>h?.combatInitiative===e.id))return;
  const result={name:'Iniciativa · combate',total:roll.total,expr:roll.expr,face:roll.face,sides:20,combatInitiative:e.id};
  if(animate&&playerEncounterMatches(view))recordRoll(result);
  else storeRollFor(sheet,result);
}

async function refreshPlayerEncounter(view=playerEncounter){
  if(!playerEncounterMatches(view)||view.loading||view.sending||document.hidden||globalThis.navigator?.onLine===false)return;
  view.loading=true;view.pendingRead=null;view.polledAt=Date.now();const version=view.version;
  try{
    const response=await apiFetch('/api/combat?id='+encodeURIComponent(view.sheet),{cache:'no-store'});
    if(!response.ok)return;
    const result=await response.json();
    if(!playerEncounterMatches(view)||view.sending||view.version!==version)return;
    setEncounter(view,result);view.error='';paintPlayerEncounter();rememberEncounterInitiative(view);
  }catch{}finally{view.loading=false}
}

function trackPlayerEncounter(a=c()){
  globalThis.tableRollFeed?.track(a);
  const campaign=a&&!gmEdit&&!gmView&&authenticated&&sheetCampaign(a);
  if(!campaign){playerEncounter=null;paintPlayerEncounter();globalThis.combatLive?.sync();return}
  if(playerEncounter?.sheet!==a.id||playerEncounter.owner!==account||playerEncounter.table!==campaign.id){
    playerEncounter={sheet:a.id,owner:account,table:campaign.id,combat:null};paintPlayerEncounter();refreshPlayerEncounter();
  }else paintPlayerEncounter();
  globalThis.combatLive?.sync();
}

function rollEncounterInitiative(a){
  const view=playerEncounter;
  if(!playerEncounterMatches(view)||view.sheet!==a.id||view.combat?.phase!=='initiative')return false;
  if(view.combat.mine.roll){notify('Sua iniciativa já está registrada.');return true}
  if(view.sending)return true;
  sendEncounterInitiative(view,a);return true;
}

async function sendEncounterInitiative(view,a){
  if(!view.draft){
    const {total,face,expr}=testRollResult(a,'Iniciativa',liveResources(a).initiative);
    view.draft={total,face,expr,dex:Rules.mod(eff(a).attrs.DES)};
  }
  const body={id:a.id,combat:view.combat.id,roll:view.draft};
  view.sending=true;view.error='';view.version=(view.version||0)+1;paintPlayerEncounter();
  let refresh=false;
  try{
    const response=await apiFetch('/api/combat',combatRequest(body)),data=await response.json();
    if(!response.ok){refresh=response.status===409;throw Error(data.error||'Não foi possível enviar a iniciativa.')}
    setEncounter(view,data);rememberEncounterInitiative(view,true);
  }catch(err){view.error=err.message||'Não foi possível enviar a iniciativa.'}
  finally{view.sending=false;paintPlayerEncounter();if(refresh)refreshPlayerEncounter(view)}
}

document.addEventListener('click',e=>{
  const control=e.target.closest('[data-act]'),act=control?.dataset.act;if(!act?.startsWith('encounter'))return;
  const kind=act.slice('encounter'.length),id=control.dataset.v;
  if(kind==='roll'){const a=c();if(a)rollEncounterInitiative(a);return}
  if(!gmView||!permitted)return;
  if(kind==='start'){
    const selected=gmVisible().filter(s=>gmSelected.has(s.key));
    saveGmEncounter(kind,selected.length?{keys:selected.map(s=>s.key)}:{});
  }else if(['begin','next','previous','remove'].includes(kind))saveGmEncounter(kind,id?{participant:id}:{});
  else if(['npc','score','tie','end'].includes(kind))encounterForm(kind,id);
});

document.addEventListener('submit',e=>{
  const form=e.target;if(form.id!=='encounterform')return;
  e.preventDefault();
  const {table,combat,action,participant}=form.dataset,view=gmEncounter;
  if(!view||view.table!==table||view.combat?.id!==combat)return;
  const data={participant};
  if(form.elements.name)data.name=form.elements.name.value;
  if(form.elements.total)data.total=Number(form.elements.total.value);
  if(form.elements.dex)data.dex=Number(form.elements.dex.value);
  saveGmEncounter(action,data,form);
});

function requestEncounterRead(view,revision=null){
  if(view&&(revision===null||revision!==view.revision))view.pendingRead={revision};
}
function checkEncounter(resume=false){
  const view=gmView?gmEncounter:playerEncounter;
  if(!view)return;
  if(view.pendingRead?.revision&&view.pendingRead.revision===view.revision)view.pendingRead=null;
  const connected=globalThis.combatLive?.ready;
  const delay=resume?1000:connected?(view.combat?30000:60000):(view.combat?1500:12000);
  if(view.pendingRead||view.polledAt==null||Date.now()-view.polledAt>=delay){
    if(gmView)refreshGmEncounter(view);else refreshPlayerEncounter(view);
  }
}
setInterval(checkEncounter,750);
setInterval(()=>{
  if(document.hidden)return;
  if(gmView&&gmEncounter?.combat?.phase==='active'&&gmEncounter.paintedSecond!==encounterSeconds(gmEncounter))paintGmEncounter();
  if(!gmView&&playerEncounter?.combat?.phase==='active'&&playerEncounter.paintedSecond!==encounterSeconds(playerEncounter))paintPlayerEncounter();
},250);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkEncounter(true)});
window.addEventListener('online',()=>checkEncounter(true));
