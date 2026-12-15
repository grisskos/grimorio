import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {cleanMesas,campaignForKey} from './mesas.mjs';
import worker from './index.mjs';
import {tableRolls} from './table-rolls.mjs';

const damageEngine=vm.createContext({document:{addEventListener(){}}});
vm.runInContext(readFileSync(new URL('../public/typed-damage.js',import.meta.url),'utf8'),damageEngine);
const resolve=(parts,options)=>vm.runInContext('damageResolution',damageEngine)(parts,options);

const damage={id:'hb-temporal-1',name:'Temporal',description:'Energia narrativa.',color:'#abc123',icon:'clock',archived:false};
const tables={tables:[
  {id:'uma',name:'Primeira',mechanics:{enabled:{damageTypes:true},types:[damage],rules:[]}},
  {id:'outra',name:'Segunda'}
],assign:{'escudo/player/a':'uma','escudo/player/b':'outra'}};

test('catálogo de dano vive na campanha, conserva identificadores e rejeita registros inválidos',()=>{
  const state=cleanMesas(tables,true);
  assert.equal(campaignForKey(state,'escudo/player/a').mechanics.types[0].color,'#ABC123');
  assert.equal(campaignForKey(state,'escudo/player/b').mechanics,undefined);
  const edited=structuredClone(tables);
  Object.assign(edited.tables[0].mechanics.types[0],{name:'Cronal',archived:true});
  assert.deepEqual(campaignForKey(cleanMesas(edited,true),'escudo/player/a').mechanics.types[0],
    {...damage,color:'#ABC123',name:'Cronal',archived:true});
  edited.tables[0].mechanics.types.push(damage);
  assert.equal(cleanMesas(edited,true),null);
  edited.tables[0].mechanics.types.pop();
  edited.tables[0].mechanics.types[0].color='url(invalid)';
  assert.equal(cleanMesas(edited,true),null);
});

test('rota de mesas mantém o modelo privado e rejeita edição por jogador',async t=>{
  t.mock.method(globalThis,'fetch',async(url,{headers})=>Response.json({id:headers.authorization.slice(7)}));
  const env={GM_USER_ID:'gm',SUPABASE_URL:'https://fake.test',BUCKET:{get:async()=>null,list:async()=>({objects:[],truncated:false})}};
  const response=await worker.fetch(new Request('https://grimorio.test/api/master/mesas',{
    method:'PUT',headers:{Authorization:'Bearer player',Origin:'https://grimorio.test','X-Grimorio-Account':'player','Content-Type':'application/json'},
    body:JSON.stringify({...tables,revision:null})
  }),env);
  assert.equal(response.status,403);
});

test('dano misto agrega o mesmo tipo, aplica RD geral uma vez e registra penetração e imunidade',()=>{
  const defenses=[
    {id:'rd',name:'Casca',kind:'rd',value:3,types:['Impacto']},
    {id:'solar',name:'Barreira',kind:'immune',value:100,types:['hb-solar']},
    {id:'caotico',name:'Fraqueza',kind:'weak',value:50,types:['hb-caos']}
  ];
  const parts=[{type:'Impacto',amount:4},{type:'Impacto',amount:6},{type:'hb-solar',amount:8},{type:'hb-caos',amount:10}];
  const result=resolve(parts,{general:5,defenses,penetration:2,settings:{rd:'sum'}});
  assert.equal(result.total,19);
  assert.equal(result.lines.length,3);
  assert.equal(result.lines[1].final,0);
  assert.equal(result.lines[2].final,15);
  assert.equal(result.lines[0].reductions.reduce((n,x)=>n+x.bypassed,0),2);
  assert.equal(resolve(parts,{general:5,defenses,settings:{rd:'max'}}).total,20);
});

test('resistência fracionária e combinações indefinidas exigem configuração explícita',()=>{
  const parts=[{type:'Impacto',amount:9}],defenses=[{id:'r',kind:'resist',value:50,types:['Impacto']}];
  assert.throws(()=>resolve(parts,{general:2,defenses,settings:{}}),/ordem/);
  assert.throws(()=>resolve(parts,{general:2,defenses,settings:{resist:'before'}}),/arredondamento/);
  assert.equal(resolve(parts,{general:2,defenses,settings:{resist:'before',round:'down'}}).total,2);
  assert.equal(resolve(parts,{general:2,defenses,settings:{resist:'after',round:'up'}}).total,4);
  assert.equal(resolve([{type:'',amount:2}],{general:99,defenses:[]}).total,0);
});

test('histórico compartilhado guarda o tipo estável, dados da explosão e defesa ignorada',async()=>{
  const records=new Map([['mestre/mesas.json',tables],['escudo/player/a',{sheet:{name:'Teste'}}]]);
  const bucket={
    async get(key){return records.has(key)?{etag:'rev-'+key,json:async()=>records.get(key)}:null},
    async put(key,value){records.set(key,JSON.parse(value));return {etag:'rev-'+key}}
  };
  const input={rollId:'rodada-1',name:'Dano do feitiço',expr:'1d6 [6]',total:13,
    damage:{id:damage.id,name:damage.name,color:damage.color,icon:damage.icon},
    burst:{original:6,extra:[{sides:6,value:3}],bonus:4},ignoreDefenses:['rd']};
  const [archive]=await tableRolls(bucket,'escudo/player/',false,'uma','a',input);
  assert.deepEqual(archive.rolls[0].damage,input.damage);
  assert.deepEqual(archive.rolls[0].burst,input.burst);
  assert.deepEqual(archive.rolls[0].ignoreDefenses,['rd']);
  await tableRolls(bucket,'escudo/player/',false,'uma','a',input);
  assert.equal(records.get('mestre/rolagens/uma.json').length,1);
  assert.equal((await tableRolls(bucket,'escudo/player/',false,'outra','a'))[1],403);
});
