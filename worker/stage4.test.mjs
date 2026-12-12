import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import worker from './index.mjs';
import {owlbearLinked, owlbearMetadata} from './owlbear.mjs';

const folder='../public/owlbear/';
const read=name=>readFileSync(new URL(folder+name,import.meta.url),'utf8');
const keyA='escudo/conta-a/ficha',keyB='escudo/conta-b/ficha';
const record={name:'Personagem',pv:{value:13,max:20,temp:4},ca:18,portrait:'dados-privados',sheet:{notes:'anotação'}};
const link='br.grimorio.vida/ficha',part='br.grimorio.vida/parte',values='br.grimorio.vida/valores';
const cueId='12345678-1234-1234-1234-123456789abc';

test('consulta em lote lê apenas vínculos, separa contas e preserva leitura de objetos legados',async t=>{
  const deleted='escudo/conta-c/ficha',unrelated='escudo/conta-d/outra';
  const heads=[],gets=[],lists=[],writes=[];
  const objects=new Map([
    [keyA,{key:keyA,customMetadata:owlbearMetadata(record),json:async()=>record}],
    [keyB,{key:keyB,json:async()=>({...record,ca:12})}],
    [deleted,{key:deleted,customMetadata:{removed:'1'}}],
    [unrelated,{key:unrelated,customMetadata:owlbearMetadata(record)}]
  ]);
  t.mock.method(globalThis,'fetch',async (_url,{headers})=>Response.json({
    id:headers.authorization==='Bearer mestre'?'mestre':'jogador'
  }));
  const env={
    SUPABASE_URL:'https://auth.test',SUPABASE_PUBLISHABLE_KEY:'simulada',GM_USER_ID:'mestre',
    BUCKET:{
      async head(key){heads.push(key);return objects.get(key)},
      async get(key){gets.push(key);return objects.get(key)},
      async list(options){lists.push(options);return {objects:[...objects.values()],truncated:false}},
      async put(key,body,options){writes.push({key,body:JSON.parse(body),options});return {etag:'nova'}}
    }
  };
  function call(route,body,user='mestre',origin='https://grimorio.test',method=body?'POST':'GET'){
    const headers={Authorization:'Bearer '+user,Origin:origin,
      'X-Grimorio-Account':user,'Content-Type':'application/json'};
    return worker.fetch(new Request('https://grimorio.test/api/'+route,{method,headers,body:body&&JSON.stringify(body)}),env);
  }
  const r=await call('master/owlbear',{keys:[keyA,keyB,keyA,deleted]});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{sheets:[
    {key:keyA,name:record.name,pv:record.pv,ca:18},{key:keyB,name:record.name,pv:record.pv,ca:12}
  ]});
  assert.deepEqual(heads,[keyA,keyB,deleted]);
  assert.deepEqual(gets,[keyB]);
  assert.equal(lists.length,0);
  assert.equal((await call('master/owlbear',{keys:[keyA]},'jogador')).status,403);
  assert.equal((await call('master/owlbear',{keys:[keyA]},'mestre','https://outro.test')).status,403);
  assert.equal((await call('master/owlbear',{keys:['mestre/mesas.json']})).status,400);
  assert.equal((await call('master/owlbear',{keys:Array(17).fill(keyA)})).status,400);
  const legacy=await call('master/owlbear?legacy=1');
  assert.deepEqual((await legacy.json()).keys,[keyA,keyB,unrelated]);
  assert.deepEqual(gets,[keyB]);
  assert.equal(lists.length,1);
  const directory=await call('master/owlbear');
  const directoryData=await directory.json();
  assert.deepEqual(directoryData.sheets.map(sheet=>sheet.key),[keyA,keyB,unrelated]);
  assert.ok(directoryData.sheets.every(sheet=>!('portrait' in sheet)&&!('sheet' in sheet)));

  const stacked={...record.pv,temp:record.pv.max+5};
  const payload={sheet:{id:'ficha',name:'Personagem',attrs:{},history:[],abilities:[],custom:[]},
    summary:{id:'ficha',name:'Personagem',pv:stacked,ca:18},revision:null};
  assert.equal((await call('characters',payload,'jogador','https://grimorio.test','PUT')).status,200);
  assert.deepEqual(writes[0].body.pv,stacked);
  assert.deepEqual(JSON.parse(writes[0].options.customMetadata.owlbear),{name:record.name,pv:stacked,ca:18});
});

