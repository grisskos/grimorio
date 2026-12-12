/* Escudo do mestre: acompanha todas as fichas da mesa, separa por mesas, abre e edita a ficha de um jogador
   e apaga fichas que não serão mais usadas (personagens mortos, testes). Só aparece para a conta do mestre. */
let gmData={sheets:[],mesas:{tables:[],assign:{},revision:null}},gmFilter='all',gmSelected=new Set();
let gmMesasSaving=false,gmDataVersion=0,lastMasterCheck=0;
const gmChanges=new Map();
let gmMesasChange=null,gmReconcile=null,gmRetryAt=0;
const gmCardMarkup=new WeakMap();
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
  return '<label class="gmmesasel"><span class="sr-only">Mesa de '+esc(gmName(s))+'</span><select data-gmmesa="'+esc(s.key)+'"><option value="">Sem mesa</option>'+gmData.mesas.tables.map(t=>'<option value="'+esc(t.id)+'" '+(gmMesaOf(s.key)===t.id?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select></label>';
}
function gmCard(s,keepRolls=false){
  const sel=gmSelected.has(s.key),campaign=gmCampaign(s.key),rules=campaign?.house,locked=rules?.lockedSoul;
  const soul=locked&&s.soulDamage!=null?soulBounds(s,fixedSoulLimit(legendarySoulEffects({
    level:s.level,abilities:s.soulAbilities,[campaignOverride]:campaign
  }))):s.soul;
  const restricted=s.energyLabel==='Estamina'||s.cls==='Restringido';
  const bars=[[s.pv,'Vida','health'],[s.pe,restricted?'Estamina':s.energyLabel||'Energia',restricted?'stamina':'energy']];
  if(!restricted&&rules?.stamina&&s.stamina)bars.push([s.stamina,'Estamina','stamina']);
  bars.push([soul,'Alma','soul']);
  return '<section class="panel pad gmcard'+(sel?' selected':'')+'" data-key="'+esc(s.key)+'"><div class="gm-card-toolbar">'+
    gmMesaSelect(s)+button('gmopen',icon('edit')+'Abrir e editar','add small',s.key)+'</div>'+
    '<div class="gmtop">'+gmThumb(s)+'<div class="gmname">'+micro([s.kind,s.cls,'Nível '+s.level,s.owner||s.account?ownerLabel(s):''].filter(Boolean).map(esc).join(' · '))+
    '<h2>'+esc(gmName(s))+'</h2></div><div class="gm-card-aside">'+
    '<label class="gmcheck" title="Selecionar"><input type="checkbox" data-gmsel="'+esc(s.key)+'" '+(sel?'checked':'')+'><span class="sr-only">Selecionar '+esc(gmName(s))+'</span></label>'+
    '<span class="cabox">CA <b>'+esc(s.ca)+'</b></span></div></div>'+gmTags({...s,soul})+
    bars.filter(([r])=>r).map(([r,label,cls])=>'<div class="resource '+cls+'"><div class="rtop"><b>'+esc(label)+'</b><span class="number">'+esc(r.value)+' <small>/ '+esc(r.max)+'</small>'+(r.temp?'<span class="temp">+'+esc(r.temp)+'</span>':'')+'</span></div><div class="track"><i style="width:'+(r.max?clamp(r.value/r.max*100,0,100):0)+'%"></i></div></div>').join('')+
    '<details class="gmoptions" data-disclosure="options"><summary>Opções</summary><div class="entryactions">'+
    (!campaign||rules?.relationships?button('gmrelations','Relações','btn small',s.key,'Editar relações de '+gmName(s)):'')+
    (locked&&soul?.max>0?button('gmsoulloss','Reduzir alma máxima','btn small',s.key):'')+
    button('gmdelete',icon('trash')+'Apagar','btn small quiet',s.key)+'</div></details>'+
    '<details class="gmrolls" data-disclosure="rolls"><summary>Últimas rolagens'+(s.history?.length?' <small>'+s.history.length+'</small>':'')+'</summary>'+
    '<div class="gm-roll-list roll-history-list">'+(keepRolls?'':rollHistoryHtml(s.history||[],gmName(s),emptyGmCardRolls))+'</div></details></section>';
}
function paintGmCards(grid,list){
  if(!list.length){
    const text=gmData.sheets.length?'Nenhuma ficha nesta mesa.':'Nenhum personagem cadastrado ainda.';
    if(grid.firstElementChild?.textContent!==text)grid.innerHTML='<p class="empty">'+text+'</p>';
    return;
  }
  const old=new Map([...grid.children].map(card=>[card.dataset.key,card]));
  let cursor=grid.firstElementChild;
  for(const sheet of list){
    const html=gmCard(sheet,true),previous=old.get(sheet.key);
    let card=previous;
    if(!previous||gmCardMarkup.get(previous)!==html){
      const template=document.createElement('template');
      template.innerHTML=html;
      card=template.content.firstElementChild;
      if(previous){
        const open=new Set([...previous.querySelectorAll('details[data-disclosure][open]')].map(details=>details.dataset.disclosure));
        for(const details of card.querySelectorAll('details[data-disclosure]'))details.open=open.has(details.dataset.disclosure);
        const rolls=previous.querySelector('.gm-roll-list');
        if(rolls)card.querySelector('.gm-roll-list').replaceWith(rolls);
        if(cursor===previous)cursor=card;
        previous.replaceWith(card);
      }
      gmCardMarkup.set(card,html);
    }
    if(card!==cursor)grid.insertBefore(card,cursor);
    cursor=card.nextElementSibling;
    old.delete(sheet.key);
  }
    paintRollHistory(card.querySelector('.gm-roll-list'),sheet.history||[],gmName(sheet),emptyGmCardRolls);
  for(const card of old.values())card.remove();
}
function gmPaint(){
  if(!gmView||!$('#gmgrid'))return;
  const tabs=[['all','Todas',gmData.sheets.length],['none','Sem mesa',gmData.sheets.filter(s=>!gmMesaOf(s.key)).length],...gmData.mesas.tables.map(t=>[t.id,t.name,gmData.sheets.filter(s=>gmMesaOf(s.key)===t.id).length])];
  if(!tabs.some(([k])=>k===gmFilter))gmFilter='all';
  const table=gmData.mesas.tables.find(t=>t.id===gmFilter);
  $('#gmmesas').innerHTML=tabs.map(([k,l,n])=>'<button type="button" role="tab" class="gmmesa" data-act="gmfilter" data-v="'+esc(k)+'" aria-selected="'+(gmFilter===k)+'">'+esc(l)+' <small>'+n+'</small></button>').join('')+button('gmmesanew',icon('plus')+'Nova mesa','gmmesaadd')+
    (table?button('gmhouse','Regras da casa','btn small',gmFilter)+button('gmregistrysign','Assinatura do registro','btn small',gmFilter)+
    (table.house?.relationships?button('gmnpcs','NPCs da mesa','btn small',gmFilter)+button('gmrelationsession','Nova sessão de relações','btn small',gmFilter):'')+
    button('gmmesarename',icon('edit')+'Renomear','btn small',gmFilter)+button('gmmesadel',icon('trash')+'Apagar mesa','btn small quiet',gmFilter):'');
  for(const k of [...gmSelected])if(!gmData.sheets.some(s=>s.key===k))gmSelected.delete(k);
  const n=gmSelected.size,list=gmVisible();
  $('#gmselbar').hidden=!n&&!list.length;
  $('#gmselbar').innerHTML=n?'<b>'+n+(n===1?' ficha selecionada':' fichas selecionadas')+'</b><label>Mover para <select id="gmbulkmesa"><option value="" disabled selected>escolha a mesa</option><option value="@none">Sem mesa</option>'+gmData.mesas.tables.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('')+'</select></label>'+button('gmbulkdelete',icon('trash')+'Apagar selecionadas','btn small quiet')+button('gmselclear','Limpar seleção','btn small'):
    (list.length?button('gmselall',list.length===1?'Selecionar a ficha desta lista':'Selecionar as '+list.length+' desta lista','btn small'):'');
  paintGmCards($('#gmgrid'),[...list].sort((a,b)=>gmName(a).localeCompare(gmName(b),'pt-BR')));
  trackGmEncounter();
  trackMasterTools(table?.id??null);
  globalThis.tableRollFeed?.track();
}
async function refreshGM(){
  if(!gmView||!permitted||gmLoading||gmMesasSaving||document.hidden||globalThis.navigator?.onLine===false)return;
  gmLoading=true;lastMasterCheck=Date.now();const generation=gmGeneration,version=gmDataVersion;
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
  }catch{if(gmView)$('#gmstatus').textContent='Falha ao atualizar. Tente novamente.'}finally{gmLoading=false}
}
function applyGmState(sheets,mesas){
  gmData={sheets,mesas};
  if(gmEdit?.inlineRelations){gmEdit.campaign=gmCampaign(gmEdit.key);if(!relationshipsEnabled(c()))gmPaintRelationships(c())}
  gmPaint();
  $('#gmstatus').textContent='Atualizado às '+new Date().toLocaleTimeString('pt-BR');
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
  gmLoading=true;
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
    discardGmChanges(queued,mesasChange);
  }catch{gmRetryAt=Date.now()+3000}
  finally{gmLoading=false}
}
function openGM(){
  if(!permitted)return;navMode(true);
  $('#main').innerHTML='<div class="intro"><div><div class="eyebrow">Controle do mestre · grisskos</div><h1>Escudo do mestre</h1></div><div class="intro-right">'+
    '<a class="btn pagelink" href="/mestre/arena/" target="_blank" rel="noopener">'+icon('dice')+'Arena</a>'+
    button('gmrefresh',icon('clock')+' Atualizar','btn')+'</div></div>'+
    '<div class="gmmesas" id="gmmesas" role="tablist" aria-label="Mesas"></div><div class="gm-layout">'+
    '<div class="col"><div class="gmselbar" id="gmselbar" hidden></div><p class="sectionhint" id="gmstatus" role="status">Carregando fichas…</p>'+
    '<section class="panel pad gm-encounter" id="gmcombat" aria-label="Iniciativa e rodadas" hidden></section><div id="gmrelationshippanel" hidden></div><div id="gmgrid"></div></div>'+
    '<aside class="col gm-tools" id="roller" aria-label="Ferramentas do mestre"><div id="gm-roller"></div>'+
    '<label class="panel pad gm-share"><input type="checkbox" id="gm-share-roll" disabled> Compartilhar minhas rolagens nesta mesa</label>'+
    globalThis.tableRollFeed.slot()+'<section class="panel pad"><div class="skilltools"><h2>Ataques do mestre</h2>'+
    button('gm-attack-new',icon('plus')+'Ataque','add small')+'</div><div id="gm-attacks"></div></section>'+
    '<section class="panel pad"><h2>Minhas últimas rolagens</h2><div id="gm-local-rolls" class="roll-history-list"></div></section></aside></div>';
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
    houseSettings(table.house)+'<button class="add" type="submit">Salvar regras da campanha</button></form>');
}

