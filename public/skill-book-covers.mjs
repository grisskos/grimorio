// As capas permanecem no registro da ficha. O envio pode referenciar a revisão já armazenada.
function coverRecords(sheet){
  const records=new Map(),cores=[[sheet?.coreId||'primary',sheet],...Object.entries(sheet?.cores||{})];
  const rows=value=>Array.isArray(value)?value:[];
  for(const [coreId,core] of cores){
    const add=(record,kind,...path)=>{
      if(record&&typeof record==='object'&&!Array.isArray(record))records.set(JSON.stringify([coreId,kind,...path]),record);
    };
    for(const [index,technique] of rows(core?.techniques).entries()){
      const id=technique?.id||index;
      add(technique,'technique',id);
      add(technique?.maximumSpell,'maximum',id,technique?.maximumSpell?.id||0);
    }
    for(const [index,domain] of rows(core?.domains).entries())add(domain,'domain',domain?.id||index);
    if(Array.isArray(core?.martialStyles)){
      for(const [index,style] of core.martialStyles.entries())add(style,'martial',style?.id||index);
    }else add(core?.martial,'martial',core?.martial?.id||'estilo-legado');
  }
  return records;
}

export function omitUnchangedBookCovers(sheet,previous){
  const old=coverRecords(previous),keys=[];
  for(const [key,record] of coverRecords(sheet)){
    if(typeof record.bookCover==='string'&&record.bookCover===old.get(key)?.bookCover)keys.push(key);
  }
  if(!keys.length||!validRetainedBookCovers(keys))return {sheet};
  const copy=structuredClone(sheet),records=coverRecords(copy);
  for(const key of keys)records.get(key).bookCover=null;
  return {sheet:copy,retainedBookCovers:keys};
}

export function validRetainedBookCovers(keys){
  return Array.isArray(keys)&&keys.length>0&&keys.length<=128&&new Set(keys).size===keys.length&&
    keys.every(key=>typeof key==='string'&&key.length<=512);
}

export function restoreBookCovers(sheet,previous,keys,isCover){
  const records=coverRecords(sheet),old=coverRecords(previous);
  if(!keys.every(key=>records.get(key)?.bookCover===null&&isCover(old.get(key)?.bookCover)))return false;
  for(const key of keys)records.get(key).bookCover=old.get(key).bookCover;
  return true;
}
