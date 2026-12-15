const id=/^[a-z0-9-]{1,100}$/;
const hex=/^#[0-9a-f]{6}$/i;
const icons=new Set(['flame','bolt','clock','sparkles','sun','moon','gem','shield','skull','layers']);
const modules=new Set(['damageTypes','defenses','overflow','rolls','effects']);
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const text=(x,size)=>typeof x==='string'&&x.length<=size;
const named=x=>text(x,72)&&x.trim().length>0;
const integer=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export const validDamageRef=x=>text(x,100)&&(/^[\p{L} -]+$/u.test(x)||/^hb-[a-z0-9-]{1,97}$/.test(x));
export const validDamageMark=x=>record(x)&&validDamageRef(x.id)&&named(x.name)&&
  (x.color==null||typeof x.color==='string'&&hex.test(x.color))&&(x.icon==null||icons.has(x.icon));

function cleanList(list,limit,clean,strict){
  if(!Array.isArray(list)||strict&&list.length>limit)return strict?null:[];
  const seen=new Set(),out=[];
  for(const raw of list.slice(0,limit)){
    const row=clean(raw);
    if(!row||seen.has(row.id)){if(strict)return null;continue}
    seen.add(row.id);out.push(row);
  }
  return out;
}
function cleanEntry(x){
  return record(x)&&typeof x.id==='string'&&id.test(x.id)&&named(x.name)&&
    text(x.description,2000)&&typeof x.archived==='boolean';
}
function cleanType(x){
  if(!cleanEntry(x)||!x.id.startsWith('hb-')||typeof x.color!=='string'||!hex.test(x.color)||
     !icons.has(x.icon)||(x.preset!=null&&!integer(x.preset,0,9)))return null;
  return {id:x.id,name:x.name.trim(),description:x.description.trim(),color:x.color.toUpperCase(),icon:x.icon,
    archived:x.archived,...(x.preset!=null?{preset:x.preset}:{})};
}
function cleanRule(x){
  return cleanEntry(x)?{id:x.id,name:x.name.trim(),description:x.description.trim(),archived:x.archived}:null;
}
export function cleanMechanics(x,strict=false){
  if(!record(x))return null;
  const enabled={};
  if(x.enabled!=null&&!record(x.enabled)&&strict)return null;
  if(record(x.enabled))for(const [key,on] of Object.entries(x.enabled)){
    if(!modules.has(key)||typeof on!=='boolean'){if(strict)return null;continue}
    if(on)enabled[key]=true;
  }
  const types=cleanList(x.types??[],48,cleanType,strict),rules=cleanList(x.rules??[],40,cleanRule,strict);
  if(!types||!rules)return null;
  return {enabled,types,rules};
}
