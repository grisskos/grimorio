const textLimits={subcategory:90,activation:180,duration:180,conditions:1600,limits:1000,consequences:2000,supernatural:6000};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=(value,max)=>typeof value==='string'&&value.length<=max;

export function validArtifact(item){
  if(item.type!=='artifact')return item.artifact==null;
  if(!text(item.id,64)||!/^[a-z0-9-]+$/i.test(item.id)||!text(item.name,100)||!item.name.trim()||item.qty!==1||
    !Number.isFinite(item.slots)||item.slots<0||item.slots>999||!Number.isInteger(item.slots*2)||!record(item.artifact))return false;
  return Object.entries(item.artifact).every(([key,value])=>Object.hasOwn(textLimits,key)&&text(value,textLimits[key]));
}
