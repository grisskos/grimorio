import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {build} from 'esbuild';
import worker from './index.mjs';
import {omitUnchangedBookCovers} from '../public/skill-book-covers.mjs';

const local = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
const sheet = {
  id:'personagem-1', name:'Personagem & companhia', kind:'Feiticeiro',
  level:10, origin:'Inato', className:'Lutador', attrs:{FOR:12, DES:10, CON:10, INT:10, SAB:10, PRE:10},
  aptitudes:{AU:1}, trained:{Atletismo:1}, abilities:[], custom:[], oficios:['',''],
  history:[{name:'Atletismo', expr:'1d20 [15] + 8', total:23, face:15, sides:20}],
  gear:[{id:'arma', name:'Arma', type:'arma', qty:1, slots:1, unique:[{name:'Nome',text:'Descrição'}]}],
  multi:[{cls:'Controlador',level:3}], buffs:[{id:'buff',name:'Buff',active:true,effects:[{t:'damage',v:'1d4'}]}],
  martial:{name:'Estilo',techniques:[{id:'marcial',name:'Ataque',level:1,effects:['condicao'],conditions:{Fraca:'Descrição'}}]},
  summons:[{id:'invocacao',name:'Invocação',grade:0,skills:['Atletismo'],items:[{id:'acao',name:'Ataque'}]}],
  notes:'Texto literal <ênfase> & "aspas"', damage:0, spent:0
};
const payload = () => ({
  sheet:structuredClone(sheet), portrait:'data:image/webp;base64,YQ==', revision:null,
  summary:{id:sheet.id, name:sheet.name, level:10, ca:15, pv:{value:10,max:20}, history:sheet.history}
});
const key = 'escudo/jogador/'+sheet.id;
const domain = 'https://grimorio.test';

function withWorker(t) {
  const store = new Map();
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (url, {headers}) => {
    assert.equal(url.origin, 'https://auth.test');
    assert.equal(url.pathname, '/auth/v1/user');
    const user = headers.authorization.slice(7);
    if (!['mestre','jogador','outra-conta'].includes(user)) return new Response(null,{status:401});
    return Response.json({id:user,email:user+'@example.test'});
  });
  const env = {
    SUPABASE_URL:'https://auth.test', SUPABASE_PUBLISHABLE_KEY:'teste', GM_USER_ID:'mestre',
    BUCKET:{
      get:async k=>store.get(k), head:async k=>store.get(k),
      put:async (k, json, options)=>{
        const old=store.get(k), condition=options?.onlyIf;
        if (condition?.etagMatches && condition.etagMatches!==old?.etag) return null;
        if (condition?.etagDoesNotMatch==='*' && old) return null;
        const obj={etag:String(++writes), json:async()=>JSON.parse(json), customMetadata:options?.customMetadata};
        store.set(k,obj);
        return obj;
      },
      list:async ({prefix})=>({objects:[...store].filter(([k])=>k.startsWith(prefix)).map(([key,value])=>({...value,key}))})
    }
  };
  return {
    get writes(){return writes},
    request(path, {method='GET', user='jogador', body, contentType='application/json', origin=domain, account=user, authenticated=true}={}) {
      const headers={'content-type':contentType,origin,'X-Grimorio-Account':account};
      if(authenticated)headers.authorization='Bearer '+user;
      return worker.fetch(new Request(domain+path,{method,headers,body}),env);
    }
  };
}

