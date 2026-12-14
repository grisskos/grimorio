import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './index.mjs';

const domain='https://grimorio.test',owner='jogador',master='mestre',sheetKey='escudo/jogador/ficha',outsideKey='escudo/outro/outra';
const privateApi='/api/master/registry?key='+encodeURIComponent(sheetKey);
const blankSheet={id:'ficha',name:'Ficha de teste',attrs:{},history:[],abilities:[],custom:[],registry:{age:'19'},damage:0};

function service(t){
  const bucket=new Map(),reads=[];
  let revision=0;
  function register(key,data,customMetadata={}){
    const row={etag:'r'+ ++revision,json:async()=>structuredClone(data),customMetadata};
    bucket.set(key,row);return row;
  }
  const original=register(sheetKey,{id:'ficha',name:'Ficha de teste',sheet:blankSheet,history:[]});
  register(outsideKey,{id:'outra',name:'Outra ficha',sheet:{...blankSheet,id:'outra'}});
  const env={GM_USER_ID:master,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'teste',BUCKET:{
    async head(key){reads.push(key);return bucket.get(key)},async get(key){reads.push(key);return bucket.get(key)},
    async list({prefix}){return {objects:[...bucket].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,...row})),truncated:false}},
    async put(key,body,{onlyIf,customMetadata}={}){
      if(onlyIf?.etagMatches&&bucket.get(key)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&bucket.has(key))return null;
      return register(key,JSON.parse(body),customMetadata);
    }
  }};
  t.mock.method(globalThis,'fetch',async(url,{headers})=>{
    assert.equal(url.origin,'https://auth.test');
    return Response.json({id:headers.authorization.slice(7),email:'teste@example.test'});
  });
  return {bucket,reads,register,original,request:(path,{user=master,method='GET',data,origin=domain,account=user}={})=>{
    const headers={'content-type':'application/json',origin,'X-Grimorio-Account':account||''};
    if(user)headers.authorization='Bearer '+user;
    return worker.fetch(new Request(domain+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)}),env);
  }};
}

test('anotações confidenciais exigem autenticação de mestre e não saem pelas rotas comuns',async t=>{
  const api=service(t),secret='Informação privada da campanha TESTE-81';
  assert.equal((await api.request(privateApi,{user:null})).status,401);
  assert.equal((await api.request(privateApi,{user:owner})).status,403);
  assert.equal((await api.request(privateApi,{user:owner,account:master,method:'PUT',data:{revision:null,notes:{secrets:secret}}})).status,403);
  assert.equal(api.reads.length,0);
  assert.equal((await api.request(privateApi,{origin:'https://fora.test',method:'PUT',data:{revision:null,notes:{secrets:secret}}})).status,403);
  assert.equal((await api.request('/api/master/registry?key=../segredo')).status,400);
  const empty=await api.request(privateApi);assert.deepEqual(await empty.json(),{revision:null,notes:{},updatedAt:null});
  const written=await api.request(privateApi,{method:'PUT',data:{revision:null,notes:{secrets:secret}}});
  assert.equal(written.status,200);
  assert.equal((await written.json()).notes.secrets,secret);
  const stored=await api.request(privateApi);assert.equal(stored.headers.get('cache-control'),'private, no-store');
  assert.equal((await stored.json()).notes.secrets,secret);
  const reads=[['/api/characters',owner],['/api/characters?index=1',owner],['/api/characters?id=ficha',owner],
    ['/api/master',master],['/api/master/sheet?key='+encodeURIComponent(sheetKey),master],
    ['/api/master/owlbear',master],['/api/relationships?id=ficha&registry=1&portraits=1',owner]];
  for(const [path,user] of reads){const response=await api.request(path,{user});assert.ok(response.ok,path);assert.doesNotMatch(await response.text(),/TESTE-81|registro-confidencial/,path)}
  assert.equal((await api.bucket.get(sheetKey).json()).sheet.registry.age,'19');
  const attempted={sheet:{...blankSheet,registry:{age:'19',confidential:secret}},summary:{id:'ficha'},revision:api.original.etag};
  assert.equal((await api.request('/api/characters',{method:'PUT',data:attempted,user:owner})).status,400);
  api.register(sheetKey,{removed:true},{removed:'1'});
  assert.equal((await api.request(privateApi)).status,410);
  assert.equal((await api.request(privateApi,{method:'PUT',data:{revision:null,notes:{secrets:secret}}})).status,410);
});

test('anexo confidencial valida campos e impede sobrescritas de outra sessão',async t=>{
  const api=service(t),write=data=>api.request(privateApi,{method:'PUT',data});
  assert.equal((await write({revision:null,notes:{unexpected:'texto'}})).status,400);
  assert.equal((await write({revision:null,notes:{secrets:'a'.repeat(8001)}})).status,400);
  const first=await (await write({revision:null,notes:{secrets:'Primeira versão'}})).json();
  assert.equal((await write({revision:null,notes:{potential:'Outro'}})).status,409);
  const second=await (await write({revision:first.revision,notes:{secrets:'Segunda versão',hooks:'Um gancho'}})).json();
  assert.equal((await write({revision:first.revision,notes:{secrets:'Rascunho antigo'}})).status,409);
  assert.deepEqual((await (await api.request(privateApi)).json()).notes,second.notes);
});

test('somente o mestre altera a situação e o carimbo não muda a ficha de combate',async t=>{
  const api=service(t),payload={key:sheetKey,sheet:{...blankSheet,registry:{age:'19',status:'deceased'}},summary:{id:'ficha'},revision:api.original.etag};
  assert.equal((await api.request('/api/characters',{user:owner,method:'PUT',data:payload})).status,403);
  const written=await api.request('/api/master/sheet',{method:'PUT',data:payload});
  assert.equal(written.status,200);
  const {revision}=await written.json();
  const player=await api.request('/api/characters?id=ficha',{user:owner});
  const {record}=await player.json();
  assert.equal(record.sheet.registry.status,'deceased');
  assert.equal(record.sheet.damage,0);
  assert.equal((await api.request('/api/characters',{user:owner,method:'PUT',data:{...payload,revision,sheet:{...record.sheet,registry:{age:'20'}}}})).status,403);
  assert.equal((await api.request('/api/characters',{user:owner,method:'PUT',data:{...payload,revision,sheet:{...record.sheet,registry:{...record.sheet.registry,age:'20'}}}})).status,200);
});

test('diretório narrativo fornece somente contatos da campanha sem habilitar pontos de relação',async t=>{
  const api=service(t),mate='escudo/amigo/membro';
  api.register(mate,{id:'membro',name:'Contato da campanha'});
  api.register('mestre/mesas.json',{tables:[{id:'mesa',name:'Mesa',registryBrand:{name:'Instituto',color:'#008800',emblem:'escudo'}}],assign:{[sheetKey]:'mesa',[mate]:'mesa'}});
  const route='/api/relationships?id=ficha&portraits=1&bonds=1';
  assert.equal((await api.request(route,{user:owner})).status,403);
  const response=await api.request(route+'&registry=1',{user:owner});assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.players.length,1);assert.equal(data.players[0].name,'Contato da campanha');
  assert.equal(data.players[0].bond,undefined);assert.equal(data.npcPoints,undefined);
  assert.equal((await api.request('/api/relationships?registry=1&key='+encodeURIComponent(outsideKey),{user:owner})).status,403);
  const sheet=await (await api.request('/api/characters?id=ficha',{user:owner})).json();
  assert.deepEqual(sheet.record.campaign.registryBrand,{name:'Instituto',color:'#008800',emblem:'escudo'});
});