async function gmSubmitHouse(form){
  const m=gmData.mesas,id=form.dataset.table;
  if(!gmView||!permitted||gmMesasSaving||!m.tables.some(table=>table.id===id))return;
  const data=new FormData(form);
  const house=Object.fromEntries(houseRules.filter(([key])=>data.has('house:'+key)).map(([key])=>[key,true]));
  const tables=m.tables.map(table=>table.id===id?{...table,house}:table);
  if(await gmSaveMesas({...m,tables})){
    if(dialog.open&&$('#gmhouseform')===form)dialog.close();
    if(gmEdit?.inlineRelations)render();
    notify('Regras da campanha salvas.');
  }
}

function gmRegistrySignatureForm(id){
  const table=gmData.mesas.tables.find(entry=>entry.id===id);
  if(!gmView||!permitted||!table)return;
  openModal('Assinatura do registro · '+table.name,'<form class="form" id="gmregistrysignform" data-table="'+esc(id)+'">'+
    field('Assinado por','signer',table.registrySigner||'','text','maxlength="72"')+
    '<div class="registry-sign-preview" aria-hidden="true"><span class="registry-autograph" data-sign-preview>'+esc(table.registrySigner||'')+'</span></div>'+
    '<p class="sectionhint">O nome aparece no Registro das fichas desta campanha. Deixe o campo vazio para retirar a assinatura.</p>'+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Salvar assinatura</button></div></form>');
}

async function gmSubmitRegistrySignature(form){
  const m=gmData.mesas,id=form.dataset.table;
  if(!gmView||!permitted||gmMesasSaving||!m.tables.some(table=>table.id===id))return;
  const signer=form.elements.signer.value.trim();
  if(signer.length>72||/[\x00-\x1f\x7f]/.test(signer)){
    form.querySelector('[role="alert"]').textContent='Informe um nome de até 72 caracteres em uma linha.';return;
  }
  const tables=m.tables.map(table=>table.id===id?{...table,registrySigner:signer||undefined}:table);
  if(await gmSaveMesas({...m,tables})){
    if(dialog.open&&$('#gmregistrysignform')===form)dialog.close();
    notify('Assinatura do registro salva.');
  }
}

function gmSoulLossForm(key){
  if(!permitted||(!gmView&&gmEdit?.key!==key))return;
  const character=gmData.sheets.find(s=>s.key===key);
  const campaign=gmEdit?.key===key?gmEdit.campaign:gmCampaign(key);
  if(!campaign?.house?.lockedSoul)return;
  openModal('Reduzir alma máxima'+(character?' · '+gmName(character):''),
    '<form class="form" id="gmsoullossform" data-key="'+esc(key)+'">'+
    '<p class="sectionhint">Reduz o limite da alma. Se o valor atual ultrapassar o novo limite, ele também baixa até esse limite.</p>'+
    field('Pontos a reduzir do máximo','amount','','number','required min="1" max="100000" step="1"')+
    '<p class="attackerror" role="alert"></p><button class="add" type="submit">Reduzir máximo</button></form>');
}

async function gmSubmitSoulLoss(form){
  const key=form.dataset.key,amount=Number(form.elements.amount.value);
  if(!permitted||(!gmView&&gmEdit?.key!==key)||form.dataset.saving||!Number.isSafeInteger(amount)||amount<1||amount>100000)return;
  const generation=gmGeneration,editing=gmEdit?.key===key?gmEdit:null;
  const current=()=>dialog.open&&$('#gmsoullossform')===form&&gmGeneration===generation;
  const error=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]');
  form.dataset.saving='true';submit.disabled=true;error.textContent='';
  try{
    if(editing&&!await gmFlush(editing))throw Error('Aguarde o salvamento da ficha antes de aplicar o dano.');
    if(!current())return;
    const response=await apiFetch('/api/master/sheet?key='+encodeURIComponent(key),{cache:'no-store'});
    if(!response.ok)throw Error('Não foi possível carregar a ficha.');
    const rec=await response.json(),a=rec.sheet;
    if(!current())return;
    if(!rec.campaign?.house?.lockedSoul)throw Error('A campanha precisa usar a alma com base fixa.');
    a[campaignOverride]=rec.campaign;
    const r=liveResources(a),max=r.soul,value=r.soulStatus.cur,loss=Math.min(amount,max);
    if(loss<=0)throw Error('A alma já está no limite de redução.');
    trackResources(a,'Alma máxima reduzida pelo mestre',()=>{
      a.soulMaxLoss=(Number(a.soulMaxLoss)||0)+loss;
      // O dano atual é armazenado como a diferença em relação ao máximo.
      if(value>0)a.soulDamage=Math.max(0,max-loss-value);
    });
    const portrait=safePortrait(rec.portrait),thumb=portrait?await makeThumb(portrait):null;
    if(!current())return;
    const snapshot={...summary(a),thumb:thumb||undefined};
    delete a[campaignOverride];
    gmDataVersion++;
    const saved=await apiFetch('/api/master/sheet',{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},
      body:JSON.stringify({key,revision:rec.revision,sheet:a,portrait,summary:snapshot})});
    if(!saved.ok){
      const result=await saved.json();
      throw Error(result.error||'Não foi possível aplicar o dano.');
    }
    const {revision}=await saved.json();
    gmDataVersion++;
    gmData.sheets=gmData.sheets.map(row=>row.key===key?{...row,...snapshot,soulDamage:Number(a.soulDamage)||0,soulMaxLoss:a.soulMaxLoss,revision}:row);
    if(editing&&gmEdit===editing){
      state={sheets:[a],active:a.id};
      portraitCache.set(a.id,portrait);ensureThumb(a.id,portrait);
      editing.revision=revision;editing.campaign=rec.campaign;editing.lastBody=gmBody();
      gmStatus('Salvo na ficha do jogador');
      render();
    }
    gmPaint();
    if(current())dialog.close();
    notify('Alma máxima reduzida em '+loss+'.');
  }catch(err){
    if(current())error.textContent=err.message||'Não foi possível aplicar o dano.';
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
    const r=await apiFetch('/api/master/sheet',{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},body:JSON.stringify({key:g.key,revision:g.revision,sheet,portrait,summary:{...summary(sheet),thumb:thumb||undefined}})});
    if(r.status===409){
      const fresh=await apiFetch('/api/master/sheet?key='+encodeURIComponent(g.key),{cache:'no-store'});
      if(fresh.status===410){notify('A ficha foi apagada.');gmClose(g);return true}
      if(!fresh.ok)throw Error();
      const rec=await fresh.json();
      g.revision=rec.revision;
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
    if(gmBody()===body)gmStatus('Salvo na ficha do jogador');
    return true;
  }catch{gmStatus('Falha ao salvar · tentando de novo');return false}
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
  if(act==='gmsoulloss')gmSoulLossForm(v);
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
  const sel=e.target.closest?.('[data-gmsel]');if(sel){if(sel.checked)gmSelected.add(sel.dataset.gmsel);else gmSelected.delete(sel.dataset.gmsel);gmPaint();return}
  const m=e.target.closest?.('[data-gmmesa]');if(m){const assign={...gmData.mesas.assign};if(m.value)assign[m.dataset.gmmesa]=m.value;else delete assign[m.dataset.gmmesa];gmSaveMesas({...gmData.mesas,assign}).then(ok=>{if(ok)notify('Ficha movida')});m.blur();return}
  if(e.target.id==='gmbulkmesa'){const to=e.target.value,assign={...gmData.mesas.assign};for(const k of gmSelected){if(to==='@none')delete assign[k];else assign[k]=to}gmSaveMesas({...gmData.mesas,assign}).then(ok=>{if(ok){notify(gmSelected.size===1?'Ficha movida':gmSelected.size+' fichas movidas');gmSelected.clear();gmPaint()}})}
});
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id==='gmhouseform'){e.preventDefault();gmSubmitHouse(f);return}
  if(f.id==='gmregistrysignform'){e.preventDefault();gmSubmitRegistrySignature(f);return}
  if(f.id==='gmsoullossform'){e.preventDefault();gmSubmitSoulLoss(f);return}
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
  const now=Date.now(),delay=resume?1000:globalThis.combatLive?.sheetsReady?75000:gmEncounter?.combat?6000:15000;
  if(now<gmRetryAt||gmLoading||!canRefreshGmChanges())return;
  if(gmReconcile||now-lastMasterCheck>=delay)refreshGM();
  else if(gmChanges.size||gmMesasChange)refreshGmChanges();
}
setInterval(checkMaster,3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkMaster(true)});
globalThis.addEventListener?.('online',()=>checkMaster(true));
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
