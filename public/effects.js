/* Estados automáticos da ficha.
   - Machucado: metade dos PV ou menos (marcador da ficha; o livro não dá penalidade para isso).
   - Estados da alma (Livro de Regras, p. 312): Danificada (< 75%), Instável (< 50%) e Crítica (< 25%).
   - Uniforme e escudo equipados (p. 140–141 e 155–160): Defesa, RD e penalidade em perícias de Destreza. */
const lifeKey=(cur,max)=>cur<=0?'portas':cur<=max/2?'machucado':'';
function lifeState(a,r=liveResources(a)){
  const cur=resCurrent(a,'pv',r);return {cur,max:r.pv,key:a.deathSaves?.dead?'morto':lifeKey(cur,r.pv)};
}
const fixedSoulBase=100;
function soulBounds(a,base){
  const max=Math.max(0,base-(Number(a.soulMaxLoss)||0));
  return {max,value:clamp(max-(Number(a.soulDamage)||0),0,max)};
}
function legendarySoulEffects(a){
  const effects=[];
  for(const id of new Set(a.abilities||[])){
    const ability=abilityById(id);
    if(!ability?.legendary||!Rules.eligible(a,ability))continue;
    for(const effect of ability.fx||[]){
      if(effect.t==='soulmax'&&Number.isFinite(effect.v))effects.push({id,name:ability.name,value:effect.v});
    }
  }
  return effects;
}
const fixedSoulLimit=(effects,a)=>fixedSoulBase+effects.reduce((sum,effect)=>sum+effect.value,0)+(Number(a.soulMaxBonus)||0);
function soulStatus(cur,max){
  const ratio=max?cur/max:1;
  const base={cur,max,penalty:0,cost:0,disadvantage:false,conds:[]};
  if(cur<=0)return {...base,key:'destruida',label:'Alma destruída'};
  if(ratio>.75)return {...base,key:'estavel',label:'Alma estável'};
  if(ratio>=.5)return {...base,key:'danificada',label:'Alma danificada',penalty:3,cost:2};
  if(ratio>=.25)return {...base,key:'instavel',label:'Alma instável',penalty:6,cost:3,conds:['Exposto']};
  return {...base,key:'critica',label:'Alma crítica',penalty:8,cost:5,disadvantage:true,conds:['Exposto','Fragilizado']};
}
function soulState(a){return liveResources(a).soulStatus}
const costUnit=a=>resourceClass(a)==='Restringido'?'de estamina':'PE';
function soulEffectText(a,s){
  if(s.key==='destruida')return 'Integridade 0: o personagem está morto.';
  if(!s.penalty)return '';
  return '−'+s.penalty+(s.disadvantage?' e desvantagem':'')+' em todos os testes e rolagens; habilidades custam +'+s.cost+' '+costUnit(a)+(s.conds.length?'; '+s.conds.join(' e '):'')+'.';
}
const conditionText={
  'Exposto':'Ataques contra você ganham +4 e, ao acertar, causam dano extra igual ao nível do atacante.',
  'Fragilizado':'Sua RD vai a zero e suas resistências somem (imunidades continuam); você não pode ganhar RD nem resistência.'
};
const hurtAbilities=[['lutador-sobrevivente','Sobrevivente: no início do turno, recupere 1d6 + modificador de Constituição, com dados extras conforme o nível, se estiver consciente.'],['suporte-necessidade-de-continuar','Necessidade de Continuar disponível.'],['restringido-instintos-agucados','Instintos Aguçados sem efeito (exige PV acima da metade).']];
function hurtNotes(a,life){return hurtAbilities.filter(([id])=>(a.abilities||[]).includes(id)&&
  (id!=='lutador-sobrevivente'||life.cur<life.max/2)).map(([,t])=>t)}
