const $=selector=>document.querySelector(selector);
const masterPage=true;
let account='',authenticated=false,arenaFrame=null,savedArena=null,savedHistory=null;
let arenaLoad=null;
let arenaDatabase=null;
let arenaCatalogQueue=Promise.resolve();
let arenaHistoryQueue=Promise.resolve();
let pendingArenaMatch=null,writingArenaMatch=false;
const arenaKey=()=> 'grimorio-arena-v1:'+account;
const darkTheme=()=>document.documentElement.dataset.theme==='dark';
try{if(!localStorage.getItem('grimorio-tema'))applyTheme(true,false)}catch{}

function openArenaError(){
  const status=$('#arena-status');
  status.hidden=false;
  status.innerHTML='Não foi possível abrir a Arena. <button class="linkbtn" type="button">Tentar novamente</button>';
  status.querySelector('button').onclick=loadArena;
}

function finishArenaLoad(load){
  if(arenaLoad!==load)return false;
  clearTimeout(load.timer);
  arenaLoad=null;
  return true;
}

function failArenaLoad(load){
  if(!finishArenaLoad(load))return;
  load.controller.abort();
  arenaFrame?.remove();
  arenaFrame=null;
  openArenaError();
}

function legacyPortraitQuery(raw){
  const query=new URLSearchParams();
  try{
    const fighters=JSON.parse(raw)?.fighters;
    const portraits=new Set([fighters?.A?.img,fighters?.B?.img]);
    for(const img of portraits){
      if(typeof img!=='string')continue;
      const match=/^(nitro|persefone|lucius)(?:\.webp)?$/.exec(img);
      if(match)query.append('legacyPortrait',match[1]);
    }
  }catch{}
  return query.size?'?'+query:'';
}

async function loadArena(){
  if(arenaLoad)return;
  const status=$('#arena-status'),owner=account;
  const controller=new AbortController();
  const load={controller,timer:setTimeout(()=>failArenaLoad(load),15000)};
  arenaLoad=load;
  status.textContent='Carregando Arena…';
  status.hidden=false;
  let state=null;
  try{state=localStorage.getItem(arenaKey())}catch{}
  try{
    const [match,archive]=await Promise.all([
      arenaTransaction('match','readonly',store=>store.get(owner)).catch(()=>null),
      arenaTransaction('history','readonly',store=>store.get(owner)).catch(()=>null)
    ]);
    if(arenaLoad!==load)return;
    let fallbackTime=0;
    try{fallbackTime=Number(JSON.parse(state||'null')?.savedAt)||0}catch{}
    if(typeof match?.state==='string'&&(match.updatedAt||0)>=fallbackTime)state=match.state;
    const response=await apiFetch('/api/master/arena'+legacyPortraitQuery(state),{cache:'no-store',signal:controller.signal});
    if(arenaLoad!==load)return;
    if(response.status===403||response.status===401){finishArenaLoad(load);location.replace('/');return}
    if(!response.ok)throw Error();
    const html=await response.text();
    if(arenaLoad!==load||!authenticated||owner!==account)return;
    savedArena=state;
    savedHistory=archive?.history||null;
    arenaFrame=document.createElement('iframe');
    arenaFrame.className='arena-frame';
    arenaFrame.title='Simulador de confrontos';
    arenaFrame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals');
    arenaFrame.srcdoc=html;
    status.after(arenaFrame);
  }catch{failArenaLoad(load)}
}

async function startAccount(){
  const response=await apiFetch('/api/session',{cache:'no-store'});
  if(response.status===401){loginForm();return}
  if(!response.ok)throw Error();
  const session=await response.json();
  if(session.gm!==true){location.replace('/');return}
  account=session.account;
  authenticated=true;
  document.body.classList.remove('loading-account');
  $('#accountbar').innerHTML='<span>Conta do mestre</span><button type="button" id="logout">Sair da conta</button>';
  $('#logout').onclick=async()=>{
    const {error}=await authClient.auth.signOut({scope:'local'});
    if(error){$('#accountbar span').textContent='Não foi possível sair. Tente novamente.';return}
    location.assign('/');
  };
  await loadArena();
}