test('capas de habilidades permanecem na revisão da ficha e só são reenviadas quando mudam',async t=>{
  const api=withWorker(t),data=payload(),original='data:image/webp;base64,YQ==',replacement='data:image/webp;base64,Yg==';
  data.sheet.techniques=[{id:'vento',name:'Vento',bookSymbol:'wind',themeColor:'#000000',bookCover:original,spells:[],
    maximumSpell:{id:'corte',name:'Corte',themeColor:'#FFFFFF',bookCover:original}}];
  data.sheet.domains=[{id:'barreira',name:'Barreira',bookCover:original}];
  data.sheet.martial.bookCover=original;
  const put=(content,user='jogador',master=false)=>api.request(master?'/api/master/sheet':'/api/characters',{
    method:'PUT',body:JSON.stringify({...content,...(master?{key}:{})}),user
  });
  const created=await put(data);assert.equal(created.status,200);
  const first=(await created.json()).revision;
  const confirm=async()=>{
    const read=await api.request('/api/characters?id='+data.sheet.id);
    return (await read.json()).record;
  };
  const edited=structuredClone(data.sheet);
  edited.techniques[0].maximumSpell.bookCover=replacement;
  delete edited.domains[0].bookCover;
  const content=omitUnchangedBookCovers(edited,data.sheet);
  assert.equal(content.retainedBookCovers.length,2);
  assert.equal(JSON.stringify(content).includes(original),false);
  assert.equal(JSON.stringify(content).includes(replacement),true);
  assert.equal((await put({...data,...content,revision:'antiga'})).status,409);
  const invalid={...content,retainedBookCovers:[...content.retainedBookCovers,'["primary","domain","de-outra-ficha"]']};
  assert.equal((await put({...data,...invalid,revision:first})).status,400);
  assert.equal((await put({...data,...content,revision:first})).status,200);
  const saved=await confirm();
  assert.equal(saved.sheet.techniques[0].bookCover,original);
  assert.equal(saved.sheet.techniques[0].maximumSpell.bookCover,replacement);
  assert.equal(saved.sheet.domains[0].bookCover,undefined);
  const master=omitUnchangedBookCovers({...saved.sheet,notes:'Alteração do mestre'},saved.sheet);
  assert.equal((await put({...data,...master,revision:saved.revision},'outra-conta',true)).status,403);
  assert.equal((await put({...data,...master,revision:saved.revision},'mestre',true)).status,200);
  assert.equal((await confirm()).sheet.martial.bookCover,original);
});

test('capas de fichas com núcleos acompanham o núcleo mesmo na troca da ficha ativa',()=>{
  const first='data:image/webp;base64,YQ==',second='data:image/webp;base64,Yg==';
  const old={techniques:[{id:'repetida',bookCover:first}],cores:{second:{techniques:[{id:'repetida',bookCover:second}]}}};
  const next={coreId:'second',techniques:[{id:'repetida',bookCover:second}],cores:{primary:{techniques:[{id:'repetida',bookCover:first}]}}};
  const payload=omitUnchangedBookCovers(next,old);
  assert.equal(payload.retainedBookCovers.length,2);
  assert.equal(payload.sheet.techniques[0].bookCover,null);
  assert.equal(payload.sheet.cores.primary.techniques[0].bookCover,null);
  assert.equal(next.techniques[0].bookCover,second);
});

test('Arena fica privada, carrega sem cartas padrão e conserva retratos legados quando solicitados', async t=>{
  const api=withWorker(t),path='/api/master/arena';
  for(const [options,status] of [
    [{authenticated:false},401],[{user:'outra-conta'},403],[{user:'mestre',method:'POST'},405]
  ]){
    const response=await api.request(path,options);
    assert.equal(response.status,status);
    assert.doesNotMatch(await response.text(),/Simulador de confrontos|data:image/);
  }
  const response=await api.request(path,{user:'mestre'});
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-type'),/^text\/html/);
  assert.equal(response.headers.get('cache-control'),'private, no-store');
  const html=await response.text(),script=html.match(/<script>([\s\S]+)<\/script>/)[1];
  assert.match(html,/Simulador de confrontos/);
  assert.doesNotMatch(html,/data:image\/webp;base64,|Nitro|Perséfone|Lucius/);
  const legacyPath=path+'?legacyPortrait=persefone&legacyPortrait=desconhecido';
  assert.equal((await api.request(legacyPath)).status,403);
  const legacy=await (await api.request(legacyPath,{user:'mestre'})).text();
  assert.equal((legacy.match(/<img data-legacy-portrait=/g)||[]).length,1);
  assert.match(legacy,/<img data-legacy-portrait="persefone" src="data:image\/webp;base64,/);
  assert.equal(api.writes,0);
  const hash='sha256-'+createHash('sha256').update(script).digest('base64');
  assert.ok(html.includes(hash));
  const policies=local('public/_headers').split(/\r?\n/).filter(line=>line.includes('Content-Security-Policy'));
  assert.equal(policies.filter(line=>line.includes(hash)).length,1);
  assert.ok(local('public/_headers').split('/mestre/arena/')[1].includes(hash));
  assert.match(local('public/gm-dashboard.js'),/href="\/mestre\/arena\/" target="_blank"/);
  assert.doesNotMatch(local('public/mestre/arena/index.html'),/src="\/(?:account|combat-tracker|gm)\.js"/);
});

test('CSP da Arena autoriza o script emitido pelo Worker empacotado', async ()=>{
  const entry=new URL('./arena.mjs',import.meta.url).href;
  const arenaModules={name:'arena-test-modules',setup(plugin){
    plugin.onResolve({filter:/\.mjs$/},args=>({
      path:new URL(args.path,args.importer||entry).href,namespace:'arena-test'
    }));
    plugin.onLoad({filter:/.*/,namespace:'arena-test'},args=>({contents:readFileSync(new URL(args.path),'utf8')}));
  }};
  const parentPolicy=local('public/_headers').split('/mestre/arena/')[1].split(/\r?\n/)[1];
  for(const minify of [false,true]){
    const compiled=await build({entryPoints:[entry],bundle:true,format:'esm',target:'es2022',
      write:false,minify,plugins:[arenaModules]});
    const moduleUrl='data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64');
    const {masterArena}=await import(moduleUrl);
    const html=await masterArena(new URLSearchParams()).text();
    const script=html.match(/<script>([\s\S]+)<\/script>/)[1];
    const hash="'sha256-"+createHash('sha256').update(script).digest('base64')+"'";
    assert.ok(html.includes('script-src '+hash));
    assert.ok(parentPolicy.includes(hash));
  }
});