test('metadados enviam só Kokusen confirmado e recente, sem reler a ficha',async()=>{
  const at=Date.now(),cue={id:cueId,at};
  const hit={kokusen:true,face:20,sides:20,kokusenCue:cue};
  const ancient={id:'22345678-1234-1234-1234-123456789abc',at:at-8000};
  const state={...record,sheet:{history:[
    hit,hit,{...hit,face:19},{...hit,kokusenCue:ancient},{...hit,kokusen:false},
    {kokusen:true,name:'Dano Kokusen'}
  ]}};
  let stored=owlbearMetadata(state),gets=0;
  const bucket={head:async()=>({customMetadata:stored}),get:async()=>{gets++;return null}};
  const ordinary=await owlbearLinked(bucket,[keyA]);
  assert.equal(ordinary.sheets[0].kokusen,undefined);
  const withEffects=await owlbearLinked(bucket,[keyA],true);
  assert.deepEqual(withEffects.sheets,[{key:keyA,name:record.name,pv:record.pv,ca:18,kokusen:[cue]}]);
  stored={owlbear:JSON.stringify({...JSON.parse(stored.owlbear),kokusen:[ancient]})};
  assert.equal((await owlbearLinked(bucket,[keyA],true)).sheets[0].kokusen,undefined);
  assert.equal(gets,0);
});

function runModule(name,context){
  const source=read(name)
    .replace(/^import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\r?$/gm,'')
    .replace(/^import\s+['"][^'"]+['"];\r?$/gm,'')
    .replace(/^export\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];\r?$/gm,'')
    .replace(/^export /gm,'');
  vm.runInContext(source,context,{filename:name});
}

