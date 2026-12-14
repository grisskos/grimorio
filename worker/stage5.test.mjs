import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const local=path=>readFileSync(new URL('../public/'+path,import.meta.url),'utf8');

function sheet(){
  const nodes=new Map(),listeners=new Map();
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{innerHTML:'',dataset:{},addEventListener(){},setAttribute(){}});
    return nodes.get(id);
  };
  const context=vm.createContext({
    document:{
      documentElement:node('html'),querySelector:node,querySelectorAll:()=>[],
      addEventListener(type,listener){listeners.set(type,[...listeners.get(type)||[],listener])}
    },
    localStorage:{getItem:()=>null},location:{hash:''},crypto:globalThis.crypto,structuredClone,
    addEventListener(){},setInterval(){},setTimeout(){},clearTimeout(){},matchMedia:()=>({matches:true}),
    syncLabel:'Salvo na conta'
  });
  context.window=context;
  const run=source=>vm.runInContext(source,context);
  for(const [,file] of local('index.html').matchAll(/<script defer src="([^"]+)"/g)){
    if(!file.startsWith('https:')&&file!=='auth.js'&&file!=='account.js')
      vm.runInContext(local(file),context,{filename:file});
  }
  run('const actor=fresh();state={sheets:[actor],active:actor.id};');
  return {run,node,clickLevel(step){
    const target={closest:selector=>selector==='[data-act]'?{dataset:{act:'level',v:String(step)}}:null};
    for(const listener of listeners.get('click'))listener({target});
  }};
}

test('Fragilizado zera RD de escudo, buff e ajuste, e recuperar a alma restaura os efeitos',()=>{
  const {run,node}=sheet();
  run(`
    actor.gear=[{type:'escudo',shield:'leve',name:'Escudo',equipped:true}];
    actor.buffs=[{id:'buff',name:'Proteção',active:true,effects:[{t:'rd',v:3}]}];
    actor.ext={rd:2};
    const shieldBase=shieldStats(actor.gear[0]).rd;
    const rdBase=liveResources(actor).rd;
  `);
  assert.equal(run('rdBase'),run('shieldBase+5'));
  run("actor.soulDamage=liveResources(actor).soul-1;render()");
  assert.equal(run('liveResources(actor).rd'),0);
  assert.equal(run('liveResources(actor).shieldRd'),0);
  assert.match(node('#main').innerHTML,/Redução de dano<\/span><b>0<\/b>/);
  assert.match(run('wornPanel(actor)'),/RD 0/);
  assert.ok(run("!buffTotals(actor).some(t=>t.includes('Redução de dano'))"));
  assert.equal(run('actor.buffs[0].active'),true);
  run("applyRes(actor,'soul','set',liveResources(actor).soul)");
  assert.equal(run('liveResources(actor).rd'),run('rdBase'));
});

test('sobrecarga aplica CA e penalidade de movimento só acima da capacidade',()=>{
  const {run}=sheet();
  run("const defense=liveResources(actor).defense;actor.gear=[{name:'Carga',slots:8,qty:1}];");
  assert.equal(run('liveResources(actor).defense'),run('defense'));
  assert.equal(run('liveResources(actor).movementPenalty'),0);
  assert.equal(run('liveResources(actor).movement'),9);
  run('actor.gear[0].slots=8.5');
  assert.equal(run('liveResources(actor).defense'),run('defense-5'));
  assert.equal(run('liveResources(actor).movementPenalty'),4.5);
  assert.equal(run('liveResources(actor).movement'),4.5);
  assert.match(run('loadPanel(actor)'),/Deslocamento<\/dt><dd>4,5 m/);
  assert.match(run('loadPanel(actor)'),/data-load="heavy"[\s\S]*Penalidade de CA<\/dt><dd>-5/);
  assert.match(run('conditionsHtml(actor)'),/−5 na Defesa e −4,5 m/);
  assert.equal(run('summary(actor).ca'),run('defense-5'));
  run('actor.gear[0].carried=false');
  assert.equal(run('liveResources(actor).movementPenalty'),0);
  assert.equal(run('liveResources(actor).defense'),run('defense'));
});

test('deslocamento aplica apenas bônus permanentes elegíveis e equipamento vestido',()=>{
  const {run}=sheet();
  run(`
    actor.level=16;actor.origin='Feto Amaldiçoado Híbrido';
    actor.abilities=['lutador-seja-agua','fisico-aperfeicoado'];
    actor.choices={'fisico-aperfeicoado':['Deslocamento +4,5 m']};
    actor.gear=[{type:'armadura',equipped:true,enchant:['Propulsor'],slots:9}];
  `);
  assert.equal(run('liveResources(actor).movement'),15);
  run('actor.gear[0].equipped=false;actor.level=11');
  assert.equal(run('liveResources(actor).movement'),9);
  run("actor.origin='Inato'");
  assert.equal(run('liveResources(actor).movement'),4.5);
  run("actor.className='Restringido';actor.origin='Restringido';actor.abilities=[];actor.gear=[]");
  assert.equal(run('liveResources(actor).movement'),15);
});

