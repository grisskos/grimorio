import {
  OBR,auth,linkKey,isLegacyBar,isPart,characterRef,legacyRef,resolveLegacy,linkedSheets
} from './core.js';
import {paintBars} from './bars.js';
import {clearKokusen,listenKokusen,sendKokusen} from './kokusen.js';

const reconsiderLegacyAfter=60000;
const activeDelay=1400,idleDelay=12000,retryDelay=6000,wakeDelay=100;
const unresolved=new Map();
let warned=false,observedRole,sceneVersion=0,linkSignature='';
let timer,running=false,wake=false;

function grouped(items){
  const map=new Map();
  for(const item of items){
    const group=map.get(item.attachedTo)||[];
    group.push(item);map.set(item.attachedTo,group);
  }
  return map;
}

async function sceneSnapshot(){
  const items=await OBR.scene.items.getItems(item=>isPart(item)||isLegacyBar(item)||
    (item.type==='IMAGE'&&typeof item.metadata[linkKey]==='string'));
  const parts=grouped(items.filter(isPart)),legacy=grouped(items.filter(isLegacyBar));
  const tokens=new Map(items.filter(item=>item.type==='IMAGE').map(item=>[item.id,item]));
  const oldTargets=[...legacy.keys()].filter(id=>id&&!tokens.has(id));
  if(oldTargets.length){
    for(const item of await OBR.scene.items.getItems(oldTargets))if(item.type==='IMAGE')tokens.set(item.id,item);
  }
  const refs=new Map();
  for(const token of tokens.values()){
    const ref=token.metadata[linkKey]??legacy.get(token.id)?.[0]?.metadata[linkKey];
    if(characterRef(ref)||legacyRef(ref))refs.set(token.id,ref);
  }
  return {tokens,parts,legacy,refs};
}

async function removeOrphans(scene){
  const orphanIds=[];
  for(const [id,items] of scene.parts)if(!scene.refs.has(id))orphanIds.push(...items.map(item=>item.id));
  if(orphanIds.length)await OBR.scene.items.deleteItems(orphanIds);
}

async function resolveRefs(session,refs){
  const legacy=new Set([...refs.values()].filter(legacyRef)),now=Date.now();
  for(const id of unresolved.keys())if(!legacy.has(id))unresolved.delete(id);
  const due=new Set([...legacy].filter(id=>(unresolved.get(id)||0)<=now));
  const resolved=await resolveLegacy(session,due);
  for(const id of due)if(!resolved.get(id))unresolved.set(id,now+reconsiderLegacyAfter);
  return resolved;
}

export async function syncScene(){
  observedRole=await OBR.player.getRole();
  if(observedRole!=='GM'||!await OBR.scene.isReady())return null;
  const version=sceneVersion;
  const initial=await sceneSnapshot();
  if(!initial.refs.size){await removeOrphans(initial);unresolved.clear();return false}
  const {data:{session}}=await (await auth()).getSession();
  if(!session)throw Error('Abra Vida no mapa e entre na conta do mestre.');
  const resolved=await resolveRefs(session,initial.refs);
  const keys=[...initial.refs.values()].map(ref=>characterRef(ref)?ref:resolved.get(ref)).filter(Boolean);
  const sheets=await linkedSheets(session,keys);

  // Confere vínculos e anexos novamente após as consultas, pois o painel
  // pode ter alterado a cena enquanto aguardávamos a rede.
  if(!await OBR.scene.isReady()||await OBR.player.getRole()!=='GM'||sceneVersion!==version)return null;
  const current=await sceneSnapshot();
  if(sceneVersion!==version)return null;
  await removeOrphans(current);
  if(sceneVersion!==version)return null;
  const linked=new Map(),work=[];
  for(const [id,ref] of current.refs){
    if(ref!==initial.refs.get(id))continue;
    const token=current.tokens.get(id);
    const key=characterRef(ref)?ref:resolved.get(ref);
    const old=current.legacy.get(id)||[];
    if(token.layer==='CHARACTER'&&token.visible&&characterRef(key)&&token.metadata[linkKey]===key){
      const ids=linked.get(key)||[];
      ids.push(id);linked.set(key,ids);
    }
    work.push({id,ref,key,token,old});
  }
  const effects=[];
  for(const [key,ids] of linked){
    for(const cue of sheets.get(key)?.kokusen||[])effects.push(sendKokusen(key,cue,ids));
  }
  const delivered=Promise.allSettled(effects);
  const updateToken=async ({id,ref,key,token,old})=>{
    if(sceneVersion!==version)return;
    if(token.metadata[linkKey]!== (key||ref)){
      await OBR.scene.items.updateItems([id],items=>{
        for(const item of items){
          const linked=item.metadata[linkKey];
          if(linked==null||linked===ref)item.metadata[linkKey]=key||ref;
        }
      });
    }
    await paintBars(token,sheets.get(key),current.parts.get(id)||[]);
    if(old.length)await OBR.scene.items.deleteItems(old.map(item=>item.id));
  };
  try{
    for(let start=0;start<work.length;start+=4){
      await Promise.all(work.slice(start,start+4).map(updateToken));
    }
  }finally{
    await delivered;
  }
  return keys.length>0&&current.refs.size>0;
}

function requestSync(delay=wakeDelay){
  if(running){wake=true;return}
  clearTimeout(timer);
  timer=setTimeout(synchronize,delay);
}

async function synchronize(){
  if(running)return;
  running=true;
  let next=null;
  try{
    const hasLinks=await syncScene();
    next=hasLinks===null?null:hasLinks?activeDelay:idleDelay;
    warned=false;
  }
  catch(error){
    next=retryDelay;
    if(!warned){
      warned=true;
      await OBR.notification.show('Sincronização pausada. '+(error.message||'Confira a conexão.'),'WARNING').catch(()=>{});
    }
  }finally{
    running=false;
    if(wake){wake=false;requestSync()}
    else if(next!==null)requestSync(next);
  }
}

OBR.onReady(()=>{
  listenKokusen();
  OBR.scene.onReadyChange(ready=>{
    sceneVersion++;linkSignature='';clearKokusen();
    if(ready)requestSync();
    else clearTimeout(timer);
  });
  OBR.player.onChange(player=>{
    if(player.role!==observedRole)requestSync();
  });
  OBR.scene.items.onChange(items=>{
    if(observedRole==='PLAYER')return;
    const refs=items.filter(item=>isLegacyBar(item)||(item.type==='IMAGE'&&typeof item.metadata[linkKey]==='string'));
    const signature=JSON.stringify(refs.map(item=>[item.id,item.metadata[linkKey],item.attachedTo,item.visible,item.zIndex]).sort());
    if(signature!==linkSignature){linkSignature=signature;requestSync()}
  });
  return synchronize();
});