function extension({items=[],role='GM',calm=false,realtime=false}={}){
  const scene=new Map(items.map(item=>[item.id,item])),requests=[],added=[],removed=[],updates=[],nodes=new Map();
  const local=new Map(),broadcasts=[],callbacks=new Map(),timers=new Map(),channels=[];
  let nextId=0,nextTimer=0,ready;
  const builder=type=>{
    const item={type,id:'parte-'+(++nextId),style:{}};
    const chain=new Proxy({},{
      get:(_target,key)=>key==='build'?()=>item:arg=>{
        if(['fillColor','fillOpacity','strokeColor','strokeWidth','strokeOpacity'].includes(key))item.style[key]=arg;
        else item[key]=arg;
        return chain;
      }
    });
    return chain;
  };
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{
      value:'',replaceChildren(...children){this.options=children;this.value=children[0]?.value||''}
    });
    return nodes.get(id);
  };
  const context=vm.createContext({
    document:{getElementById:node},Option:class {constructor(label,value){this.label=label;this.value=value}},
    Date,URL,TextEncoder,crypto:globalThis.crypto,location:{origin:'https://grimorio.test'},
    matchMedia:()=>({matches:calm}),
    setTimeout(fn,delay){timers.set(++nextTimer,{fn,delay});return nextTimer},
    clearTimeout(id){timers.delete(id)},
    buildPath:()=>builder('PATH'),buildText:()=>builder('TEXT'),
    createClient:()=>({
      auth:{getSession:async()=>({data:{session:{access_token:'teste',user:{id:'mestre'}}}})},
      channel(topic,options){
        const channel={topic,options,on(_kind,_filter,receive){channel.receive=receive},
          subscribe(status){channel.status=status;status('SUBSCRIBED')}};
        channels.push(channel);return channel;
      },
      async removeChannel(channel){channel.removed=true;channel.status('CLOSED')}
    }),
    fetch:async (path,options={})=>{
      requests.push({path:String(path),options});
      if(path==='/api/config')return Response.json({owlbearRealtime:realtime});
      if(options.method==='POST'){
        return Response.json({sheets:JSON.parse(options.body).keys.map(key=>({key,...record,ca:key===keyB?12:18,
          ...(context.cues?.[key]?{kokusen:context.cues[key]}:{})}))});
      }
      const url=new URL(path);
      if(url.searchParams.has('legacy'))return Response.json({keys:context.legacyKeys||[keyA,keyB]});
      return Response.json({sheets:[{key:keyA,...record},{key:keyB,...record,ca:12}]});
    },
    OBR:{
      onReady(fn){ready=fn},
      player:{getRole:async()=>role,getSelection:async()=>['token'],onChange(fn){callbacks.set('player',fn)}},
      party:{getPlayers:async()=>[{connectionId:'mestre-conexao',role:'GM'},{connectionId:'jogador-conexao',role:'PLAYER'}]},
      broadcast:{
        onMessage(channel,fn){callbacks.set(channel,fn)},
        async sendMessage(channel,data,options){broadcasts.push({channel,data,options})}
      },
      scene:{
        isReady:async()=>true,onReadyChange(fn){callbacks.set('scene',fn)},
        local:{
          async addItems(items){for(const item of items)local.set(item.id,item)},
          async updateItems(items,mapper){
            const updated=structuredClone(items);
            mapper(updated);
            for(const item of updated)if(local.has(item.id))local.set(item.id,item);
          },
          async deleteItems(ids){for(const id of ids)local.delete(id)}
        },
        items:{
          getItems:async query=>[...scene.values()].filter(item=>Array.isArray(query)?query.includes(item.id):query(item)),
          onChange(fn){callbacks.set('items',fn)},
          getItemBounds:async()=>({width:100,height:100,center:{x:0,y:0},max:{y:50}}),
          async addItems(items){for(const item of items){scene.set(item.id,item);added.push(item)}},
          async updateItems(ids,mapper){updates.push(...ids);mapper(ids.map(id=>scene.get(id)).filter(Boolean))},
          async deleteItems(ids){for(const id of ids){removed.push(id);scene.delete(id)}}
        }
      },
      notification:{show:async()=>{}}
    }
  });
  runModule('../live-channel.js',context);
  runModule('core.js',context);
  runModule('kokusen.js',context);
  return {context,scene,requests,added,removed,updates,node,local,broadcasts,callbacks,timers,channels,ready:()=>ready(),
    run:code=>vm.runInContext(code,context),load:name=>runModule(name,context)};
}
const token=ref=>({id:'token',name:'Token',type:'IMAGE',layer:'CHARACTER',zIndex:0,visible:true,metadata:ref?{[link]:ref}:{}});

test('painel oferece fichas de mesmo ID e vincula pela escolha exata',async()=>{
  const e=extension({items:[token()]});
  e.load('panel.js');
  await e.ready();
  const dropdown=e.node('sheets');
  assert.deepEqual(Array.from(dropdown.options,option=>option.value),[keyA,keyB]);
  assert.notEqual(dropdown.options[0].label,dropdown.options[1].label);
  dropdown.value=keyB;
  await e.node('bind').onclick();
  assert.equal(e.scene.get('token').metadata[link],keyB);
  await e.node('remove').onclick();
  assert.equal(e.scene.get('token').metadata[link],undefined);
});

