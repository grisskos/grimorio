import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import worker from './index.mjs';

const origin='https://grimorio.test',owner='player',master='gm',key='escudo/player/ficha';
const picture=Uint8Array.of(255,216,255,224,0,7,74,70,73,70,0,255,217);
const digest=createHash('sha256').update(picture).digest('hex');
const item={id:'midas',type:'artifact',name:'Toque de Midas',qty:1,slots:2,grade:'Grau especial',
  gearColor:'#D9B66E',gearImage:digest,gearHistory:'Registro do cajado',description:'Cajado de purificação',
  equipped:true,gearModes:{held:true},gearMods:[{t:'spellhit',v:10,when:'held'}],
  artifact:{cracks:4,usage:{mode:'manual',count:7,limit:3,reset:'long',overcrack:true}}};
const fixture={id:'ficha',name:'Ficha de teste',attrs:{},history:[],abilities:[],custom:[],gear:[item]};

function service(t){
  let counter=0;
  const rows=new Map(),writes=[];
  const env={GM_USER_ID:master,SUPABASE_URL:'https://auth.test',BUCKET:{
    head:async k=>rows.get(k),get:async k=>rows.get(k),
    async put(k,body,{onlyIf,customMetadata,httpMetadata}={}){
      if(onlyIf?.etagMatches&&rows.get(k)?.etag!==onlyIf.etagMatches||onlyIf?.etagDoesNotMatch==='*'&&rows.has(k))return null;
      const row={etag:'rev-'+ ++counter,customMetadata,httpMetadata,body,json:async()=>JSON.parse(body)};
      writes.push(k);rows.set(k,row);return row;
    }
  }};
  t.mock.method(globalThis,'fetch',async(url,{headers})=>{
    assert.equal(url.origin,'https://auth.test');
    return Response.json({id:headers.authorization.slice(7)});
  });
  const request=(path,{method='GET',user=owner,body,type='application/json',from=origin}={})=>{
    const headers={'Content-Type':type,Origin:from,'X-Grimorio-Account':user||''};
    if(user)headers.Authorization='Bearer '+user;
    return worker.fetch(new Request(origin+path,{method,headers,body}),env);
  };
  return {request,writes,rows};
}

async function save(api,sheet,revision,{route='/api/characters',user=owner,correction}={}){
  const response=await api.request(route,{method:'PUT',user,
    body:JSON.stringify({key,sheet,summary:{id:sheet.id,name:sheet.name},revision,artifactCorrection:correction})});
  return [response.status,await response.json()];
}

test('imagens binárias ficam sob o proprietário, reusam a chave e exigem autenticação e origem no upload',async t=>{
  const api=service(t),path='/api/gear-images?id='+digest,target=path+'&key='+encodeURIComponent(key);
  const upload={method:'PUT',body:picture,type:'image/jpeg'};
  assert.equal((await api.request(path,{user:null})).status,401);
  assert.equal((await api.request(path,{...upload,from:'https://outro.test'})).status,403);
  assert.equal((await api.request(target,upload)).status,403);
  assert.equal((await api.request(target,{...upload,user:master})).status,404);
  assert.equal((await api.request(path,{...upload,type:'image/svg+xml'})).status,415);
  assert.equal((await api.request(path,{...upload,body:new Uint8Array(120001)})).status,413);
  assert.equal((await api.request('/api/gear-images?id='+'a'.repeat(64),upload)).status,400);
  for(let count=0;count<2;count++)assert.equal((await api.request(path,upload)).status,204);
  assert.deepEqual(api.writes,['imagens/equipamentos/player/'+digest]);
  assert.equal((await api.request(path,{user:'outro'})).status,404);
  assert.equal((await api.request(target,{user:'outro'})).status,403);
  const image=await api.request(target,{user:master});
  assert.equal(image.status,200);
  assert.equal(image.headers.get('Content-Type'),'image/jpeg');
  assert.match(image.headers.get('Cache-Control'),/^private,.*immutable$/);
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()),picture);
});

test('R2 grava uso e quinta rachadura na mesma revisão e só o mestre corrige um registro',async t=>{
  const api=service(t),sheet=structuredClone(fixture),route='/api/master/sheet';
  const [created,initial]=await save(api,sheet,null);
  assert.equal(created,200);
  assert.equal(api.rows.get(key).customMetadata.artifactIntegrity,'1');
  const changed=sheet.gear[0];
  changed.artifact.cracks=5;
  changed.artifact.usage.count=8;
  changed.artifact.destruction={at:Date.now(),source:'overuse',use:8};
  delete changed.gearModes;changed.equipped=false;
  const [first,broken]=await save(api,sheet,initial.revision);
  assert.equal(first,200);
  assert.equal((await save(api,sheet,initial.revision))[0],409);
  assert.equal(api.writes.length,2);
  const rebuilt=await (await api.request('/api/characters?id=ficha')).json();
  assert.deepEqual(rebuilt.record.sheet.gear[0],changed);
  assert.equal(rebuilt.record.revision,broken.revision);
  const turnedOn=structuredClone(sheet);turnedOn.gear[0].gearModes={held:true};
  assert.equal((await save(api,turnedOn,broken.revision))[0],400);
  const disguised=structuredClone(sheet);
  disguised.gear[0].type='diverso';delete disguised.gear[0].artifact;
  assert.equal((await save(api,disguised,broken.revision))[0],403);
  const shadowed=structuredClone(sheet);shadowed.gear.push({id:item.id,name:'Cópia'});
  assert.equal((await save(api,shadowed,broken.revision))[0],400);
  const corrected=structuredClone(sheet);
  corrected.gear[0].artifact.cracks=4;delete corrected.gear[0].artifact.destruction;
  assert.equal((await save(api,corrected,broken.revision))[0],403);
  const correction={route,user:master,correction:item.id};
  assert.equal((await save(api,corrected,broken.revision,{correction:item.id}))[0],403);
  assert.equal((await save(api,corrected,broken.revision,{route,user:master}))[0],403);
  assert.equal((await save(api,corrected,initial.revision,correction))[0],409);
  corrected.gear[0].gearHistory='Outra história';
  assert.equal((await save(api,corrected,broken.revision,correction))[0],403);
  corrected.gear[0].gearHistory=item.gearHistory;
  assert.equal((await save(api,corrected,broken.revision,correction))[0],200);
  assert.equal(api.writes.length,3);
  assert.deepEqual((await api.rows.get(key).json()).sheet.gear[0],corrected.gear[0]);
});
