import '../public/buff-formulas.js';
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
export const validBurst=x=>record(x)&&Number.isSafeInteger(x.original)&&Array.isArray(x.extra)&&x.extra.length>=1&&x.extra.length<=100&&
  (x.bonus===0||x.bonus===4*x.extra.length)&&x.extra.every(d=>record(d)&&integer(d.sides,2,1000)&&integer(d.value,1,d.sides));
const defenseKinds=new Set(['rd','resist','immune','weak']);
export const validIgnoredDefenses=value=>Array.isArray(value)&&value.length<=4&&
  new Set(value).size===value.length&&value.every(kind=>defenseKinds.has(kind));
const effectKinds={
  attack:['modifier','dice'],damage:['modifier','dice','reroll','maximize','ignore','type'],
  receiveDamage:['rd','resist','immune'],heal:['modifier','dice'],receiveHeal:['overflow'],activate:['modifier','rd','resist','immune']
};
const effectStats=new Set(['defense','rd','movement','hit','damage','attention','initiative','skills','saves','pvmax','pemax','cd']);
export function validMechanicalEffects(rows){
  if(!Array.isArray(rows)||rows.length>12)return false;
  const seen=new Set();
  return rows.every(e=>{
    if(!record(e)||typeof e.id!=='string'||!id.test(e.id)||seen.has(e.id)||!named(e.name)||!text(e.description,800)||
      !Object.hasOwn(effectKinds,e.trigger)||!effectKinds[e.trigger].includes(e.op)||typeof e.confirm!=='boolean'||!integer(e.cost,0,999)||
      (e.conditionType!=null&&!validDamageRef(e.conditionType))||(e.type!=null&&!validDamageRef(e.type))||
      (e.hpLimit!=null&&!integer(e.hpLimit,1,100))||
      (e.rounds!=null&&(e.trigger!=='activate'||!integer(e.rounds,1,99)))||
      (e.uses!=null&&(!integer(e.uses,1,99)||!['short','long'].includes(e.rest))))return false;
    seen.add(e.id);
    switch(e.op){
      case 'modifier':
        if(e.trigger!=='activate')return e.formula==null&&integer(e.value,-9999,9999);
        return effectStats.has(e.stat)&&(e.formula!=null?e.value==null&&BuffFormula.valid(e.formula):
          e.stat==='movement'?Number.isFinite(e.value)&&Math.abs(e.value)<10000:integer(e.value,-9999,9999));
      case 'dice':return integer(e.value,1,20)&&integer(e.sides,2,1000);
      case 'reroll':case 'maximize':return integer(e.value,1,1000)&&(e.explosion==null||typeof e.explosion==='boolean');
      case 'rd':return integer(e.value,1,9999);
      case 'resist':return integer(e.value,1,100);
      case 'overflow':return integer(e.value,1,100)&&['down','up'].includes(e.round);
      case 'ignore':return defenseKinds.has(e.defense);
      case 'type':return validDamageRef(e.type);
      case 'immune':return true;
      default:return false;
    }
  });
}
export const validMechanicalBuff=x=>record(x)&&typeof x.id==='string'&&id.test(x.id)&&
  text(x.ability,100)&&!!x.ability.trim()&&['primary','second','third'].includes(x.core);
export function validDefenses(rows){
  if(!Array.isArray(rows)||rows.length>60)return false;
  const seen=new Set();
  return rows.every(x=>{
    if(!cleanEntry({...x,archived:false,description:''})||seen.has(x.id)||!defenseKinds.has(x.kind)||
      !Array.isArray(x.types)||x.types.length>24||new Set(x.types).size!==x.types.length||!x.types.every(validDamageRef)||
      !text(x.source,170)||!/^(?:trait|manual|(?:ability|aptitude|gear|artifact|buff):[^\x00-\x1f\x7f]{1,150})$/.test(x.source)||
      !['always','source','manual'].includes(x.when)||typeof x.active!=='boolean')return false;
    if(x.kind==='immune'?x.value!==100:!integer(x.value,1,x.kind==='rd'?99999:100))return false;
    seen.add(x.id);return true;
  });
}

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
  const choices={rd:['sum','max'],resist:['before','after'],round:['down','up'],percent:['max','multiply'],mixed:['multiply','cancel']},damage={};
  if(x.damage!=null&&!record(x.damage)&&strict)return null;
  if(record(x.damage))for(const [key,value] of Object.entries(x.damage)){
    if(!Object.hasOwn(choices,key)||!choices[key].includes(value)){if(strict)return null;continue}
    damage[key]=value;
  }
  return {enabled,types,rules,...(Object.keys(damage).length?{damage}:{})};
}
