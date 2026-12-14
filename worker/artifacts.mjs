const textLimits={subcategory:90,activation:180,duration:180,conditions:1600,limits:1000,consequences:2000,supernatural:6000};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const gearTargets=new Set(['skill','skills','save','saves','attr','defense','pvmax','pemax','rd','initiative','attention','hit','damage','cd','spellhit','movement']);
const gearModes=new Set(['equipped','held','active','manual']);
const pair=value=>record(value)&&Object.keys(value).every(key=>key==='name'||key==='value')&&text(value.name,90)&&value.name.trim()&&text(value.value,360)&&value.value.trim();

export function validGearMods(modifiers){
  if(!Array.isArray(modifiers)||modifiers.length>20)return false;
  const seen=new Set();
  return modifiers.every(e=>{
    if(!record(e)||!gearTargets.has(e.t)||!gearModes.has(e.when)||Object.keys(e).some(key=>!['t','k','v','when'].includes(key)))return false;
    const keyed=['skill','save','attr'].includes(e.t),key=e.t+'|'+(e.k||'');
    if(seen.has(key)||keyed&&(!text(e.k,100)||!e.k.trim())||!keyed&&e.k!=null)return false;
    if(e.t==='attr'&&!['FOR','DES','CON','INT','SAB','PRE'].includes(e.k))return false;
    seen.add(key);
    if(e.t==='damage'&&typeof e.v==='string')return e.v.length<=40&&/^[\d\s+d-]+$/i.test(e.v)&&/\d/.test(e.v);
    return Number.isFinite(e.v)&&Math.abs(e.v)<10000&&(e.t==='movement'||Number.isInteger(e.v))&&e.v!==0;
  });
}
export const validGearModes=value=>record(value)&&Object.entries(value).every(([key,on])=>['held','active','manual'].includes(key)&&typeof on==='boolean');

export function validArtifact(item){
  if(item.type!=='artifact')return item.artifact==null;
  if(!text(item.id,64)||!/^[a-z0-9-]+$/i.test(item.id)||!text(item.name,100)||!item.name.trim()||item.qty!==1||
    !Number.isFinite(item.slots)||item.slots<0||item.slots>999||!Number.isInteger(item.slots*2)||!record(item.artifact))return false;
  return Object.entries(item.artifact).every(([key,value])=>key==='properties'?Array.isArray(value)&&value.length<=24&&value.every(pair):
    Object.hasOwn(textLimits,key)&&text(value,textLimits[key]));
}