test('sincronizador só busca vínculo da cena, mantém barras gráficas e atualiza visibilidade',async()=>{
  const e=extension({items:[token(keyB)]});
  e.load('bars.js');e.load('sync.js');
  await e.run('syncScene()');
  const requests=e.requests.filter(req=>req.options.method==='POST');
  assert.deepEqual(JSON.parse(requests[0].options.body).keys,[keyB]);
  assert.equal(e.requests.length,2);
  assert.deepEqual(e.added.map(item=>item.metadata[part]),['fundo','vida','temporarios','listras','defesa','pv','ca']);
  assert.equal(e.added.find(item=>item.metadata[part]==='ca').plainText,'12');
  assert.equal(e.added.find(item=>item.metadata[part]==='pv').plainText,'13/20 +4');
  await e.run('syncScene()');
  assert.equal(e.updates.length,0);
  e.scene.get('token').visible=false;
  await e.run('syncScene()');
  assert.equal(e.updates.length,7);
  assert.ok(e.added.every(item=>!item.visible));
});

test('migra barra textual somente quando o ID é inequívoco e suspende consultas ambíguas repetidas',async()=>{
  const old={id:'antiga',type:'TEXT',metadata:{[link]:'ficha'},attachedTo:'token'};
  const e=extension({items:[token(),old]});
  e.load('bars.js');e.load('sync.js');
  await e.run('syncScene()');
  assert.equal(e.scene.get('token').metadata[link],'ficha');
  assert.ok(e.removed.includes('antiga'));
  assert.equal(e.added[0].metadata[values],'[null,null,0,"–"]');
  await e.run('syncScene()');
  assert.equal(e.requests.filter(req=>req.path.includes('?legacy=1')).length,1);
  assert.equal(e.requests.filter(req=>req.options.method==='POST').length,0);

  const unique=extension({items:[token(),old]});
  unique.context.legacyKeys=[keyA];
  unique.load('bars.js');unique.load('sync.js');
  await unique.run('syncScene()');
  assert.equal(unique.scene.get('token').metadata[link],keyA);
  assert.ok(unique.removed.includes('antiga'));
  assert.equal(unique.added.find(item=>item.metadata[part]==='ca').plainText,'18');
});

test('perfil jogador não consulta fichas nem altera a cena',async()=>{
  const e=extension({items:[token(keyB)],role:'PLAYER'});
  e.load('bars.js');e.load('sync.js');
  await e.run('syncScene()');
  assert.equal(e.requests.length,0);
  assert.equal(e.added.length,0);
});

test('mudança de vínculo enquanto a API responde invalida a atualização antiga',async()=>{
  const e=extension({items:[token(keyA)]});
  const fetch=e.context.fetch;
  e.context.fetch=async (path,options)=>{
    const result=await fetch(path,options);
    if(options?.method==='POST')e.scene.get('token').metadata[link]=keyB;
    return result;
  };
  e.load('bars.js');e.load('sync.js');
  await e.run('syncScene()');
  assert.equal(e.added.length,0);
  assert.equal(e.scene.get('token').metadata[link],keyB);
  await e.run('syncScene()');
  assert.equal(e.added.find(item=>item.metadata[part]==='ca').plainText,'12');
});

test('sincronização acelera com vínculos e acorda quando um token é associado',async()=>{
  const e=extension({items:[token()]});
  e.load('bars.js');e.load('sync.js');
  await e.ready();
  assert.equal(e.requests.length,0);
  assert.deepEqual([...e.timers.values()].map(timer=>timer.delay),[12000]);
  e.scene.get('token').metadata[link]=keyA;
  e.callbacks.get('items')([...e.scene.values()]);
  const [wakeup]=e.timers.values();
  assert.equal(wakeup.delay,100);
  await wakeup.fn();
  assert.ok(e.requests.some(request=>request.options.method==='POST'));
  assert.deepEqual([...e.timers.values()].map(timer=>timer.delay),[1400]);
});

