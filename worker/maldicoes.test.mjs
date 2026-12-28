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
test('Maldições | porcentagem de Alma, resistência e limite de ações ao desafiar a morte',()=>{
 const e={tier:'Comum',nd:'5',settings:{death:true,partial:true,economy:true,soulRules:true},changes:{soul:{value:100}}};
 const v=calculate(e,book).final,s=fresh(e,v);
 const run=(action,fields={})=>runCombat(action,'',s,e,book,null,[],fields);
 run('soulDamage',{amount:70,roundSoul:'down'});
 assert.equal(s.soul,77);
 run('partial',{degree:1});assert.equal(s.partial,v.parcial-1);
 assert.ok(s.history[0].expr.includes('Falha → Sucesso'));
 s.pv=-50;run('dying');
 assert.equal(s.loss,3);
 for(const pool of ['comum','rapida','reacao'])spend({id:pool,pool},s,v,e);
 assert.throws(()=>spend({id:'bonus',pool:'bonus'},s,v,e),/Desafiando/);
 run('turn');assert.equal(s.left.comum,2);assert.equal(s.loss,3);
});
test('Maldições | campos ausentes e dotes de origem desativáveis',()=>{
 const e={origin:'Feiticeiro Jujutsu',tier:'Comum',nd:9,attrs:{INT:16,FOR:8,CON:12,DES:16}};
 const calc=x=>calculate(x,book).final;
 assert.equal(calc(e).quantidade,7);
 assert.equal(calc({...e,features:[{originId:'v1-p11-89',disabled:true}]}).quantidade,3);
 assert.equal(calc({...e,tier:'Capanga',nd:5,origin:'Espírito Amaldiçoado'}).regeneracao,null);
 assert.equal(calc({...e,tier:'Lacaio'}).iniciativa,3);
 assert.equal(calc({...e,tier:'Calamidade',nd:21}).bt,6);
 assert.equal(calc({...e,tier:'Calamidade',nd:21}).iniciativa,21.5);
 assert.equal(calc({...e,tier:'Desafio',nd:3}).comum,2);
 assert.equal(calc({...e,tier:'Capanga',nd:3}).rapida,0);
});
import {estimate} from '../public/mestre/maldicoes/simulacao.mjs';
test('Maldições | projeção local só calcula com dados suficientes e não altera os participantes',()=>{
 const party={side:'party',hp:100,ca:16,hit:5,damage:20,attacks:2,actions:3};
 const enemy={side:'enemy',hp:120,ca:16,hit:5,damage:20,rd:5,attacks:1,actions:2};
 const rows=[party,enemy],before=structuredClone(rows);
 const r=estimate(rows);
 assert.deepEqual(r.offense,{chance:.5,dpr:15,rounds:8,actions:3});
 assert.equal(r.pressure.rounds,10);assert.equal(r.difference,1);assert.equal(r.rounds,8);
 assert.deepEqual(before,rows);
 assert.equal(estimate([{...party,hit:''},enemy]),null);
 assert.equal(estimate([{...party,heal:15},enemy]).pressure.rounds,Infinity);
 assert.equal(estimate([party,{...enemy,side:'skip'}]),null);
});
import {encounters,mapDirectory} from './maldicoes-encontros.mjs';
import {owlbearLinked} from './owlbear.mjs';
import {masterCombat,playerCombat} from './combat.mjs';
test('Maldições | privacidade de instâncias na mesa, iniciativa, R2 e Owlbear',async()=>{
 const b=store(),key='escudo/p/pc';
 async function seed(k,x){return b.put(k,JSON.stringify(x),{onlyIf:{etagDoesNotMatch:'*'}})}
 await seed('mestre/mesas.json',{tables:[{id:'t',name:'T'},{id:'outra',name:'Outra'}],assign:{[key]:'t'}});
 await seed(key,{sheet:{name:'Pessoa'}});
 const original={...entity,kind:'threat',nd:'5',tier:'Comum',secrets:'não divulgar'};
 const [r]=await library(b,'gm',new URLSearchParams({id:'a'}),'PUT',{entity:original,revision:null});
 const calls=[];
 const call=(id,body,table='t',method=body?'PUT':'GET')=>encounters(b,'gm',new URLSearchParams({table,id}),method,body,(...args)=>calls.push(args));
 const state=fresh(original,calculate(original,book).final);
 const hidden=crypto.randomUUID(),shown=crypto.randomUUID();
 const base={source:'a',sourceRevision:r.revision,revision:null,state,max:state.pv,ca:20,initiative:25,dex:4,map:true,name:'Segredo'};
 await call(hidden,base);
 assert.equal(calls.length,0);
 const [created]=await call(shown,{...base,visible:true,name:'Público'});
 assert.equal(calls.length,1);
 assert.equal((await call(shown,undefined,'outra'))[1],404);
 const signal='criatura/'+shown;
 const snapshot=await mapDirectory(b,'gm');
 assert.equal(snapshot.sheets.length,1);
 assert.equal(snapshot.sheets[0].key,signal);
 const newer={...state,pv:42,temp:3,conditions:'invisível'};
 await call(shown,{revision:created.revision,state:newer,max:500,ca:20});
 assert.equal((await call(shown,{revision:created.revision,state,max:700,ca:20}))[1],409);
 assert.equal(calls.length,2);
 const map=await owlbearLinked(b,[signal,'criatura/'+hidden],true,'gm');
 assert.equal(map.sheets.length,1);
 assert.equal(map.sheets[0].pv.value,42);
 assert.doesNotMatch(JSON.stringify(map),/Segredo|segredo|divulgar|invisível/);
 assert.equal((await call(hidden))[0].entry.state.pv,state.pv);
 const [started]=await masterCombat(b,'t',{action:'start',revision:null});
 const [linked]=await masterCombat(b,'t',{action:'instance',instance:hidden,revision:started.revision,combat:started.combat.id},null,'gm');
 assert.equal(linked.combat.entries.length,2);
 assert.equal(linked.combat.entries[0].hidden,true);
 const [player]=await playerCombat(b,'escudo/p/','pc');
 assert.equal(player.combat.total,1);
 assert.doesNotMatch(JSON.stringify(player),/Segredo|instance/);
 assert.equal((await owlbearLinked(b,[signal],true,'other')).sheets.length,0);
});
import {fresh,spend,advance,transition,runCombat,fortitudeCD,soul,heal,inPhase} from '../public/mestre/maldicoes/combate.mjs';
import catalog from './maldicoes-catalogo-v1.json' with {type:'json'};
import {withOrigin} from '../public/mestre/maldicoes/galeria.mjs';
test('Maldições | catálogo, origem, economia, alma e morte',()=>{
 assert.equal(catalog.catalogo.length,192);
 const e={tier:'Comum',nd:10,origin:'Corpo Amaldiçoado',settings:{soulRules:true,economy:true},changes:{soul:{value:100}}};
 assert.equal(withOrigin(e,catalog.catalogo).length,4);
 const v=calculate(e,book).final,s=fresh(e,v);
 s.soul=24;
 assert.equal(soul(s,v,e)[1],8);
 const action={id:'teste',cost:1,limit:1,pool:'comum'};
 spend(action,s,v,e);assert.equal(s.pe,v.pe-6);
 assert.equal(s.left.comum,2);
 assert.throws(()=>spend(action,s,v,e));
 s.pv=-110;s.dying=true;assert.equal(fortitudeCD(s),27);
 heal(s,v,e,30);assert.equal(s.pv,-95);
});
test('Maldições | cópias independentes, guarda, uso de fase e recursos',()=>{
 const e={tier:'Comum',nd:10,settings:{guard:true,attackTemp:true},phases:[
  {id:'p1',name:'I',trigger:'pct',threshold:50,auto:true,pv:20,pvPolicy:'fill',pePolicy:'keep',ca:35},
  {id:'p2',name:'II',trigger:'action',after:'x',auto:true,pePolicy:'set',peStart:5}]};
 const v=calculate(e,book).final,a=fresh(e,v),b=fresh(e,v);
 assert.equal(a.temp,v.guarda);
 runCombat('guard','',a,e,book,null,[],{});assert.equal(a.temp,v.guarda);
 a.pv=1;advance(e,a,book);
 assert.deepEqual([a.pv,a.phase,a.pe,b.pv,b.phase],[20,'p1',v.pe,v.pv,'']);
 assert.equal(calculate(inPhase(e,a.phase),book).final.ca,35);
 advance(e,a,book,'x');assert.equal(a.pe,5);
 transition(e,a,'',book);assert.equal(a.phase,'');assert.equal(e.changes,undefined);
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
