import {readMesas} from './mesas.mjs';
import {validGearImage} from './gear-images.mjs';
import {isKokusenCue} from './sheet-validation.mjs';

const id=value=>typeof value==='string'&&/^[a-z0-9-]{1,64}$/i.test(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const problem=(error,status=422)=>[{error},status];
const conflict=()=>problem('A versão mudou. Exporte seu rascunho antes de reabrir a ficha.',409);
export const libraryRoot=owner=>'mestre/maldicoes/v1/'+encodeURIComponent(owner)+'/';
const safe=(x,depth=0)=>{
  if(depth>10)return false;
  if(typeof x==='number')return Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
  if(typeof x==='string')return x.length<=64000;
  if(typeof x==='boolean'||x===null)return true;
  if(Array.isArray(x))return x.every(v=>safe(v,depth+1));
  return object(x)&&Object.keys(x).every(k=>/^[a-zA-Z0-9_-]{1,80}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&k!=='prototype'&&safe(x[k],depth+1));
};
const header=['name','kind','stance','origin','grade','tier','nd','table','folder','portrait','favorite','archive','template','summary','pv','ca','source','alias','tags'];
function metadata(entity){
  const values=Object.fromEntries(header.filter(k=>entity[k]!==undefined).map(k=>[k,entity[k]]));
  // A listagem usa somente metadados. O texto integral permanece no objeto.
  values.summary=Array.from(values.summary||'').slice(0,100).join('');
  return {entry:JSON.stringify(values)};
}
export function validState(s){
 const finite=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER;
 return object(s)&&str(s.conditions,4000)&&Number.isSafeInteger(s.round)&&s.round>0&&
 (s.effects===undefined||Array.isArray(s.effects)&&s.effects.every(x=>object(x)&&id(x.id)&&str(x.name,100)&&
 str(x.text,4000)&&Number.isSafeInteger(x.count)&&x.count>0&&Number.isSafeInteger(x.until)&&x.until>=0))&&
 ['pv','pe','temp','soul','streak','streakUntil','partial','total','loss'].every(k=>s[k]==null||finite(s[k]))&&
 ['left','spent','ready'].every(k=>object(s[k])&&Object.entries(s[k]).every(([k,v])=>id(k)&&!Object.hasOwn(Object.prototype,k)&&finite(v)))&&
 (s.phase===''||id(s.phase))&&Array.isArray(s.history)&&s.history.length<=15&&s.history.every(h=>
  object(h)&&str(h.name,200)&&str(h.expr,32000)&&finite(h.total)&&finite(h.face)&&finite(h.sides)&&(!h.kokusenCue||isKokusenCue(h.kokusenCue)));
}
export function validEntity(v){
  if(!object(v)||!safe(v)||v.version!==1||!id(v.id)||!str(v.name,100)||!v.name.trim()||
    !['threat','npc','fighter'].includes(v.kind)||!['ally','neutral','hostile'].includes(v.stance))return false;
  if(!['grade','origin','tier','folder','nd'].every(k=>str(v[k]??'',80))||!str(v.summary??'',4000))return false;
  if(!['archive','template','favorite'].every(k=>v[k]===undefined||typeof v[k]==='boolean'))return false;
  if(!['portrait','token'].every(k=>!v[k]||validGearImage(v[k]))||v.table&&!id(v.table)||v.source&&!id(v.source))return false;
  if(!['pv','ca'].every(k=>v[k]==null||Number.isFinite(v[k])))return false;
  if(v.attrs&&(!object(v.attrs)||!Object.values(v.attrs).every(Number.isFinite)))return false;
  if(v.skills!=null&&(!Array.isArray(v.skills)||!v.skills.every(k=>str(k,50))))return false;
  if(v.settings!=null&&!object(v.settings))return false;
  if(v.savedState&&!validState(v.savedState))return false;
  if(!['tags','alias','summary','notes','age','name','story','subtype','profile','techAttr','attackAttr','size','mode','extraLife'].every(k=>v[k]==null||typeof v[k]==='string'))return false;
  if(v.settings&&!['cl','extra'].every(k=>Number.isFinite(Number(v.settings[k]||0))))return false;
  for(const field of ['actions','features','phases','defenses']){
    const list=v[field]??[];
    if(!Array.isArray(list)||!list.every(x=>object(x)&&id(x.id)&&!Object.hasOwn(Object.prototype,x.id)&&str(x.name,160)&&
      (!x.phase||id(x.phase))&&(!x.portrait||validGearImage(x.portrait))&&(!x.token||validGearImage(x.token))&&
      ['cost','limit','cooldown','critical','mult','fixed','hit','dc','value'].every(k=>x[k]==null||x[k]===''||Number.isFinite(x[k]))&&
      ['cost','limit','cooldown','value'].every(k=>!(x[k]<0))&&(!x.pool||['comum','rapida','bonus','movimento','reacao','extra','livre'].includes(x.pool)))||
      new Set(list.map(x=>x.id)).size!==list.length)return false;
    if(field==='phases'&&list.some(p=>Object.entries(p).some(([key,x])=>
      !['id','name','trigger','after','rename','portrait','token','techniques','protections','text','dados','pvPolicy','pePolicy','soulPolicy','tempPolicy','auto','disabled'].includes(key)&&x!==''&&!Number.isFinite(x))))return false;
  }
  if(v.changes&&(!object(v.changes)||!Object.entries(v.changes).every(([k,x])=>object(x)&&
    (x.add==null||Number.isFinite(x.add))&&(x.value==null||(k==='dados'?str(x.value,240):Number.isFinite(x.value))))))return false;
  return new TextEncoder().encode(metadata(v).entry).length<=1850;
}
export async function library(bucket,owner,query,method,body){
  const prefix=libraryRoot(owner)+'library/',key=query.get('id');
  const cursor=query.get('cursor');
  if(key===null&&method==='GET'){
    if(cursor&&cursor.length>4096)return problem('Cursor inválido.',400);
    const page=await bucket.list({prefix,limit:48,cursor:cursor||undefined,include:['customMetadata']});
    const entries=page.objects.filter(r=>r.customMetadata?.entry&&r.key.startsWith(prefix)).map(r=>({
      ...JSON.parse(r.customMetadata.entry),id:r.key.slice(prefix.length),revision:r.etag
    }));
    return [{entries,cursor:page.truncated?page.cursor:null}];
  }
  if(!id(key))return problem('Identificador inválido.',400);
  const path=prefix+key;
  if(method==='GET'){
    const row=await bucket.get(path);
    if(!row||row.customMetadata?.removed)return problem('Ficha indisponível.',404);
    return [{entity:await row.json(),revision:row.etag}];
  }
  if(!object(body)||!(body.revision===null||str(body.revision,128)&&body.revision))return conflict();
  const deleting=method==='DELETE',entity=body.entity;
  if(deleting&&!body.revision)return conflict();
  if(!deleting){
    if(!validEntity(entity)||entity.id!==key)return problem('Confira a versão, os campos e os tamanhos da ficha.');
    if(entity.table&&!(await readMesas(bucket)).tables.some(t=>t.id===entity.table))return problem('Campanha indisponível.');
  }
  const current=await bucket.head(path);
  if(current?.customMetadata?.removed||(current?.etag??null)!==body.revision)return conflict();
  const row=await bucket.put(path,JSON.stringify(deleting?{removed:true}:entity),{
    onlyIf:current?{etagMatches:current.etag}:{etagDoesNotMatch:'*'},
    customMetadata:deleting?{removed:'1'}:metadata(entity)
  });
  return row?[{revision:row.etag}]:conflict();
}
