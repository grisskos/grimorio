/* Escudo do mestre: acompanha todas as fichas da mesa, separa por mesas, abre e edita a ficha de um jogador
   e apaga fichas que não serão mais usadas (personagens mortos, testes). Só aparece para a conta do mestre. */
let gmData={sheets:[],mesas:{tables:[],assign:{},revision:null}},gmFilter='all',gmSelected=new Set();
let gmMesasSaving=false,gmDataVersion=0,lastMasterCheck=0;
const gmChanges=new Map();
let gmMesasChange=null,gmReconcile=null,gmRetryAt=0;
let gmSyncLoaded=false,gmSyncFailed=false;
const gmName=s=>s.name||'Sem nome';
const ownerLabel=s=>s.owner?s.owner.split('@')[0]:(s.account||'').slice(0,8);
function gmMesaOf(key){return gmData.mesas.assign[key]||''}
function gmCampaign(key){return gmData.mesas.tables.find(t=>t.id===gmMesaOf(key))||null}
function gmVisible(){
  if(gmFilter==='all')return gmData.sheets;
  if(gmFilter==='none')return gmData.sheets.filter(s=>!gmMesaOf(s.key));
  return gmData.sheets.filter(s=>gmMesaOf(s.key)===gmFilter);
}
function gmThumb(s){return '<span class="gmthumb">'+(safePortrait(s.thumb)?'<img src="'+esc(s.thumb)+'" alt="">':'<span class="sigil">'+seal+'</span>')+'</span>'}
function gmMesaSelect(s){
  return '<label class="gmmesasel"><span>Mesa<span class="sr-only"> de '+esc(gmName(s))+'</span></span><select data-gmmesa="'+esc(s.key)+'"><option value="">Sem mesa</option>'+gmData.mesas.tables.map(t=>'<option value="'+esc(t.id)+'" '+(gmMesaOf(s.key)===t.id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></label>';
}
function gmSoulSummary(s,campaign){
  return campaign?.house?.lockedSoul&&s.soulDamage!=null?soulBounds(s,fixedSoulLimit(legendarySoulEffects({
    level:s.level,abilities:s.soulAbilities,[campaignOverride]:campaign
  }),s)):s.soul;
}
function gmPaint(){
  if(!gmView||!$('#gmgrid'))return;
  if(!['all','none'].includes(gmFilter)&&!gmData.mesas.tables.some(t=>t.id===gmFilter))gmFilter='all';
  const table=gmData.mesas.tables.find(t=>t.id===gmFilter);
  for(const k of [...gmSelected])if(!gmData.sheets.some(s=>s.key===k))gmSelected.delete(k);
  const list=gmVisible();
  paintGmToolbar(table,list);
  paintGmCards($('#gmgrid'),[...list].sort((a,b)=>gmName(a).localeCompare(gmName(b),'pt-BR')));
  trackGmEncounter();
  trackMasterTools(table?.id??null);
  globalThis.tableRollFeed?.track();
}
function paintGmSync(){
  if(!gmView)return;
  const el=$('#gmstatus');if(!el?.dataset)return;
  const [state,label]=globalThis.navigator?.onLine===false?['offline','Sem conexão']:
    gmSyncFailed?['error','Falha na sincronização']:!gmSyncLoaded?['waiting','Carregando fichas']:
    globalThis.combatLive?.sheetsReady?['live','Ao vivo']:['periodic','Sincronização periódica'];
  if(el.dataset.state===state)return;
  el.dataset.state=state;el.textContent=label;
}
async function refreshGM(){
  if(!gmView||!permitted||gmLoading||gmMesasSaving||document.hidden||globalThis.navigator?.onLine===false)return;
  gmLoading=true;paintGmSync();lastMasterCheck=Date.now();const generation=gmGeneration,version=gmDataVersion;
  const queued=[...gmChanges],mesasChange=gmMesasChange,reconcile=gmReconcile;
  try{
    let cursor='',mesas=null;
    const records=[];
    do{
      const r=await apiFetch('/api/master'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
      if(!r.ok)throw Error();
      const data=await r.json();
      if(!gmView||gmGeneration!==generation||version!==gmDataVersion||document.hidden)return;
      records.push(...data.sheets);
      if(data.mesas)mesas=data.mesas;
      cursor=data.cursor;
    }while(cursor);
    if(!gmView||gmGeneration!==generation||version!==gmDataVersion||gmMesasSaving||
       document.activeElement?.closest?.('#gmgrid select,#gmselbar select')||dialog.open)return;
    applyGmState(records,mesas||gmData.mesas);
    discardGmChanges(queued,mesasChange);
    if(gmReconcile===reconcile)gmReconcile=null;
  }catch{if(gmView)gmSyncFailed=true}finally{gmLoading=false;paintGmSync()}
}
function applyGmState(sheets,mesas){
  gmData={sheets,mesas};
  gmSyncLoaded=true;gmSyncFailed=false;
  if(gmEdit?.inlineRelations){gmEdit.campaign=gmCampaign(gmEdit.key);if(!relationshipsEnabled(c()))gmPaintRelationships(c())}
  gmPaint();
  paintGmSync();
}
function discardGmChanges(queued,mesas){
  for(const [key,value] of queued)if(gmChanges.get(key)===value)gmChanges.delete(key);
  if(gmMesasChange===mesas)gmMesasChange=null;
}
function canRefreshGmChanges(){
  return gmView&&permitted&&!gmMesasSaving&&!document.hidden&&globalThis.navigator?.onLine!==false&&!dialog.open&&
    !document.activeElement?.closest?.('#gmgrid select,#gmselbar select');
}
async function refreshGmChanges(){
  const queued=[...gmChanges],mesasChange=gmMesasChange,generation=gmGeneration,version=gmDataVersion;
  const current=()=>canRefreshGmChanges()&&gmGeneration===generation&&gmDataVersion===version;
  const next=new Map(gmData.sheets.map(sheet=>[sheet.key,sheet]));
  const keys=queued.filter(([key,event])=>next.get(key)?.revision!==event.revision).map(([key])=>key);
  let mesas=gmData.mesas;
  gmLoading=true;paintGmSync();
  try{
    if(mesasChange&&mesasChange.revision!==mesas.revision){
      const response=await apiFetch('/api/master/mesas',{cache:'no-store'});
      if(!response.ok)throw Error();
      mesas=await response.json();
    }
    for(let offset=0;offset<keys.length;offset+=16){
      if(!current())return;
      const params=new URLSearchParams(keys.slice(offset,offset+16).map(key=>['key',key]));
      const response=await apiFetch('/api/master?'+params,{cache:'no-store'});
      if(!response.ok)throw Error();
      const {sheets,missing}=await response.json();
      for(const key of missing)next.delete(key);
      for(const sheet of sheets)next.set(sheet.key,sheet);
    }
    if(!current())return;
    if(keys.length||mesas!==gmData.mesas)applyGmState([...next.values()],mesas);
    gmSyncFailed=false;
    discardGmChanges(queued,mesasChange);
  }catch{gmRetryAt=Date.now()+3000;gmSyncFailed=true}
  finally{gmLoading=false;paintGmSync()}
}
function openGM(){
  if(!permitted)return;navMode(true);
  $('#main').innerHTML=gmDashboardHtml();
  paintMasterRoller();paintMasterAttacks();paintMasterRolls();gmPaint();refreshGM();
}
function gmPaintRelationships(a){
  const panel=$('#gmrelationshippanel');
  if(!panel||!a)return;
  const focus=document.activeElement?.closest?.('#gmrelationshippanel button[data-act]')?.dataset;
  panel.hidden=false;
  panel.className='panel pad gm-relationship-panel';
  panel.innerHTML=relationshipsEnabled(a)?relationshipsBody(a):'<p>Relações desativadas nesta campanha.</p>'+button('gmexit','Fechar relações','btn');
  if(focus){
    const next=[...panel.querySelectorAll('button[data-act]')].find(b=>b.dataset.act===focus.act&&b.dataset.v===focus.v);
    next?.focus({preventScroll:true});
  }
  trackRelationshipDirectory(a);
}
async function gmSaveMesas(next){
  if(gmMesasSaving){notify('Aguarde o salvamento das mesas.');gmPaint();return false}
  gmMesasSaving=true;gmDataVersion++;
  try{
    const revision=gmData.mesas.revision;
    const r=await apiFetch('/api/master/mesas',{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},body:JSON.stringify({...next,revision})});
    if(r.status===409){
      const fresh=await apiFetch('/api/master/mesas',{cache:'no-store'});
      if(!fresh.ok)throw Error();
      gmData.mesas=await fresh.json();
      notify('As mesas ou fichas mudaram. Revise a lista e repita a alteração.');
      return false;
    }
    if(!r.ok)throw Error();
    gmData.mesas=await r.json();
    if(gmEdit?.inlineRelations)gmEdit.campaign=gmCampaign(gmEdit.key);
    return true;
  }catch{notify('Não foi possível salvar as mesas.');return false}
  finally{gmDataVersion++;gmMesasSaving=false;gmPaint()}
}
function gmHouseForm(id){
  const table=gmData.mesas.tables.find(t=>t.id===id);
  if(!gmView||!permitted||!table)return;
  openModal('Regras da casa · '+table.name,'<form class="form" id="gmhouseform" data-table="'+esc(id)+'">'+
    (!table.house?'<p class="sectionhint">Ao salvar pela primeira vez, esta configuração passa a valer para todas as fichas da campanha.</p>':'')+
    mechanicsCampaignEditor({...table.mechanics,house:table.house})+
    '<p role="alert" class="attackerror"></p><button class="add" type="submit">Salvar regras da campanha</button></form>');
  $('#gmhouseform').dataset.revision=gmData.mesas.revision??'';
}

async function gmSubmitHouse(form){
  const m=gmData.mesas,id=form.dataset.table;
  if(!gmView||!permitted||gmMesasSaving||!m.tables.some(table=>table.id===id))return;
  if(form.dataset.revision!==(m.revision??'')){notify('A campanha mudou. Abra as regras novamente para revisar.');return}
  const data=new FormData(form);
  const house=Object.fromEntries(houseRules.filter(([key])=>data.has('house:'+key)).map(([key])=>[key,true]));
  let mechanics;
  try{mechanics=readCampaignMechanics(form,data)}catch(error){form.querySelector('[role="alert"]').textContent=error.message;return}
  const before=m.tables.find(table=>table.id===id);
  if(JSON.stringify(before.house||{})===JSON.stringify(house)&&JSON.stringify(before.mechanics)===JSON.stringify(mechanics)&&before.house){dialog.close();return}
  const tables=m.tables.map(table=>table.id===id?{...table,house,mechanics}:table);
  if(await gmSaveMesas({...m,tables})){
    if(dialog.open&&$('#gmhouseform')===form)dialog.close();
    if(gmEdit?.inlineRelations)render();
    notify('Regras da campanha salvas.');
  }
}

function gmRegistrySignatureForm(id){
  const table=gmData.mesas.tables.find(entry=>entry.id===id);
  if(!gmView||!permitted||!table)return;
  const brand=registryBrand(table);
  openModal('Registro da campanha · '+table.name,'<form class="form" id="gmregistrysignform" data-table="'+esc(id)+'">'+
    field('Nome da instituição','institution',brand.name||'','text','maxlength="120" placeholder="Arquivo de Feiticeiros"')+
    field('Subtítulo institucional','subtitle',brand.subtitle||'','text','maxlength="220"')+
    '<div class="fgrid">'+field('Classificação documental','classification',brand.classification||'','text','maxlength="80" placeholder="Acesso restrito"')+
    '<label>Brasão<select name="emblem">'+registryOptions(Object.fromEntries(Object.entries(registryEmblems).map(([key,[label]])=>[key,label])),brand.emblem||'grimorio')+'</select></label></div>'+
    hexColorEditor({value:brand.color,fallback:registryDefaultColor,legend:'Cor institucional',sample:registryEmblem(brand)})+
    field('Assinado por','signer',table.registrySigner||'','text','maxlength="72"')+
    '<div class="registry-sign-preview" aria-hidden="true"><span class="registry-autograph" data-sign-preview>'+esc(table.registrySigner||'')+'</span></div>'+
    '<p class="sectionhint">O nome aparece no Registro das fichas desta campanha. Deixe o campo vazio para retirar a assinatura.</p>'+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Salvar Registro da campanha</button></div></form>');
}

async function gmSubmitRegistrySignature(form){
  const m=gmData.mesas,id=form.dataset.table;
  const current=m.tables.find(table=>table.id===id);
  if(!gmView||!permitted||gmMesasSaving||!current)return;
  const signer=form.elements.signer.value.trim();
  if(signer.length>72||/[\x00-\x1f\x7f]/.test(signer)){
    form.querySelector('[role="alert"]').textContent='Informe um nome de até 72 caracteres em uma linha.';return;
  }
  const brand={};
  for(const [key,input,limit] of [['name','institution',120],['subtitle','subtitle',220],['classification','classification',80]]){
    const value=form.elements[input]?.value.trim();
    if(value&&(value.length>limit||/[\x00-\x1f\x7f]/.test(value))){form.querySelector('[role="alert"]').textContent='Confira os limites dos campos da instituição.';return}
    if(value)brand[key]=value;
  }
  const emblem=form.elements.emblem?.value,raw=form.elements.themeColor?.value||'',color=bookHex(raw);
  if(raw&&!color){form.querySelector('[role="alert"]').textContent='Use um código HEX no formato #RRGGBB.';return}
  if(color&&color!==registryDefaultColor)brand.color=color;
  if(emblem!=='grimorio'&&Object.hasOwn(registryEmblems,emblem))brand.emblem=emblem;
  const old=current.registryBrand||{},sameBrand=new Set([...Object.keys(old),...Object.keys(brand)]);
  if((current.registrySigner||'')===signer&&[...sameBrand].every(key=>old[key]===brand[key])){dialog.close();return}
  const tables=m.tables.map(table=>table.id===id?{...table,registrySigner:signer||undefined,registryBrand:Object.keys(brand).length?brand:undefined}:table);
  if(await gmSaveMesas({...m,tables})){
    if(dialog.open&&$('#gmregistrysignform')===form)dialog.close();
    notify('Registro da campanha salvo.');
  }
}

const gmSoulMaxActions={
  reduce:['Reduzir máximo','Alma máxima reduzida pelo mestre'],
  restore:['Devolver pontos retirados','Pontos de alma máxima devolvidos pelo mestre'],
  increase:['Aumentar máximo','Alma máxima aumentada pelo mestre']
};
function gmSoulMaxForm(key){
  if(!permitted||(!gmView&&gmEdit?.key!==key))return;
  const character=gmData.sheets.find(s=>s.key===key);
  const editing=gmEdit?.key===key, campaign=editing?gmEdit.campaign:gmCampaign(key);
  if(!campaign?.house?.lockedSoul)return;
  const sheet=editing?c():character,max=editing?liveResources(sheet).soul:character&&gmSoulSummary(character,campaign)?.max;
  const status=[...(max==null?[]:['Máximo atual '+max]),'Pontos retirados '+(Number(sheet?.soulMaxLoss)||0),
    'Bônus do mestre '+(Number(sheet?.soulMaxBonus)||0)].join(' · ');
  openModal('Ajustar alma máxima'+(sheet?' · '+gmName(sheet):''),
    '<form class="form" id="gmsoulmaxform" data-key="'+esc(key)+'"><p>'+esc(status)+'</p>'+
    '<div class="fgrid"><label>Ajuste<select name="operation">'+Object.entries(gmSoulMaxActions).map(([value,[label]])=>
      '<option value="'+value+'">'+label+'</option>').join('')+'</select></label>'+
    field('Pontos','amount','','number','required min="1" max="100000" step="1"')+'</div>'+
    '<p class="sectionhint">Devolver repõe pontos retirados. Aumentar concede um bônus ao máximo. A alma atual só muda se ultrapassar o novo limite.</p>'+
    '<p class="attackerror" role="alert"></p><button class="add" type="submit">Aplicar ajuste</button></form>');
}

function changeGmSoulMax(a,operation,amount){
  const r=liveResources(a),loss=Number(a.soulMaxLoss)||0,bonus=Number(a.soulMaxBonus)||0;
  if(!r.soulBonuses)throw Error('A campanha precisa usar a alma com base fixa.');
  const limit=100000;
  const room=limit-fixedSoulLimit(r.soulBonuses,a)+loss;
  const delta=operation==='reduce'?Math.min(amount,r.soul,limit-loss):
    operation==='restore'?Math.min(amount,loss,room):Math.min(amount,limit-bonus,room);
  if(delta<=0)throw Error(operation==='restore'&&!loss?'Não há pontos retirados para devolver.':'A alma já está no limite deste ajuste.');
  return trackResources(a,gmSoulMaxActions[operation][1],()=>{
    if(operation==='reduce')a.soulMaxLoss=loss+delta;
    if(operation==='restore')a.soulMaxLoss=loss-delta;
    if(operation==='increase')a.soulMaxBonus=bonus+delta;
    const {max}=soulBounds(a,fixedSoulLimit(r.soulBonuses,a));
    // A ficha guarda o dano relativo ao máximo. Ajustar o teto conserva a alma atual.
    a.soulDamage=r.soulStatus.cur>0?Math.max(0,max-r.soulStatus.cur):Math.max(Number(a.soulDamage)||0,max);
    return max;
  });
}

async function gmSubmitSoulMax(form){
  const key=form.dataset.key,amount=Number(form.elements.amount.value),operation=form.elements.operation.value;
  if(!permitted||(!gmView&&gmEdit?.key!==key)||form.dataset.saving||
     !Object.hasOwn(gmSoulMaxActions,operation)||!Number.isSafeInteger(amount)||amount<1||amount>100000)return;
  const generation=gmGeneration,editing=gmEdit?.key===key?gmEdit:null;
  const current=()=>dialog.open&&$('#gmsoulmaxform')===form&&gmGeneration===generation;
  const error=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]');
  form.dataset.saving='true';submit.disabled=true;error.textContent='';
  try{
    if(editing&&!await gmFlush(editing))throw Error('Aguarde o salvamento da ficha antes de ajustar o máximo.');
    if(!current())return;
    const response=await apiFetch('/api/master/sheet?key='+encodeURIComponent(key),{cache:'no-store'});
    if(!response.ok)throw Error('Não foi possível carregar a ficha.');
    const rec=await response.json(),a=rec.sheet;
    if(!current())return;
    if(!rec.campaign?.house?.lockedSoul)throw Error('A campanha precisa usar a alma com base fixa.');
    a[campaignOverride]=rec.campaign;
    const max=changeGmSoulMax(a,operation,amount);
    const portrait=safePortrait(rec.portrait),thumb=portrait?await makeThumb(portrait):null;
    if(!current())return;
    gmDataVersion++;
    const {response:saved,snapshot}=await gmWriteSheet(key,rec.revision,a,portrait,thumb);
    delete a[campaignOverride];
    if(!saved.ok){
      const result=await saved.json();
      throw Error(result.error||'Não foi possível ajustar o máximo da alma.');
    }
    const {revision}=await saved.json();
    gmUpdateSheetSummary(key,revision,a,snapshot);
    if(editing&&gmEdit===editing){
      state={sheets:[a],active:a.id};
      portraitCache.set(a.id,portrait);ensureThumb(a.id,portrait);
      editing.revision=revision;editing.campaign=rec.campaign;editing.lastBody=gmBody();
      gmStatus('Salvo na ficha do jogador');
      render();
    }
    gmPaint();
    if(current())dialog.close();
    notify('Alma máxima ajustada para '+max+'.');
  }catch(err){
    if(current())error.textContent=err.message||'Não foi possível ajustar o máximo da alma.';
  }finally{
    delete form.dataset.saving;submit.disabled=false;
  }
}
async function gmDelete(keys){
  let ok=0,pending=false;
  for(const k of keys){const r=await apiFetch('/api/master/sheet?key='+encodeURIComponent(k),{method:'DELETE',headers:{'X-Grimorio-Account':account}});if(r.ok){const result=await r.json();pending=pending||result.mesasPending===true;ok++;gmDataVersion++;gmSelected.delete(k);gmData.sheets=gmData.sheets.filter(s=>s.key!==k)}}
  dialog.close();gmPaint();notify(ok===keys.length?(ok===1?'Ficha apagada':ok+' fichas apagadas'):'Algumas fichas não puderam ser apagadas.');refreshGM();
  if(pending)notify('A ficha foi apagada. Algumas associações ainda aguardam limpeza.');
}
// Edição pelo mestre: a ficha do jogador entra no lugar das fichas do mestre até voltar ao escudo.
function gmNPCs(id,npcId=''){
  const table=gmData.mesas.tables.find(entry=>entry.id===id);
  if(!gmView||!permitted||!table?.house?.relationships)return;
  const npcs=table.npcs||[],editing=npcs.find(entry=>entry.id===npcId);
  const list=[...npcs].sort((x,y)=>x.name.localeCompare(y.name,'pt-BR')).map(npc=>{
    const thumb=safePortrait(npc.thumb);
    return '<li>'+button('gmnpcEdit',(thumb?'<img src="'+esc(thumb)+'" alt="">':'')+esc(npc.name),'btn small',
      id+'/'+npc.id,'Editar NPC '+npc.name)+'</li>';
  }).join('');
  openModal('NPCs de '+table.name,'<form class="form" id="gmnpcform" data-table="'+esc(id)+'" data-npc="'+esc(editing?.id)+'">'+
    '<p class="sectionhint">Os jogadores desta mesa podem adicionar estes NPCs às relações da ficha.</p>'+
    (list?'<ul class="gm-npc-list" aria-label="NPCs cadastrados">'+list+'</ul>':'<p class="empty">Nenhum NPC cadastrado.</p>')+
    field('Nome do NPC','name',editing?.name||'','text','maxlength="72" required')+npcPortraitFields(editing?.thumb)+
    '<div class="relationship-actions"><button class="add" type="submit">'+(editing?'Salvar NPC':icon('plus')+'Adicionar NPC')+'</button>'+
    (editing?button('gmnpcs','Novo NPC','btn',id):'')+'</div></form>');
}

async function gmSubmitNPC(form){
  if(!gmView||!permitted||gmMesasSaving||form.dataset.saving)return;
  const {table:id,npc:npcId}=form.dataset,model=gmData.mesas,data=new FormData(form);
  const table=model.tables.find(entry=>entry.id===id),name=String(data.get('name')||'').trim();
  const npcs=table?.npcs||[],editing=npcs.find(entry=>entry.id===npcId);
  if(!table?.house?.relationships||!name||name.length>72||(npcId&&!editing))return;
  const generation=gmGeneration,submit=form.querySelector('[type="submit"]'),error=form.querySelector('[data-npc-photo-error]');
  const current=()=>gmView&&permitted&&generation===gmGeneration&&dialog.open&&$('#gmnpcform')===form;
  form.dataset.saving='true';submit.disabled=true;error.textContent='';
  try{
    const thumb=await npcPortraitValue(data,editing?.thumb);
    if(!current()||gmData.mesas!==model)return;
    const npc={id:editing?.id||uid(),name,...(thumb?{thumb}:{})};
    const next=editing?npcs.map(entry=>entry===editing?npc:entry):[...npcs,npc];
    const tables=model.tables.map(entry=>entry===table?{...entry,npcs:next}:entry);
    if(await gmSaveMesas({...model,tables})&&current()){
      gmNPCs(id);notify(editing?'NPC atualizado.':'NPC adicionado à mesa.');
    }
  }catch(err){
    if(current())error.textContent=err.message||'Não foi possível usar este retrato.';
  }finally{
    delete form.dataset.saving;submit.disabled=false;
  }
}

function gmBar(){
  const bar=$('#gmeditbar');if(!bar)return;bar.hidden=!gmEdit||gmEdit.inlineRelations;if(bar.hidden)return;
  bar.innerHTML='<span>'+icon('edit')+'Editando como mestre: <b>'+esc(gmEdit.name)+'</b>'+(gmEdit.owner?' <small>('+esc(gmEdit.owner)+')</small>':'')+'</span><span class="gmeditstatus" role="status">'+esc(gmEdit.status)+'</span>'+button('gmexit','Voltar ao escudo','add small');
}
function gmStatus(t){
  if(!gmEdit)return;
  gmEdit.status=t;
  const el=$(gmEdit.inlineRelations?'#gmrelationshipstatus':'#gmeditbar .gmeditstatus');
  if(el)el.textContent=t;
  const badge=document.querySelector('.saved');if(badge)badge.textContent=t;
  const noteStatus=$('#notebook-root [data-note-sync]');if(noteStatus)noteStatus.textContent=t;
}
async function gmOpenSheet(key,inlineRelations=false){
  if(gmEdit?.inlineRelations){
    if(inlineRelations&&gmEdit.key===key){$('#gmrelationshippanel')?.scrollIntoView({block:'start'});return}
    await gmExit();
    if(gmEdit)return;
  }
  const generation=gmGeneration;
  const s=gmData.sheets.find(x=>x.key===key);
  const r=await apiFetch('/api/master/sheet?key='+encodeURIComponent(key),{cache:'no-store'});
  if(gmGeneration!==generation||gmEdit)return;
  if(!r.ok){notify(r.status===410||r.status===404?'Essa ficha não existe mais.':'Não foi possível abrir a ficha.');refreshGM();return}
  const rec=await r.json();
  const campaign=rec.campaign===undefined?gmCampaign(key):rec.campaign;
  if(inlineRelations&&campaign&&!campaign.house?.relationships){notify('Relações desativadas nesta campanha.');return}
  if(drafts.size)await flush();
  if(gmGeneration!==generation||gmEdit)return;
  gmEdit={key,inlineRelations,revision:rec.revision,campaign,name:rec.sheet.name,owner:s?ownerLabel(s):'',stash:{state,tab,active:state.active},timer:null,saving:null,exiting:false,status:inlineRelations?'Relações da ficha abertas':'Ficha do jogador aberta',lastBody:JSON.stringify({sheet:rec.sheet,portrait:safePortrait(rec.portrait)})};
  state={sheets:[rec.sheet],active:rec.sheet.id};portraitCache.set(rec.sheet.id,rec.portrait||null);ensureThumb(rec.sheet.id,rec.portrait||null);
  if(inlineRelations){
    render();gmBar();$('#gmrelationshippanel')?.scrollIntoView({block:'start'});
    return;
  }
  navMode(false);tab='Habilidades';inlineKey=null;lastRoll=null;
  if(location.hash&&location.hash!=='#ficha')location.hash='ficha';
  render();gmBar();window.scrollTo(0,0);
}
function gmBody(){
  const sheet=state.sheets[0];
  return JSON.stringify({sheet,portrait:portraitOf(sheet)});
}
function gmCancelTimer(g){
  clearTimeout(g.timer);g.timer=null;
}
function gmSchedule(g,delay){
  gmCancelTimer(g);
  g.timer=setTimeout(()=>{
    g.timer=null;
    if(gmEdit===g)gmFlush(g);
  },delay);
}
function gmQueue(){
  const g=gmEdit;if(!g)return;
  gmStatus('Alterações pendentes');
  if(!g.saving)gmSchedule(g,500);
}
function gmFlush(g=gmEdit){
  if(!g||gmEdit!==g)return;
  if(g.saving)return g.saving;
  gmCancelTimer(g);
  const body=gmBody();
  if(body===g.lastBody){gmStatus('Salvo na ficha do jogador');return true}
  gmStatus('Salvando na ficha do jogador…');
  g.saving=gmPut(g,body).then(saved=>{
    g.saving=null;
    if(gmEdit===g){
      if(!saved)gmSchedule(g,4000);
      else if(gmBody()!==g.lastBody)gmQueue();
    }
    return saved;
  });
  return g.saving;
}
async function gmPut(g,body){
  try{
    const {sheet,portrait}=JSON.parse(body);
    const thumb=portrait?await ensureThumb(sheet.id,portrait):null;
    const correction=g.artifactCorrection;
    const {response:r,snapshot}=await gmWriteSheet(g.key,g.revision,sheet,portrait,thumb,g.lastBody,correction);
    if(r.status===409){
      const fresh=await apiFetch('/api/master/sheet?key='+encodeURIComponent(g.key),{cache:'no-store'});
      if(fresh.status===410){notify('A ficha foi apagada.');gmClose(g);return true}
      if(!fresh.ok)throw Error();
      const rec=await fresh.json();
      g.revision=rec.revision;
      if(g.artifactCorrection===correction)delete g.artifactCorrection;
      if(rec.campaign!==undefined)g.campaign=rec.campaign;
      state.sheets=[rec.sheet];state.active=rec.sheet.id;
      portraitCache.set(rec.sheet.id,rec.portrait||null);ensureThumb(rec.sheet.id,rec.portrait||null);
      render();g.lastBody=gmBody();
      notify('O jogador mexeu na ficha ao mesmo tempo. Abrimos a versão mais nova; refaça a última mudança.');
      gmStatus('Versão mais nova carregada');return true;
    }
    if(r.status===410){notify('A ficha foi apagada.');gmClose(g);return true}
    if(!r.ok)throw Error();
    g.revision=(await r.json()).revision;g.lastBody=body;
    if(g.artifactCorrection===correction)delete g.artifactCorrection;
    gmUpdateSheetSummary(g.key,g.revision,sheet,snapshot);
    if(g.inlineRelations)gmPaint();
    if(gmBody()===body)gmStatus('Salvo na ficha do jogador');
    return true;
  }catch{gmStatus('Falha ao salvar · tentando de novo');return false}
}
async function gmWriteSheet(key,revision,sheet,portrait,thumb,previousBody=JSON.stringify({sheet}),artifactCorrection){
  const snapshot={...summary(sheet),thumb:thumb||undefined};
  let content={sheet};
  if(previousBody.includes('"bookCover":"data:image/')){
    const {omitUnchangedBookCovers}=await import('./skill-book-covers.mjs');
    content=omitUnchangedBookCovers(sheet,JSON.parse(previousBody).sheet);
  }
  const response=await apiFetch('/api/master/sheet',{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},
    body:JSON.stringify({key,revision,...content,portrait,summary:snapshot,...(artifactCorrection?{artifactCorrection}:{})})});
  return {response,snapshot};
}
function gmUpdateSheetSummary(key,revision,sheet,snapshot){
  gmDataVersion++;
  const entry={...snapshot,history:(Array.isArray(sheet.history)?sheet.history:snapshot.history||[]).filter(Boolean).slice(0,5),soulDamage:Number(sheet.soulDamage)||0,
    soulMaxLoss:Number(sheet.soulMaxLoss)||0,soulMaxBonus:Number(sheet.soulMaxBonus)||0,revision};
  gmData.sheets=gmData.sheets.map(row=>row.key===key?{...row,...entry}:row);
}

const gmQuickPending=new Set();
const gmResourceActions={pv:['Vida','Aplicar dano','Curar PV'],pe:['Energia','Gastar','Recuperar'],
  stamina:['Estamina','Gastar','Recuperar'],soul:['Alma','Reduzir','Recuperar']};
function gmQuickControls(sheet,campaign){
  return gmCardResources(sheet,campaign).map(([, ,tone])=>{
    const type={health:'pv',energy:'pe',stamina:gmUsesStamina(sheet)?'pe':'stamina',soul:'soul'}[tone];
    const [label,sub,add]=tone==='stamina'?gmResourceActions.stamina:gmResourceActions[type];
    const action=(op,text)=>'<button type="submit" class="btn small" name="operation" value="'+type+':'+op+'" aria-label="'+
      text+' · '+label+'"'+(op==='temp'?' title="Use 0 para zerar os PV temporários"':'')+'>'+(op==='temp'?'Temporários':text)+'</button>';
    return '<div class="gm-quick-row '+tone+'"><b>'+label+'</b><div class="gm-quick-buttons">'+action('sub',sub)+action('add',add)+
      (type==='pv'?action('temp','PV temporários'):'')+'</div></div>';
  }).join('')+(campaign?.mechanics?.enabled.defenses?button('gm-typed-damage','Dano por tipo','btn small',sheet.key):'');
}
function gmAdjustQuickResource(sheet,type,op,amount,applyRd){
  if(type==='stamina'&&liveResources(sheet).stamina==null)throw Error('A estamina está desativada nesta ficha.');
  const before=sheet.resourceJournal;
  adjustResource(sheet,type,op==='temp'&&amount===0?'cleartemp':op,amount,{applyRd});
  return sheet.resourceJournal!==before;
}
async function gmSubmitQuick(form,action){
  const key=form.dataset.gmQuick,status=form.querySelector('output'),input=form.elements.amount;
  if(!gmView||!permitted||!gmData.sheets.some(s=>s.key===key)||gmQuickPending.has(key))return;
  const [type,op]=String(action||'').split(':'),amount=Number(input.value);
  if(!Object.hasOwn(gmResourceActions,type)||!(['sub','add'].includes(op)||type==='pv'&&op==='temp'))return;
  if(!input.value||!Number.isSafeInteger(amount)||amount<0||amount>99999||!amount&&op!=='temp'){
    status.textContent='Informe um valor inteiro positivo.';input.focus();return;
  }
  const generation=gmGeneration,applyRd=form.elements.applyRd.checked;
  const current=()=>gmView&&permitted&&gmGeneration===generation;
  const editInline=()=>{
    if(gmEdit?.key!==key)return false;
    const changed=gmAdjustQuickResource(c(),type,op,amount,applyRd);
    if(changed)gmQueue();
    status.textContent=changed?'Ajuste incluído nas alterações da ficha.':'O ajuste não alterou o recurso.';
    return true;
  };
  gmQuickPending.add(key);form.setAttribute('aria-busy','true');status.textContent='Aplicando ajuste…';
  try{
    if(editInline())return;
    const fresh=await apiFetch('/api/master/sheet?key='+encodeURIComponent(key),{cache:'no-store'});
    if(!fresh.ok)throw Error('Não foi possível carregar a ficha.');
    const rec=await fresh.json(),sheet=rec.sheet;
    if(!current()||editInline())return;
    sheet[campaignOverride]=rec.campaign===undefined?gmCampaign(key):rec.campaign;
    if(!gmAdjustQuickResource(sheet,type,op,amount,applyRd)){status.textContent='O ajuste não alterou o recurso.';return}
    const portrait=safePortrait(rec.portrait),thumb=portrait?await makeThumb(portrait):null;
    if(!current()||editInline())return;
    gmDataVersion++;
    const {response,snapshot}=await gmWriteSheet(key,rec.revision,sheet,portrait,thumb);
    if(response.status===409){
      if(current())refreshGM();
      throw Error('A ficha mudou durante o ajuste. Confira os valores e tente novamente.');
    }
    if(!response.ok)throw Error('Não foi possível salvar o ajuste.');
    const {revision}=await response.json();
    if(!current())return;
    gmUpdateSheetSummary(key,revision,sheet,snapshot);gmPaint();
    status.textContent='Ajuste salvo na ficha.';
  }catch(err){if(current())status.textContent=err.message||'Não foi possível salvar o ajuste.'}
  finally{gmQuickPending.delete(key);form.removeAttribute('aria-busy')}
}
function gmClose(g){
  gmCancelTimer(g);
  const id=state.sheets[0]?.id;state=g.stash.state;state.active=g.stash.active;tab=g.stash.tab;if(id&&!state.sheets.some(x=>x.id===id))portraitCache.delete(id);
  gmEdit=null;gmBar();dialog.close();inlineKey=null;
  if(!g.inlineRelations&&location.hash&&location.hash!=='#ficha')window.history.replaceState(null,'','#ficha');
  if(g.inlineRelations)trackRelationshipDirectory(null);
  openGM();
}
async function gmExit(){
  const g=gmEdit;if(!g||g.exiting)return;
  g.exiting=true;
  try{
    while(gmEdit===g&&(g.saving||gmBody()!==g.lastBody)){
      const saved=await gmFlush(g);
      if(gmEdit!==g)return;
      if(!saved){
        if(confirm('A última alteração não foi salva. Voltar ao escudo mesmo assim?'))gmClose(g);
        return;
      }
    }
    if(gmEdit===g)gmClose(g);
  }finally{g.exiting=false}
}
globalThis.addEventListener?.('beforeunload',e=>{
  if(gmEdit&&(gmEdit.saving||gmBody()!==gmEdit.lastBody)){e.preventDefault();e.returnValue=''}
});
document.addEventListener('click',e=>{
  const back=e.target.closest('a[data-sheet-link]');
  if(back&&gmEdit&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
    e.preventDefault();gmExit().then(()=>{if(!gmEdit)location.assign(back.href)});return;
  }
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v;
  if(gmEdit&&(act==='new'||act==='switch')){e.stopImmediatePropagation();notify('Volte ao escudo antes de trocar de ficha.');return}
  if(act==='master'){e.preventDefault();if(gmEdit)gmExit();return}
  if(act==='gmexit'){gmExit();return}
  if(act==='gmrefresh'){refreshGM();refreshGmEncounter()}
  if(act==='gmfilter'){gmFilter=v;gmPaint()}
  if(act==='gmhouse')gmHouseForm(v);
  if(act==='gmregistrysign')gmRegistrySignatureForm(v);
  if(act==='gmsoulmax')gmSoulMaxForm(v);
  if(act==='gmnpcs')gmNPCs(v);
  if(act==='gmrelationsession'&&gmView&&permitted&&gmData.mesas.tables.some(table=>table.id===v&&table.house?.relationships)){
    const m=gmData.mesas,tables=m.tables.map(table=>table.id===v?{...table,relationSession:uid()}:table);
    gmSaveMesas({...m,tables}).then(ok=>{if(ok)notify('Nova sessão de relações iniciada.')});
  }
  if(act==='gmnpcEdit')gmNPCs(...v.split('/'));
  if(act==='gmopen')gmOpenSheet(v);
  if(act==='gmrelations')gmOpenSheet(v,true);
  if(act==='gmselall'){for(const s of gmVisible())gmSelected.add(s.key);gmPaint()}
  if(act==='gmselclear'){gmSelected.clear();gmPaint()}
  if(act==='gmdelete'||act==='gmbulkdelete'){
    const keys=act==='gmdelete'?[v]:[...gmSelected],names=keys.map(k=>gmName(gmData.sheets.find(s=>s.key===k)||{}));if(!keys.length)return;
    openModal(keys.length===1?'Apagar ficha':'Apagar '+keys.length+' fichas','<p>'+(keys.length===1?'Apagar a ficha de <b>'+esc(names[0])+'</b>?':'Apagar estas fichas: '+names.map(n=>'<b>'+esc(n)+'</b>').join(', ')+'?')+' Elas somem também da conta dos jogadores, com retrato e histórico. Não dá para desfazer.</p><div class="entryactions">'+button('close','Voltar')+button('gmdeleteconfirm',icon('trash')+'Apagar de vez','add',keys.join('\n'))+'</div>');
  }
  if(act==='gmdeleteconfirm')gmDelete(v.split('\n'));
  if(act==='gmmesanew'||act==='gmmesarename'){
    const t=gmData.mesas.tables.find(x=>x.id===v);
    openModal(t?'Renomear mesa':'Nova mesa','<form class="form" id="gmmesaform" data-id="'+esc(t?.id||'')+'">'+field('Nome da mesa','name',t?.name||'','text','required maxlength="60" placeholder="Ex.: Campanha de Shibuya"')+'<button class="add">'+(t?'Salvar':'Criar mesa')+'</button></form>');
  }
  if(act==='gmmesadel'){const t=gmData.mesas.tables.find(x=>x.id===v);if(t)openModal('Apagar mesa','<p>Apagar a mesa <b>'+esc(t.name)+'</b>? As fichas continuam no escudo, só ficam sem mesa.</p><div class="entryactions">'+button('close','Voltar')+button('gmmesadelconfirm','Apagar mesa','add',t.id)+'</div>')}
  if(act==='gmmesadelconfirm'){const m=gmData.mesas,assign=Object.fromEntries(Object.entries(m.assign).filter(([,id])=>id!==v));dialog.close();gmFilter='all';gmSaveMesas({tables:m.tables.filter(t=>t.id!==v),assign})}
},true);
document.addEventListener('change',e=>{
  if(e.target.id==='gmmesas'&&gmView&&permitted){gmFilter=e.target.value;gmPaint();return}
  const sel=e.target.closest?.('[data-gmsel]');if(sel){if(sel.checked)gmSelected.add(sel.dataset.gmsel);else gmSelected.delete(sel.dataset.gmsel);gmPaint();return}
  const m=e.target.closest?.('[data-gmmesa]');if(m){const assign={...gmData.mesas.assign};if(m.value)assign[m.dataset.gmmesa]=m.value;else delete assign[m.dataset.gmmesa];gmSaveMesas({...gmData.mesas,assign}).then(ok=>{if(ok)notify('Ficha movida')});m.blur();return}
  if(e.target.id==='gmbulkmesa'){const to=e.target.value,assign={...gmData.mesas.assign};for(const k of gmSelected){if(to==='@none')delete assign[k];else assign[k]=to}gmSaveMesas({...gmData.mesas,assign}).then(ok=>{if(ok){notify(gmSelected.size===1?'Ficha movida':gmSelected.size+' fichas movidas');gmSelected.clear();gmPaint()}})}
});
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.dataset?.gmQuick){e.preventDefault();gmSubmitQuick(f,e.submitter?.value);return}
  if(f.id==='gmhouseform'){e.preventDefault();gmSubmitHouse(f);return}
  if(f.id==='gmregistrysignform'){e.preventDefault();gmSubmitRegistrySignature(f);return}
  if(f.id==='gmsoulmaxform'){e.preventDefault();gmSubmitSoulMax(f);return}
  if(f.id==='gmnpcform'){
    e.preventDefault();gmSubmitNPC(f);
    return;
  }
  if(f.id!=='gmmesaform')return;e.preventDefault();
  const name=f.elements.name.value.trim();if(!name)return;const m=gmData.mesas,id=f.dataset.id;
  const tables=id?m.tables.map(t=>t.id===id?{...t,name}:t):[...m.tables,{id:uid(),name}];
  dialog.close();gmSaveMesas({...m,tables}).then(ok=>{if(ok&&!id){gmFilter=tables.at(-1).id;gmPaint()}});
});
document.addEventListener('input',e=>{
  const input=e.target,form=input.form;
  if(form?.id==='gmregistrysignform'&&input.name==='signer')form.querySelector('[data-sign-preview]').textContent=input.value.trim();
});
function checkMaster(resume=false){
  paintGmSync();
  const now=Date.now(),delay=resume?1000:globalThis.combatLive?.sheetsReady?75000:gmEncounter?.combat?6000:15000;
  if(now<gmRetryAt||gmLoading||!canRefreshGmChanges())return;
  if(gmReconcile||now-lastMasterCheck>=delay)refreshGM();
  else if(gmChanges.size||gmMesasChange)refreshGmChanges();
}
setInterval(checkMaster,3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkMaster(true)});
globalThis.addEventListener?.('online',()=>checkMaster(true));
globalThis.addEventListener?.('offline',paintGmSync);
globalThis.combatLive?.onSheets(changes=>{
  if(!gmView||!permitted)return;
  for(const change of changes){
    if(change?.kind==='reconcile')gmReconcile={};
    if(change?.kind==='mesas'&&change.revision!==gmData.mesas.revision)gmMesasChange=change;
    if(change?.kind==='master-sheet'&&typeof change.revision==='string'&&typeof change.key==='string'&&
      /^escudo\/[^/]{1,200}\/[a-z0-9-]{1,64}$/i.test(change.key))gmChanges.set(change.key,change);
  }
  if(gmReconcile||gmChanges.size||gmMesasChange)queueMicrotask(()=>checkMaster());
},()=>{
  if(!gmView)return;
  gmReconcile={};queueMicrotask(()=>checkMaster());
});