test('Arena preserva as probabilidades, a trava narrativa e o histórico do pacote', async t=>{
  const api=withWorker(t),response=await api.request('/api/master/arena',{user:'mestre'});
  const html=await response.text(),script=html.match(/<script>([\s\S]+)<\/script>/)[1];
  function element(){
    return {value:'',style:{},dataset:{},children:[],setAttribute(key,value){this[key]=value},removeAttribute(){delete this.src},
      get firstElementChild(){return this.children[0]},
      append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children}};
  }
  function browser(saved=null,reduce=true,history=null){
    const nodes=new Map(),messages=[],timers=new Map(),listeners=[];
    let rolls=0;
    const document={createElement:element,documentElement:element(),getElementById(id){
      if(!nodes.has(id))nodes.set(id,element());
      return nodes.get(id);
    }};
    document.getElementById('portraits').content={querySelectorAll:()=>[]};
    const parent={postMessage:message=>messages.push(message)};
    class ResizeObserver{observe(){}}
    const math=Object.create(Math);math.random=()=>{rolls++;return .25};
    vm.runInNewContext(script,{document,parent,ResizeObserver,Math:math,
      setTimeout(fn,delay){timers.set(delay,fn);return delay},clearTimeout(id){timers.delete(id)},
      window:{matchMedia:()=>({matches:reduce}),addEventListener(event,load){
      if(event==='message')listeners.push(load);
    }}});
    const emit=(type,payload,source=parent)=>listeners.forEach(load=>load({source,data:{type,...payload}}));
    emit('grimorio-arena:load',{},{});
    emit('grimorio-arena:load',{state:saved,dark:true,history});
    assert.equal(document.documentElement.dataset.theme,'dark');
    emit('grimorio-arena:theme',{dark:false});
    assert.equal(document.documentElement.dataset.theme,undefined);
    return {at:document.getElementById,messages,timers,rolls:()=>rolls,emit};
  }
  const {at,messages}=browser();
  const latest=()=>JSON.parse(messages.findLast(message=>message.type==='grimorio-arena:save').state);
  const archive=()=>messages.findLast(message=>message.type==='grimorio-arena:history').history;
  assert.equal(at('Anamecard').textContent,'Sem nome');
  assert.equal(at('Bname').value,'');
  assert.equal(at('Aimg').hidden,true);
  assert.equal(at('ap').textContent,'50.0%');
  for(const [field,value] of [['Aname','Atacante'],['Bname','Defensora'],['Apower',100],['Bpower',105]]){
    at(field).value=String(value);at(field).oninput();
  }
  assert.equal(at('ap').textContent,'16.8%');
  assert.equal(at('Apowerblock').dataset.tier,'limit');
  assert.equal(at('Bpowerblock').dataset.tier,'rupture');
  assert.match(at('math').textContent,/100 × 150/);
  at('allow').value='B';at('allow').oninput();
  assert.match(at('favorite').textContent,/Defensora não pode vencer/);
  at('fight').onclick();
  at('batch').onclick();
  assert.match(at('batchout').textContent,/Atacante: 1000 vitórias/);
  assert.equal(at('batch-chart').children.length,2);
  assert.equal(at('batch-chart').children[0].children[2].textContent,'Diferença de 0,0 p.p.');
  assert.equal(archive().records[0].winner,'Atacante');
  assert.equal(archive().records[0].chance,'100.0%');
  assert.equal(archive().records[0].setup.fighters.A.power,100);
  at('swap').onclick();
  const saved=latest();
  assert.equal(saved.allow,'A');
  assert.equal(saved.fighters.A.name,'Defensora');
  saved.fighters.A.img='data:image/jpeg;base64,YQ==';
  const reopened=browser(JSON.stringify(saved),true,archive());
  assert.equal(reopened.at('Anamecard').textContent,'Defensora');
  assert.equal(reopened.at('Aimg').src,'data:image/jpeg;base64,YQ==');
  assert.equal(reopened.at('history').children[0].children[0].children[0].children[0].children[0].textContent,'Atacante');
  assert.equal(reopened.at('history').children[0].dataset.victory,'inevitable');
  const legacy=browser(JSON.stringify({history:[{winner:'Antigo',loser:'Rival',chance:'12.0%',beats:['Relato preservado.']}]}));
  assert.equal(legacy.at('history').children[0].dataset.victory,'upset');
  assert.equal(reopened.at('export').disabled,false);
  assert.ok(reopened.messages.some(message=>message.type==='grimorio-arena:ready'));
  assert.ok(reopened.messages.every(message=>message.type!=='grimorio-arena:save'));
  at('reset').onclick();
  assert.equal(latest().fighters.A.name,'');
  assert.equal(archive().records[0].winner,'Atacante');
  const animated=browser(null,false);
  animated.at('fight').onclick();
  animated.at('fight').onclick();
  assert.equal(animated.rolls(),1);
  assert.equal(animated.at('board').dataset.screen,'clash');
  assert.equal(animated.timers.size,1);
  animated.at('skip').onclick();
  assert.equal(animated.rolls(),1);
  assert.equal(animated.at('board').dataset.screen,'victory');
  assert.equal(animated.at('report').dataset.victory,'balanced');
  assert.equal(animated.timers.size,0);
  animated.at('back').onclick();animated.at('presentation').onclick();
  assert.equal(animated.at('board').dataset.presentation,'true');
  animated.emit('grimorio-arena:exit-presentation',{});
  assert.equal(animated.at('board').dataset.presentation,'false');
  const catalog=browser();catalog.at('catalog').open=true;catalog.at('catalog').ontoggle();
  const request=catalog.messages.at(-1);
  assert.equal(request.operation,'list');
  const entry={id:'a',name:'Sirius',rank:'Veterano',power:92,bonus:15,desc:'',campaign:'Mesa',favorite:true};
  catalog.emit('grimorio-arena:catalog-result',{request:request.request,entries:[entry]});
  await Promise.resolve();
  catalog.at('catalog-list').children[0].children[1].children[0].onclick();
  assert.equal(catalog.at('Anamecard').textContent,'Sirius');
  catalog.at('Aname').value='Mudança temporária';catalog.at('Aname').oninput();
  assert.equal(entry.name,'Sirius');
  assert.equal(catalog.at('catalog-list').children[0].children[0].children[1].children[0].textContent,'Sirius');
  const group=browser();
  group.at('Apower').value='105';group.at('Apower').oninput();
  for(let i=0;i<4;i++){
    group.at('Badd').onclick();
    group.at('Bname').value='Aliado '+(i+1);group.at('Bname').oninput();
  }
  assert.equal(group.at('Badd').disabled,true);
  assert.match(group.at('math').textContent,/150 × 157,5/);
  assert.equal(group.at('Broster').children.length,4);
  group.at('fight').onclick();
  const teamRecord=group.messages.findLast(message=>message.type==='grimorio-arena:history').history;
  assert.equal(teamRecord.records[0].setup.reserves.B.length,4);
  assert.equal(teamRecord.records[0].layered,true);
  assert.equal(group.at('victory-breakdown').hidden,false);
  group.at('back').onclick();group.at('Bkick').onclick();
  assert.equal(group.at('Broster').children.length,3);
  assert.equal(group.at('Badd').disabled,false);
});

