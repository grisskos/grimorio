import '../public/buff-formulas.js';
const textLimits={subcategory:90,activation:180,duration:180,conditions:1600,limits:1000,consequences:2000,supernatural:6000};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const gearTargets=new Set(['skill','skills','save','saves','attr','defense','pvmax','pemax','rd','initiative','attention','hit','damage','cd','spellhit','movement']);
const gearModes=new Set(['equipped','held','active','manual']);
const pair=value=>record(value)&&Object.keys(value).every(key=>key==='name'||key==='value')&&text(value.name,90)&&value.name.trim()&&text(value.value,360)&&value.value.trim();
const finiteInt=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const resets=new Set(['manual','short','long']);
const statKeys=new Set(['training','level','FOR','DES','CON','INT','SAB','PRE']);
const validTime=value=>finiteInt(value,1,8640000000000000);
function validCounters(value){
  if(!Array.isArray(value)||value.length>12)return false;
  const seen=new Set();
  return value.every(x=>{
    if(!record(x)||!text(x.id,64)||!/^[a-z0-9-]+$/i.test(x.id)||seen.has(x.id)||!text(x.name,80)||!x.name.trim()||
       !finiteInt(x.min,-999999,999999)||x.max!=null&&!finiteInt(x.max,x.min,999999)||!finiteInt(x.value,x.min,x.max??999999)||
       !resets.has(x.reset)||!['number','bar','segments'].includes(x.display)||x.color!=null&&!(typeof x.color==='string'&&/^#[0-9a-f]{6}$/i.test(x.color))||
       x.unit!=null&&!text(x.unit,35)||x.description!=null&&!text(x.description,360))return false;
    seen.add(x.id);return true;
  });
}
function validUsage(value){
  if(!record(value)||!resets.has(value.reset)||!finiteInt(value.count,0,999999)||(value.lastAt!=null&&!validTime(value.lastAt)))return false;
  if(value.overcrack!=null&&typeof value.overcrack!=='boolean')return false;
  if(value.mode==='stat')return statKeys.has(value.stat)&&value.limit==null;
  return ['fixed','manual'].includes(value.mode)&&value.stat==null&&(value.limit==null?value.mode==='manual':finiteInt(value.limit,0,999999));
}

export function validGearMods(modifiers){
  if(!Array.isArray(modifiers)||modifiers.length>20)return false;
  const seen=new Set();
  return modifiers.every(e=>{
    if(!record(e)||!gearTargets.has(e.t)||!gearModes.has(e.when)||Object.keys(e).some(key=>!['t','k','v','when','formula'].includes(key)))return false;
    const keyed=['skill','save','attr'].includes(e.t),key=e.t+'|'+(e.k||'');
    if(seen.has(key)||keyed&&(!text(e.k,100)||!e.k.trim())||!keyed&&e.k!=null)return false;
    if(e.t==='attr'&&!['FOR','DES','CON','INT','SAB','PRE'].includes(e.k))return false;
    seen.add(key);
    if(e.formula!=null)return e.v==null&&BuffFormula.valid(e.formula);
    if(e.t==='damage'&&typeof e.v==='string')return e.v.length<=40&&/^[\d\s+d-]+$/i.test(e.v)&&/\d/.test(e.v);
    return Number.isFinite(e.v)&&Math.abs(e.v)<10000&&(e.t==='movement'||Number.isInteger(e.v))&&e.v!==0;
  });
}
export const validGearModes=value=>record(value)&&Object.entries(value).every(([key,on])=>['held','active','manual'].includes(key)&&typeof on==='boolean');

export function validArtifact(item){
  if(item.type!=='artifact')return item.artifact==null;
  if(!text(item.id,64)||!/^[a-z0-9-]+$/i.test(item.id)||!text(item.name,100)||!item.name.trim()||item.qty!==1||
    !Number.isFinite(item.slots)||item.slots<0||item.slots>999||!Number.isInteger(item.slots*2)||!record(item.artifact))return false;
  const art=item.artifact;
  if(art.usage?.overcrack===true&&(art.cracks==null||art.usage.mode!=='stat'&&art.usage.limit==null))return false;
  if((art.cracks===5)!==(art.destruction!=null))return false;
  if(art.cracks===5&&(item.equipped===true||Object.values(item.gearModes||{}).some(Boolean)))return false;
  return Object.entries(art).every(([key,value])=>{
    if(key==='properties')return Array.isArray(value)&&value.length<=24&&value.every(pair);
    if(key==='counters')return validCounters(value);
    if(key==='usage')return validUsage(value);
    if(key==='cracks')return finiteInt(value,0,5);
    if(key==='destruction')return record(value)&&validTime(value.at)&&(value.source==='manual'?value.use==null:value.source==='overuse'&&finiteInt(value.use,1,999999));
    return Object.hasOwn(textLimits,key)&&text(value,textLimits[key]);
  });
}

export const tracksArtifactIntegrity=sheet=>Array.isArray(sheet?.gear)&&sheet.gear.some(item=>item.type==='artifact'&&item.artifact?.cracks!=null);
export function validArtifactTransition(previous,next,correction){
  const gear=Array.isArray(previous?.gear)?previous.gear:[],updated=Array.isArray(next.gear)?next.gear:[];
  const byId=new Map(updated.map(item=>[item.id,item]));
  let corrected=false;
  for(const old of gear){
    const cracks=old.type==='artifact'?old.artifact?.cracks||0:0;
    if(!cracks)continue;
    const item=byId.get(old.id);
    if(!item)continue; // A exclusão do registro continua permitida.
    if(item.type!=='artifact')return false;
    const current=item.artifact?.cracks||0;
    if(old.id===correction){
      if(cracks!==5||current!==4||item.artifact.destruction!=null||item.equipped===true||Object.values(item.gearModes||{}).some(Boolean))return false;
      const original={...old,artifact:{...old.artifact,cracks:4},equipped:false};
      delete original.artifact.destruction;delete original.gearModes;
      if(JSON.stringify(original)!==JSON.stringify(item))return false;
      corrected=true;continue;
    }
    if(current<cracks)return false;
    if(cracks===5&&JSON.stringify({...old,favorite:null})!==JSON.stringify({...item,favorite:null}))return false;
  }
  return correction==null||corrected;
}