test('Kokusen aparece no token vinculado por um segundo e é descartado para vínculos diferentes',async()=>{
  const e=extension({items:[token(keyA),{...token(keyB),id:'outro'}]});
  e.context.cues={[keyA]:[{id:cueId,at:Date.now()}]};
  e.load('bars.js');e.load('sync.js');
  await e.ready();
  assert.equal(e.broadcasts.length,1);
  const message=e.broadcasts[0];
  assert.deepEqual(Array.from(message.data.tokens),['token']);
  assert.equal(message.options.destination,'REMOTE');
  assert.match(message.data.ref,/^[a-f0-9]{64}$/);
  assert.equal(e.local.size,4);
  assert.ok([...e.local.values()].every(item=>item.name==='Kokusen'&&item.attachedTo==='token'&&item.disableHit));
  assert.ok(e.added.every(item=>item.name!=='Kokusen'));
  const size=[...e.local.values()][0].scale.x;
  [...e.timers.values()].find(timer=>timer.delay===255).fn();
  assert.ok([...e.local.values()][0].scale.x>size);
  await e.run('syncScene()');
  assert.equal(e.broadcasts.length,1);
  [...e.timers.values()].find(timer=>timer.delay===1000).fn();
  assert.equal(e.local.size,0);

  const player=extension({items:[token(keyA),{...token(keyA),id:'oculto',visible:false}],role:'PLAYER',calm:true});
  player.load('bars.js');player.load('sync.js');
  await player.ready();
  const receive=player.callbacks.get(message.channel);
  await receive({...message,connectionId:'jogador-conexao'});
  assert.equal(player.local.size,0);
  await receive({data:{...message.data,tokens:['token','oculto']},connectionId:'mestre-conexao'});
  assert.equal(player.local.size,4);
  assert.deepEqual([...player.timers.values()].map(timer=>timer.delay),[1000]);
  player.callbacks.get('scene')(false);
  assert.equal(player.local.size,0);
  assert.equal(player.requests.length,0);
});