test('favoritos usam o mesmo documento revisado da ficha e continuam opcionais nos dados antigos',async t=>{
  const api=withWorker(t),data=payload();
  const old=await api.request('/api/characters',{method:'PUT',body:JSON.stringify(data)});
  assert.equal(old.status,200);
  data.revision=(await old.json()).revision;
  const refs=['origem-regra:Inato:1','especialista-em-combate-assumir-postura','minha-habilidade'];
  data.sheet.abilityFavorites=refs;
  const saved=await api.request('/api/characters',{method:'PUT',body:JSON.stringify(data)});
  assert.equal(saved.status,200);
  const reader=await api.request('/api/characters?id='+data.sheet.id);
  assert.deepEqual((await reader.json()).record.sheet.abilityFavorites,refs);
  const admin=await api.request('/api/master/sheet?key='+key,{user:'mestre'});
  assert.deepEqual((await admin.json()).sheet.abilityFavorites,refs);
  data.revision=(await saved.json()).revision;
  data.sheet.abilityFavorites=['repetida','repetida'];
  const invalid=await api.request('/api/characters',{method:'PUT',body:JSON.stringify(data)});
  assert.equal(invalid.status,400);
});

test('jogador e mestre gravam e leem ficha atual e técnica legada sem alterar os dados', async t=>{
  const api=withWorker(t), current=payload();
  current.sheet.techniques=[{id:'tecnica',name:'Atual',spells:[{id:'feitiço',name:'Feitiço',level:1,attack:{hit:'1d4',damage:'2d6'}}]}];
  let r=await api.request('/api/characters',{method:'PUT',body:JSON.stringify(current),contentType:'application/json; charset=utf-8'});
  assert.equal(r.status,200);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  const {revision}=await r.json();
  r=await api.request('/api/characters?id='+sheet.id);
  assert.deepEqual((await r.json()).record.sheet,current.sheet);
  r=await api.request('/api/master/sheet?key='+key,{user:'mestre'});
  assert.equal((await r.json()).portrait,current.portrait);
  const legacy=payload();
  legacy.sheet.technique='Legada';
  legacy.sheet.spells=[{id:'antigo',name:'Feitiço antigo',level:'1',cost:'2'}];
  legacy.revision=revision;
  r=await api.request('/api/master/sheet',{user:'mestre',method:'PUT',body:JSON.stringify({...legacy,key})});
  assert.equal(r.status,200);
  r=await api.request('/api/characters');
  assert.deepEqual((await r.json()).records[0].sheet,legacy.sheet);
  r=await api.request('/api/master',{user:'mestre'});
  assert.equal((await r.json()).sheets[0].pv.value,10);
});

