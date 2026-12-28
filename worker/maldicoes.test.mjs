import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.mjs';
import {library,libraryRoot} from './maldicoes.mjs';
const entity={version:1,id:'a',name:'Teste',kind:'npc',stance:'neutral',notes:'segredo'};
function store(){
 const records=new Map();
 let version=0;
 return {records,head:async k=>records.get(k),get:async k=>records.get(k),
 list:async({prefix})=>({objects:[...records.values()].filter(x=>x.key.startsWith(prefix))}),
 put:async(key,data,{customMetadata,onlyIf})=>{
   if(onlyIf.etagMatches?records.get(key)?.etag!==onlyIf.etagMatches:records.has(key))return null;
   const row={key,etag:String(++version),customMetadata,json:async()=>JSON.parse(data)};
   records.set(key,row);return row;
 }};
}
test('Maldições | GM, origem e titularidade antes de acessar R2',async t=>{
 t.mock.method(globalThis,'fetch',async(_url,opts)=>Response.json({id:opts.headers.authorization.slice(7)}));
 const env={GM_USER_ID:'gm',SUPABASE_URL:'https://auth.test',BUCKET:store()};
 const call=(who,method='GET',actor='gm',origin='https://host.test')=>worker.fetch(new Request('https://host.test/api/master/maldicoes?id=a',{method,
   headers:{authorization:'Bearer '+who,'X-Grimorio-Account':actor,origin,'content-type':'application/json'},
   body:method==='GET'?undefined:JSON.stringify({entity,revision:null})}),env,{});
 for(const m of ['GET','PUT','DELETE'])assert.equal((await call('player',m)).status,403);
 assert.equal((await call('gm','PUT','player')).status,403);
 assert.equal((await call('gm','PUT','gm','https://other.test')).status,403);
 assert.equal(env.BUCKET.records.size,0);
 assert.equal((await call('gm','PUT')).status,200);
 assert.equal((await call('gm')).status,200);
});
test('Maldições | privacidade, conversão, revisão e remoção',async()=>{
 const b=store(),query=new URLSearchParams('id=a');
 const call=(method,revision,patch={})=>library(b,'gm',query,method,{entity:{...entity,...patch},revision});
 assert.equal((await call('PUT',null,{table:'inexistente'}))[1],422);
 assert.equal((await call('PUT',null,{portrait:'https://outro.test'}))[1],422);
 const [{revision}]=await call('PUT',null);
 assert.equal((await call('PUT',null))[1],409);
 assert.equal((await library(b,'outro',query,'GET'))[1],404);
 assert.ok(b.records.has(libraryRoot('gm')+'library/a'));
 assert.ok(!JSON.stringify(await library(b,'gm',new URLSearchParams(),'GET')).includes('segredo'));
 const [next]=await call('PUT',revision,{kind:'fighter'});
 assert.equal((await call('GET'))[0].entity.notes,'segredo');
 assert.equal((await call('DELETE',revision))[1],409);
 assert.ok((await call('DELETE',next.revision))[0].revision);
 assert.equal((await call('GET'))[1],404);
 assert.equal((await call('PUT',null))[1],409);
});
