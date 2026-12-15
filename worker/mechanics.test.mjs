import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanMesas,campaignForKey} from './mesas.mjs';
import worker from './index.mjs';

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
