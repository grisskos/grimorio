import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate as nextTurn} from 'node:timers/promises';
import vm from 'node:vm';
import worker from './index.mjs';

const mesasKey='mestre/mesas.json', ficha='escudo/jogador/ficha';
const table={id:'mesa',name:'Campanha'};
const relationTable={...table,house:{relationships:true}};
const response=data=>({ok:true,json:async()=>data});
const deferred=()=>{
  let resolve;
  const promise=new Promise(done=>{resolve=done});
  return {promise,resolve};
};

function api(t,{realtime,receive}={}){
  const objects=new Map(),origin='https://grimorio.test';
  const stored=(key,body,customMetadata)=>{
    const row={key,etag:createHash('sha256').update(body).digest('hex'),customMetadata,json:async()=>JSON.parse(body)};
    objects.set(key,row);
    return row;
  };
  const bucket={
    get:async key=>objects.get(key),head:async key=>objects.get(key),
    beforePut:async()=>{},
    async put(key,body,options={}){
      await bucket.beforePut(key,JSON.parse(body),options);
      const current=objects.get(key),condition=options.onlyIf;
      if(condition?.etagMatches && condition.etagMatches!==current?.etag)return null;
      if(condition?.etagDoesNotMatch==='*' && current)return null;
      return stored(key,body,options.customMetadata);
    },
    list:async ({prefix,cursor,limit})=>{
      const start=Number(cursor)||0, matching=[...objects.values()].filter(o=>o.key.startsWith(prefix));
      const size=Math.min(limit,10);
      return {objects:matching.slice(start,start+size),truncated:matching.length>start+size,cursor:String(start+size)};
    }
  };
  t.mock.method(globalThis,'fetch',async(url,{headers,body})=>{
    if(url.pathname==='/realtime/v1/api/broadcast')return receive(JSON.parse(body),headers);
    return Response.json({id:headers.authorization.slice(7)});
  });
  const env={BUCKET:bucket,SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'simulado',GM_USER_ID:'mestre',...realtime};
  const background=[];
  function request(path,method='GET',data,user='mestre'){
    const headers={Authorization:'Bearer '+user,Origin:origin,'X-Grimorio-Account':user,'Content-Type':'application/json'};
    return worker.fetch(new Request(origin+path,{method,headers,body:data&&JSON.stringify(data)}),env,{waitUntil:promise=>background.push(promise)});
  }
  return {
    bucket,background,seed:(key,data,metadata)=>stored(key,JSON.stringify(data),metadata),request,
    getMesas:async()=> (await request('/api/master/mesas')).json(),
    putMesas:data=>request('/api/master/mesas','PUT',data),
    remove:key=>request('/api/master/sheet?key='+encodeURIComponent(key),'DELETE')
  };
}

test('caderno da mesa valida autoria, permissões, revisões e concorrência no R2',async t=>{
  const a=api(t),peer='escudo/colega/parceiro',outside='escudo/visitante/visitante';
  const assignments={[ficha]:'mesa',[peer]:'mesa',[outside]:'outra'};
  const tables=[table,{id:'outra',name:'Outra mesa'}];
  a.seed(mesasKey,{tables,assign:assignments});
  a.seed(ficha,{sheet:{name:'Sirius'}});
  a.seed(peer,{sheet:{name:'Colega'}});
  a.seed(outside,{sheet:{name:'Visitante'}});
  const player='/api/notebook?table=mesa&id=ficha',other='/api/notebook?table=mesa&id=parceiro',master='/api/master/notebook?table=mesa';
  const post=(path,data,user)=>a.request(path,'POST',data,user);
  const get=async(path,user)=>(await a.request(path,'GET',undefined,user)).json();
  const base={op:'save',id:'diario',revision:null,scope:'party',title:'Diário',content:'Uma pista\n- [ ] Verificar',category:'default-5',author:'Falso'};
  assert.equal((await a.request(player,'GET',undefined,'visitante')).status,403);
  assert.equal((await a.request(master,'GET',undefined,'jogador')).status,403);
  assert.equal((await post(player,{...base,scope:'announcements'},'jogador')).status,403);
  const [first,second]=await Promise.all([post(player,base,'jogador'),post(other,{...base,id:'outra-nota'},'colega')]);
  assert.equal(first.status,200);assert.equal(second.status,200);
  const board=await get(other,'colega'),note=board.notes.find(n=>n.id==='diario');
  assert.equal(board.notes.length,2);assert.equal(note.author,'Sirius');assert.equal(note.edit,true);assert.equal(note.remove,false);
  assert.equal(Object.hasOwn(note,'owner'),false);
  assert.equal((await post(player,base,'jogador')).status,200);
  assert.equal((await post(other,{op:'delete',id:note.id,revision:note.revision},'colega')).status,403);
  const edit={...base,revision:note.revision,content:'Nova pista',pinned:true};
  assert.equal((await post(other,edit,'colega')).status,200);
  assert.equal((await post(player,{...edit,content:'Texto concorrente'},'jogador')).status,409);
  const current=(await get(player,'jogador')).notes.find(n=>n.id===note.id);
  assert.equal(current.content,'Nova pista');assert.equal(current.updatedBy,'Colega');assert.equal(current.pinned,false);
  const locked=await post(master,{...current,op:'save',locked:true,pinned:true});
  assert.equal(locked.status,200);
  const afterLock=await get(player,'jogador'),lockedNote=afterLock.notes.find(n=>n.id===note.id);
  assert.equal(lockedNote.edit,false);assert.equal(lockedNote.pinned,true);
  assert.equal((await post(player,{...lockedNote,op:'save'},'jogador')).status,403);
  assert.equal((await post(master,{...base,id:'aviso',scope:'announcements'})).status,200);
  assert.equal((await get(other,'colega')).notes.find(n=>n.id==='aviso').edit,false);
  const snapshot=await get(master);
  assert.equal((await post(master,{op:'category',id:'pistas',name:'Pistas',revision:snapshot.revision})).status,200);
  const categorized=await get(master);
  assert.equal((await post(master,{...categorized.notes[0],op:'save',category:'pistas'})).status,200);
  const withCategory=await get(master);
  assert.equal((await post(master,{op:'category',id:'pistas',remove:true,revision:withCategory.revision})).status,200);
  const noCategory=await get(master);
  assert.equal(noCategory.notes.length,3);assert.equal(noCategory.notes[0].category,'default-0');
  assert.equal((await post(master,{op:'settings',mode:'own',revision:noCategory.revision})).status,200);
  const own=await get(other,'colega');
  assert.equal(own.notes.find(n=>n.id==='outra-nota').edit,true);
  assert.equal(own.notes.find(n=>n.id==='diario').edit,false);
  assert.equal((await post(master,{op:'settings',mode:'read',revision:own.revision})).status,200);
  assert.equal((await post(other,{...base,id:'bloqueada'},'colega')).status,403);
  a.seed(mesasKey,{tables,assign:{...assignments,[ficha]:'outra'}});
  assert.equal((await a.request(player,'GET',undefined,'jogador')).status,403);
  assert.equal((await post(player,base,'jogador')).status,403);
  assert.equal((await get('/api/notebook?table=outra&id=ficha','jogador')).notes.length,0);
});

