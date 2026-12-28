import {readMesas} from './mesas.mjs';
import {validRollOrigins} from './sheet-validation.mjs';
import {validBurst,validDamageMark,validIgnoredDefenses} from './mechanics.mjs';

const idPattern=/^[a-z0-9-]{1,64}$/i;
const historyLimit=40;
const failure=(error,status)=>[{error},status];
const rollText=(value,limit)=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,limit):'';

function cleanRoll(input){
  const name=rollText(input?.name,120),expr=rollText(input?.expr,4096);
  if(typeof input?.rollId!=='string'||!idPattern.test(input.rollId)||!name||!expr||
     !Number.isSafeInteger(input.total)||Math.abs(input.total)>100000000)return null;
  const roll={id:input.rollId,name,expr,total:input.total};
  if(Number.isInteger(input.sides)&&input.sides>=2&&input.sides<=1000&&
     Number.isInteger(input.face)&&input.face>=1&&input.face<=input.sides){
    roll.face=input.face;
    roll.sides=input.sides;
    if(input.sides===20&&Number.isInteger(input.critFrom)&&input.critFrom>=1&&input.critFrom<=20)roll.critFrom=input.critFrom;
    if(input.kokusen===true&&roll.sides===20&&roll.face===20)roll.kokusen=true;
  }
  if(validRollOrigins(input.origins))roll.origins=input.origins;
  if(validDamageMark(input.damage)){
    const {id,name,color,icon}=input.damage;
    roll.damage={id,name,...(color?{color}:{}),...(icon?{icon}:{})};
  }
  if(validBurst(input.burst)){
    const {original,extra,bonus}=input.burst;
    roll.burst={original,extra:extra.map(({sides,value})=>({sides,value})),bonus};
  }
  if(validIgnoredDefenses(input.ignoreDefenses))roll.ignoreDefenses=input.ignoreDefenses;
  return roll;
}

export async function tableRolls(bucket,prefix,master,table,sheet,input,announce){
  if(typeof table!=='string'||!idPattern.test(table)||(!master&&(typeof sheet!=='string'||!idPattern.test(sheet))))
    return failure('Mesa ou ficha inválida.',400);
  const roll=input===undefined?null:cleanRoll(input);
  if(input!==undefined&&!roll)return failure('Resultado de rolagem inválido.',400);
  const mesas=await readMesas(bucket);
  const source=master?prefix:prefix+sheet;
  if(!master&&mesas.assign[source]!==table)return failure('A ficha não pertence a esta mesa.',403);
  if(!mesas.tables.some(entry=>entry.id===table))return failure('Mesa indisponível.',404);
  let actor='Mestre';
  if(!master){
    const record=roll?await bucket.get(source):await bucket.head(source);
    if(!record||record.customMetadata?.removed==='1')return failure('Ficha indisponível.',404);
    if(roll){
      const data=await record.json();
      if(data.removed)return failure('Ficha indisponível.',404);
      actor=rollText(data.sheet?.name??data.name,72)||'Sem nome';
    }
  }
  const key='mestre/rolagens/'+table+'.json';
  for(let attempt=0;attempt<5;attempt++){
    const row=await bucket.get(key),history=row?await row.json():[];
    const output=(entries,revision)=>[{rolls:entries.map(({source,...result})=>
      master?{...result,byMaster:source===prefix}:result),revision}];
    if(!roll||history.some(entry=>entry.id===roll.id&&entry.source===source))
      return output(history,row?.etag??null);
    const at=Math.max(Date.now(),(history[0]?.at??0)+1);
    const entries=[{...roll,actor,at,source},...history].slice(0,historyLimit);
    const saved=await bucket.put(key,JSON.stringify(entries),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}});
    if(!saved)continue;
    announce?.(table,Object.keys(mesas.assign).filter(key=>mesas.assign[key]===table),saved.etag);
    return output(entries,saved.etag);
  }
  return failure('As rolagens mudaram ao mesmo tempo. Tente novamente.',409);
}
