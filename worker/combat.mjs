import {characterKey,readMesas} from './mesas.mjs';
import {isRecord} from './sheet-validation.mjs';
import {findParticipant} from './maldicoes-encontros.mjs';

const idPattern=/^[a-z0-9-]{1,64}$/i;
const maxParticipants=60;
const combatKey=table=>'mestre/combates/'+table+'.json';
const failure=(error,status=422)=>[{error},status];
const noCombat=()=>[{combat:null,revision:null,serverNow:Date.now()}];
const validScore=value=>Number.isSafeInteger(value)&&Math.abs(value)<=100000;
const rollResult=input=>isRecord(input)&&validScore(input.total)&&validScore(input.dex)&&Number.isInteger(input.face)&&
  input.face>=1&&input.face<=20&&typeof input.expr==='string'&&input.expr.length<=180?
  {total:input.total,dex:input.dex,face:input.face,expr:input.expr}:null;

function tieParticipants(entries){
  const groups=new Map();
  for(const entry of entries){
    if(!entry.roll)continue;
    const key=entry.roll.total+':'+entry.roll.dex;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(entry);
  }
  const pending=new Set();
  for(const group of groups.values()){
    if(group.length<2)continue;
    const results=new Map();
    for(const entry of group){
      if(entry.tie==null)pending.add(entry.id);
      else if(results.has(entry.tie)){pending.add(entry.id);pending.add(results.get(entry.tie))}
      else results.set(entry.tie,entry.id);
    }
  }
  return pending;
}

function orderCombat(entries){
  return [...entries].sort((a,b)=>(b.roll?.total??-Infinity)-(a.roll?.total??-Infinity)||
    (b.roll?.dex??0)-(a.roll?.dex??0)||(a.tie??Infinity)-(b.tie??Infinity));
}

function combatView(record,revision,own=null){
  const mine=own?record?.entries.find(e=>e.key===own):null;
  if(own&&!mine)return noCombat();
  if(!record||record.phase==='ended')return [{combat:null,revision,serverNow:Date.now()}];
  const entries=record.phase==='active'?record.entries:orderCombat(record.entries);
  const {id,phase,round,turn,startsAt}=record,active=phase==='active'?entries[turn]:null;
  const state={id,phase,round,turn,startsAt,current:active?{id:active.id,name:active.name}:null,
    ready:entries.filter(e=>e.roll).length,total:entries.length};
  if(own){
    state.mine={id:mine.id,roll:mine.roll||null};
    if(entries.some(e=>e.hidden)){
      const visible=entries.filter(e=>!e.hidden);
      state.total=visible.length;state.ready=visible.filter(e=>e.roll).length;
      state.turn=active?Math.max(0,visible.indexOf(active)):0;
      if(active?.hidden)state.current=null;
    }
  }
  else{
    const ties=tieParticipants(entries);
    state.entries=entries.map(({id,key,name,roll,tie,instance,hidden})=>({id,name,npc:!key,...(key?{key}:{}),...(instance?{instance,hidden}:{}),roll:roll||null,tie:tie??null,tiePending:ties.has(id)}));
  }
  return [{combat:state,revision,serverNow:Date.now()}];
}

async function readCombat(bucket,table){
  const row=await bucket.get(combatKey(table));
  return {row,record:row?await row.json():null};
}

async function putCombat(bucket,table,record,row){
  return bucket.put(combatKey(table),JSON.stringify(record),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}});
}

async function participants(bucket,keys){
  const entries=[];
  for(let offset=0;offset<keys.length;offset+=10){
    const group=await Promise.all(keys.slice(offset,offset+10).map(async key=>{
      const row=await bucket.get(key);
      if(!row||row.customMetadata?.removed==='1')return null;
      const sheet=await row.json();
      if(sheet.removed)return null;
      return {id:crypto.randomUUID(),key,name:String(sheet.name||sheet.sheet?.name||'Sem nome').slice(0,72)};
    }));
    entries.push(...group.filter(Boolean));
  }
  return entries;
}

