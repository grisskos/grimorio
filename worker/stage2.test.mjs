import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate as nextTurn} from 'node:timers/promises';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../public/'+name+'.js',import.meta.url),'utf8');
const response = (status, data) => ({status,ok:status<400,json:async()=>data});
const deferred = () => {
  let resolve;
  const promise=new Promise(done=>{resolve=done});
  return {promise,resolve};
};

function editor(){
  const timers=new Map(), requests=[], notices=[], navigation=[], asks=[];
  const location={hash:'#tecnica/ficha'};
  const element={addEventListener(){}};
  const context=vm.createContext({
    document:{querySelector:()=>element,querySelectorAll:()=>[],addEventListener(){}},
    crypto:globalThis.crypto, location, account:'mestre', gmGeneration:0, gmEdit:null,
    portraitCache:new Map(), portraitOf:()=>null, summary:sheet=>({name:sheet.name}),
    ensureThumb:async()=>null,
    apiFetch:(path,options)=>{
      const pending=deferred();
      requests.push({path,options,body:options.body&&JSON.parse(options.body),resolve:pending.resolve});
      return pending.promise;
    },
    setInterval(){},
    setTimeout(fn,delay){const id=Symbol();timers.set(id,{fn,delay});return id},
    clearTimeout:id=>timers.delete(id),
    confirm(message){asks.push(message);return false},
    recordNotice:message=>notices.push(message),
    recordOpen:()=>navigation.push('escudo'),
    history:{replaceState(_state,_unused,hash){navigation.push(hash);location.hash=hash}}
  });
  context.window=context;
  const run=code=>vm.runInContext(code,context);
  run(source('app'));run(source('gm'));
  run(`
    notify=recordNotice; openGM=recordOpen; render=()=>{}; gmBar=()=>{}; dialog.close=()=>{};
    const originalState=state;
    state={sheets:[{id:'ficha',name:'Inicial'}],active:'ficha'};
    gmEdit={key:'escudo/jogador/ficha',revision:'r1',stash:{state:originalState,active:originalState.active,tab:'Habilidades'},
      timer:null,saving:null,exiting:false,lastBody:gmBody(),status:'aberta'};
  `);
  return {
    run,timers,requests,notices,navigation,asks,context,
    edit(name){context.nextName=name;run('state.sheets[0].name=nextName;gmQueue()')},
    fire(delay){
      const entry=[...timers].find(([,timer])=>timer.delay===delay);
      assert.ok(entry,'timer de '+delay+' ms');
      timers.delete(entry[0]);entry[1].fn();
    }
  };
}

test('alterações durante PUT são agrupadas e usam a revisão confirmada',async()=>{
  const e=editor();
  e.edit('Primeira');
  e.fire(500);
  const first=e.run('gmEdit.saving');
  e.edit('Segunda');e.edit('Mais recente');
  assert.equal(e.timers.size,0);
  assert.equal(e.requests.length,1);
  assert.equal(e.requests[0].body.sheet.name,'Primeira');
  e.requests[0].resolve(response(200,{revision:'r2'}));
  await first;
  e.fire(500);
  assert.equal(e.requests[1].body.revision,'r2');
  assert.equal(e.requests[1].body.sheet.name,'Mais recente');
  const second=e.run('gmEdit.saving');
  e.requests[1].resolve(response(200,{revision:'r3'}));
  await second;
  assert.equal(e.timers.size,0);
  assert.equal(e.run('gmEdit.status'),'Salvo na ficha do jogador');
});

test('resumo e ficha pertencem ao mesmo estado mesmo com miniatura atrasada',async()=>{
  const e=editor(), thumb=deferred();
  e.context.portraitOf=()=> 'data:image/webp;base64,YQ==';
  e.context.ensureThumb=()=>thumb.promise;
  e.edit('Primeira');
  const pending=e.run('gmFlush()');
  e.edit('Segunda');
  assert.equal(e.requests.length,0);
  thumb.resolve('miniatura');
  await nextTurn();
  assert.equal(e.requests[0].body.sheet.name,'Primeira');
  assert.equal(e.requests[0].body.summary.name,'Primeira');
  assert.equal(e.requests[0].body.summary.thumb,'miniatura');
  e.requests[0].resolve(response(200,{revision:'r2'}));
  await pending;
  assert.equal(e.timers.size,1);
});

test('sair da subpágina aguarda todas as mudanças e restaura a ficha e a URL',async()=>{
  const e=editor();
  e.edit('Primeira');e.fire(500);
  e.edit('Última');
  const saving=e.run('gmEdit.saving'),exiting=e.run('gmExit()');
  await e.run('gmExit()');
  assert.equal(e.run('state.sheets[0].name'),'Última');
  assert.deepEqual(e.navigation,[]);
  e.requests[0].resolve(response(200,{revision:'r2'}));
  await saving;
  assert.equal(e.requests[1].body.sheet.name,'Última');
  assert.equal(e.requests[1].body.revision,'r2');
  assert.deepEqual(e.navigation,[]);
  e.requests[1].resolve(response(200,{revision:'r3'}));
  await exiting;
  assert.deepEqual(e.navigation,['#ficha','escudo']);
  assert.ok(e.run('state===originalState && gmEdit===null'));
  assert.equal(e.timers.size,0);
});

test('falha ao sair mantém o editor e deixa um único reenvio após cancelar a saída',async()=>{
  const e=editor();
  e.edit('Primeira');
  const exiting=e.run('gmExit()');
  e.requests[0].resolve(response(503));
  await exiting;
  assert.equal(e.asks.length,1);
  assert.equal(e.run('state.sheets[0].name'),'Primeira');
  assert.equal(e.timers.size,1);
  e.fire(4000);
  const retry=e.run('gmEdit.saving');
  e.requests[1].resolve(response(200,{revision:'r2'}));
  await retry;
  assert.equal(e.timers.size,0);
});

test('conflito mantém o rascunho se a leitura falha e só anuncia a versão após carregá-la',async()=>{
  const e=editor();
  e.edit('Local');
  const first=e.run('gmFlush()');
  e.requests[0].resolve(response(409));
  await nextTurn();
  e.requests[1].resolve(response(503));
  assert.equal(await first,false);
  assert.equal(e.run('state.sheets[0].name'),'Local');
  assert.deepEqual(e.notices,[]);
  e.fire(4000);
  const retry=e.run('gmEdit.saving');
  e.requests[2].resolve(response(409));
  await nextTurn();
  e.requests[3].resolve(response(200,{revision:'r2',sheet:{id:'ficha',name:'Remota'}}));
  assert.equal(await retry,true);
  assert.equal(e.run('state.sheets[0].name'),'Remota');
  assert.equal(e.run('gmEdit.revision'),'r2');
  assert.equal(e.notices.length,1);
  assert.equal(e.timers.size,0);
});

test('remoção remota durante saída fecha o editor uma única vez',async()=>{
  const e=editor();
  e.edit('Local');
  const exiting=e.run('gmExit()');
  e.requests[0].resolve(response(410));
  await exiting;
  assert.deepEqual(e.navigation,['#ficha','escudo']);
  assert.deepEqual(e.notices,['A ficha foi apagada.']);
  assert.equal(e.timers.size,0);
});
