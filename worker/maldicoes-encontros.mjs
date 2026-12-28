import {libraryRoot,validState} from './maldicoes.mjs';
import {readMesas,characterKey} from './mesas.mjs';

const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const id=v=>typeof v==='string'&&/^[a-z0-9-]{1,64}$/i.test(v);
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER;
const label=(s,n=120)=>typeof s==='string'&&s.length<=n;
const fail=(error,status=422)=>[{error},status];
const conflict=()=>fail('Instância alterada em outra janela. Reabra o encontro.',409);
const prefix=owner=>libraryRoot(owner)+'instances/';
function summary(row){return {...JSON.parse(row.customMetadata.instance),revision:row.etag}}
function meta(entry){
 const {id,table,name,visible,map,initiative,dex,source,state,max,ca,group}=entry;
 const {tier,nd,stance}=entry.entity;
 const info={id,table,name,visible,map,initiative,dex,source,group,pv:state.pv,max,temp:state.temp,ca,round:state.round,
   tier,nd,stance,estimate:entry.estimate};
 const cue=state.history.find(h=>h.kokusen&&h.kokusenCue)?.kokusenCue;
 return {instance:JSON.stringify(info),...(visible&&map?{owlbear:JSON.stringify({name,pv:{value:state.pv,max,temp:state.temp},ca,...(cue?{kokusen:[{id:cue.id,at:cue.at}]}:{})})}:{})};
}
export const instanceRef=k=>typeof k==='string'&&k.startsWith('criatura/')&&uuid(k.slice(9));
export async function visibleInstance(bucket,owner,key,validTables){
 const row=await bucket.head(prefix(owner)+key.slice(9));
 if(!row?.customMetadata?.owlbear||!validTables.has(summary(row).table))return null;
 return {key,customMetadata:row.customMetadata};
}
export async function mapDirectory(bucket,owner,cursor){
 const page=await bucket.list({prefix:prefix(owner),cursor:cursor||undefined,limit:48,include:['customMetadata']});
 const {tables}=await readMesas(bucket);
 const sheets=page.objects.filter(r=>r.customMetadata?.owlbear&&tables.some(t=>t.id===summary(r).table)).map(row=>{
  const x=summary(row);
  return {key:'criatura/'+x.id,name:x.name,pv:{value:x.pv,max:x.max,temp:x.temp},ca:x.ca};
 });
 return {sheets,cursor:page.truncated?page.cursor:null};
}
export async function findParticipant(bucket,owner,table,id){
 if(!owner||!uuid(id))return null;
 const row=await bucket.head(prefix(owner)+id);
 if(!row?.customMetadata?.instance)return null;
 const i=summary(row);
 return i.table===table?i:null;
}
export async function encounters(bucket,owner,query,method,body,publish){
 const table=query.get('table'),key=query.get('id'),root=prefix(owner);
 const {tables,assign}=await readMesas(bucket);
 if(!id(table)||!tables.some(t=>t.id===table))return fail('Campanha indisponível.',404);
 if(method==='GET'&&query.get('assessment')==='1'){
  const keys=Object.keys(assign).filter(k=>assign[k]===table&&characterKey.test(k)).sort();
  const offset=Number(query.get('offset')||0);
  if(!Number.isSafeInteger(offset)||offset<0)return fail('Página inválida.',400);
  const players=await Promise.all(keys.slice(offset,offset+16).map(async k=>{
   const row=await bucket.get(k);
   if(!row||row.customMetadata?.removed)return null;
   const {sheet,name,level,pv,ca}=await row.json();
   if(!sheet)return null;
   const attacks=(sheet.attacks||[]).filter(x=>x?.attack).slice(0,12).map(x=>({name:x.name,
    cfg:Object.fromEntries(['manual','manualHit','attr','trained','hit','baseDice','damageMods','extraDice','damage','damageAttr','effectDice'].map(f=>[f,x.attack[f]]))}));
   const heal=sheet.heals?.find(h=>!h.temporary);
   return {name:name||sheet.name,level:level||sheet.level,pv,ca,attrs:sheet.attrs,attacks,heal:heal?{formula:heal.formula,attr:heal.attr}:null};
  }));
  return [{players:players.filter(Boolean),next:keys.length>offset+16?offset+16:null}];
 }
 if(method==='GET'&&!key){
  const page=await bucket.list({prefix:root,cursor:query.get('cursor')||undefined,limit:48,include:['customMetadata']});
  return [{instances:page.objects.filter(r=>r.customMetadata?.instance).map(summary).filter(i=>i.table===table),cursor:page.truncated?page.cursor:null}];
 }
 if(!uuid(key))return fail('Instância inválida.',400);
 const row=await bucket.get(root+key);
 if(row&&(!row.customMetadata?.instance||summary(row).table!==table))return fail('Instância indisponível.',404);
 if(method==='GET')return row?[{entry:await row.json(),revision:row.etag}]:fail('Instância ausente.',404);
 if(!obj(body)||body.revision!==(row?.etag??null))return conflict();
 const deleting=method==='DELETE';
 if(!row&&deleting)return conflict();
 let entry;
 if(!deleting){
  if(!validState(body.state)||![body.max,body.ca].every(x=>x===null||finite(x)))return fail('Confira os recursos e o histórico da instância.');
  if(!row){
   if(!id(body.source)||!label(body.name,72)||!body.name.trim()||![body.initiative,body.dex].every(x=>Number.isSafeInteger(x)&&Math.abs(x)<=100000)||
     (body.group&&!uuid(body.group))||!label(body.tokenName||''))return fail('Preencha o nome e a iniciativa com valores válidos.');
   const source=await bucket.get(libraryRoot(owner)+'library/'+body.source);
   if(!source||source.customMetadata?.removed||source.etag!==body.sourceRevision)return conflict();
   const entity=await source.json();
   if(entity.kind==='npc')return fail('Converta o NPC em combatente antes de entrar no encontro.');
   entry={id:key,table,name:body.name,source:body.source,sourceRevision:source.etag,entity,visible:body.visible===true,
    map:body.map===true&&body.visible===true,group:body.group||null,initiative:body.initiative,dex:body.dex,tokenName:body.tokenName||''};
  }else entry=await row.json();
  if(body.state.phase&&!entry.entity.phases?.some(x=>x.id===body.state.phase))return fail('Fase inválida.');
  const estimate={};
  for(const key of ['acerto','danoMedio','rd','comum','rapida','guarda','pvPorAtaque','reacao','bonus']){
   if(finite(body.estimate?.[key]))estimate[key]=body.estimate[key];
  }
  Object.assign(entry,{state:body.state,max:body.max,ca:body.ca,estimate});
 }
 const customMetadata=deleting?{removed:'1'}:meta(entry);
 const saved=await bucket.put(root+key,JSON.stringify(entry||{removed:true}),{
  onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'},customMetadata});
 if(!saved)return conflict();
 if(customMetadata.owlbear!==row?.customMetadata?.owlbear)publish?.('criatura/'+key,saved.etag);
 return [{revision:saved.etag}];
}
