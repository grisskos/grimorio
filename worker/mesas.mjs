import {isRecord, isThumbnail} from './sheet-validation.mjs';
import {cleanMechanics} from './mechanics.mjs';

export const characterKey=/^escudo\/[^/]{1,200}\/[a-z0-9-]{1,64}$/i;
const tablesKey='mestre/mesas.json';
const tableId=/^[a-z0-9-]{1,64}$/i;
const houseKeys=new Set(['noAptLevels','martialAll','kokusen','legendary','doublePE','lockedSoul','stamina','relationships']);
export const campaignRelationshipsEnabled=table=>!table||table.house?.relationships===true;

const registryBrandText={name:120,subtitle:220,classification:80};
const registryEmblems=new Set(['grimorio','barreira','escudo','olho','estrela','cristal']);
function cleanRegistryBrand(value,strict){
  if(!isRecord(value))return null;
  const brand={};
  for(const [key,raw] of Object.entries(value)){
    const limit=Object.hasOwn(registryBrandText,key)?registryBrandText[key]:undefined;
    if(limit){
      if(typeof raw==='string'&&!/[\x00-\x1f\x7f]/.test(raw)&&raw.trim().length<=limit){if(raw.trim())brand[key]=raw.trim();continue}
    }else if(key==='color'&&typeof raw==='string'&&/^#[0-9a-f]{6}$/i.test(raw)){brand.color=raw.toUpperCase();continue}
    else if(key==='emblem'&&registryEmblems.has(raw)){brand.emblem=raw;continue}
    if(strict)return null;
  }
  return brand;
}

function cleanHouseRules(value,strict){
  if(!isRecord(value))return null;
  const rules={};
  for(const [key,on] of Object.entries(value)){
    if(!houseKeys.has(key)||typeof on!=='boolean'){
      if(strict)return null;
      continue;
    }
    if(on)rules[key]=true;
  }
  return rules;
}

function cleanNPCs(npcs,strict){
  if(!Array.isArray(npcs))return strict?null:[];
  const entries=[],ids=new Set();
  for(const npc of npcs){
    const name=typeof npc?.name==='string'?npc.name.trim():'';
    if(typeof npc?.id!=='string'||!tableId.test(npc.id)||ids.has(npc.id)||!name||(strict&&name.length>72)){
      if(strict)return null;
      continue;
    }
    const thumb=isThumbnail(npc.thumb)?npc.thumb:null;
    if(strict&&npc.thumb!=null&&!thumb)return null;
    entries.push({id:npc.id,name:name.slice(0,72),...(thumb?{thumb}:{})});
    ids.add(npc.id);
  }
  return entries;
}

export function cleanMesas(data,strict=false){
  if(!Array.isArray(data?.tables)||!isRecord(data.assign))return null;
  if(strict&&(data.tables.length>60||Object.keys(data.assign).length>3000))return null;
  const tables=[],ids=new Set();
  for(const table of data.tables){
    if(typeof table?.id!=='string'||!tableId.test(table.id)||ids.has(table.id)||
       typeof table.name!=='string'||!table.name.trim()){
      if(strict)return null;
      continue;
    }
    const npcs=table.npcs==null?[]:cleanNPCs(table.npcs,strict);
    if(!npcs)return null;
    const relationSession=typeof table.relationSession==='string'&&tableId.test(table.relationSession)?table.relationSession:null;
    if(strict&&table.relationSession!=null&&!relationSession)return null;
    const house=table.house==null?null:cleanHouseRules(table.house,strict);
    if(strict&&table.house!=null&&!house)return null;
    const signature=typeof table.registrySigner==='string'?table.registrySigner.trim():'';
    const validSignature=typeof table.registrySigner==='string'&&signature.length<=72&&!/[\x00-\x1f\x7f]/.test(signature);
    if(strict&&table.registrySigner!=null&&!validSignature)return null;
    const brand=table.registryBrand==null?null:cleanRegistryBrand(table.registryBrand,strict);
    if(strict&&table.registryBrand!=null&&!brand)return null;
    const mechanics=table.mechanics==null?null:cleanMechanics(table.mechanics,strict);
    if(strict&&table.mechanics!=null&&!mechanics)return null;
    ids.add(table.id);
    tables.push({id:table.id,name:table.name.trim().slice(0,60),...(npcs.length?{npcs}:{}),...(relationSession?{relationSession}:{}),
      ...(house?{house}:{}),...(validSignature&&signature?{registrySigner:signature}:{}),...(brand&&Object.keys(brand).length?{registryBrand:brand}:{}),
      ...(mechanics?{mechanics}:{})});
  }
  const assign={};
  for(const [key,id] of Object.entries(data.assign)){
    if(characterKey.test(key)&&ids.has(id))assign[key]=id;
    else if(strict)return null;
  }
  return {tables,assign};
}

export function campaignForKey(mesas,key){
  const table=mesas.tables.find(entry=>entry.id===mesas.assign[key]);
  return table?{id:table.id,name:table.name,house:table.house??null,
    ...(table.registrySigner?{registrySigner:table.registrySigner}:{}),...(table.registryBrand?{registryBrand:table.registryBrand}:{}),
    ...(table.mechanics?{mechanics:table.mechanics}:{})}:null;
}

export async function readMesas(bucket){
  const row=await bucket.get(tablesKey);
  if(!row)return {tables:[],assign:{},revision:null};
  const mesas=cleanMesas(await row.json());
  if(!mesas)throw Error('Formato inválido do registro de mesas.');
  return {...mesas,revision:row.etag};
}

export async function putMesas(bucket,mesas,revision){
  // Um marcador novo também muda o ETag quando a exclusão não tinha associação.
  const body=JSON.stringify({tables:mesas.tables,assign:mesas.assign,stamp:crypto.randomUUID()});
  const saved=await bucket.put(tablesKey,body,{onlyIf:revision===null?{etagDoesNotMatch:'*'}:{etagMatches:revision}});
  return saved?{...mesas,revision:saved.etag}:null;
}

export async function assignmentsExist(bucket,previous,next){
  const changed=Object.keys(next).filter(key=>previous[key]!==next[key]);
  if(changed.length<=16){
    const objects=await Promise.all(changed.map(key=>bucket.head(key)));
    return objects.every(row=>row&&row.customMetadata?.removed!=='1');
  }
  const pending=new Set(changed);
  let cursor;
  do{
    const page=await bucket.list({prefix:'escudo/',limit:1000,cursor,include:['customMetadata']});
    for(const row of page.objects)if(row.customMetadata?.removed!=='1')pending.delete(row.key);
    if(!pending.size)return true;
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  return false;
}

export async function detachDeletedSheet(bucket,key){
  // O marcador de exclusão já está gravado. Avançar a revisão invalida
  // também uma associação concorrente que consultou a ficha antes da exclusão.
  for(let attempt=0;attempt<5;attempt++){
    const mesas=await readMesas(bucket);
    delete mesas.assign[key];
    const saved=await putMesas(bucket,{tables:mesas.tables,assign:mesas.assign},mesas.revision);
    if(saved)return saved;
  }
  return false;
}
