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
import '../public/rules.js';
import tables from './maldicoes-tabelas-v1.json' with {type:'json'};
import {indexTables,calculate,profiles} from '../public/mestre/maldicoes/motor.mjs';
const book=indexTables(tables);
test('Maldições | cobertura das 54 tabelas e 282 perfis, sem interpolação',()=>{
 assert.equal(tables.tabelas.length,54);
 assert.equal(book.rows.size,94);
 let count=0;
 for(const [tier,min,max] of [['Lacaio',1,10],['Capanga',1,20],['Comum',1,20],['Desafio',3,20],['Calamidade',5,30]]){
  for(const nd of [min-1,max+1])assert.equal(calculate({tier,nd},book).final.pv,null);
  for(let nd=min;nd<=max;nd++)for(const profile of Object.keys(profiles)){
   const {row,final:v}=calculate({tier,nd,profile},book);
   assert.equal(v.bt,Math.min(6,2+Math.floor((nd-1)/4)));
   assert.equal(v.atributos,+row.atributos);
   for(const k of ['ca','pv','acerto','cd','danoMedio','mov','comum','Reflexos','alcance','area'])assert(Number.isFinite(v[k]),tier+' '+nd+' '+profile+' '+k);
   assert.equal(v.ca,parseInt(row.defesa||row['defesa'+profile]));
   assert.equal(v.acerto,parseInt(row.acerto||row['acerto'+profile]));
   assert.match(v.dados,/^\d+d\d+\+\d+$/);
   count++;
  }
 }
 assert.equal(count,282);
});
test('Maldições | constituição, perfis, economia, exceções, exemplos pp. 51–59 e ajustes',()=>{
 const e={tier:'Calamidade',nd:10,attrs:{CON:16,DES:14,FOR:18},origin:'Espírito Amaldiçoado'};
 const a=calculate(e,book).final;
 assert.deepEqual([a.pv,a.ca,a.iniciativa,a.acerto,a.cd,a.dados,a.comum,a.rapida,a.regeneracao],[1848,25,11,25,23,'4d10+23',4,2,18]);
 assert.equal(calculate({...e,nd:15},book).final.danoMedio,70);
 assert.equal(calculate({...e,nd:30},book).final.atributos,90);
 assert.equal(calculate({...e,nd:30},book).final.iniciativa,21);
 assert.equal(calculate({...e,origin:'Restrição de Corpo por Energia'},book).final.pe,60);
 assert.equal(calculate({...e,mode:'free'},book).final.ca,null);
 e.changes={ca:{value:0},pe:{add:4}};
 assert.equal(calculate(e,book).final.pe,34);
 assert.equal(calculate({...e,nd:100},book).final.ca,0);
 assert.equal(calculate({...e,nd:100},book).final.pv,null);
 delete e.changes.ca;
 assert.equal(calculate(e,book).final.ca,25);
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
