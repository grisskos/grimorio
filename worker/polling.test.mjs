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

async function simulate({combatAt=()=>null,master=false,hasCampaign=true,realtime=false,sheetRealtime=false,revisionAt=()=>null,
  account=master&&sheetRealtime?'mestre':'jogador'}={}){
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
    esc:String,button:()=>'',icon:()=>'',initAuth(){},queueMicrotask,URLSearchParams,
    setTimeout(callback,delay){const timer={callback,next:now+delay};timers.push(timer);return timer},
    clearTimeout(timer){if(timer)timer.next=Infinity},
    setInterval(callback,period){const timer={callback,period,next:now+period};timers.push(timer);return timer},
    async apiFetch(path){
      if(now>start)calls.push(path);
      const data=context.feed?.(path);
      if(data)return {ok:true,json:async()=>data};
      if(path==='/api/session')return {ok:true,json:async()=>({account,gm:master})};
      if(path==='/api/characters')return {ok:true,json:async()=>({account,records:[record]})};
      if(path==='/api/characters?index=1')return {ok:true,json:async()=>({account,index:[record]})};
      if(path==='/api/master')return {ok:true,json:async()=>({sheets:[]})};
      const phase=combatAt(now-start);
      return {ok:true,json:async()=>({revision:revisionAt(now-start),combat:phase?{id:'combate',phase,mine:{id:'eu',roll:null}}:null})};
    }
  });
  const run=code=>vm.runInContext(code,context);
  if(!master)run('let gmEdit=null');
  load(context,'combat-tracker','live-channel','combat-live','account',...(master?['gm']:[]));
  await run('startAccount()');
  if(master){
    run("gmData.mesas.tables=[{id:'mesa'}];gmFilter='mesa';gmPaint=trackGmEncounter");
    await run('refreshGM()');
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const channels=[];
  if(realtime){
    context.client={
      channel(topic,options){
        const channel={topic,options,
          on(kind,event,receive){channel.receive=receive},
          subscribe(status){channel.status=status;status('SUBSCRIBED')}
        };
        channels.push(channel);return channel;
      },
      async removeChannel(channel){channel.removed=true;channel.status('CLOSED')}
    };
    context.sheetRealtime=sheetRealtime;
    run('combatLive.enable(client,{combat:true,sheets:sheetRealtime})');
  }
  await settle();
  return {
    calls,run,context,channels,settle,
    async advance(time){
      for(const end=now+time;now<end;){
        now+=250;
        for(const timer of timers)if(now>=timer.next){timer.next=timer.period?timer.next+timer.period:Infinity;timer.callback()}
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

test('com canal saudável, leituras em 45 s são reduzidas em repouso e durante o combate',async()=>{
  for(const [master,phase,expected] of [[false,null,2],[false,'active',4],[true,null,4],[true,'active',9]]){
    const {advance,calls,channels}=await simulate({realtime:true,master,combatAt:()=>phase});
    await advance(45000);
    assert.equal(calls.length,expected);
    assert.equal(channels.length,1);
    assert.equal(channels[0].topic,'grimorio-v1:user:jogador');
    assert.equal(channels[0].options.config.private,true);
  }
});

test('avisos de combate coalescem pela revisão e o canal reconcilia após falha e volta à aba',async()=>{
  let phase=null,revision=null;
  const {calls,channels,advance,fire,context,run}=await simulate({realtime:true,combatAt:()=>phase,revisionAt:()=>revision});
  const combatReads=()=>count(calls,'/api/combat?');
  const notice=(id,rev)=>({payload:{changes:[{kind:'combat',id,revision:rev}]}});
  await advance(750);
  const first=channels[0];
  first.receive(notice('outra','r1'));
  await advance(750);
  assert.equal(combatReads(),1);
  phase='initiative';revision='r1';
  first.receive(notice('ficticia',revision));first.receive(notice('ficticia',revision));
  await advance(750);
  assert.equal(run('playerEncounter.combat.phase'),'initiative');
  assert.equal(combatReads(),2);
  first.receive(notice('ficticia',revision));
  await advance(750);
  assert.equal(combatReads(),2);
  first.status('CHANNEL_ERROR');
  revision='r2';
  await advance(1500);
  assert.equal(first.removed,true);
  assert.equal(channels.length,2);
  assert.equal(run('playerEncounter.revision'),'r2');
  context.document.hidden=true;await fire('visibilitychange');
  assert.equal(channels[1].removed,true);
  const hidden=combatReads();
  await advance(45000);
  assert.equal(combatReads(),hidden);
  revision='r3';context.document.hidden=false;await fire('visibilitychange');
  await advance(750);
  assert.equal(run('playerEncounter.revision'),'r3');
  assert.equal(channels.length,3);
  assert.equal(channels.filter(channel=>!channel.removed).length,1);
});

test('duas sessões consomem apenas a ficha e o resumo sinalizados, com uma inscrição por aba',async()=>{
  const player=await simulate({realtime:true,sheetRealtime:true});
  const gm=await simulate({master:true,realtime:true,sheetRealtime:true});
  await Promise.all([player.advance(45000),gm.advance(45000)]);
  assert.equal(count(player.calls,'/api/characters?index'),0);
  assert.equal(count(gm.calls,'/api/master')-count(gm.calls,'/api/master/combat'),0);
  assert.equal(player.channels[0].topic,'grimorio-v1:user:jogador');
  assert.equal(gm.channels[0].topic,'grimorio-v1:user:mestre');
  const key='escudo/jogador/ficticia',untouched='escudo/outro/reserva',revision='2';
  gm.run(`gmData.sheets=[{key:'${key}',revision:'1'},{key:'${untouched}',revision:'só-este'}]`);
  player.context.notify=()=>{};
  player.context.feed=path=>path==='/api/characters?id=ficticia'?{account:'jogador',record:{id:'ficticia',revision,
    sheet:{id:'ficticia',name:'Ficha revisada',history:[]}}}:null;
  const summary={key,revision,name:'Ficha revisada'};
  gm.context.feed=path=>path.startsWith('/api/master?key=')?{sheets:[summary],missing:[]}:null;
  const playerMessage={payload:{changes:[{kind:'sheet',id:'ficticia',revision}]}};
  const gmMessage={payload:{changes:[{kind:'master-sheet',key,revision}]}};
  player.channels[0].receive(playerMessage);
  gm.channels[0].receive(gmMessage);gm.channels[0].receive(gmMessage);
  await Promise.all([player.settle(),gm.settle()]);
  assert.equal(player.run('c().name'),'Ficha revisada');
  assert.equal(gm.run('gmData.sheets[0].name'),'Ficha revisada');
  assert.equal(gm.run('gmData.sheets[1].revision'),'só-este');
  assert.equal(count(player.calls,'/api/characters?id='),1);
  assert.deepEqual(gm.calls.filter(path=>path.startsWith('/api/master?key=')),['/api/master?key='+encodeURIComponent(key)]);
  assert.equal(player.channels.length,1);
  assert.equal(gm.channels.length,1);
});
