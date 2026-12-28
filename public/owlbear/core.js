export { default as OBR, buildText, buildPath } from '@owlbear-rodeo/sdk';
import { createClient } from '@supabase/supabase-js';

export const linkKey = 'br.grimorio.vida/ficha';
export const partKey = 'br.grimorio.vida/parte';
export const valuesKey = 'br.grimorio.vida/valores';
export const isLegacyBar = item => item.type === 'TEXT' && typeof item.metadata[linkKey] === 'string';
export const isPart = item => typeof item.metadata[partKey] === 'string';
export const characterRef = value => typeof value === 'string' && (/^escudo\/[^/]{1,200}\/[a-z0-9-]{1,64}$/i.test(value)||/^criatura\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value));
export const legacyRef = value => typeof value === 'string' && /^[a-z0-9-]{1,64}$/i.test(value);
const batchSize=16;
const endpoint='/api/master/owlbear';
let client,configuration,owlbearRealtime=false;
export async function auth() {
  if (!client) {
    configuration ||= (async()=>{
      const response = await fetch('/api/config');
      if (!response.ok) throw Error('Confira a configuração do Grimório.');
      const {url,key,owlbearRealtime:enabled} = await response.json();
      client = createClient(url,key,{auth:{storageKey:'grimorio-owlbear-v1',detectSessionInUrl:false}});
      owlbearRealtime=enabled===true;
    })().finally(()=>{configuration=null});
    await configuration;
  }
  return client.auth;
}
export const realtimeClient=()=>owlbearRealtime?client:null;

async function request(session,path,options={}){
  const response=await fetch(path,{...options,headers:{...options.headers,Authorization:'Bearer '+session.access_token}});
  if(response.status===403)throw Error('Use a conta cadastrada como mestre no Grimório.');
  if(response.status===401)throw Error('Sessão expirada. Saia e entre novamente.');
  if(!response.ok)throw Error('Não foi possível consultar as fichas.');
  return response.json();
}

async function* directory(session,legacy=false,instances=false){
  let cursor;
  do{
    const path=new URL(endpoint,location.origin);
    if(legacy)path.searchParams.set('legacy','1');
    if(instances)path.searchParams.set('instances','1');
    if(cursor)path.searchParams.set('cursor',cursor);
    const page=await request(session,path);
    yield page;
    cursor=page.cursor;
  }while(cursor);
}

export async function listSheets(session,instances=false) {
  const sheets=new Map();
  for await(const page of directory(session,false,instances))for(const sheet of page.sheets)sheets.set(sheet.key,sheet);
  return sheets;
}

export async function resolveLegacy(session,ids){
  const matches=new Map();
  if(ids.size){
    for await(const page of directory(session,true)){
      for(const key of page.keys){
        const id=key.split('/')[2];
        if(ids.has(id))matches.set(id,matches.has(id)?null:key);
      }
    }
  }
  return matches;
}

export async function linkedSheets(session,refs){
  const keys=[...new Set(refs)],sheets=new Map();
  const concurrency=3;
  for(let start=0;start<keys.length;start+=batchSize*concurrency){
    const requests=[];
    for(let batch=0;batch<concurrency&&start+batch*batchSize<keys.length;batch++){
      const offset=start+batch*batchSize;
      requests.push(request(session,endpoint,{
        method:'POST',
        headers:{'Content-Type':'application/json','X-Grimorio-Account':session.user.id},
        body:JSON.stringify({keys:keys.slice(offset,offset+batchSize),effects:true})
      }));
    }
    for(const page of await Promise.all(requests))for(const sheet of page.sheets)sheets.set(sheet.key,sheet);
  }
  return sheets;
}