export async function masterCombat(bucket,table,action,announce,owner){
  if(typeof table!=='string'||!idPattern.test(table))return failure('Mesa inválida.',400);
  const mesas=await readMesas(bucket);
  if(!mesas.tables.some(t=>t.id===table))return failure('Mesa indisponível.',404);
  const {row,record}=await readCombat(bucket,table),revision=row?.etag??null;
  if(action===undefined)return combatView(record,revision);
  if(!isRecord(action))return failure('Ação inválida.',400);
  const conflict=()=>failure('O combate foi atualizado. Confira o painel e tente novamente.',409);
  if(action.revision!==revision)return conflict();
  const previous=announce&&record?record.entries.map(entry=>entry.key):[];
  let next=record;
  if(action.action==='start'){
    if(record&&record.phase!=='ended')return conflict();
    const keys=action.keys??Object.keys(mesas.assign).filter(key=>mesas.assign[key]===table);
    if(!Array.isArray(keys)||keys.length>maxParticipants||new Set(keys).size!==keys.length||
      keys.some(key=>typeof key!=='string'||!characterKey.test(key)||mesas.assign[key]!==table))
      return failure('Selecione até '+maxParticipants+' fichas da própria mesa.',400);
    const entries=await participants(bucket,keys);
    next={id:crypto.randomUUID(),phase:'initiative',entries,round:0,turn:0,startsAt:null};
  }else{
    if(!record||record.id!==action.combat||record.phase==='ended')return conflict();
    const kind=action.action,entry=record.entries.find(e=>e.id===action.participant);
    if(kind==='end')record.phase='ended';
    else if(kind==='begin'){
      if(record.phase!=='initiative')return conflict();
      if(!record.entries.length||record.entries.some(e=>!e.roll))return failure('Registre a iniciativa de todos os participantes.');
      if(tieParticipants(record.entries).size)return failure('Resolva os empates antes da primeira rodada.');
      record.entries=orderCombat(record.entries);record.phase='active';record.round=1;record.turn=0;record.startsAt=Date.now()+3000;
    }else if(['next','previous'].includes(kind)){
      if(record.phase!=='active'||Date.now()<record.startsAt)return failure('A primeira rodada ainda não começou.');
      const count=record.entries.length,index=(record.round-1)*count+record.turn+(kind==='next'?1:-1);
      if(index<0)return failure('Este é o primeiro turno.');
      record.round=1+Math.floor(index/count);record.turn=index%count;
    }else if(record.phase==='initiative'){
      if(kind==='instance'){
        const i=await findParticipant(bucket,owner,table,action.instance);
        if(!i||record.entries.length>=maxParticipants)return failure('Instância indisponível ou encontro lotado.');
        if(record.entries.some(e=>e.instance===i.id||i.group&&e.group===i.group))return failure('A iniciativa desta instância ou grupo já foi registrada.');
        record.entries.push({id:crypto.randomUUID(),name:i.name,instance:i.id,hidden:!i.visible,group:i.group,roll:{total:i.initiative,dex:i.dex}});
      }else if(kind==='npc'){
        const name=typeof action.name==='string'?action.name.trim():'';
        if(!name||name.length>72||record.entries.length>=maxParticipants)return failure('Informe um nome válido e mantenha até '+maxParticipants+' participantes.');
        if(!validScore(action.total)||!validScore(action.dex))return failure('Informe iniciativa e modificador de Destreza válidos.');
        record.entries.push({id:crypto.randomUUID(),name,roll:{total:action.total,dex:action.dex}});
      }else if(!entry)return failure('Participante indisponível.',404);
      else if(kind==='remove')record.entries=record.entries.filter(e=>e!==entry);
      else if(kind==='score'){
        if(!validScore(action.total)||!validScore(action.dex))return failure('Informe iniciativa e modificador de Destreza válidos.');
        const {roll}=entry;
        if(roll?.total===action.total&&roll.dex===action.dex)return combatView(record,revision);
        entry.roll={total:action.total,dex:action.dex};delete entry.tie;
        for(const other of record.entries){
          if(other.roll&&(other.roll.total===roll?.total&&other.roll.dex===roll?.dex||
            other.roll.total===action.total&&other.roll.dex===action.dex))delete other.tie;
        }
      }else if(kind==='tie'){
        const tied=entry.roll?record.entries.filter(e=>e.roll?.total===entry.roll.total&&e.roll.dex===entry.roll.dex):[];
        if(tied.length<2||!Number.isInteger(action.total)||action.total<1||action.total>tied.length)
          return failure('Informe a posição do participante após o desempate.');
        entry.tie=action.total;
      }else return failure('Ação inválida.',400);
    }else return failure('A ação só está disponível ao coletar iniciativa.');
  }
  const saved=await putCombat(bucket,table,next,row);
  if(saved&&announce)announce(table,[...previous,...next.entries.map(entry=>entry.key)].filter(key=>mesas.assign[key]===table),saved.etag);
  return saved?combatView(next,saved.etag):conflict();
}

export async function playerCombat(bucket,prefix,id,action,announce){
  if(typeof id!=='string'||!idPattern.test(id))return failure('Ficha inválida.',400);
  const source=prefix+id,{assign}=await readMesas(bucket),table=assign[source];
  if(!table)return noCombat();
  if(action===undefined){
    const {row,record}=await readCombat(bucket,table);
    return combatView(record,row?.etag??null,source);
  }
  const roll=rollResult(action?.roll);
  if(!isRecord(action)||typeof action.combat!=='string'||!idPattern.test(action.combat)||!roll)return failure('Rolagem inválida.',400);
  const sheet=await bucket.head(source);
  if(!sheet||sheet.customMetadata?.removed==='1')return failure('Ficha indisponível.',404);
  for(let attempt=0;attempt<6;attempt++){
    const {row,record}=await readCombat(bucket,table);
    const participant=record?.entries.find(e=>e.key===source);
    if(!participant||record.id!==action.combat||record.phase==='ended')return failure('Pedido de iniciativa indisponível.',409);
    if(participant.roll)return combatView(record,row.etag,source);
    if(record.phase!=='initiative')return failure('A iniciativa já foi encerrada.',409);
    participant.roll=roll;
    for(const other of record.entries){if(other.roll?.total===roll.total&&other.roll.dex===roll.dex)delete other.tie}
    const saved=await putCombat(bucket,table,record,row);
    if(saved){
      if(announce)announce(table,record.entries.map(entry=>entry.key).filter(key=>assign[key]===table),saved.etag);
      return combatView(record,saved.etag,source);
    }
  }
  return failure('A mesa continua recebendo iniciativas. Tente enviar novamente.',409);
}