test('as duas rotas de gravação recusam formas inválidas antes de escrever', async t=>{
  const api=withWorker(t);
  for(const modify of [
    p=>p.sheet.attrs=[],
    p=>p.sheet.history[0].total='texto',
    p=>p.sheet.history[0].face={valor:20},
    p=>p.sheet.techniques=[{spells:{}}],
    p=>p.sheet.buffs=[{effects:[null]}],
    p=>p.sheet.custom=[null],
    p=>p.summary.id='diferente',
    p=>p.portrait='data:image/svg+xml;base64,YQ==',
    p=>p.sheet.ext=JSON.parse('{"__proto__":{}}'),
    p=>p.revision=''
  ]){
    const body=payload();
    modify(body);
    for(const [path,user] of [['/api/characters','jogador'],['/api/master/sheet','mestre']]){
      const candidate=path.endsWith('/sheet')?{...body,key,revision:body.revision??'1'}:body;
      assert.equal((await api.request(path,{user,method:'PUT',body:JSON.stringify(candidate)})).status,400);
    }
  }
  assert.equal(api.writes,0);
});

test('limita bytes UTF-8, rejeita JSON inválido e exige autorização e origem nas escritas', async t=>{
  const api=withWorker(t), body=JSON.stringify(payload()), path='/api/characters', method='PUT';
  assert.equal((await api.request(path,{method,body:'{"incompleto":'})).status,400);
  assert.equal((await api.request(path,{method,body,contentType:'application/jsonp'})).status,415);
  assert.equal((await api.request(path,{method,body:'"'+ 'é'.repeat(2000000)+'"'})).status,413);
  assert.equal((await api.request(path,{method,body,authenticated:false})).status,401);
  assert.equal((await api.request(path,{method,body,origin:'https://outro.test'})).status,403);
  assert.equal((await api.request(path,{method,body,account:'outra-conta'})).status,403);
  assert.equal((await api.request('/api/master',{user:'jogador'})).status,403);
  assert.equal((await api.request('/api/characters?id='+sheet.id,{user:'outra-conta'})).status,404);
  assert.equal(api.writes,0);
});