test('custos de feitiço aplicam metade arredondada para cima, descontos e piso por nível',()=>{
  const {run}=sheet();
  assert.equal(run('spellCost(actor,2,true)'),4);
  run("actor.className='Especialista em Técnica';actor.level=20");
  assert.equal(run('spellCost(actor,2,false)'),3);
  assert.equal(run('spellCost(actor,4,false)'),12);
  run("actor.choices={'especialista-em-tecnica-foco-amaldicoado':['Economia']}");
  assert.equal(run('spellCost(actor,2,false)'),1);
  assert.equal(run('spellCost(actor,3,true)'),1);
  assert.equal(run('spellCost(actor,3,false)'),2);
  assert.equal(run('spellCost(actor,4,true)'),9);
  assert.equal(run('spellCost(actor,1,true)'),1);
  assert.equal(run('spellCost(actor,0,true)'),0);
  run('actor.soulDamage=liveResources(actor).soul-1');
  assert.match(run("spellRow(actor,{id:'x',name:'Feitiço',level:3,signature:true},soulState(actor))"),/1 \+ 5 alma = 6 PE/);
  run('actor.level=10');
  assert.equal(run('spellCost(actor,3,true)'),5);
  run("actor.choices['especialista-em-tecnica-foco-amaldicoado']=['Refino','Economia']");
  assert.equal(run('spellCost(actor,3,true)'),7);
});

test('feitiços seguem o acesso da tabela, com a antecipação do Especialista em Técnica',()=>{
  const {run}=sheet();
  for(const [level,access] of [[1,1],[4,1],[5,2],[8,2],[9,3],[12,3],[13,4],[16,4],[17,5],[20,5]]){
    run('actor.level='+level);
    assert.equal(run('spellAccess(actor)'),access);
  }
  run("actor.className='Especialista em Técnica'");
  for(const [level,access] of [[3,1],[4,2],[7,3],[11,4],[15,5]]){
    run('actor.level='+level);
    assert.equal(run('spellAccess(actor)'),access);
  }
});

test('ficha e Escudo classificam os mesmos estados, inclusive quando PV máximos chegam a zero',()=>{
  const {run}=sheet();
  run('actor.attrs.CON=10;actor.soulAdjust=8;');
  for(const [current,label] of [[20,'Alma estável'],[15,'Alma danificada'],[10,'Alma danificada'],[5,'Alma instável'],[4,'Alma crítica'],[0,'Alma destruída']]){
    run('actor.soulDamage=20-'+current);
    assert.equal(run('soulState(actor).label'),label);
    if(current!==20)assert.ok(run('gmTags(summary(actor))').includes(label));
  }
  run('actor.soulWound=12');
  assert.equal(run('liveResources(actor).pv'),0);
  assert.equal(run('lifeState(actor).key'),'portas');
  assert.match(run('gmTags(summary(actor))'),/Portas da morte/);
});

test('Machucado começa na metade, mas Sobrevivente só é sinalizado abaixo dela',()=>{
  const {run}=sheet();
  run("actor.abilities=['lutador-sobrevivente'];actor.damage=6");
  assert.equal(run('lifeState(actor).key'),'machucado');
  assert.doesNotMatch(run('conditionsHtml(actor)'),/Sobrevivente/);
  run('actor.damage=7');
  assert.match(run('conditionsHtml(actor)'),/Sobrevivente/);
  run('actor.damage=12');
  assert.doesNotMatch(run('conditionsHtml(actor)'),/Sobrevivente/);
});

test('fichas legadas com números em texto continuam calculando recursos e níveis aritmeticamente',()=>{
  const {run,clickLevel}=sheet();
  run("actor.soulAdjust='8';actor.soulDamage='2';actor.soulWound='2';actor.damage='2';actor.spent='1';");
  assert.equal(run('liveResources(actor).soul'),20);
  run("applyRes(actor,'soul','sub',1)");
  assert.equal(run('actor.soulDamage'),3);
  assert.equal(run('actor.soulWound'),3);
  run("applyRes(actor,'pv','sub',1);applyRes(actor,'pe','sub',1);");
  assert.equal(run('actor.damage'),3);
  assert.equal(run('actor.spent'),2);
  run("actor.level='3';");
  assert.equal(run('summary(actor).level'),3);
  clickLevel(1);
  assert.equal(run('actor.level'),4);
  run('delete actor.damage;delete actor.spent;');
  assert.equal(run('summary(actor).pv.value'),run('liveResources(actor).pv'));
  assert.equal(run('summary(actor).pe.value'),run('liveResources(actor).pe'));
});

test('totais de buffs exibem texto de registros legados com escape HTML',()=>{
  const {run}=sheet();
  assert.match(run("effectLabel(actor,{t:'attr',k:'FOR',v:'<texto>'})"),/&lt;texto&gt;/);
  run("actor.buffs=[{active:true,effects:[{t:'<rótulo>',v:1}]}]");
  assert.match(run('buffTotals(actor).join()'),/&lt;rótulo&gt;/);
});

test('temporários autorizados a acumular excedem o máximo sem virar PV normais',()=>{
  const {run}=sheet();
  run("applyRes(actor,'pv','temp',10);");
  assert.equal(run("tempOf(actor,'pv')"),6);
  run("applyRes(actor,'pv','temp',15,{stack:true});");
  assert.equal(run('summary(actor).pv.temp'),21);
  assert.equal(run('summary(actor).pv.value'),12);
  run("applyRes(actor,'pv','sub',20);");
  assert.equal(run('summary(actor).pv.temp'),1);
  assert.equal(run('summary(actor).pv.value'),12);
});