test('Realtime no Owlbear consulta apenas o vínculo afetado e remove o efeito na troca de cena',async()=>{
  const e=extension({items:[token(keyA),{...token(keyB),id:'outro'}],realtime:true});
  e.load('bars.js');e.load('sync.js');
  await e.ready();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(e.channels.length,1);
  const channel=e.channels[0];
  assert.equal(channel.topic,'grimorio-v1:user:mestre');
  assert.equal(channel.options.config.private,true);
  const tick=delay=>[...e.timers.values()].find(timer=>timer.delay===delay).fn();
  await tick(100);
  assert.ok([...e.timers.values()].some(timer=>timer.delay===4000));
  const notify=(key,owlbear)=>channel.receive({payload:{changes:[{kind:'master-sheet',key,owlbear,revision:'r2'}]}});
  const previous=e.requests.length;
  notify(keyA,false);notify('escudo/terceiro/ficha',true);
  assert.equal(e.requests.length,previous);
  assert.ok(![...e.timers.values()].some(timer=>timer.delay===100));
  e.context.cues={[keyB]:[{id:cueId,at:Date.now()}]};
  notify(keyB,true);notify(keyB,true);
  await tick(100);
  assert.equal(e.requests.length,previous+1);
  assert.deepEqual(JSON.parse(e.requests.at(-1).options.body).keys,[keyB]);
  assert.deepEqual(Array.from(e.broadcasts[0].data.tokens),['outro']);
  const scheduled=[...e.timers.keys()];
  notify(keyB,true);
  assert.deepEqual([...e.timers.keys()],scheduled);
  assert.ok([...e.timers.values()].some(timer=>timer.delay===1000));
  e.callbacks.get('scene')(false);
  assert.equal(e.local.size,0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(channel.removed,true);
  notify(keyB,true);
  assert.equal(e.requests.length,previous+1);
  e.callbacks.get('scene')(true);
  await tick(100);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(e.channels.filter(connection=>!connection.removed).length,1);
  assert.equal(e.channels.length,2);
  assert.equal(e.broadcasts.length,1);
});

test('bundles publicados pelo manifesto inicializam o SDK e respeitam o papel de jogador',async()=>{
  for(const name of ['panel.local.js','sync.local.js']){
    const status={},sent=[],listeners=new Map();
    const emit=(id,data)=>listeners.get('message')({origin:'',data:{id,data}});
    const context=vm.createContext({
      URL,URLSearchParams,crypto:globalThis.crypto,location:{search:''},console,
      addEventListener:(event,fn)=>listeners.set(event,fn),setTimeout(){return 1},clearTimeout(){},
      document:{getElementById:()=>status},
      parent:{postMessage({id,nonce}){
        sent.push(id);
        queueMicrotask(()=>emit(id+'_RESPONSE'+nonce,{role:'PLAYER'}));
      }},
      fetch(){throw Error('O bundle do jogador não deve consultar a API.')}
    });
    context.window=context;
    vm.runInContext(read(name),context,{filename:name});
    emit('OBR_READY',{ref:'extensao',userId:'jogador'});
    await new Promise(done=>setImmediate(done));
    assert.deepEqual(sent.filter(id=>id.includes('_GET_')),['OBR_PLAYER_GET_ROLE']);
    if(name.startsWith('panel'))assert.match(status.textContent,/O mestre vincula/);
    else assert.ok(sent.includes('OBR_BROADCAST_SUBSCRIBE'));
  }
});

test('bundle recebe Kokusen pela ponte do SDK e inclui e remove os desenhos locais', {timeout:2500}, async()=>{
  const sent=[],callbacks=new Map(),timers=[];
  const event=cueId,channel='br.grimorio.vida/kokusen-v1';
  const reply=(id,data)=>callbacks.get('message')({origin:'',data:{id,data}});
  const tokenData={...token(keyA),position:{x:230,y:95},scale:{x:1,y:1},rotation:0};
  let resolveArt;
  const art=new Promise(resolve=>{resolveArt=resolve});
  const context=vm.createContext({
    URL,URLSearchParams,TextEncoder,crypto:globalThis.crypto,location:{search:''},console,
    addEventListener:(name,fn)=>callbacks.set(name,fn),clearTimeout(){},
    setTimeout(fn,delay){timers.push({fn,delay});return timers.length},
    parent:{postMessage({id,nonce,data}){
      sent.push({id,data});
      if(!nonce)return;
      const responses={
        OBR_PLAYER_GET_ROLE:{role:'PLAYER'},
        OBR_PARTY_GET_PLAYERS:{players:[{connectionId:'mestre',role:'GM'}]},
        OBR_SCENE_IS_READY:{ready:true},
        OBR_SCENE_ITEMS_GET_ITEMS:{items:[tokenData]},
        OBR_SCENE_ITEMS_GET_ITEM_BOUNDS:{bounds:{center:tokenData.position,width:100,height:100}}
      };
      queueMicrotask(()=>{
        reply(id+'_RESPONSE'+nonce,responses[id]||{});
        if(id==='OBR_SCENE_LOCAL_ADD_ITEMS')resolveArt(data.items);
      });
    }},
    fetch(){throw Error('A animação do jogador não deve consultar a API.')}
  });
  context.window=context;
  vm.runInContext(read('sync.local.js'),context,{filename:'sync.local.js'});
  reply('OBR_READY',{ref:'extensao',userId:'jogador'});
  reply('OBR_BROADCAST_MESSAGE_'+channel,{connectionId:'mestre',
    data:{id:event,at:Date.now(),ref:createHash('sha256').update(keyA).digest('hex'),tokens:['token']}});
  const items=await art;
  assert.equal(items.length,4);
  assert.ok(items.every(item=>item.type==='PATH'&&item.attachedTo==='token'&&item.style.fillOpacity===0));
  assert.ok(items.some(item=>item.style.strokeColor==='#ee405d'));
  assert.deepEqual(items[0].position,tokenData.position);
  await new Promise(done=>setImmediate(done));
  const expiry=timers.find(timer=>timer.delay===1000);
  assert.ok(expiry);
  expiry.fn();
  assert.equal(sent.find(message=>message.id==='OBR_SCENE_LOCAL_DELETE_ITEMS').data.ids.length,4);
  assert.ok(!sent.some(message=>message.id==='OBR_SCENE_ITEMS_ADD_ITEMS'));
});
