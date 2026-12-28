// A ficha e o retrato viajam juntos. A revisão impede que dois aparelhos
// sobrescrevam silenciosamente as alterações um do outro.
let account='',syncLabel='Carregando fichas…',timer,busy=false,polling=false;
const revisions=new Map(), knownBodies=new Map(), drafts=new Map(), removedIds=new Set();
const committedBookCovers=new Map();
const characterCampaigns=new Map();
const storagePrefix=()=>key+':pending:'+account+':';
function statusLabel(label){
  syncLabel=label;
  $('#syncstatus')?.replaceChildren(label);
  const badge=document.querySelector('.saved');
  if(badge)badge.textContent=label;
  const noteStatus=$('#notebook-root [data-note-sync]');
  if(noteStatus)noteStatus.textContent=label;
}
function showAccount(){
  $('#accountbar').innerHTML='<span id="syncstatus"></span>'+
    (!masterPage&&hasLegacy()?'<button id="import-old">Importar fichas deste navegador</button>':'')+
    '<button id="logout">Sair da conta</button>';
  $('#logout').onclick=async()=>{if(drafts.size){await flush();if(drafts.size){notify('Aguarde o envio das alterações antes de sair.');return}}const {error}=await authClient.auth.signOut({scope:'local'});if(error){notify('Falha ao sair. Tente novamente.');return}location.assign('/')};
  $('#import-old')?.addEventListener('click',importLegacy);
  statusLabel(syncLabel);
}
function hasLegacy(){
  try{return !!localStorage.getItem(key)&&!localStorage.getItem(key+':imported')}catch{return false}
}
function payload(sheet){return JSON.stringify({sheet,portrait:portraitOf(sheet)})}
function rememberBookCoverBody(id,body){
  if(body.includes('"bookCover":"data:image/'))committedBookCovers.set(id,body);else committedBookCovers.delete(id);
}
function persist(d){
  try{localStorage.setItem(storagePrefix()+d.token,JSON.stringify(d));return true}catch{return false}
}
function discard(d){try{localStorage.removeItem(storagePrefix()+d.token)}catch{}}
function schedule(delay=250){clearTimeout(timer);timer=setTimeout(flush,delay)}
function queueChanges(){
  if(gmEdit)return;
  let stored=true;
  for(const sheet of state.sheets){
    const body=payload(sheet);
    if(knownBodies.get(sheet.id)===body)continue;
    const old=drafts.get(sheet.id);
    const draft={token:old?.token||uid(),revision:old?old.revision:(revisions.get(sheet.id)||null),body};
    drafts.set(sheet.id,draft);knownBodies.set(sheet.id,body);
    stored=persist(draft)&&stored;
  }
  if(drafts.size){statusLabel(stored?'Sincronização pendente':'Enviando · mantenha esta aba aberta');schedule()}
}
// Reenvia uma ficha sem mudança de conteúdo (ex.: para gravar a miniatura do retrato no resumo).
function forceSync(id){
  if(gmEdit||drafts.has(id))return;
  const sheet=state.sheets.find(x=>x.id===id);if(!sheet||!revisions.has(id))return;
  const body=payload(sheet),draft={token:uid(),revision:revisions.get(id),body};
  drafts.set(id,draft);knownBodies.set(id,body);persist(draft);schedule(1500);
}
async function listCharacters(){
  const records=[];let cursor='';
  do{
    const r=await apiFetch('/api/characters'+(cursor?'?cursor='+encodeURIComponent(cursor):''),{cache:'no-store'});
    if(!r.ok)throw Error('Não foi possível carregar as fichas.');
    const page=await r.json();if(page.account!==account)throw Error('Conta alterada. Reabra o Grimório.');
    records.push(...page.records);cursor=page.cursor;
  }while(cursor);
  return records;
}
async function fetchRecord(id){
  const r=await apiFetch('/api/characters?id='+encodeURIComponent(id),{cache:'no-store'});
  if(r.status===404)return null;if(!r.ok)throw Error('Não foi possível carregar a ficha.');
  const data=await r.json();if(data.account!==account)throw Error('Conta alterada. Reabra o Grimório.');
  return data.record;
}
function updateCharacterCampaign(id,campaign){
  if(campaign===undefined)return false;
  const previous=characterCampaigns.get(id)||null;
  if(JSON.stringify(previous)===JSON.stringify(campaign))return false;
  if(campaign)characterCampaigns.set(id,campaign);else characterCampaigns.delete(id);
  return true;
}
function install(sheet,portrait,campaign,{draft=false}={}){
  updateCharacterCampaign(sheet.id,campaign);
  const i=state.sheets.findIndex(a=>a.id===sheet.id);
  if(i<0)state.sheets.push(sheet);else state.sheets[i]=sheet;
  portraitCache.set(sheet.id,portrait||null);
  const body=payload(sheet);knownBodies.set(sheet.id,body);if(!draft)rememberBookCoverBody(sheet.id,body);
  ensureThumb(sheet.id,portrait||null);
}
function copyConflict(sheet){
  const copy={...sheet,id:uid(),name:sheet.name+' (cópia recuperada)'};
  if(!permitted){delete copy.soulMaxLoss;delete copy.soulMaxBonus}
  if(!permitted&&copy.registry?.status){copy.registry={...copy.registry};delete copy.registry.status}
  if(copy.relationships&&!permitted)copy.relationships=copy.relationships.filter(relation=>relation.kind!=='npc'||relation.personal)
    .map(relation=>{
      const preserved={...relation,points:['neutral','neutral','neutral']};
      delete preserved.level;delete preserved.attitude;
      if(relation.kind==='npc'){delete preserved.rank;delete preserved.bank;delete preserved.spentSession}
      return preserved;
    });
  return copy;
}
// Ficha apagada pelo mestre: some deste aparelho também.
function dropSheet(id){
  const d=drafts.get(id);if(d){drafts.delete(id);discard(d)}
  const gone=state.sheets.find(x=>x.id===id);removedIds.add(id);
  characterCampaigns.delete(id);
  committedBookCovers.delete(id);
  state.sheets=state.sheets.filter(x=>x.id!==id);knownBodies.delete(id);portraitCache.delete(id);
  if(state.active===id){state.active=state.sheets[0]?.id??null;lastRoll=null;if(location.hash&&location.hash!=='#ficha')location.hash='ficha'}
  if(gone)notify('O mestre apagou a ficha de '+gone.name+'.');
}
async function flush(){
  if(!authenticated||busy||!drafts.size||gmEdit)return;
  busy=true;
  try{
    for(const [id,d] of drafts){
      const {sheet,portrait}=JSON.parse(d.body);
      if(portrait)await ensureThumb(id,portrait);
      const previous=committedBookCovers.get(id);
      let content={sheet};
      if(previous){
        const {omitUnchangedBookCovers}=await import('./skill-book-covers.mjs');
        content=omitUnchangedBookCovers(sheet,JSON.parse(previous).sheet);
      }
      const r=await apiFetch('/api/characters',{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},
        body:JSON.stringify({...content,portrait,summary:summary(sheet),revision:d.revision})});
      if(r.status===410){dropSheet(id);if(!gmView)render();continue}
      if(r.status===409){
        const remote=await fetchRecord(id);
        if(remote?.removed){dropSheet(id);if(!gmView)render();continue}
        if(!remote?.sheet)throw Error('Reabra a página para atualizar as fichas.');
        const latest=drafts.get(id);
        const duplicate=JSON.stringify({sheet:remote.sheet,portrait:remote.portrait})===d.body;
        if(duplicate&&latest!==d){revisions.set(id,remote.revision);rememberBookCoverBody(id,d.body);latest.revision=remote.revision;persist(latest);continue}
        let copy;
        if(!duplicate){
          const local=JSON.parse(latest.body);copy=copyConflict(local.sheet);
          state.sheets.push(copy);portraitCache.set(copy.id,local.portrait);
        }
        drafts.delete(id);discard(d);install(remote.sheet,remote.portrait,remote.campaign);revisions.set(id,remote.revision);
        if(copy){state.active=copy.id;queueChanges();notify('Edições simultâneas. Sua versão foi preservada como cópia.')}
        if(!gmView)render();continue;
      }
      if(!r.ok)throw Error(r.status===401||r.status===403?'Sessão alterada · entre novamente':r.status===413?'Ficha grande demais · reduza o retrato':'Envio pendente · tentando novamente');
      const {revision}=await r.json();revisions.set(id,revision);
      rememberBookCoverBody(id,d.body);
      const latest=drafts.get(id);
      if(latest===d){drafts.delete(id);discard(d)}else{latest.revision=revision;persist(latest)}
    }
    statusLabel(drafts.size?'Sincronização pendente':'Salvo na conta');
    if(drafts.size)schedule();
  }catch(e){statusLabel(e.message==='Failed to fetch'?'Sem conexão · envio pendente':e.message);schedule(5000)}
  finally{busy=false}
}
// Busca mudanças feitas em outro aparelho ou pelo mestre (fichas sem envio pendente são atualizadas).
const typing=()=>inlineKey||dialog.open||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
const pauseRemote=()=>masterPage||!authenticated||busy||gmEdit||gmView||document.hidden||globalThis.navigator?.onLine===false||typing();
let remoteNeedsRender=false,lastCharacterCheck=0,remoteReconcile=null,characterRetryAt=0;
const characterChanges=new Map();
function checkCharacters(resume=false){
  const now=Date.now(),delay=resume?1000:globalThis.combatLive?.sheetsReady?75000:playerEncounter?.combat?20000:30000;
  if(now<characterRetryAt||polling||pauseRemote())return;
  if(remoteReconcile||now-lastCharacterCheck>=delay)syncCharacters(true);
  else if(characterChanges.size)syncCharacters(false);
}
async function syncCharacters(full){
  const queued=[...characterChanges],reconcile=remoteReconcile;
  const result=await pollRemote(full?null:queued.map(([,change])=>change));
  if(!result){characterRetryAt=Date.now()+3000;return}
  if(full&&reconcile===remoteReconcile)remoteReconcile=null;
  for(const [id,change] of queued)if(characterChanges.get(id)===change)characterChanges.delete(id);
}
function applyRemoteCampaign(id,campaign,revision){
  const previous=characterCampaigns.get(id);
  if(!updateCharacterCampaign(id,campaign))return false;
  if(revisions.get(id)===revision&&JSON.stringify(previous?.house??null)!==JSON.stringify(campaign?.house??null))forceSync(id);
  return true;
}
function acceptRemoteSheet(rec,names){
  const had=state.sheets.some(x=>x.id===rec.id);
  if(rec.removed){
    if(had)dropSheet(rec.id);else removedIds.add(rec.id);
    return had;
  }
  if(!rec.sheet||drafts.has(rec.id)||revisions.get(rec.id)===rec.revision)return false;
  revisions.set(rec.id,rec.revision);install(rec.sheet,rec.portrait,rec.campaign);
  if(had)names.push(rec.sheet.name);
  return true;
}
async function pollRemote(changes=null){
  if(polling||pauseRemote())return;
  polling=true;if(!changes)lastCharacterCheck=Date.now();
  const owner=account,names=[];
  const current=()=>account===owner&&!pauseRemote();
  let changed=false,cursor='';
  try{
    if(changes){
      for(const entry of changes){
        const before=revisions.get(entry.id);
        if(entry.kind==='sheet'&&before===entry.revision)continue;
        const rec=await fetchRecord(entry.id);
        if(!current())return;
        if(!rec||revisions.get(entry.id)!==before)continue;
        if(!rec.removed)changed=applyRemoteCampaign(rec.id,rec.campaign,rec.revision)||changed;
        changed=acceptRemoteSheet(rec,names)||changed;
      }
      return true;
    }
    do{
      const path='/api/characters?index=1'+(cursor?'&cursor='+encodeURIComponent(cursor):'');
      const r=await apiFetch(path,{cache:'no-store'});if(!r.ok)return;
      const page=await r.json();if(page.account!==owner||!current())return;
      for(const e of page.index){
        if(e.removed){changed=acceptRemoteSheet(e,names)||changed;continue}
        changed=applyRemoteCampaign(e.id,e.campaign,e.revision)||changed;
        if(drafts.has(e.id)||revisions.get(e.id)===e.revision)continue;
        const before=revisions.get(e.id);
        const rec=await fetchRecord(e.id);
        if(!current())return;
        if(!rec||revisions.get(e.id)!==before)continue;
        changed=acceptRemoteSheet(rec,names)||changed;
      }
      cursor=page.cursor;
    }while(cursor);
    return true;
  }catch{}finally{
    polling=false;
    if(changed&&account===owner&&!gmEdit){
      if(!state.sheets.some(x=>x.id===state.active))state.active=state.sheets[0]?.id??null;
      remoteNeedsRender=true;
      if(names.length)notify('Ficha atualizada em outro lugar: '+names.join(', '));
    }
    if(remoteNeedsRender&&account===owner&&!gmView&&!pauseRemote()){
      remoteNeedsRender=false;render();
    }
  }
}
function restoreDrafts(){
  const saved=[];
  try{for(const k of Object.keys(localStorage))if(k.startsWith(storagePrefix()))saved.push(JSON.parse(localStorage.getItem(k)))}catch{}
  for(const d of saved){
    let {sheet,portrait}=JSON.parse(d.body);
    if(knownBodies.get(sheet.id)===d.body||removedIds.has(sheet.id)){discard(d);continue}
    if(drafts.has(sheet.id)||(revisions.get(sheet.id)||null)!==d.revision){
      sheet=copyConflict(sheet);d.body=JSON.stringify({sheet,portrait});d.revision=null;persist(d);
    }
    install(sheet,portrait,undefined,{draft:true});drafts.set(sheet.id,d);
  }
}
function importLegacy(){
  let local;
  try{local=JSON.parse(localStorage.getItem(key))}catch{}
  if(!local?.sheets?.length)return;
  if(!confirm('Importar as '+local.sheets.length+' ficha(s) deste navegador para a conta conectada?'))return;
  for(let sheet of local.sheets){
    const portrait=localStorage.getItem(portraitStore+sheet.id);
    if(knownBodies.get(sheet.id)===JSON.stringify({sheet,portrait}))continue;
    if(state.sheets.some(x=>x.id===sheet.id))sheet=copyConflict(sheet);
    state.sheets.push(sheet);portraitCache.set(sheet.id,portrait);ensureThumb(sheet.id,portrait);state.active=sheet.id;
  }
  queueChanges();render();showAccount();
  if(!drafts.size||[...drafts.values()].every(persist)){
    try{localStorage.setItem(key+':imported',account)}catch{}
    showAccount();
  }
}
async function startAccount(){
  try{
    const session=await apiFetch('/api/session',{cache:'no-store'});
    if(session.status===401){
      loginForm();return;
    }
    if(!session.ok)throw Error();
    const info=await session.json();account=info.account;permitted=info.gm===true;
    if(masterPage){
      if(!permitted){location.replace('/');return}
      authenticated=true;$('#gmnav').hidden=false;syncLabel='Conta do mestre';
      document.body.classList.remove('loading-account');
      showAccount();openGM();return;
    }
    const records=await listCharacters();state.sheets=[];characterCampaigns.clear();
    for(const r of records){revisions.set(r.id,r.revision);if(r.removed)removedIds.add(r.id);else if(r.sheet)install(r.sheet,r.portrait,r.campaign)}
    restoreDrafts();
    state.active=state.sheets[0]?.id??null;
    authenticated=true;$('#gmnav').hidden=!permitted;
    if(permitted)$('#gmnav').onclick=async event=>{
      if(!drafts.size||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      const destination=event.currentTarget.href;
      event.preventDefault();
      await flush();
      if(drafts.size)notify('Aguarde o envio das alterações antes de abrir o Escudo.');
      else location.assign(destination);
    };
    document.body.classList.remove('loading-account');syncLabel=drafts.size?'Sincronização pendente':records.some(r=>r.sheet)?'Salvo na conta':'Nenhuma ficha salva';
    showAccount();render();if(drafts.size)schedule();
    // Fichas com retrato e sem miniatura no servidor: reenvia uma vez para o escudo do mestre mostrar o rosto.
    for(const r of records)if(r.sheet&&r.portrait&&!r.thumb)ensureThumb(r.id,r.portrait).then(t=>{if(t)forceSync(r.id)});
    lastCharacterCheck=Date.now();
    if(!startAccount.polling)startAccount.polling=setInterval(checkCharacters,5000);
    globalThis.combatLive?.sync();
  }catch{$('#accountbar').innerHTML='Não foi possível carregar a conta. <a href="/">Tentar novamente</a>'}
}
window.addEventListener('online',()=>{schedule(0);checkCharacters(true)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&drafts.size)flush();if(!document.hidden)checkCharacters(true)});
if(!masterPage)globalThis.combatLive?.onSheets(changes=>{
  for(const change of changes){
    if(change?.kind==='reconcile')remoteReconcile={};
    if(!['sheet','campaign'].includes(change?.kind)||typeof change.id!=='string'||!/^[a-z0-9-]{1,64}$/i.test(change.id))continue;
    if(change.kind==='sheet'&&revisions.get(change.id)===change.revision)continue;
    characterChanges.set(change.id,change);
  }
  if(remoteReconcile||characterChanges.size)queueMicrotask(()=>checkCharacters());
},()=>{remoteReconcile={};queueMicrotask(()=>checkCharacters())});
initAuth();