function openArenaDatabase(){
  if(!arenaDatabase)arenaDatabase=new Promise((resolve,reject)=>{
    const request=indexedDB.open('grimorio-arena-local',2);
    let blocked=false;
    request.onupgradeneeded=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('catalog'))db.createObjectStore('catalog',{keyPath:['owner','id']}).createIndex('owner','owner');
      if(!db.objectStoreNames.contains('history'))db.createObjectStore('history',{keyPath:'owner'});
      if(!db.objectStoreNames.contains('match'))db.createObjectStore('match',{keyPath:'owner'});
    };
    request.onblocked=()=>{blocked=true;reject(Error('Feche outras abas da Arena para atualizar o armazenamento local.'))};
    request.onsuccess=()=>{
      const db=request.result;
      if(blocked){db.close();return}
      db.onversionchange=()=>{db.close();arenaDatabase=null};
      resolve(db);
    };
    request.onerror=()=>reject(request.error);
  }).catch(error=>{arenaDatabase=null;throw error});
  return arenaDatabase;
}
async function arenaTransaction(store,mode,work){
  const db=await openArenaDatabase();
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction(store,mode);
    const result=work(transaction.objectStore(store));
    transaction.oncomplete=()=>resolve(result?.result);
    transaction.onabort=transaction.onerror=()=>reject(transaction.error);
  });
}
const arenaCatalogId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const listArenaCatalog=owner=>arenaTransaction('catalog','readonly',store=>store.index('owner').getAll(owner));

function arenaCatalogTraits(input){
  if(!Array.isArray(input))return [];
  const result=[];
  for(const trait of input.slice(0,100)){
    if(!trait||typeof trait!=='object')continue;
    const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
    const n=Number(trait.value),value=trait.value==null||!Number.isFinite(n)?null:Math.max(-100000,Math.min(100000,n));
    if(typeof trait.preset==='string'&&/^[a-z-]{1,40}$/.test(trait.preset))result.push({preset:trait.preset,value});
    else{
      const name=text(trait.name,100);
      if(name)result.push({name,description:text(trait.description,400),category:text(trait.category,60),value:value??0});
    }
  }
  return result;
}