test('rolagens compartilhadas usam a ficha da sessão, isolam mesas e sobrevivem a gravações simultâneas',async t=>{
  const a=api(t),peer='escudo/colega/parceiro',outside='escudo/visitante/visitante';
  const assignments={[ficha]:'mesa',[peer]:'mesa',[outside]:'outra'};
  a.seed(mesasKey,{tables:[table,{id:'outra',name:'Outra mesa'}],assign:assignments});
  a.seed(ficha,{sheet:{name:'Sirius'}});
  a.seed(peer,{sheet:{name:'Colega'}});
  a.seed(outside,{sheet:{name:'Visitante'}});
  const player='/api/table-rolls?table=mesa&id=ficha',master='/api/master/rolls?table=mesa';
  const result={rollId:'primeira',name:'Fortitude',expr:'1d20 [15] + 2',total:17,face:15,sides:20,actor:'Mestre',source:'forjada'};
  assert.equal((await a.request('/api/table-rolls?table=mesa&id=visitante','GET',undefined,'visitante')).status,403);
  assert.equal((await a.request(player,'POST',result,'visitante')).status,403);
  assert.equal((await a.request(master,'POST',result,'jogador')).status,403);
  assert.equal((await a.request(player,'POST',{...result,total:'17'},'jogador')).status,400);
  const [one,two]=await Promise.all([a.request(player,'POST',result,'jogador'),
    a.request(master,'POST',{...result,rollId:'segunda'})]);
  assert.equal(one.status,200);
  assert.equal(two.status,200);
  assert.equal((await a.request(player,'POST',result,'jogador')).status,200);
  const data=await (await a.request('/api/table-rolls?table=mesa&id=parceiro','GET',undefined,'colega')).json();
  assert.equal(data.rolls.length,2);
  assert.deepEqual(data.rolls.map(roll=>roll.actor).sort(),['Mestre','Sirius']);
  assert.ok(data.rolls.every(roll=>!Object.hasOwn(roll,'source')));
  a.seed(mesasKey,{tables:[table,{id:'outra',name:'Outra mesa'}],assign:{...assignments,[ficha]:'outra'}});
  assert.equal((await a.request(player,'GET',undefined,'jogador')).status,403);
  assert.equal((await (await a.request('/api/table-rolls?table=outra&id=ficha','GET',undefined,'jogador')).json()).rolls.length,0);
});

test('histórico da mesa conserva contexto de crítico e detalhe das rolagens extensas',async t=>{
  const a=api(t),key='escudo/jogador/ficha',p='/api/table-rolls?table=mesa&id=ficha';
  a.seed(mesasKey,{tables:[table],assign:{[key]:'mesa'}});
  a.seed(key,{id:'ficha',sheet:{name:'Sirius'}});
  const long='90d6 ['+Array(90).fill('1→6').join(', ')+'] + 3 · Gasto de 2 PE';
  assert.ok(long.length>450);
  const damage={rollId:'dados',name:'Dano',expr:long.repeat(2),total:543,origins:['Dados-base','Dados adicionais']};
  const attack={rollId:'acerto',name:'Acerto',expr:'1d20 [19] + 5',total:24,face:19,sides:20,critFrom:18};
  assert.equal((await a.request(p,'POST',damage,'jogador')).status,200);
  const response=await a.request(p,'POST',attack,'jogador');
  const {rolls}=await response.json();
  assert.equal(rolls[0].critFrom,18);
  assert.ok(rolls[0].at>0);
  assert.deepEqual(rolls[1].origins,damage.origins);
  assert.equal(rolls[1].expr,damage.expr);
});

test('o feed avisa cada conta da mesa uma vez e só depois da gravação',async t=>{
  const gm='00000000-0000-4000-8000-000000000001',player='00000000-0000-4000-8000-000000000002';
  const outside='00000000-0000-4000-8000-000000000003';
  const key='escudo/'+player+'/heroi',batches=[];
  const a=api(t,{realtime:{GM_USER_ID:gm,REALTIME_ENABLED:'true',SUPABASE_REALTIME_SECRET:'ficticio'},
    async receive(body){
      const row=await a.bucket.get('mestre/rolagens/mesa.json');
      batches.push({body,revision:row?.etag});
      return new Response(null,{status:202});
    }});
  a.seed(mesasKey,{tables:[table,{id:'outra',name:'Outra'}],assign:{
    [key]:'mesa',['escudo/'+player+'/outro']:'mesa',['escudo/'+outside+'/heroi']:'outra'
  }});
  a.seed(key,{sheet:{name:'Jogador'}});
  const data={rollId:'teste-idempotente',name:'Dano',expr:'1d6 [4]',total:4};
  const path='/api/table-rolls?table=mesa&id=heroi';
  assert.equal((await a.request(path,'POST',data,player)).status,200);
  assert.equal((await a.request(path,'POST',data,player)).status,200);
  await Promise.all(a.background);
  assert.equal(batches.length,1);
  const {body,revision}=batches[0];
  assert.deepEqual(body.messages.map(message=>message.topic).sort(),[gm,player].map(id=>'grimorio-v1:user:'+id));
  assert.ok(body.messages.every(message=>message.private));
  assert.deepEqual(body.messages[0].payload,{changes:[{kind:'table-rolls',table:'mesa',revision}]});
});

