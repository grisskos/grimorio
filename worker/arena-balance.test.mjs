import test from 'node:test';
import assert from 'node:assert/strict';
import {runInThisContext} from 'node:vm';
import {arenaBalanceScript} from './arena-balance.mjs';

const rules=runInThisContext('(() => {\n'+arenaBalanceScript+'\nreturn Balance;\n})()');
const fighter=(power,extra={})=>({power,bonus:0,...extra});
const team=(count,power)=>Array.from({length:count},()=>fighter(power));
const odds=(a,b,config)=>rules.calculate({A:a,B:b},config);

test('Arena conserva a curva individual e converte a escala antes dos ajustes',()=>{
  const original=(ea,eb,luck)=>{
    const d=ea-eb,scale=[15,25,42][luck],floor=[.0002,.002,.015][luck];
    return (.5+d/(2*(Math.abs(d)+scale)))*(1-2*floor)+floor;
  };
  for(const luck of [0,1,2]){
    assert.equal(odds(team(1,90),team(1,90),{luck}).p,.5);
    assert.equal(odds(team(1,100),team(1,105),{luck}).p,original(100,150,luck));
    assert.equal(odds(team(1,100),team(1,116),{luck}).p,original(100,260,luck));
  }
  const tool={traits:[{preset:'special-tool'}]};
  assert.equal(odds([fighter(100,tool)],[fighter(105,tool)]).ea,105);
  assert.equal(odds([fighter(100,tool)],[fighter(105,tool)]).eb,155);
  const example=fighter(95,{traits:['technique','special-tool','experience','injury'].map(preset=>({preset}))});
  assert.equal(odds([example],team(1,100)).p,.5);
});

test('Arena aplica pesos a ambos os times, preserva o titular e separa coordenação e bônus coletivos',()=>{
  const five=odds(team(1,105),team(5,90));
  assert.equal(five.ea,150);
  assert.deepEqual(five.teams.B.members.map(m=>m.contribution),[90,27,18,13.5,9]);
  assert.equal(five.eb,157.5);
  assert.equal(odds(team(1,100),team(5,100)).eb,175);
  assert.equal(odds(team(5,90),team(5,90)).p,.5);
  const disorganized=odds(team(5,90),[fighter(116,{traits:[{preset:'experience'}]})],
    {teams:{A:{coordination:'disorganized',modifiers:['support','support']}},balance:{collective:{support:7}}});
  assert.equal(disorganized.teams.A.members[0].contribution,90);
  assert.equal(disorganized.teams.A.collectivePoints,7);
  assert.ok(Math.abs(disorganized.ea-137.5)<1e-10);
  assert.equal(disorganized.eb,265);
  assert.ok(disorganized.p>0&&disorganized.p<.5);
});

test('Arena deduplica características e mantém a seleção manual ao alterar a quantidade de adversários',()=>{
  const challenger=fighter(95,{traits:[{preset:'special-tool'},{preset:'special-tool'},{preset:'area'},{preset:'tool'}],
    temporary:[{preset:'special-tool',value:7},{preset:'terrain'},{preset:'bad-terrain'}]});
  const solo=odds([challenger],team(3,100)).teams.A.members[0];
  const duel=odds([challenger],team(1,100)).teams.A.members[0];
  assert.equal(solo.effective,109);
  assert.equal(duel.effective,109);
  assert.equal(solo.warnings.length,2);
  assert.equal(solo.modifiers.filter(m=>m.label.includes('especial')).length,1);
  assert.equal(odds([challenger,fighter(1)],team(3,100)).ea>=solo.effective,true);
  assert.equal(odds(team(1,95),team(3,100)).teams.A.members[0].effective,95);
  const custom=fighter(100,{traits:[{preset:'special-tool'},{name:'Ferramenta amaldiçoada especial',value:5}]});
  assert.equal(odds([custom],team(1,100)).ea,105);
});

test('Arena aplica o piso uma vez e dá prioridade à trava narrativa',()=>{
  const weak=team(1,1),strong=team(1,99999);
  for(const [mode,p] of [['realistic',.001],['narrative',.01],['cinematic',.03],['miracle',.05],['custom',.074]]){
    const result=odds(weak,strong,{luck:0,narrative:{mode,custom:7.4,factors:{A:['sacrifice','potential']}}});
    assert.ok(Math.abs(result.p-p)<1e-12);
    assert.ok(result.natural<result.p);
    assert.equal(result.applied,true);
    assert.ok(Math.abs(odds(strong,weak,{luck:0,narrative:{mode,custom:7.4}}).p-(1-p))<1e-12);
  }
  const normal=odds(team(1,100),team(1,105));
  assert.equal(odds(team(1,100),team(1,105),{narrative:{mode:'cinematic'}}).p,normal.p);
  for(const [allow,value] of [['A',0],['B',1]]){
    const locked=odds(weak,strong,{allow,narrative:{mode:'custom',custom:30}});
    assert.equal(locked.p,value);assert.equal(locked.applied,false);
  }
});

test('Arena mantém monotonicidade dos pesos e frequências do lote coerentes com as chances',()=>{
  const result=odds(team(1,105),team(5,90)),config={teams:{A:{coordination:'trained'}}};
  for(let power=1;power<=120;power++){
    const roster=[fighter(power,{bonus:-30}),fighter(92),fighter(80)];
    const raised=[fighter(power+1,{bonus:-30}),...roster.slice(1)];
    const inside=odds(roster,team(3,90),config);
    assert.ok(odds(raised,team(3,90),config).p>=inside.p);
    assert.ok(odds([...roster,fighter(1,{bonus:-30})],team(3,90),config).p>=inside.p);
    assert.equal(inside.p + (1-inside.p),1);
  }
  const balance=rules.settings({weights:[100,20,80,30,100]});
  assert.deepEqual(balance.weights,[100,20,20,20,20]);
  let seed=270;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const trials=100000,[a,b]=rules.batch(result.p,trials,random);
  assert.equal(a+b,trials);
  assert.ok(Math.abs(a/trials-result.p)<.006);
});
