import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {validState} from './maldicoes.mjs';
import {tableRolls} from './table-rolls.mjs';
import '../public/rules.js';
import tables from './maldicoes-tabelas-v1.json' with {type:'json'};
import {indexTables,calculate} from '../public/mestre/maldicoes/motor.mjs';
import {fresh,runCombat,incomingDamage} from '../public/mestre/maldicoes/combate.mjs';
import {mergeHistory} from '../public/mestre/maldicoes/painel.mjs';

const book=indexTables(tables);
const source=file=>readFileSync(new URL('../public/'+file+'.js',import.meta.url),'utf8');
const entity={name:'Modelo',tier:'Comum',nd:10,settings:{economy:true},
 changes:{pv:{value:120},pe:{value:30},rd:{value:5},rdIrredutivel:{value:0}},
 actions:[{id:'golpe',pool:'comum',name:'Golpe',kind:'Ofensiva',cost:3,dice:'2d6',fixed:5}],
 defenses:[{id:'gelo',damageType:'Gelo',name:'Frio',kind:'immune'},
  {id:'chama',damageType:'Fogo',name:'Chama',kind:'resist',value:50},
  {id:'corte',damageType:'Cortante',name:'Corte',kind:'weak',value:50}]};
const v=calculate(entity,book).final;
const table={mechanics:{damage:{resist:'before'}}};
const act=(s,action,key='',form={})=>runCombat(action,key,s,entity,book,table,[],form);
const engine=vm.createContext({document:{body:{dataset:{page:'maldicoes'}},addEventListener(){}}});
for(const file of ['typed-damage','attacks'])vm.runInContext(source(file),engine);
for(const key of ['damageResolution','readTerms','resolvePool'])globalThis[key]=engine[key];

test('Painel | prévia igual à aplicação e absorção por PV temporários',()=>{
 for(const [type,loss] of [['Gelo',0],['Fogo',5],['Cortante',25],['Impacto',15]]){
  const s=fresh(entity,v),form={type,amount:20,penetration:0};
  s.temp=3;
  assert.equal(incomingDamage(entity,s,v,table,form).total,loss);
  assert.equal(s.pv,120);
  act(s,'incoming','',form);
  assert.equal(s.pv,120-Math.max(0,loss-3));
  assert.equal(s.temp,Math.max(0,3-loss));
  assert.equal(validState(s),true);
  act(s,'gain','pv',{amount:100});assert.equal(s.pv,120);
 }
});
test('Painel | rolagens e custos em instâncias independentes e ficha intacta',()=>{
 const before=structuredClone(entity),a=fresh(entity,v),b=fresh(entity,v);
 act(a,'hit','golpe');assert.equal(a.pe,27);
 assert.equal(a.history[0].actor,entity.name);
 assert.ok(a.history[0].at>0&&a.history[0].rollId);
 act(a,'crit','golpe');assert.match(a.history[0].expr,/4d6/);
 assert.equal(a.pe,27);
 act(a,'roll','Fortitude|9');
 assert.equal(a.history[0].total,a.history[0].face+9);
 assert.equal(validState(a),true);
 assert.deepEqual(b,fresh(entity,v));assert.deepEqual(entity,before);
});
test('Painel | ajuste exato, valores negativos e expiração de efeitos preservam texto antigo',()=>{
 const s=fresh(entity,v);s.conditions='Marcação antiga';
 act(s,'setResource','pv',{target:'-5'});assert.equal(s.pv,-5);
 assert.throws(()=>act(s,'setResource','pe',{target:'31'}));
 act(s,'addEffect','',{effectName:'Lento',duration:1,count:2,effectText:'Gelo'});
 act(s,'addEffect','',{effectName:'Marca',duration:0,count:1,effectText:''});
 assert.equal(validState(s),true);
 act(s,'turn');assert.equal(s.effects.length,1);
 assert.equal(s.effects[0].name,'Marca');
 act(s,'removeEffect',s.effects[0].id);
 assert.equal(s.conditions,'Marcação antiga');assert.deepEqual(s.effects,[]);
});
test('Painel | histórico unificado distingue jogador chamado Mestre e evita cópia da própria rolagem',()=>{
 const local=[{rollId:'1',at:3}],shared=[{id:'1',byMaster:true,at:4},{id:'2',actor:'Mestre',byMaster:false,at:1},{id:'3',byMaster:true,at:2}];
 const list=filter=>mergeHistory(local,shared,'Criatura',filter).map(h=>h.rollId||h.id);
 assert.deepEqual(list('all'),['1','3','2']);
 assert.deepEqual(list('players'),['2']);
 assert.deepEqual(list('mine'),['1','3']);
});
test('Painel | o Worker distingue a autoria sem expor identificadores ou fontes aos jogadores',async()=>{
 const rows=new Map([
  ['mestre/mesas.json',{tables:[{id:'a',name:'Mesa'}],assign:{'escudo/j/f':'a'}}],
  ['escudo/j/f',{sheet:{name:'Mestre'}}]
 ]);
 const bucket={get:async k=>rows.has(k)?{json:async()=>rows.get(k)}:null,head:async k=>rows.has(k)?{}:null,
  put:async(k,v)=>{rows.set(k,JSON.parse(v));return {etag:'ok'}}};
 const data={rollId:'r',total:8,name:'Teste',expr:'1d20 [8]',byMaster:true};
 await tableRolls(bucket,'escudo/j/',false,'a','f',data);
 const [master]=await tableRolls(bucket,'escudo/m/',true,'a',null,{...data,rollId:'gm'});
 assert.deepEqual(master.rolls.map(x=>x.byMaster),[true,false]);
 const [publicFeed]=await tableRolls(bucket,'escudo/j/',false,'a','f');
 assert.ok(publicFeed.rolls.every(x=>!('byMaster' in x)&&!('source' in x)));
 assert.ok(master.rolls.every(x=>!('source' in x)));
});
test('Painel | um temporizador por mesa, troca sem respostas antigas, pausa oculta e saída',async()=>{
 const timers=new Map(),events={},requests=[],painted=[];
 let seq=0;
 const mock={document:{hidden:false,addEventListener:(k,fn)=>events[k]=fn},
 window:{addEventListener(){}},$(){return null},account:'gm',authenticated:true,gmView:true,permitted:true,gmEncounter:null,URLSearchParams,
 setTimeout(fn,ms){timers.set(++seq,{fn,ms});return seq},clearTimeout(k){timers.delete(k)},
 apiFetch:url=>new Promise(resolve=>requests.push({url,finish:()=>resolve({ok:true,json:async()=>({rolls:[{name:url}]})})}))};
 vm.runInNewContext(source('table-rolls'),mock);
 const watch=id=>mock.tableRollFeed.watchMaster(id?{id}:null,id?rows=>{if(rows)painted.push(rows[0].name)}:undefined);
 const tick=()=>{assert.equal(timers.size,1);const [{fn}]=timers.values();timers.clear();return fn()};
 watch('a');watch('a');const first=tick();watch('a');assert.equal(timers.size,0);
 watch('b');const second=tick();requests[1].finish();await second;requests[0].finish();await first;
 assert.deepEqual(painted,['/api/master/rolls?table=b']);
 assert.equal(timers.size,1);assert.equal([...timers.values()][0].ms,25000);
 mock.document.hidden=true;events.visibilitychange();assert.equal(timers.size,0);
 mock.document.hidden=false;events.visibilitychange();assert.equal(timers.size,1);
 watch(null);assert.equal(timers.size,0);
});
