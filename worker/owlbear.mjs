import {characterKey,readMesas} from './mesas.mjs';
import {instanceRef,visibleInstance} from './maldicoes-encontros.mjs';
import {isKokusenCue} from './sheet-validation.mjs';

const batchSize=16;
const isDeleted=row=>row?.customMetadata?.removed==='1';
const clip=(value,max,min=0)=>Number.isFinite(value)?Math.min(max,Math.max(min,Math.trunc(value))):0;
const effectMaxAge=7000, effectLimit=4;

function metrics(record){
  const max=clip(record.pv?.max,100000);
  return {
    name:typeof record.name==='string'?record.name.slice(0,72):'',
    pv:{value:clip(record.pv?.value,max,-Number.MAX_SAFE_INTEGER),max,temp:clip(record.pv?.temp,Number.MAX_SAFE_INTEGER)},
    ca:clip(record.ca,9999)
  };
}

function recentEffects(cues,now=Date.now()){
  if(!Array.isArray(cues))return [];
  const fresh=new Map();
  for(const cue of cues){
    if(isKokusenCue(cue)&&cue.at>=now-effectMaxAge&&cue.at<=now+2000){
      fresh.set(cue.id,{id:cue.id,at:cue.at});
      if(fresh.size===effectLimit)break;
    }
  }
  return [...fresh.values()];
}
function rollEffects(record){
  const history=record.sheet?.history;
  return Array.isArray(history)?history.filter(roll=>roll?.kokusen===true&&roll.face===20&&roll.sides===20)
    .map(roll=>roll.kokusenCue):[];
}

export function owlbearMetadata(record){
  const effects=recentEffects(rollEffects(record));
  return {owlbear:JSON.stringify({...metrics(record),...(effects.length?{kokusen:effects}:{})})};
}

async function readMetrics(bucket,row,includeEffects=false){
  if(!row||isDeleted(row))return null;
  if(row.customMetadata?.owlbear){
    try{
      const stored=JSON.parse(row.customMetadata.owlbear);
      const effects=includeEffects?recentEffects(stored.kokusen):[];
      return {key:row.key,...metrics(stored),...(effects.length?{kokusen:effects}:{})};
    }catch{}
  }
  // Os objetos anteriores à extensão do índice permanecem legíveis.
  const body=await bucket.get(row.key);
  if(!body||isDeleted(body))return null;
  const data=await body.json();
  if(!data||data.removed)return null;
  const effects=includeEffects?recentEffects(rollEffects(data)):[];
  return {key:row.key,...metrics(data),...(effects.length?{kokusen:effects}:{})};
}

export async function owlbearDirectory(bucket,params){
  const legacy=params.get('legacy')==='1';
  const page=await bucket.list({
    prefix:'escudo/',limit:legacy?1000:batchSize,cursor:params.get('cursor')||undefined,
    include:['customMetadata']
  });
  const live=page.objects.filter(row=>!isDeleted(row)&&characterKey.test(row.key));
  const cursor=page.truncated?page.cursor:null;
  if(legacy)return {keys:live.map(row=>row.key),cursor};
  const sheets=await Promise.all(live.map(row=>readMetrics(bucket,row)));
  return {sheets:sheets.filter(Boolean),cursor};
}

export async function owlbearLinked(bucket,requested,includeEffects=false,owner){
  if(!Array.isArray(requested)||requested.length>batchSize||
     requested.some(key=>typeof key!=='string'||!(characterKey.test(key)||owner&&instanceRef(key))))return null;
  const tables=requested.some(instanceRef)?new Set((await readMesas(bucket)).tables.map(t=>t.id)):null;
  const sheets=await Promise.all([...new Set(requested)].map(async key=>{
    if(instanceRef(key))return readMetrics(bucket,await visibleInstance(bucket,owner,key,tables),includeEffects);
    const row=await bucket.head(key);
    return row?readMetrics(bucket,{key,customMetadata:row.customMetadata},includeEffects):null;
  }));
  return {sheets:sheets.filter(Boolean)};
}