test('broadcast privado de combate só avisa os participantes e o mestre após confirmar a revisão no R2',async t=>{
  const gm='00000000-0000-4000-8000-000000000001',player='00000000-0000-4000-8000-000000000002';
  const reserve='00000000-0000-4000-8000-000000000003';
  const key='escudo/'+player+'/heroi',reserveKey='escudo/'+reserve+'/reserva',path='/api/master/combat?table=mesa';
  const storedCombat='mestre/combates/mesa.json',batches=[];
  const a=api(t,{realtime:{GM_USER_ID:gm,REALTIME_ENABLED:'true',SUPABASE_REALTIME_SECRET:'segredo-ficticio'},
    async receive(body,headers){
      const durable=await a.bucket.get(storedCombat);
      batches.push({body,secret:headers.apikey,revision:durable?.etag});
      return new Response(null,{status:202});
    }});
  const check=async revision=>{
    await Promise.all(a.background);
    const {body,secret,revision:inR2}=batches.at(-1);
    assert.equal(secret,'segredo-ficticio');
    assert.equal(inR2,revision);
    assert.deepEqual(body.messages.map(message=>message.topic).sort(),[gm,player].map(id=>'grimorio-v1:user:'+id));
    for(const notice of body.messages){
      assert.equal(notice.private,true);
      assert.equal(notice.event,'changed');
      assert.equal(notice.payload.changes[0].revision,revision);
      assert.doesNotMatch(JSON.stringify(notice.payload),/Nome privado|segredo-ficticio|escudo\//);
    }
  };
  a.seed(key,{name:'Nome privado'});a.seed(reserveKey,{name:'Reserva'});
  a.seed(mesasKey,{tables:[table],assign:{[key]:'mesa',[reserveKey]:'mesa'}});
  const config=await a.request('/api/config','GET',null,player);
  const publicConfig=await config.json();
  assert.equal(publicConfig.combatRealtime,true);
  assert.notEqual(Object.values(publicConfig).includes('segredo-ficticio'),true);
  const gate=deferred(),entered=deferred();
  a.bucket.beforePut=(path)=>{if(path===storedCombat){entered.resolve();return gate.promise}};
  const pending=a.request(path,'POST',{action:'start',revision:null,keys:[key]},gm);
  await entered.promise;
  assert.equal(batches.length,0);
  gate.resolve();
  const first=await pending;
  assert.equal(first.status,200);
  const {combat,revision}=await first.json();
  await check(revision);
  assert.equal((await a.request('/api/combat?id=reserva','GET',null,reserve).then(r=>r.json())).revision,null);
  const conflict=await a.request(path,'POST',{action:'end',revision:null,combat:combat.id},gm);
  assert.equal(conflict.status,409);
  assert.equal(batches.length,1);
  const submitted=await a.request('/api/combat','POST',{id:'heroi',combat:combat.id,roll:{face:10,total:13,dex:3,expr:'1d20 [10] +3'}},player);
  assert.equal(submitted.status,200);
  const rolled=await submitted.json();
  await check(rolled.revision);
  const removed=await a.request(path,'POST',{action:'remove',revision:rolled.revision,combat:combat.id,participant:combat.entries[0].id},gm);
  assert.equal(removed.status,200);
  await check((await removed.json()).revision);
  assert.equal(batches.length,3);
});

test('fichas publicam avisos privados para titular e mestre, e o resumo pontual respeita as permissões',async t=>{
  const gm='00000000-0000-4000-8000-100000000001',player='00000000-0000-4000-8000-100000000002';
  const other='00000000-0000-4000-8000-100000000003',key='escudo/'+player+'/ficha',batches=[];
  const a=api(t,{realtime:{GM_USER_ID:gm,REALTIME_ENABLED:'true',REALTIME_SHEETS_ENABLED:'true',SUPABASE_REALTIME_SECRET:'simulado'},
    async receive(body){
      batches.push({body,stored:(await a.bucket.get(key))?.etag});
      return new Response(null,{status:202});
    }});
  const sheet={id:'ficha',name:'Ficha privada',attrs:{},history:[],abilities:[],custom:[]};
  const payload={sheet,summary:{id:'ficha',name:sheet.name,pv:{value:10,max:10}},revision:null};
  const put=data=>a.request('/api/characters','PUT',data,player);
  const saved=await put(payload);
  assert.equal(saved.status,200);
  const {revision}=await saved.json();
  await Promise.all(a.background);
  assert.equal(batches[0].stored,revision);
  const [owner,master]=batches[0].body.messages;
  assert.equal(owner.topic,'grimorio-v1:user:'+player);
  assert.deepEqual(owner.payload.changes,[{kind:'sheet',id:'ficha',revision}]);
  assert.equal(master.topic,'grimorio-v1:user:'+gm);
  assert.deepEqual(master.payload.changes,[{kind:'master-sheet',key,revision,owlbear:true}]);
  assert.equal((await put(payload)).status,409);
  assert.equal(batches.length,1);
  const summaryPath='/api/master?key='+encodeURIComponent(key);
  assert.equal((await a.request(summaryPath,'GET',null,player)).status,403);
  assert.equal((await a.request(summaryPath,'GET',null,other)).status,403);
  const summaries=await (await a.request(summaryPath,'GET',null,gm)).json();
  assert.deepEqual(summaries.missing,[]);
  assert.deepEqual(summaries.sheets.map(row=>[row.name,row.revision]),[[sheet.name,revision]]);
  assert.equal(summaries.sheets[0].sheet,undefined);
  assert.equal(summaries.sheets[0].portrait,undefined);
  const note=await put({...payload,revision,sheet:{...sheet,notes:'alteração sem métricas'}});
  assert.equal(note.status,200);
  await Promise.all(a.background);
  assert.equal(batches[1].body.messages[1].payload.changes[0].owlbear,false);
  assert.equal((await a.request('/api/master/sheet?key='+encodeURIComponent(key),'DELETE',null,gm)).status,200);
  await Promise.all(a.background);
  assert.equal(batches[2].body.messages[1].payload.changes[0].owlbear,true);
  const mesas=await a.request('/api/master/mesas','GET',null,gm).then(r=>r.json());
  assert.deepEqual(batches[2].body.messages[1].payload.changes[1],{kind:'mesas',revision:mesas.revision});
  assert.deepEqual(await (await a.request(summaryPath,'GET',null,gm)).json(),{sheets:[],missing:[key]});
  await a.request('/api/master/mesas','PUT',{...mesas,tables:[table]},gm);
  await Promise.all(a.background);
  assert.deepEqual(batches[3].body.messages.map(message=>message.topic),['grimorio-v1:user:'+gm]);
});

test('combate coleta iniciativas concorrentes só das fichas convocadas e registra um resultado por ficha',async t=>{
  const a=api(t),path='/api/master/combat?table=mesa',other='escudo/aliado/ficha',outside='escudo/fora/ficha',reserve='escudo/jogador/reserva';
  for(const [key,name] of [[ficha,'Aiko'],[other,'Nara'],[outside,'Fora'],[reserve,'Reserva']])a.seed(key,{name});
  a.seed(mesasKey,{tables:[table,{id:'fora',name:'Outra'}],assign:{[ficha]:'mesa',[other]:'mesa',[outside]:'fora',[reserve]:'mesa'}});
  const master=(data)=>a.request(path,data?'POST':'GET',data);
  const player=(id,data,user='jogador')=>a.request('/api/combat'+(data?'':'?id='+id),data?'POST':'GET',data&&{...data,id},user);
  assert.equal((await a.request(path,'GET',null,'jogador')).status,403);
  assert.equal((await master({action:'start',revision:null,keys:[outside]})).status,400);
  const started=await (await master({action:'start',revision:null,keys:[ficha,other]})).json();
  assert.equal(started.combat.ready,0);
  assert.equal(started.combat.total,2);
  assert.equal((await (await player('reserva')).json()).combat,null);
  assert.equal((await (await player('ficha',null,'fora')).json()).combat,null);
  const roll={combat:started.combat.id,roll:{total:18,dex:3,face:15,expr:'1d20 [15] +3'}};
  const submitted=await Promise.all([player('ficha',roll),player('ficha',{...roll,roll:{...roll.roll,total:14,dex:1,face:13}},'aliado')]);
  assert.deepEqual(submitted.map(r=>r.status),[200,200]);
  const repeated=await (await player('ficha',{...roll,roll:{...roll.roll,total:70}})).json();
  assert.equal(repeated.combat.mine.roll.total,18);
  assert.equal(repeated.combat.ready,2);
  assert.equal(repeated.combat.entries,undefined);
  assert.equal(JSON.stringify(repeated).includes('escudo/'),false);
  assert.equal((await player('reserva',roll)).status,409);
  assert.equal((await master({action:'begin',combat:started.combat.id,revision:started.revision})).status,409);
  const ready=await (await master()).json();
  assert.deepEqual(ready.combat.entries.map(e=>e.name),['Aiko','Nara']);
  assert.deepEqual(ready.combat.entries.map(e=>e.key),[ficha,other]);
});

test('Escudo desempata pela Destreza, abre a contagem no servidor e avança rodada ao fechar a ordem',async t=>{
  const a=api(t),path='/api/master/combat?table=mesa',other='escudo/aliado/ficha';
  a.seed(ficha,{name:'Aiko'});a.seed(other,{name:'Nara'});
  a.seed(mesasKey,{tables:[table],assign:{[ficha]:'mesa',[other]:'mesa'}});
  let now=1770000000000;
  t.mock.method(Date,'now',()=>now);
  let current=await (await a.request(path,'POST',{action:'start',revision:null})).json();
  const combat=current.combat.id;
  async function change(action,data={}){
    const response=await a.request(path,'POST',{action,combat,revision:current.revision,...data});
    if(response.ok)current=await response.json();
    return response.status;
  }
  const actor=name=>current.combat.entries.find(e=>e.name===name);
  assert.equal(await change('begin'),422);
  for(const name of ['Aiko','Nara'])assert.equal(await change('score',{participant:actor(name).id,total:15,dex:2}),200);
  assert.equal(await change('npc',{name:'Sombra',total:15,dex:4}),200);
  assert.equal(await change('begin'),422);
  assert.equal(await change('tie',{participant:actor('Nara').id,total:1}),200);
  assert.equal(await change('begin'),422);
  assert.equal(await change('tie',{participant:actor('Aiko').id,total:2}),200);
  assert.equal(await change('begin'),200);
  assert.equal(current.combat.startsAt,now+3000);
  assert.deepEqual(current.combat.entries.map(e=>e.name),['Sombra','Nara','Aiko']);
  assert.equal(await change('next'),422);
  now+=3000;
  assert.equal(await change('next'),200);
  assert.equal(current.combat.current.name,'Nara');
  assert.equal(await change('next'),200);
  assert.equal(current.combat.current.name,'Aiko');
  assert.equal(await change('next'),200);
  assert.equal(current.combat.round,2);
  assert.equal(current.combat.current.name,'Sombra');
  assert.equal(await change('previous'),200);
  assert.equal(current.combat.round,1);
  assert.equal(current.combat.current.name,'Aiko');
  const player=await (await a.request('/api/combat?id=ficha','GET',null,'jogador')).json();
  assert.equal(player.combat.current.id,player.combat.mine.id);
  assert.equal(await change('end'),200);
  assert.equal((await (await a.request('/api/combat?id=ficha','GET',null,'jogador')).json()).combat,null);
  assert.equal(await change('start'),200);
  assert.notEqual(current.combat.id,combat);
});

test('diretório de relações pagina apenas a mesa da ficha autorizada e devolve nomes sem dados de conta',async t=>{
  const a=api(t),unassigned='escudo/jogador/solta',outside='escudo/outra/ficha',deleted='escudo/zz/ficha';
  const directory='/api/relationships?id=ficha';
  const assignment={[ficha]:table.id,[outside]:'outra',[deleted]:table.id};
  a.seed(ficha,{name:'Sirius'});
  a.seed(unassigned,{name:'Sem mesa'});
  a.seed(outside,{name:'Fora da mesa'});
  a.seed(deleted,{removed:true},{removed:'1'});
  for(let i=0;i<18;i++){
    const key='escudo/colega-'+String(i).padStart(2,'0')+'/ficha';
    assignment[key]=table.id;
    a.seed(key,{name:'Colega '+i,owner:'privado',portrait:'privado'},i===0?{owlbear:JSON.stringify({name:'Colega 0',pv:100})}:undefined);
  }
  const tables=[relationTable,{id:'outra',name:'Mesa separada'}];
  a.seed(mesasKey,{tables,assign:assignment});
  const get=path=>a.request(path,'GET',null,'jogador');
  const first=await get(directory);
  assert.equal(first.headers.get('cache-control'),'private, no-store');
  const page=await first.json();
  assert.equal(page.cursor,16);
  assert.equal(page.players.length,16);
  assert.ok(page.players.every(player=>Object.keys(player).sort().join(',')==='name,target'&&/^[a-f0-9]{64}$/.test(player.target)));
  assert.equal(new Set(page.players.map(player=>player.target)).size,16);
  assert.equal(page.players[0].name,'Colega 0');
  const next=directory+'&cursor='+page.cursor+'&revision='+page.revision;
  const final=await (await get(next)).json();
  assert.deepEqual(final.players.map(player=>player.name),['Colega 16','Colega 17']);
  assert.equal(final.cursor,null);
  assert.deepEqual(await (await get('/api/relationships?id=solta')).json(),{players:[],assigned:false,cursor:null});
  assert.equal((await get('/api/relationships?id=inexistente')).status,404);
  const foreign='/api/relationships?key='+encodeURIComponent(outside);
  assert.equal((await get(foreign)).status,403);
  const gmPage=await (await a.request('/api/relationships?key='+encodeURIComponent(ficha))).json();
  assert.deepEqual(gmPage.players,page.players);
  a.seed(mesasKey,{tables,assign:{...assignment,[ficha]:'outra'}});
  assert.equal((await get(next)).status,409);
});

test('somente o mestre cadastra NPCs e o jogador pode ajustar o vínculo com a revisão atual',async t=>{
  const a=api(t),path='/api/characters',npc={id:'guia',kind:'npc',name:'Guia',attitude:'positive',level:1};
  const sheet={id:'ficha',name:'Sirius',attrs:{},history:[],abilities:[],custom:[]};
  const data={sheet,summary:{id:'ficha'},revision:null};
  const withNPC=(revision,relation=npc)=>({...data,revision,sheet:{...sheet,relationships:[relation]}});
  const put=payload=>a.request(path,'PUT',payload,'jogador');
  assert.equal((await put(withNPC(null))).status,403);
  const original=await (await put(data)).json();
  assert.equal((await put(withNPC(original.revision))).status,403);
  const master=await a.request('/api/master/sheet','PUT',{...withNPC(original.revision),key:ficha});
  assert.equal(master.status,200);
  const {revision}=await master.json();
  assert.equal((await put(withNPC(original.revision))).status,409);
  assert.equal((await put(withNPC(revision,{...npc,name:'Outro NPC'}))).status,403);
  assert.equal((await put(withNPC(revision,{...npc,level:4}))).status,400);
  assert.equal((await put(withNPC(revision,{...npc,level:3,attitude:'negative'}))).status,403);
  assert.equal((await put(withNPC(revision,{...npc,attitude:'negative'}))).status,200);
  const saved=await (await a.request(path+'?id=ficha','GET',null,'jogador')).json();
  assert.deepEqual(saved.record.sheet.relationships,[{...npc,attitude:'negative'}]);
});

test('vínculo entre jogadores tem nível único, saldos distintos e aceitação atômica',async t=>{
  const a=api(t),other='escudo/colega/ficha',outsider='escudo/visitante/ficha';
  const ref=key=>createHash('sha256').update(key).digest('hex');
  const [mine,theirs,foreign]=[ficha,other,outsider].map(ref);
  a.seed(ficha,{name:'Sirius',sheet:{relationships:[{kind:'player',target:theirs,points:['positive','negative','neutral']}]}});
  a.seed(other,{name:'Colega',sheet:{relationships:[{kind:'player',target:mine,attitude:'negative',level:1}]}});
  a.seed(outsider,{name:'Visitante'});
  const linked={tables:[relationTable,{id:'outra',name:'Outra'}],assign:{[ficha]:'mesa',[other]:'mesa',[outsider]:'outra'}};
  const tableRow=a.seed(mesasKey,linked);
  let session='mesa:inicial';
  const action=(user,target,action,level,extra={})=>a.request('/api/relationships','POST',{id:'ficha',target,action,level,session,...extra},user);
  const cycle=(user,target,index,color='neutral')=>action(user,target,'cycle-point',null,{index,color});
  const decide=(source,target,index,color='positive',decision='approve-point')=>
    action('mestre',target,decision,null,{key:source,index,color});
  const inspect=async user=>(await a.request('/api/relationships?id=ficha&bonds=1','GET',null,user)).json();
  const bond=async user=>(await inspect(user)).players[0].bond;

  assert.equal((await cycle('jogador',foreign,0)).status,404);
  assert.equal((await action('colega',theirs,'cycle-point',null,{key:ficha,index:0,color:'neutral'})).status,403);
  assert.equal((await action('mestre',theirs,'propose',1,{key:ficha})).status,403);
  assert.equal((await cycle('jogador',theirs,2)).status,200);
  assert.deepEqual((await bond('jogador')).slots[2],{color:'positive',approved:false});
  assert.equal((await cycle('jogador',theirs,2,'positive')).status,200);
  assert.deepEqual((await bond('jogador')).slots[2],{color:'negative',approved:false});
  assert.equal((await cycle('jogador',theirs,2,'negative')).status,200);
  assert.equal((await bond('jogador')).slots[2],null);
  assert.equal((await cycle('jogador',theirs,2)).status,200);
  assert.deepEqual([(await bond('jogador')).points,(await bond('colega')).points],[2,1]);
  assert.equal((await action('jogador',theirs,'propose',-1)).status,422);
  assert.equal((await action('jogador',theirs,'approve-point',null,{index:2,color:'positive'})).status,403);
  assert.equal((await decide(ficha,theirs,2,'negative')).status,422);
  assert.equal((await decide(ficha,theirs,2)).status,200);
  assert.equal((await action('jogador',theirs,'propose',-2)).status,422);
  assert.equal((await action('jogador',theirs,'propose',-1)).status,200);
  assert.deepEqual((await bond('colega')).proposal,{level:-1,incoming:true});
  assert.equal((await action('jogador',theirs,'accept',-1)).status,422);
  assert.equal((await action('colega',mine,'accept',-1)).status,422);
  for(const index of [1,2]){
    assert.equal((await cycle('colega',mine,index)).status,200);
    assert.equal((await decide(other,mine,index)).status,200);
  }

  const both=deferred();
  let writes=0;
  a.bucket.beforePut=async key=>{
    if(!key.startsWith('relacoes/'))return;
    if(++writes===2)both.resolve();
    await both.promise;
  };
  const concurrent=await Promise.all([action('colega',mine,'accept',-1),action('colega',mine,'accept',-1)]);
  a.bucket.beforePut=async()=>{};
  assert.deepEqual(concurrent.map(response=>response.status).sort(),[200,409]);
  for(const user of ['jogador','colega'])assert.deepEqual(await bond(user),{level:-1,slots:[null,null,null],points:0,locked:true,proposal:null});
  assert.equal((await cycle('jogador',theirs,0)).status,422);

  const opened=await a.putMesas({...linked,tables:[{...relationTable,relationSession:'nova'},linked.tables[1]],revision:tableRow.etag});
  assert.equal(opened.status,200);
  assert.equal((await cycle('jogador',theirs,0)).status,409);
  session='mesa:nova';
  assert.equal((await inspect('colega')).session,session);
  assert.equal((await cycle('jogador',theirs,0)).status,200);
  assert.equal((await decide(ficha,theirs,0)).status,200);
  assert.equal((await cycle('jogador',theirs,1)).status,200);
  assert.equal((await action('jogador',theirs,'spend-one')).status,200);
  assert.equal((await cycle('jogador',theirs,0)).status,422);
  assert.equal((await decide(ficha,theirs,1)).status,422);
  assert.equal((await decide(ficha,theirs,1,'positive','reject-point')).status,200);
  for(let i=0;i<3;i++){
    assert.equal((await cycle('colega',mine,i)).status,200);
    assert.equal((await decide(other,mine,i)).status,200);
  }
  assert.equal((await bond('colega')).points,3);
  assert.equal((await bond('jogador')).points,0);
  assert.equal((await action('colega',mine,'spend-three')).status,200);
  assert.equal((await bond('colega')).locked,true);
});

test('Escudo cadastra NPCs da mesa e jogadores podem vincular só NPCs disponíveis',async t=>{
  const a=api(t),remote='escudo/outra/ficha';
  const thumb='data:image/png;base64,YWJj';
  const name='Kaori',npc={id:'kaori',name,thumb},outside={id:'oculto',name:'NPC de outra mesa',thumb};
  const sheet={id:'ficha',name:'Sirius',attrs:{},history:[],abilities:[],custom:[]};
  const payload={sheet,summary:{id:'ficha'},revision:null};
  const put=data=>a.request('/api/characters','PUT',data,'jogador');
  const {revision}=await (await put(payload)).json();
  a.seed(remote,{name:'Outra ficha'});
  const roster={revision:null,tables:[{...relationTable,npcs:[npc]},{id:'outra',name:'Outra',house:{relationships:true},npcs:[outside]}],
    assign:{[ficha]:'mesa',[remote]:'outra'}};
  assert.equal((await a.request('/api/master/mesas','PUT',roster,'jogador')).status,403);
  assert.equal((await a.putMesas({...roster,tables:[{...table,npcs:[npc,npc]},roster.tables[1]]})).status,400);
  assert.equal((await a.putMesas({...roster,tables:[{...table,npcs:[{...npc,thumb:'javascript:bad'}]},roster.tables[1]]})).status,400);
  const saved=await (await a.putMesas(roster)).json();
  assert.deepEqual(saved.tables,roster.tables);
  const getRoster=async(photos='')=> (await a.request('/api/relationships?id=ficha'+photos,'GET',null,'jogador')).json();
  assert.deepEqual((await getRoster()).npcs,[{id:npc.id,name}]);
  assert.deepEqual((await getRoster('&portraits=1')).npcs,[npc]);
  const link={id:'vinculo',kind:'npc',target:npc.id,name,nickname:'Mentora',note:'Ajudou no treino',points:['neutral','neutral','neutral']};
  const withNPC=(rev,relationship)=>({...payload,revision:rev,sheet:{...sheet,relationships:[relationship]}});
  assert.equal((await put(withNPC(revision,{...link,target:outside.id,name:outside.name}))).status,403);
  assert.equal((await put(withNPC(revision,{...link,points:['positive','red','neutral']}))).status,400);
  assert.equal((await put(withNPC(revision,{...link,note:'x'.repeat(241)}))).status,400);
  const response=await put(withNPC(revision,link));
  assert.equal(response.status,200);
  const updated=await response.json();
  const moved=await a.putMesas({...saved,assign:{...saved.assign,[ficha]:'outra'}});
  assert.equal(moved.status,200);
  assert.deepEqual((await getRoster('&portraits=1')).npcs,[outside]);
  assert.equal((await put(withNPC(updated.revision,{...link,note:'Treino em outra mesa'}))).status,200);
});

test('jogador grava NPC avulso e seu retrato na própria ficha sem conceder acesso a catálogos',async t=>{
  const a=api(t),thumb='data:image/webp;base64,YWJj';
  const npc={id:'retrato',kind:'npc',personal:true,name:'Tito',thumb,points:['neutral','neutral','neutral']};
  const payload=entry=>({sheet:{id:'ficha',name:'Sirius',attrs:{},history:[],abilities:[],custom:[],relationships:[entry]},
    summary:{id:'ficha'},revision:null});
  const put=entry=>a.request('/api/characters','PUT',payload(entry),'jogador');
  assert.equal((await put({...npc,thumb:'data:image/svg+xml;base64,YWJj'})).status,400);
  assert.equal((await put({...npc,target:'npc-da-mesa'})).status,400);
  assert.equal((await put({...npc,rank:1})).status,403);
  assert.equal((await put({...npc,bank:1})).status,403);
  assert.equal((await put(npc)).status,200);
  const row=await (await a.request('/api/characters?id=ficha','GET',null,'jogador')).json();
  assert.deepEqual(row.record.sheet.relationships,[npc]);
  assert.deepEqual((await a.getMesas()).tables,[]);
  const master=await a.request('/api/master/sheet','PUT',{...payload({...npc,rank:1}),key:ficha,revision:row.record.revision});
  assert.equal(master.status,200);
  const {revision}=await master.json();
  const update=entry=>a.request('/api/characters','PUT',{...payload(entry),revision},'jogador');
  assert.equal((await update({...npc,rank:0})).status,403);
  assert.equal((await update({...npc,rank:1,bank:0,spentSession:'avulsa:inicial'})).status,200);
});

test('solicitações de NPC avulso aguardam o mestre e preservam o bloqueio da sessão',async t=>{
  const a=api(t);
  const npc={id:'guia',kind:'npc',personal:true,name:'Guia',rank:-1,bank:1,points:['neutral','neutral','neutral']};
  a.seed(ficha,{name:'Sirius',sheet:{relationships:[npc]}});
  let session='avulsa:inicial';
  const play=(action,extra={},user='jogador')=>
    a.request('/api/relationships','POST',{id:'ficha',npc:'guia',session,action,...extra},user);
  const directory=async()=> (await a.request('/api/relationships?id=ficha&bonds=1','GET',null,'jogador')).json();
  assert.equal((await play('cycle-point',{index:1,color:'neutral'})).status,200);
  assert.deepEqual((await directory()).npcPoints.guia,{
    slots:[{color:'negative',approved:true},{color:'positive',approved:false},null],points:1,locked:false
  });
  assert.equal((await play('approve-point',{index:1,color:'positive'})).status,403);
  assert.equal((await play('approve-point',{index:1,color:'positive',key:ficha},'mestre')).status,200);
  assert.equal((await directory()).npcPoints.guia.points,2);
  assert.equal((await play('spend-one')).status,200);
  assert.equal((await directory()).npcPoints.guia.locked,true);
  assert.equal((await play('cycle-point',{index:1,color:'neutral'})).status,422);
  a.seed(ficha,{name:'Sirius',sheet:{relationships:[npc],npcRelationSession:'seguinte'}});
  assert.equal((await play('cycle-point',{index:1,color:'neutral'})).status,409);
  session='avulsa:seguinte';
  assert.equal((await play('cycle-point',{index:1,color:'neutral'})).status,200);
  assert.equal((await play('reject-point',{index:1,color:'positive',key:ficha},'mestre')).status,200);
  assert.deepEqual((await directory()).npcPoints.guia,{
    slots:[{color:'negative',approved:true},null,null],points:1,locked:false
  });
});

test('miniaturas optativas ficam na mesa e o retrato original fica na ficha',async t=>{
  const a=api(t),ally='escudo/aliado/mesma',other='escudo/fora/outra';
  const thumb='data:image/png;base64,YWJj',large='data:image/png;base64,'+'A'.repeat(30000);
  a.seed(ficha,{name:'Sirius'});
  a.seed(ally,{name:'Maki',thumb,portrait:large,owner:'privado',sheet:{name:'Maki',notes:'privado'}});
  a.seed(other,{name:'Fora',thumb});
  a.seed(mesasKey,{tables:[relationTable,{id:'outra',name:'Outra'}],assign:{[ficha]:'mesa',[ally]:'mesa',[other]:'outra'}});
  const load=async()=> (await a.request('/api/relationships?id=ficha&portraits=1','GET',null,'jogador')).json();
  let page=await load();
  assert.equal(page.players.length,1);
  assert.deepEqual(page.players[0],{target:page.players[0].target,name:'Maki',thumb});
  a.seed(ally,{name:'Maki',thumb:large,portrait:large});
  page=await load();
  assert.deepEqual(page.players[0],{target:page.players[0].target,name:'Maki'});
});

test('mesas antigas ganham revisão sem escrita e duas gravações com mesma revisão não se sobrescrevem',async t=>{
  const a=api(t);
  assert.deepEqual(await a.getMesas(),{tables:[],assign:{},revision:null});
  const stored=a.seed(mesasKey,{tables:[table],assign:{}});
  const old=await a.getMesas();
  assert.equal(old.revision,stored.etag);
  const [first,second]=await Promise.all([
    a.putMesas({...old,tables:[{...table,name:'Primeira'}]}),
    a.putMesas({...old,tables:[{...table,name:'Segunda'}]})
  ]);
  assert.deepEqual([first.status,second.status].sort(),[200,409]);
  const success=await (first.ok?first:second).json();
  assert.deepEqual(await a.getMesas(),success);
  assert.notEqual(success.revision,old.revision);
});

test('Relações desativadas bloqueiam consultas e gastos e preservam o vínculo para reativação',async t=>{
  const a=api(t),other='escudo/outro/ficha',path='/api/relationships?id=ficha&bonds=1';
  a.seed(ficha,{id:'ficha',name:'Personagem'});a.seed(other,{id:'ficha',name:'Aliado'});
  const assign={[ficha]:'mesa',[other]:'mesa'};
  a.seed(mesasKey,{tables:[relationTable],assign});
  const enabled=await (await a.request(path,'GET',null,'jogador')).json();
  const data={id:'ficha',target:enabled.players[0].target,session:enabled.session,action:'cycle-point',index:0,color:'neutral'};
  assert.equal((await a.request('/api/relationships','POST',data,'jogador')).status,200);
  for(const house of [undefined,{}]){
    a.seed(mesasKey,{tables:[{...table,house}],assign});
    assert.equal((await a.request(path,'GET',null,'jogador')).status,403);
    assert.equal((await a.request('/api/relationships','POST',data,'jogador')).status,403);
  }
  a.seed(mesasKey,{tables:[relationTable],assign});
  const reopened=await (await a.request(path,'GET',null,'jogador')).json();
  assert.deepEqual(reopened.players[0].bond.slots[0],{color:'positive',approved:false});
});

test('regras da campanha são privadas por ficha e mudam sem regravar as fichas',async t=>{
  const a=api(t),outside='escudo/segundo/ficha';
  const first=a.seed(ficha,{id:'ficha',sheet:{id:'ficha',house:{kokusen:true}}});
  a.seed(outside,{id:'ficha',sheet:{id:'ficha'}});
  const houses={doublePE:true,noAptLevels:true,lockedSoul:true,legendary:true,stamina:true};
  const other={id:'outra',name:'Outra',house:{kokusen:true}};
  const assign={[ficha]:'mesa',[outside]:'outra'};
  const initial=a.seed(mesasKey,{tables:[table,other],assign});
  const configuration={tables:[{...table,house:houses,npcs:[{id:'guia',name:'Privado'}]},other],assign,revision:initial.etag};
  assert.equal((await a.request('/api/master/mesas','PUT',configuration,'jogador')).status,403);
  assert.equal((await a.putMesas({...configuration,tables:[{...table,house:{doublePE:'true'}},other]})).status,400);
  assert.equal((await a.putMesas({...configuration,tables:[{...table,house:{inventada:true}},other]})).status,400);
  const saved=await (await a.putMesas(configuration)).json();
  const own=async path=>(await a.request(path,'GET',null,'jogador')).json();
  const show={id:'mesa',name:'Campanha',house:houses};
  assert.deepEqual((await own('/api/characters')).records[0].campaign,show);
  assert.deepEqual((await own('/api/characters?id=ficha')).record.campaign,show);
  assert.deepEqual((await own('/api/characters?index=1')).index,[{id:'ficha',revision:first.etag,campaign:show}]);
  const foreign=await (await a.request('/api/characters?index=1','GET',null,'segundo')).json();
  assert.deepEqual(foreign.index[0].campaign,other);
  const settings=await a.putMesas({...saved,tables:[{...saved.tables[0],house:{}},other]});
  assert.equal(settings.status,200);
  assert.deepEqual((await own('/api/characters?index=1')).index,[{id:'ficha',revision:first.etag,campaign:{...show,house:{}}}]);
  assert.deepEqual(await (await a.bucket.get(ficha)).json(),{id:'ficha',sheet:{id:'ficha',house:{kokusen:true}}});
});

test('a assinatura do Registro segue a campanha, o mestre e a revisão das mesas',async t=>{
  const a=api(t),outside='escudo/outro/ficha',outsideTable={id:'outra',name:'Outra',registrySigner:'Outra pessoa'};
  const sheet={id:'ficha',name:'Ficha de teste',attrs:{},history:[],abilities:[],custom:[],registry:{age:'21',story:'Uma história'}};
  const original={id:'ficha',sheet};
  const actor=a.seed(ficha,original);
  a.seed(outside,original);
  const assign={[ficha]:'mesa',[outside]:'outra'};
  const initial=a.seed(mesasKey,{tables:[table,outsideTable],assign});
  const signature='Sílvia Gonçalves';
  const config={tables:[{...table,registrySigner:' '+signature+' '},outsideTable],assign,revision:initial.etag};
  assert.equal((await a.request('/api/master/mesas','PUT',config,'jogador')).status,403);
  assert.equal((await a.putMesas({...config,tables:[{...table,registrySigner:'x'.repeat(73)},outsideTable]})).status,400);
  const success=await a.putMesas(config);
  assert.equal(success.status,200);
  const updated=await success.json();
  assert.equal(updated.tables[0].house,undefined);
  assert.equal((await a.putMesas(config)).status,409);
  const mine=await (await a.request('/api/characters?id=ficha','GET',null,'jogador')).json();
  assert.equal(mine.record.campaign.registrySigner,signature);
  assert.equal(mine.record.revision,actor.etag);
  assert.deepEqual(mine.record.sheet.registry,sheet.registry);
  const foreign=await (await a.request('/api/characters?index=1','GET',null,'outro')).json();
  assert.equal(foreign.index[0].campaign.registrySigner,'Outra pessoa');
  const cleared=await a.putMesas({...updated,tables:[{...table,registrySigner:''},outsideTable]});
  assert.equal(cleared.status,200);
  const without=await (await a.request('/api/characters?index=1','GET',null,'jogador')).json();
  assert.equal(without.index[0].campaign.registrySigner,undefined);
  assert.equal(without.index[0].revision,actor.etag);
});

test('saldo e temporários de Estamina sincronizam e aparecem no resumo do Escudo',async t=>{
  const a=api(t),sheet={id:'ficha',name:'Ficha de teste',attrs:{},history:[],abilities:[],custom:[],staminaSpent:3,tempStamina:2};
  const stamina={value:7,max:10,temp:2};
  const send=data=>a.request('/api/characters','PUT',data,'jogador');
  const payload={sheet,summary:{id:'ficha',stamina},revision:null};
  assert.equal((await send({...payload,summary:{id:'ficha',stamina:[]}})).status,400);
  const response=await send(payload);
  assert.equal(response.status,200);
  const save=await response.json();
  const {sheets}=await (await a.request('/api/master')).json();
  assert.deepEqual(sheets.find(s=>s.key===ficha).stamina,stamina);
  const {record}=await (await a.request('/api/characters?id=ficha','GET',null,'jogador')).json();
  assert.equal(record.sheet.staminaSpent,3);
  assert.equal(record.sheet.tempStamina,2);
  assert.equal((await send({...payload,revision:save.revision,summary:{id:'ficha'}})).status,200);
  assert.equal((await (await a.request('/api/master')).json()).sheets[0].stamina,undefined);
});

test('PV negativos e os testes de morte persistem e sincronizam com o Escudo e o Owlbear',async t=>{
  const a=api(t),pv={value:-17,max:40},deathSaves={successes:2,failures:1,lastTurn:'combate:1'};
  const sheet={id:'ficha',name:'Ficha de teste',attrs:{},history:[],abilities:[],custom:[],damage:57,deathSaves};
  const payload={sheet,summary:{id:'ficha',pv},revision:null};
  const put=data=>a.request('/api/characters','PUT',data,'jogador');
  assert.equal((await put({...payload,sheet:{...sheet,deathSaves:{...deathSaves,failures:5}}})).status,400);
  assert.equal((await put(payload)).status,200);
  const {record}=await (await a.request('/api/characters?id=ficha','GET',null,'jogador')).json();
  assert.deepEqual(record.sheet.deathSaves,deathSaves);
  const master=await (await a.request('/api/master')).json();
  assert.deepEqual(master.sheets.find(row=>row.key===ficha).pv,pv);
  const linked=await (await a.request('/api/master/owlbear','POST',{keys:[ficha]})).json();
  assert.deepEqual(linked.sheets[0].pv,{...pv,temp:0});
});

test('ajustes de alma máxima são do mestre, exigem a regra de alma fixa e acompanham a revisão',async t=>{
  const a=api(t),sheet={id:'ficha',name:'Sirius',attrs:{},history:[],abilities:[],custom:[],soulDamage:25,soulWound:4};
  const payload={sheet,summary:{id:'ficha',soul:{value:75,max:100}},revision:null};
  const put=data=>a.request('/api/characters','PUT',data,'jogador');
  assert.equal((await put({...payload,sheet:{...sheet,soulMaxLoss:10}})).status,403);
  const base=await (await put(payload)).json();
  const damaged={...payload,key:ficha,revision:base.revision,sheet:{...sheet,soulMaxLoss:10,soulDamage:15},
    summary:{id:'ficha',soul:{value:75,max:90}}};
  assert.equal((await a.request('/api/master/sheet','PUT',damaged)).status,409);
  a.seed(mesasKey,{tables:[{...table,house:{lockedSoul:true}}],assign:{[ficha]:'mesa'}});
  const response=await a.request('/api/master/sheet','PUT',damaged);
  assert.equal(response.status,200);
  const {revision}=await response.json();
  assert.equal((await a.bucket.head(ficha)).customMetadata.soulMaxLoss,'10');
  assert.equal((await put({...payload,revision:base.revision})).status,409);
  assert.equal((await put({...payload,revision})).status,403);
  const playerDamage={...damaged,revision,sheet:{...damaged.sheet,soulDamage:25,soulWound:14},
    summary:{id:'ficha',soul:{value:65,max:90}}};
  const playerSaved=await put(playerDamage);
  assert.equal(playerSaved.status,200);
  const {sheets}=await (await a.request('/api/master')).json();
  assert.equal(sheets[0].soulDamage,25);
  assert.equal(sheets[0].soulMaxLoss,10);
  assert.deepEqual(sheets[0].soul,playerDamage.summary.soul);
  const restored={...playerDamage,revision:(await playerSaved.json()).revision,
    sheet:{...playerDamage.sheet,soulMaxLoss:0,soulMaxBonus:20,soulDamage:55},
    summary:{id:'ficha',soul:{value:65,max:120}}};
  assert.equal((await put(restored)).status,403);
  const result=await a.request('/api/master/sheet','PUT',restored);
  assert.equal(result.status,200);
  assert.equal((await a.bucket.head(ficha)).customMetadata.soulMaxLoss,undefined);
  assert.equal((await a.bucket.head(ficha)).customMetadata.soulMaxBonus,'20');
  restored.revision=(await result.json()).revision;
  assert.equal((await put({...restored,sheet:{...restored.sheet,soulMaxBonus:0}})).status,403);
  assert.equal((await put(restored)).status,200);
  const master=(await (await a.request('/api/master')).json()).sheets[0];
  assert.equal(master.soulMaxBonus,20);
  assert.deepEqual(master.soul,restored.summary.soul);
});

test('valida IDs duplicados, referências inexistentes e atribuição em lote paginada',async t=>{
  const a=api(t),initial={tables:[table],assign:{},revision:null};
  assert.equal((await a.putMesas({...initial,tables:[table,table]})).status,400);
  assert.equal((await a.putMesas({...initial,assign:{[ficha]:'mesa-ausente'}})).status,400);
  assert.equal((await a.putMesas({...initial,assign:{[ficha]:'mesa'}})).status,409);
  const assign={};
  for(let i=0;i<21;i++){
    const key=ficha+'-'+i;a.seed(key,{id:'ficha-'+i});assign[key]='mesa';
  }
  const written=await a.putMesas({...initial,assign});
  assert.equal(written.status,200);
  const rev=await written.json();
  assert.deepEqual(rev.assign,assign);
  const withoutTable=await a.putMesas({...rev,tables:[],assign:{}});
  assert.equal(withoutTable.status,200);
  assert.ok(await a.bucket.head(ficha+'-0'));
});

test('exclusão invalida atribuição concorrente mesmo antes de existir associação',async t=>{
  const a=api(t),gate=deferred();
  a.seed(ficha,{id:'ficha'});
  a.seed(mesasKey,{tables:[table],assign:{}});
  const previous=await a.getMesas();
  a.bucket.beforePut=async (key,data)=>{
    if(key===mesasKey&&data.assign[ficha])await gate.promise;
  };
  const assign=a.putMesas({...previous,assign:{[ficha]:'mesa'}});
  await nextTurn();
  assert.equal((await a.remove(ficha)).status,200);
  gate.resolve();
  assert.equal((await assign).status,409);
  assert.deepEqual((await a.getMesas()).assign,{});
  assert.equal((await a.bucket.head(ficha)).customMetadata.removed,'1');
});

test('limpeza de associação repete CAS e conserva renomeação concorrente',async t=>{
  const a=api(t),gate=deferred();
  a.seed(ficha,{id:'ficha'});
  a.seed(mesasKey,{tables:[table],assign:{[ficha]:'mesa'}});
  const previous=await a.getMesas();
  a.bucket.beforePut=async (key,data)=>{
    if(key===mesasKey&&!data.assign[ficha])await gate.promise;
  };
  const removing=a.remove(ficha);
  await nextTurn();
  const rename=await a.putMesas({...previous,tables:[{...table,name:'Renomeada'}]});
  assert.equal(rename.status,200);
  gate.resolve();
  assert.equal((await removing).status,200);
  const current=await a.getMesas();
  assert.equal(current.tables[0].name,'Renomeada');
  assert.deepEqual(current.assign,{});
});

function account(apiFetch){
  const source=readFileSync(new URL('../public/account.js',import.meta.url),'utf8');
  const events=[];
  const context=vm.createContext({
    document:{addEventListener(){}},addEventListener(){},window:{addEventListener(){}},initAuth(){},
    authenticated:true,gmEdit:null,gmView:false,masterPage:false,inlineKey:null,dialog:{open:false},
    portraitCache:new Map(),portraitOf:()=>null,ensureThumb:()=>null,
    state:{sheets:[{id:'a',name:'Antigo A'},{id:'b',name:'Antigo B'},{id:'c',name:'Rascunho C'}],active:'a'},
    characterPage:()=>false, apiFetch, render:()=>events.push('render'),notify:message=>events.push(message)
  });
  const run=code=>vm.runInContext(code,context);
  run(source);
  run("account='jogador';revisions.set('c','anterior');drafts.set('c',{token:'rascunho'})");
  return {run,context,events};
}

test('polling segue cursor, lê exclusão na segunda página e preserva rascunho local',async()=>{
  const paths=[];
  const a=account(async path=>{
    paths.push(path);
    if(path.endsWith('index=1'))return response({account:'jogador',index:[{id:'a',revision:'r2'}],cursor:'p/+=2'});
    if(path.endsWith('cursor=p%2F%2B%3D2'))return response({
      account:'jogador',index:[{id:'b',removed:true},{id:'c',revision:'r3'}],cursor:null
    });
    assert.ok(path.endsWith('id=a'),path);
    return response({account:'jogador',record:{id:'a',revision:'r2',sheet:{id:'a',name:'Novo A'}}});
  });
  await a.run('pollRemote()');
  assert.equal(paths.length,3);
  assert.deepEqual(a.context.state.sheets.map(s=>s.name),['Novo A','Rascunho C']);
  assert.equal(a.run("removedIds.has('b') && drafts.has('c') && !polling"),true);
  assert.equal(a.events.filter(e=>e==='render').length,1);
});

test('polling renderiza atualizações aplicadas mesmo quando uma página posterior falha',async()=>{
  const a=account(async path=>{
    if(path.endsWith('index=1'))return response({account:'jogador',index:[{id:'a',revision:'r2'}],cursor:'p2'});
    if(path.endsWith('id=a'))return response({account:'jogador',record:{id:'a',revision:'r2',sheet:{id:'a',name:'Novo A'}}});
    return {ok:false};
  });
  await a.run('pollRemote()');
  assert.equal(a.context.state.sheets[0].name,'Novo A');
  assert.ok(a.events.includes('render'));
  assert.equal(a.run('polling'),false);
});

test('polling aplica regras novas mesmo com a mesma revisão da ficha',async()=>{
  let campaign={id:'mesa',name:'Campanha',house:{doublePE:true}};
  const a=account(async path=>{
    assert.equal(path,'/api/characters?index=1');
    return response({account:'jogador',index:[{id:'a',revision:'r1',campaign}],cursor:null});
  });
  a.context.syncRequests=[];
  a.run("revisions.set('a','r1');forceSync=id=>syncRequests.push(id)");
  await a.run('pollRemote()');
  assert.equal(a.run("characterCampaigns.get('a').house.doublePE"),true);
  campaign=null;
  await a.run('pollRemote()');
  assert.equal(a.run("characterCampaigns.has('a')"),false);
  assert.deepEqual(a.context.syncRequests,['a','a']);
  assert.equal(a.events.filter(e=>e==='render').length,2);
});

test('polling atualiza o nome da assinatura sem enfileirar gravação da ficha',async()=>{
  const a=account(async()=>response({account:'jogador',index:[{id:'a',revision:'r1',
    campaign:{id:'mesa',name:'Campanha',house:{stamina:true},registrySigner:'Outra assinatura'}}],cursor:null}));
  a.context.syncRequests=[];
  a.run(`revisions.set('a','r1');forceSync=id=>syncRequests.push(id);
    characterCampaigns.set('a',{id:'mesa',name:'Campanha',house:{stamina:true}})`);
  await a.run('pollRemote()');
  assert.equal(a.run("characterCampaigns.get('a').registrySigner"),'Outra assinatura');
  assert.deepEqual(a.context.syncRequests,[]);
  assert.ok(a.events.includes('render'));
});

test('polling descarta resposta de ficha quando o mestre abre outra edição durante a requisição',async()=>{
  const gate=deferred();
  const a=account(async path=>path.endsWith('index=1')
    ?response({account:'jogador',index:[{id:'a',revision:'r2'}],cursor:null})
    :gate.promise);
  const pending=a.run('pollRemote()');
  await nextTurn();
  a.context.gmEdit={};
  gate.resolve(response({account:'jogador',record:{id:'a',revision:'r2',sheet:{id:'a',name:'Outro'}}}));
  await pending;
  assert.equal(a.context.state.sheets[0].name,'Antigo A');
  assert.deepEqual(a.events,[]);
});

test('uma leitura antiga do Escudo não substitui mesas gravadas durante a consulta',async()=>{
  const stale=deferred(),events=[];
  const context=vm.createContext({
    document:{addEventListener(){}},setInterval(){},gmView:true,gmEdit:null,permitted:true,gmLoading:false,gmGeneration:1,
    account:'mestre',dialog:{open:false},$:()=>({}),notify:message=>events.push(message),
    apiFetch:(path,options)=>{
      if(path==='/api/master')return stale.promise;
      assert.equal(path,'/api/master/mesas');
      assert.equal(JSON.parse(options.body).revision,'r1');
      return response({tables:[{...table,name:'Nova'}],assign:{},revision:'r2'});
    }
  });
  const run=code=>vm.runInContext(code,context);
  run(readFileSync(new URL('../public/gm.js',import.meta.url),'utf8'));
  run("gmPaint=()=>{};gmData.mesas.revision='r1'");
  const refresh=run('refreshGM()');
  assert.equal(await run('gmSaveMesas({tables:[],assign:{}})'),true);
  stale.resolve(response({sheets:[],mesas:{tables:[table],assign:{},revision:'r1'}}));
  await refresh;
  assert.equal(run('gmData.mesas.revision'),'r2');
  assert.equal(run('gmData.mesas.tables[0].name'),'Nova');
  assert.deepEqual(events,[]);
});

test('Escudo atualiza mesas após 409 sem reenviar a ação antiga',async()=>{
  const requests=[],notices=[];
  const context=vm.createContext({
    document:{addEventListener(){}},setInterval(){},account:'mestre',
    notify:message=>notices.push(message),
    apiFetch:async (_path,options)=>{
      requests.push(options);
      if(options.method==='PUT')return {ok:false,status:409};
      return response({tables:[table],assign:{[ficha]:'mesa'},revision:'r2'});
    }
  });
  const run=code=>vm.runInContext(code,context);
  run(readFileSync(new URL('../public/gm.js',import.meta.url),'utf8'));
  run("gmPaint=()=>{};gmData.mesas.revision='r1'");
  assert.equal(await run('gmSaveMesas({tables:[],assign:{}})'),false);
  assert.equal(requests.length,2);
  assert.equal(JSON.parse(requests[0].body).revision,'r1');
  assert.equal(run('gmData.mesas.revision'),'r2');
  assert.match(notices[0],/Revise a lista/);
});
