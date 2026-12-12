const $=selector=>document.querySelector(selector);
const masterPage=true;
let account='',authenticated=false,arenaFrame=null,savedArena=null,savedHistory=null;
let arenaDatabase=null;
let arenaCatalogQueue=Promise.resolve();
let arenaHistoryQueue=Promise.resolve();
const arenaKey=()=> 'grimorio-arena-v1:'+account;
const darkTheme=()=>document.documentElement.dataset.theme==='dark';
try{if(!localStorage.getItem('grimorio-tema'))applyTheme(true,false)}catch{}

function openArenaError(){
  const status=$('#arena-status');
  status.hidden=false;
  status.innerHTML='Não foi possível abrir a Arena. <button class="linkbtn" type="button">Tentar novamente</button>';
  status.querySelector('button').onclick=loadArena;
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
  const status=$('#arena-status'),owner=account;
  status.textContent='Carregando Arena…';
  status.hidden=false;
  try{savedArena=localStorage.getItem(arenaKey())}catch{savedArena=null}
  try{
    const [response,archive]=await Promise.all([
      apiFetch('/api/master/arena'+legacyPortraitQuery(savedArena),{cache:'no-store'}),
      arenaTransaction('history','readonly',store=>store.get(owner)).catch(()=>null)
    ]);
    if(response.status===403||response.status===401){location.replace('/');return}
    if(!response.ok)throw Error();
    const html=await response.text();
    if(!authenticated||owner!==account)return;
    savedHistory=archive?.history||null;
    arenaFrame=document.createElement('iframe');
    arenaFrame.className='arena-frame';
    arenaFrame.title='Simulador de confrontos';
    arenaFrame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals');
    arenaFrame.srcdoc=html;
    status.after(arenaFrame);
  }catch{openArenaError()}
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
    const request=indexedDB.open('grimorio-arena-local',1);
    request.onupgradeneeded=()=>{
      const db=request.result;
      db.createObjectStore('catalog',{keyPath:['owner','id']}).createIndex('owner','owner');
      db.createObjectStore('history',{keyPath:'owner'});
    };
    request.onsuccess=()=>{
      const db=request.result;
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

function arenaCatalogRecord(input){
  if(!input||typeof input!=='object'||typeof input.name!=='string'||!input.name.trim())throw Error('Informe o nome do combatente.');
  const value=Number(input.power);
  if(!Number.isInteger(value)||value<1||value>99999)throw Error('Informe um poder inteiro de 1 a 99.999.');
  const text=(key,length)=>typeof input[key]==='string'?input[key].trim().slice(0,length):'';
  const img=arenaImage(input.img)?input.img:'';
  return {name:text('name',100),rank:text('rank',100),power:value,
    bonus:[-30,-15,0,15,30,60].includes(Number(input.bonus))?Number(input.bonus):0,
    desc:text('desc',2000),campaign:text('campaign',100),favorite:input.favorite===true,img};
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

function keepArenaSettings(raw){
  const state=JSON.parse(raw);
  if(!savedHistory){
    try{
      const legacy=JSON.parse(savedArena||'null')?.history;
      if(Array.isArray(legacy))state.history=legacy;
    }catch{}
  }
  const serialized=JSON.stringify(state);
  localStorage.setItem(arenaKey(),serialized);savedArena=serialized;
}
async function storeArenaHistory(frame,owner,history){
  try{
    if(!Array.isArray(history?.records)||history.records.length>30||!Array.isArray(history?.portraits)||
      history.portraits.length>60||!history.portraits.every(arenaImage))throw Error();
    await arenaTransaction('history','readwrite',store=>store.put({owner,history}));
    if(!authenticated||arenaFrame?.contentWindow!==frame||account!==owner)return;
    savedHistory=history;
    try{if(savedArena){
      const state=JSON.parse(savedArena);
      if(Array.isArray(state.history)){
        delete state.history;
        keepArenaSettings(JSON.stringify(state));
      }
    }}catch{}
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
  if(data?.type==='grimorio-arena:save'&&typeof data.state==='string'&&data.state.length<=1000000){
    try{keepArenaSettings(data.state)}catch{
      $('#accountbar span').textContent='O navegador não conseguiu salvar a Arena.';
    }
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