function activeConditions(a){
  const life=lifeState(a),soul=soulState(a),load=inventory(a),list=[];
  if(soul.key==='destruida')list.push({name:'Morto',text:'A integridade da alma chegou a 0.',tone:'dead'});
  else if(life.key==='morto')list.push({name:'Morto',text:a.deathSaves.dead==='damage'?'Dano massivo.':'Três falhas nos testes de morte.',tone:'dead'});
  else if(life.key==='portas')list.push({name:'Portas da morte',text:'Role 1d20 no início do seu turno. 1 dá duas falhas, 2–9 uma falha, 10–19 um sucesso e 20 dois sucessos. Socorro com Medicina DT '+deathDC(life.cur)+'.',tone:'dead'});
  if(life.key==='machucado')list.push({name:'Machucado',text:['Metade dos PV ou menos.',...hurtNotes(a,life)].join(' '),tone:'hurt'});
  if(soul.penalty)list.push({name:soul.label,text:soulEffectText(a,soul),tone:'soul'});
  for(const k of soul.conds)list.push({name:k,text:conditionText[k],tone:'soul'});
  if(load.overloaded)list.push({name:'Sobrecarregado',text:'−'+load.defensePenalty+' na Defesa e −'+fmt(load.movementPenalty)+' m de deslocamento.',tone:'load'});
  return list;
}
function conditionsHtml(a){
  const list=activeConditions(a);
  return list.length?'<div class="conditions">'+list.map(x=>'<div class="condition '+x.tone+'"><b>'+esc(x.name)+'</b><span>'+esc(x.text)+'</span></div>').join('')+'</div>':'';
}
function artBadges(a){
  const life=lifeState(a),soul=soulState(a),tags=[];
  if(soul.key==='destruida'||life.key==='morto')tags.push(['Morto','dead']);else if(life.key==='portas')tags.push(['Portas da morte','dead']);else if(life.key==='machucado')tags.push(['Machucado','hurt']);
  if(soul.penalty)tags.push([soul.label,'soul']);
  return tags.map(([t,c])=>'<span class="label-art state '+c+'">'+esc(t)+'</span>').join('');
}
function statusLine(a,type,r){
  if(type==='pv'){
    const l=lifeState(a,r);
    if(l.key==='morto'||(r?.soulStatus||soulState(a)).key==='destruida')return '<p class="rstatus dead">Morto</p>';
    if(l.key==='portas')return '<p class="rstatus dead">Portas da morte · Medicina DT '+deathDC(l.cur)+'</p>';
    if(l.key==='machucado')return '<p class="rstatus hurt">Machucado · metade dos PV ou menos</p>';
    return '';
  }
  if(type==='soul'){const s=r?.soulStatus||soulState(a);if(s.key==='estavel')return '';return '<p class="rstatus soul">'+esc(s.label)+(s.penalty?' · '+esc(soulEffectText(a,s)):'')+'</p>'}
  return '';
}
// Rolagens de teste (d20) com os efeitos da alma.
// Vantagem e desvantagem (Livro de Regras, p. 282): um dado a mais, fica o maior ou o menor; não acumulam e se anulam.
function d20Test(a,random=rnd,advantage=advMode==='vantagem'){
  const s=soulState(a);
  return rollTestDie(random,advantage,advMode==='desvantagem'||s.disadvantage,s.penalty);
}
function rollTestDie(random,adv,dis,penalty=0){
  if(adv&&dis){const f=random(20);return {face:f,penalty,expr:'1d20 ['+f+'] (vantagem e desvantagem se anulam)'}}
  if(adv||dis){const f1=random(20),f2=random(20),face=adv?Math.max(f1,f2):Math.min(f1,f2);return {face,penalty,expr:'2d20 com '+(adv?'vantagem':'desvantagem')+' ['+f1+', '+f2+']'}}
  const f=random(20);return {face:f,penalty,expr:'1d20 ['+f+']'};
}
function testRollResult(a,name,bonus,advantage){
  const t=d20Test(a,rnd,advantage);
  return {name,total:t.face+bonus-t.penalty,expr:t.expr+' '+sign(bonus)+(t.penalty?' −'+t.penalty+' alma':''),face:t.face,sides:20};
}
function rollTest(name,bonus,advantage){recordRoll(testRollResult(c(),name,bonus,advantage))}
function testShown(a,bonus){const p=soulState(a).penalty;return bonus-p}
// Uniforme e escudo equipados.
function secondUniformUnlocked(a){
  const slot=a.secondUniform;
  return !!slot&&(!slot.ability||Rules.hasAbility(a,slot.ability));
}
function wornGear(a){
  const g=(a.gear||[]).filter(x=>x.carried!==false&&x.equipped);
  const pieces=g.filter(x=>x.type==='armadura'),slot=a.secondUniform;
  const secondary=slot&&pieces.length>1?pieces.find(x=>x.id===slot.id):null;
  const uniform=pieces.find(x=>x!==secondary);
  const uniforms=uniform?[uniform]:[];
  if(secondary&&secondUniformUnlocked(a))uniforms.push(secondary);
  return {uniform,secondary,uniforms,shield:g.find(x=>x.type==='escudo')};
}
function uniformAllows(a,x,key){
  if(!a.secondUniform||x?.type!=='armadura'||x.id!==a.secondUniform.id||wornGear(a).secondary!==x)return true;
  return secondUniformUnlocked(a)&&a.secondUniform[key]===true;
}
const hasEnc=(x,n)=>(x?.enchant||[]).includes(n);
function uniformStats(x,a){
  const allowed=key=>!a||uniformAllows(a,x,key);
  const enchanted=allowed('enchant');
  const m=Equip.uniforms[x?.mod]||Equip.uniforms.comum,bonus=m.def+(enchanted&&hasEnc(x,'Blindado')?2:0),armor=x?.protection==='rd';
  return {...m,base:m,def:!armor&&allowed('ca')?bonus:0,rd:armor&&allowed('rd')?bonus:0,pen:Math.max(0,m.pen-(enchanted&&hasEnc(x,'Ajustado')?1:0))};
}
function shieldStats(x){const s=Equip.shields[x?.shield]||Equip.shields.leve,gi=Equip.gradeIndex(x?.grade);return {...s,base:s,gradeRd:Equip.shieldBonus[gi],rd:s.rd+Equip.shieldBonus[gi]+(hasEnc(x,'Reforçado')?2:0),pen:Math.max(0,s.pen-(hasEnc(x,'Polido')?2:0))}}
function armorDefense(a){return wornGear(a).uniforms.reduce((n,x)=>n+uniformStats(x,a).def,0)}
const movementBonuses={
  'lutador-seja-agua':3,'lutador-corpo-supremo':3,'suporte-mobilidade-avancada':3,
  'tecnicas-de-mobilidade':3,'melhoria-de-movimento':6
};
function rawMovement(a,load){
  const {uniforms}=wornGear(a);
  let bonus=buffSum(a,'movement');
  if(a.origin==='Restringido')bonus+=3;
  if(Rules.classLevel(a,'Restringido')>=10)bonus+=3;
  for(const x of uniforms)if(uniformAllows(a,x,'enchant')&&hasEnc(x,'Propulsor'))bonus+=3;
  for(const id of new Set(a.abilities||[])){
    if(Object.hasOwn(movementBonuses,id)&&Rules.eligible(a,abilityById(id)))bonus+=movementBonuses[id];
  }
  return baseWalk+bonus-load.movementPenalty;
}
const movement=(a,load)=>Math.max(0,rawMovement(a,load));
function gearSkillParts(a,skill){
  const {uniforms,shield}=wornGear(a),parts=[],name=skill.name;
  if(skill.attr==='DES'){
    for(const uniform of uniforms)parts.push([-uniformStats(uniform,a).pen,uniform.name||'Uniforme','Penalidade de equipamento']);
    if(shield)parts.push([-shieldStats(shield).pen,shield.name||'Escudo','Penalidade de equipamento']);
  }
  for(const uniform of uniforms){const u=uniformStats(uniform,a);
    if(uniformAllows(a,uniform,'skills')&&uniform.mod==='medida'&&(name==='Acrobacia'||name==='Furtividade'))parts.push([2,uniform.name||'Uniforme','Equipamento sob medida']);
    if(!uniformAllows(a,uniform,'enchant'))continue;
    if(name==='Furtividade'&&hasEnc(uniform,'Ajustado')&&u.base.pen===0)parts.push([2,'Ajustado','Encantamento de equipamento']);
    if(name==='Furtividade'&&hasEnc(uniform,'Furtivo'))parts.push([u.base.cost,'Furtivo','Encantamento de equipamento']);
  }
  return parts;
}
function skillModifier(a,skill,fx,effective){
  const base=Rules.skillBonusParts(effective,skill),gear=gearSkillParts(a,skill),effects=skillModifierEffects(skill,fx);
  const sum=parts=>parts.reduce((n,[value])=>n+value,0);
  const modifiers={skill:0,skills:0,attrtests:0};
  for(const effect of effects)modifiers[effect.t]+=Number(effect.v);
  const total=sum(base)+sum(gear)+(modifiers.skill+modifiers.skills+modifiers.attrtests);
  return {base,gear,effects,total};
}
function skillTotal(a,name){
  const skill=Rules.skills.find(s=>s.name===name);if(!skill)return 0;
  const fx=effectsOf(a);
  return skillModifier(a,skill,fx,eff(a,fx)).total;
}
function gmTags(s,extra=[]){
  const tags=[];
  const soul=s.soul?soulStatus(s.soul.value,s.soul.max):null;
  const life=s.death?'morto':s.pv?lifeKey(s.pv.value,s.pv.max):'';
  if(soul?.key==='destruida')tags.push([soul.label,'dead']);
  if(life==='morto')tags.push(['Morto','dead']);
  else if(life==='portas')tags.push([soul?.key==='destruida'?'Portas da morte':'Portas da morte · Medicina DT '+deathDC(s.pv.value),'dead']);
  else if(life==='machucado')tags.push(['Machucado','hurt']);
  if(soul?.penalty)tags.push([soul.label,'soul']);
  tags.push(...extra);
  return tags.length?'<div class="gmtags">'+tags.map(([t,c])=>'<span class="state '+esc(c)+'">'+esc(t)+'</span>').join('')+'</div>':'';
}