function arenaCatalogRecord(input){
  if(!input||typeof input!=='object'||typeof input.name!=='string'||!input.name.trim())throw Error('Informe o nome do combatente.');
  const value=Number(input.power);
  if(!Number.isInteger(value)||value<1||value>99999)throw Error('Informe um poder inteiro de 1 a 99.999.');
  const text=(key,length)=>typeof input[key]==='string'?input[key].trim().slice(0,length):'';
  const img=arenaImage(input.img)?input.img:'';
  return {name:text('name',100),rank:text('rank',100),power:value,
    bonus:[-30,-15,0,15,30,60].includes(Number(input.bonus))?Number(input.bonus):0,
    desc:text('desc',2000),campaign:text('campaign',100),favorite:input.favorite===true,img,traits:arenaCatalogTraits(input.traits)};
}
const arenaImage=img=>typeof img==='string'&&img.length<=300000&&
  /^data:image\/(?:jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(img);
async function updateArenaCatalog(owner,operation,entry){
  if(operation==='list')return;
  if(operation==='import'){
    if(entry?.version!==1||!Array.isArray(entry.combatants))throw Error('Escolha um backup do catálogo da Arena.');
    const imported=entry.combatants.map(raw=>({id:arenaCatalogId.test(raw?.id)?raw.id:'',...arenaCatalogRecord(raw)}));
    await arenaTransaction('catalog','readwrite',store=>{
      const found=store.index('owner').getAllKeys(owner);
      found.onsuccess=()=>{
        const used=new Set(found.result.map(([,id])=>id));
        for(const row of imported){
          const id=row.id&&!used.has(row.id)?row.id:crypto.randomUUID();
          used.add(id);store.put({...row,owner,id});
        }
      };
    });
    return;
  }
  if(operation==='save'){
    const record=arenaCatalogRecord(entry);
    const id=arenaCatalogId.test(entry.id)?entry.id:crypto.randomUUID();
    await arenaTransaction('catalog','readwrite',store=>store.put({...record,owner,id}));
    return;
  }
  if(operation==='delete'&&arenaCatalogId.test(entry?.id)){
    await arenaTransaction('catalog','readwrite',store=>store.delete([owner,entry.id]));
    return;
  }
  throw Error('Ação inválida no catálogo.');
}
async function handleArenaCatalog(frame,owner,data){
  const respond=result=>{
    if(authenticated&&arenaFrame?.contentWindow===frame&&account===owner){
      frame.postMessage({type:'grimorio-arena:catalog-result',request:data.request,...result},'*');
    }
  };
  try{
    await updateArenaCatalog(owner,data.operation,data.entry);
    const entries=(await listArenaCatalog(owner)).map(({owner,...record})=>record);
    respond({entries});
  }catch(error){
    respond({error:error instanceof DOMException?'Não foi possível acessar o catálogo neste navegador.':error.message||'Não foi possível salvar o catálogo.'});
  }
}

function keepLegacyHistory(raw,updatedAt){
  const state=JSON.parse(raw);
  state.savedAt=updatedAt;
  if(!savedHistory){
    try{
      const legacy=JSON.parse(savedArena||'null')?.history;
      if(Array.isArray(legacy))state.history=legacy;
    }catch{}
  }
  return JSON.stringify(state);
}
async function queueArenaMatch(frame,owner,raw){
  pendingArenaMatch={frame,owner,raw};
  if(writingArenaMatch)return;
  writingArenaMatch=true;
  try{
    while(pendingArenaMatch){
      const next=pendingArenaMatch;pendingArenaMatch=null;
      if(!authenticated||arenaFrame?.contentWindow!==next.frame||account!==next.owner)continue;
      const updatedAt=Date.now(),serialized=keepLegacyHistory(next.raw,updatedAt);
      try{await arenaTransaction('match','readwrite',store=>store.put({owner:next.owner,state:serialized,updatedAt}))}
      catch{
        try{localStorage.setItem('grimorio-arena-v1:'+next.owner,serialized)}
        catch{
          $('#accountbar span').textContent='O navegador não conseguiu salvar as configurações da Arena.';
          continue;
        }
      }
      if(account===next.owner&&arenaFrame?.contentWindow===next.frame)savedArena=serialized;
    }
  }finally{writingArenaMatch=false}
}
async function storeArenaHistory(frame,owner,history){
  try{
    if(!Array.isArray(history?.records)||history.records.length>30||!Array.isArray(history?.portraits)||
      history.portraits.length>300||!history.portraits.every(arenaImage))throw Error();
    await arenaTransaction('history','readwrite',store=>store.put({owner,history}));
    if(!authenticated||arenaFrame?.contentWindow!==frame||account!==owner)return;
    savedHistory=history;
    frame.postMessage({type:'grimorio-arena:history-status',ok:true},'*');
  }catch{
    if(authenticated&&arenaFrame?.contentWindow===frame&&account===owner){
      frame.postMessage({type:'grimorio-arena:history-status',ok:false},'*');
    }
  }
}
window.addEventListener('message',event=>{
  if(!authenticated||!arenaFrame||event.origin!=='null'||event.source!==arenaFrame.contentWindow)return;
  const data=event.data;
  if(data?.type==='grimorio-arena:catalog'&&Number.isSafeInteger(data.request)){
    const frame=event.source,owner=account;
    arenaCatalogQueue=arenaCatalogQueue.then(()=>handleArenaCatalog(frame,owner,data));
  }
  if(data?.type==='grimorio-arena:ready'){
    arenaFrame.contentWindow.postMessage({type:'grimorio-arena:load',state:savedArena,history:savedHistory,dark:darkTheme()},'*');
  }
  if(data?.type==='grimorio-arena:save'&&typeof data.state==='string'&&data.state.length<=6000000){
    void queueArenaMatch(event.source,account,data.state).catch(()=>{
      $('#accountbar span').textContent='O navegador não conseguiu salvar as configurações da Arena.';
    });
  }
  if(data?.type==='grimorio-arena:history'){
    const frame=event.source,owner=account;
    arenaHistoryQueue=arenaHistoryQueue.then(()=>storeArenaHistory(frame,owner,data.history));
  }
  if(data?.type==='grimorio-arena:presentation'){
    document.body.classList.toggle('arena-presenting',data.active===true);
    window.scrollTo({top:0,behavior:'instant'});
  }
  if(data?.type==='grimorio-arena:resize'&&Number.isInteger(data.height)&&data.height>0&&data.height<=20000){
    if(arenaLoad)finishArenaLoad(arenaLoad);
    arenaFrame.style.height=(data.height+2)+'px';
    $('#arena-status').hidden=true;
  }
  if(data?.type==='grimorio-arena:report'&&Number.isInteger(data.offset)&&data.offset>=0&&data.offset<=20000){
    const top=window.scrollY+arenaFrame.getBoundingClientRect().top+data.offset-12;
    window.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
});
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&document.body.classList.contains('arena-presenting')){
    arenaFrame?.contentWindow?.postMessage({type:'grimorio-arena:exit-presentation'},'*');
  }
});
document.addEventListener('grimorio-theme-change',()=>{
  arenaFrame?.contentWindow?.postMessage({type:'grimorio-arena:theme',dark:darkTheme()},'*');
});
initAuth();