test('histórico e retrato vindos de registros antigos são tratados como texto e imagem raster', ()=>{
  const node={};
  const context=vm.createContext({
    document:{querySelector:()=>node,querySelectorAll:()=>[],addEventListener(){}},
    crypto:globalThis.crypto,gmEdit:null,setInterval(){},seal:'',card:null
  });
  node.addEventListener=()=>{};
  for(const file of ['icons','app','roll-history','portrait','gm'])vm.runInContext(local('public/'+file+'.js'),context,{filename:file+'.js'});
  const html=vm.runInContext('rollHistory({history:[{name:"A & B",expr:"15 + 8",face:"<marca>",total:"<marca>"}]})',context);
  assert.ok(html.includes('A &amp; B'));
  assert.match(html, /<b class="roll-entry-total[^\"]*">&lt;marca&gt;<\/b>/);
  assert.ok(!html.includes('<time'));
  assert.ok(!html.includes('<marca>'));
  assert.ok(vm.runInContext('gmThumb({thumb:"data:image/svg+xml;base64,YQ=="})',context).includes('class="sigil"'));
  assert.ok(vm.runInContext('gmThumb({thumb:"data:image/webp;base64,YQ=="})',context).includes('<img src="data:image/webp;'));
});

test('CSP da ficha autoriza tema inicial e mantém as entradas do Owlbear separadas', ()=>{
  const html=local('public/index.html'), headers=local('public/_headers');
  const inline=html.match(/<script>(.*?)<\/script>/s)[1];
  const hash=createHash('sha256').update(inline).digest('base64');
  const [main,owlbear]=headers.split('/owlbear/*');
  assert.equal(main.split("'sha256-"+hash+"'").length,3);
  for(const policy of main.match(/Content-Security-Policy: .+/g)){
    assert.ok(!policy.split(';').find(part=>part.includes('script-src')).includes("'unsafe-inline'"));
    assert.match(policy,/worker-src .*blob:/);
  }
  assert.match(owlbear,/Access-Control-Allow-Origin: \*/);
});

test('scripts da ficha renderizam as páginas principais com dados válidos', ()=>{
  const nodes=new Map();
  const node=key=>{
    if(!nodes.has(key))nodes.set(key,{innerHTML:'',dataset:{},addEventListener(){},setAttribute(){},querySelector:node});
    return nodes.get(key);
  };
  const context=vm.createContext({
    document:{querySelector:node, querySelectorAll:()=>[], addEventListener(){}, documentElement:node('html')},
    localStorage:{getItem:()=>null}, location:{hash:''}, crypto:globalThis.crypto, structuredClone,
    addEventListener(){}, setInterval(){}, setTimeout(){}, matchMedia:()=>({matches:true}), account:'teste',syncLabel:'Salvo na conta'
  });
  context.window=context;
  for(const [,file] of local('public/index.html').matchAll(/<script defer src="([^"]+)"/g)){
    if(!file.startsWith('https:') && file!=='auth.js' && file!=='account.js')
      vm.runInContext(local('public/'+file),context,{filename:file});
  }
  context.fixture=structuredClone(sheet);
  vm.runInContext("state={sheets:[fixture],active:fixture.id};fixture.house={martialAll:true};fixture.technique='Técnica legada';render()",context);
  assert.match(node('#main').innerHTML,/Atletismo/);
  assert.match(node('#main').innerHTML,/Personagem &amp; companhia/);
  for(const [route, expected] of [
    ['#equipamentos','Arma'],['#tecnica','Técnica legada'],['#marcial','Estilo'],['#invocacoes','Invocação']
  ]){
    context.location.hash=route;
    vm.runInContext('render()',context);
    assert.ok(node('#main').innerHTML.includes(expected),route);
  }
  assert.equal(vm.runInContext('Rules.classLevels(fixture).Controlador',context),3);
  assert.equal(vm.runInContext("applyRes(fixture,'pv','temp',3);applyRes(fixture,'pv','sub',5);fixture.damage",context),2);
});
