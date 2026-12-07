import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function load(context,...names){
  for(const name of names){
    const source=readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8');
    vm.runInContext(source,context,{filename:name+'.js'});
  }
}

test('leituras simultâneas compartilham a requisição e permitem consumir as duas respostas',async()=>{
  const calls=[];
  const context=vm.createContext({
    account:'conta-teste', Headers, Response,
    fetch:(path,options)=>new Promise(resolve=>calls.push({path,options,resolve}))
  });
  load(context,'auth');
  const run=code=>vm.runInContext(code,context);
  run("authClient={auth:{getSession:async()=>({data:{session:{access_token:account}}})}}");
  const path="'/api/characters?index=1'";
  const read=()=>run("apiFetch("+path+",{cache:'no-store'})");
  const first=read(),duplicate=read();
  await Promise.resolve();
  assert.equal(calls.length,1);

  const write=run("apiFetch('/api/characters',{method:'PUT'})");
  const afterWriteStarted=read();
  await Promise.resolve();
  assert.equal(calls.length,3);
  calls[0].resolve(Response.json({revision:'anterior'}));
  calls[1].resolve(Response.json({revision:'nova'}));
  calls[2].resolve(Response.json({revision:'nova'}));
  const revisions=await Promise.all([first,duplicate,write,afterWriteStarted]
    .map(async pending=>(await (await pending).json()).revision));
  assert.deepEqual(revisions,['anterior','anterior','nova','nova']);

  const originalAccount=read();
  context.account='outra-conta';
  const otherAccount=read();
  await Promise.resolve();
  assert.equal(calls.length,5);
  assert.equal(calls[4].options.headers.get('Authorization'),'Bearer outra-conta');
  for(const call of calls.slice(3))call.resolve(Response.json({revision:'atual'}));
  await Promise.all([originalAccount,otherAccount]);
});

async function simulate({combatAt=()=>null,master=false,hasCampaign=true}={}){
  const start=100000, timers=[],calls=[],events=new Map();
  let now=start;
  class Clock extends Date{static now(){return now}}
  const campaign=hasCampaign?{id:'mesa'}:null;
  const sheet={id:'ficticia',name:'Ficha de teste',history:[]};
  const record={id:sheet.id,sheet,campaign,revision:'1'};
  const stub={replaceChildren(){},addEventListener(){},classList:{remove(){},toggle(){}}};
  const addEventListener=(event,handler)=>{
    if(!events.has(event))events.set(event,[]);
    events.get(event).push(handler);
  };
  const context=vm.createContext({
    Date:Clock, addEventListener,window:{addEventListener},navigator:{onLine:true},
    document:{hidden:false,body:stub,querySelector:()=>null,addEventListener},
    $:selector=>['#combat-initiative','#gmcombat'].includes(selector)?null:stub,
    state:{sheets:[]},key:'grimorio-teste',localStorage:{getItem:()=>null},
    gmView:master,gmLoading:false,gmGeneration:0,authenticated:false,permitted:false,inlineKey:null,
    dialog:{open:false},portraitCache:new Map(),portraitOf:()=>null,ensureThumb:async()=>false,
    c:()=>context.state.sheets[0],sheetCampaign:()=>campaign,render:()=>run('trackPlayerEncounter()'),
    esc:String,button:()=>'',icon:()=>'',initAuth(){},setTimeout(){},clearTimeout(){},
    setInterval(callback,period){timers.push({callback,period,next:now+period});return timers.length},
    async apiFetch(path){
      if(now>start)calls.push(path);
      const account='jogador';
      if(path==='/api/session')return {ok:true,json:async()=>({account,gm:master})};
      if(path==='/api/characters')return {ok:true,json:async()=>({account,records:[record]})};
      if(path==='/api/characters?index=1')return {ok:true,json:async()=>({account,index:[record]})};
      if(path==='/api/master')return {ok:true,json:async()=>({sheets:[]})};
      const phase=combatAt(now-start);
      return {ok:true,json:async()=>({combat:phase?{id:'combate',phase,mine:{id:'eu',roll:null}}:null})};
    }
  });
  const run=code=>vm.runInContext(code,context);
  if(!master)run('let gmEdit=null');
  load(context,'combat-tracker','account',...(master?['gm']:[]));
  await run('startAccount()');
  if(master){
    run("gmData.mesas.tables=[{id:'mesa'}];gmFilter='mesa';gmPaint=trackGmEncounter");
    await run('refreshGM()');
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  return {
    calls,run,context,
    async advance(time){
      for(const end=now+time;now<end;){
        now+=250;
        for(const timer of timers)if(now===timer.next){timer.next+=timer.period;timer.callback()}
        await settle();
      }
    },
    async fire(event){for(const handler of events.get(event)??[])handler();await settle()}
  };
}

const count=(calls,prefix)=>calls.filter(path=>path.startsWith(prefix)).length;

test('em 45 segundos, ficha reduz consultas em repouso e conserva a cadência em combate',async()=>{
  for(const [phase,expected] of [[null,[3,1]],['initiative',[30,2]],['active',[30,2]]]){
    const {calls,advance}=await simulate({combatAt:()=>phase});
    await advance(45000);
    assert.deepEqual([count(calls,'/api/combat?'),count(calls,'/api/characters?index')],expected);
    assert.equal(count(calls,'/api/characters?id='),0);
  }
  const {calls,advance}=await simulate({hasCampaign:false});
  await advance(45000);
  assert.deepEqual(calls,['/api/characters?index=1']);
});

test('o convite chega em repouso e a consulta retoma ao voltar à aba ou à rede',async()=>{
  const {calls,run,context,advance,fire}=await simulate({combatAt:ms=>ms>=1000?'initiative':null});
  await advance(12000);
  assert.equal(run('playerEncounter.combat.phase'),'initiative');
  context.document.hidden=true;
  await advance(45000);
  assert.equal(calls.length,1);
  context.document.hidden=false;
  await fire('visibilitychange');
  const afterVisible=calls.length;
  await fire('visibilitychange');
  assert.equal(calls.length,afterVisible);
  context.navigator.onLine=false;
  await advance(45000);
  assert.equal(calls.length,afterVisible);
  context.navigator.onLine=true;
  await fire('online');
  assert.equal(calls.length,afterVisible+2);
});

test('Escudo não consulta o índice pessoal e conserva a cadência da lista em combate',async()=>{
  for(const [phase,expected] of [[null,[3,3]],['initiative',[30,7]]]){
    const {calls,advance,context}=await simulate({master:true,combatAt:()=>phase});
    await advance(45000);
    assert.deepEqual([count(calls,'/api/master/combat'),count(calls,'/api/master')-count(calls,'/api/master/combat')],expected);
    assert.equal(count(calls,'/api/characters?index'),0);
    const beforeHidden=calls.length;
    context.document.hidden=true;
    await advance(45000);
    assert.equal(calls.length,beforeHidden);
  }
});
