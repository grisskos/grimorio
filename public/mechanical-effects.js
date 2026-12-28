const mechanicalTriggers={
  attack:'Ao realizar um ataque',damage:'Ao rolar dano',receiveDamage:'Ao receber dano',heal:'Ao realizar uma cura',
  receiveHeal:'Ao receber cura',activate:'Ao ativar a habilidade'
};
const mechanicalOps={
  modifier:'Somar modificador numérico',dice:'Adicionar dados',reroll:'Rerrolar dados da fórmula',maximize:'Maximizar dados da fórmula',
  rd:'Conceder RD',resist:'Conceder resistência',immune:'Conceder imunidade',ignore:'Ignorar uma defesa',
  overflow:'Converter cura excedente',type:'Alterar tipo de dano'
};
const mechanicalAvailableOps={
  attack:['modifier','dice'],damage:['modifier','dice','reroll','maximize','ignore','type'],
  receiveDamage:['rd','resist','immune'],heal:['modifier','dice'],receiveHeal:['overflow'],activate:['modifier','rd','resist','immune']
};
const mechanicalBuffTargets=['defense','rd','movement','hit','damage','attention','initiative','skills','saves','pvmax','pemax','cd'];
const mechanicalLimitKey=(ability,id)=>'mec:'+ability+':'+id;
const mechanicalCondition=(a,e,types)=> damageTypeUsable(a,e.type)&&damageTypeUsable(a,e.conditionType)&&(!e.conditionType||types.includes(e.conditionType))&&
  (!e.hpLimit||resCurrent(a,'pv')*100<=liveResources(a).pv*e.hpLimit);
const mechanicalOptions=(trigger,value)=>optionList(mechanicalAvailableOps[trigger].map(op=>[op,mechanicalOps[op]]),value);
const mechanicalValue=(row,name)=>row.querySelector('[data-effect-field="'+name+'"]');
const mechanicalControl=(key,options,value)=>'<select data-effect-field="'+key+'">'+optionList(options,value)+'</select>';
function mechanicalNumber(label,key,value,min,max,help=''){
  return '<label>'+label+'<input data-effect-field="'+key+'" type="number" min="'+min+'" max="'+max+'" value="'+esc(value??'')+'" placeholder="'+esc(help)+'"></label>';
}
function mechanicalFields(a,op,e,trigger){
  const value=mechanicalNumber('Valor', 'value',e.value,op==='modifier'?-9999:1,op==='rd'?9999:op==='modifier'?9999:100);
  const existing=damageTypeChoices(a,e.type);
  if(op==='dice')return '<div class="fgrid">'+mechanicalNumber('Quantidade de dados','value',e.value??1,1,20)+mechanicalNumber('Faces','sides',e.sides??6,2,1000)+'</div>';
  if(op==='reroll'||op==='maximize')return mechanicalNumber('Somente resultados até','value',e.value??1,1,1000)+
    '<label class="carrycheck"><input data-effect-field="explosion" type="checkbox"'+(e.explosion?' checked':'')+'> Usar a face modificada para acionar Explosão</label>'+
    '<p class="sectionhint">A transformação vale uma vez por dado positivo da fórmula principal, antes dos efeitos adicionais. A rolagem registra o valor original.</p>';
  if(op==='modifier'&&trigger==='activate')return '<div data-buff-modifier>'+formulaHelp()+
    '<label>Estatística do buff'+mechanicalControl('stat',mechanicalBuffTargets.map(t=>[t,buffTargetName(a,t)]),e.stat||'defense')+'</label>'+
    '<label>Valor ou fórmula<input data-effect-field="value" maxlength="80" value="'+esc(e.formula??e.value??'')+'" placeholder="Ex.: NIVEL"></label>'+
    previewField(a,{t:e.stat,formula:e.formula})+'</div>';
  if(op==='modifier')return value;
  if(op==='ignore')return '<label>Defesa ignorada'+mechanicalControl('defense',Object.entries(defenseNames),e.defense||'rd')+'</label>';
  if(op==='overflow')return mechanicalNumber('Conversão (%)','value',e.value??100,1,100)+
    '<label>Arredondar a conversão'+mechanicalControl('round',[['down','Para baixo'],['up','Para cima']],e.round||'down')+'</label>';
  if(op==='type')return '<label>Novo tipo de dano'+mechanicalControl('type',existing,e.type||'Cortante')+'</label>';
  return (op==='immune'?'':value)+'<label>Tipo protegido'+mechanicalControl('type',[['','Geral'],...existing],e.type||'')+'</label>';
}
function mechanicalEffectRow(a,e={},open=false){
  const trigger=e.trigger||'activate',op=e.op||'modifier';
  return '<details class="skill-book-disclosure mechanics-rule" data-custom-effect data-id="'+esc(e.id||uid())+'"'+(open?' open':'')+'>'+
    '<summary><span>'+esc(e.name||'Novo efeito')+'</span>'+bookExpandMark()+'</summary><div class="form mechanics-row-fields">'+
    '<label>Nome<input data-effect-field="name" maxlength="72" value="'+esc(e.name||'')+'" required></label>'+
    '<label>Descrição<textarea data-effect-field="description" maxlength="800" rows="2">'+esc(e.description)+'</textarea></label>'+
    '<div class="fgrid"><label>Gatilho'+mechanicalControl('trigger',Object.entries(mechanicalTriggers),trigger)+'</label>'+
    '<label>Operação<select data-effect-field="op">'+mechanicalOptions(trigger,op)+'</select></label></div>'+
    '<div class="form" data-effect-operation>'+mechanicalFields(a,op,e,trigger)+'</div>'+
    '<div class="fgrid"><label>Condição de tipo'+mechanicalControl('conditionType',[['','Qualquer tipo'],...damageTypeChoices(a,e.conditionType)],e.conditionType||'')+'</label>'+
    mechanicalNumber('PV atuais até (%)','hpLimit',e.hpLimit,1,100,'Sem condição')+'</div>'+
    '<div class="fgrid">'+mechanicalNumber('Custo em PE ou estamina','cost',e.cost??0,0,999)+mechanicalNumber('Limite de usos','uses',e.uses,1,99,'Sem limite')+
    '<label>Recarga'+mechanicalControl('rest',[['short','Descanso curto ou longo'],['long','Descanso longo']],e.rest||'long')+'</label></div>'+
    '<div data-effect-duration'+(trigger==='activate'?'':' hidden')+'>'+mechanicalNumber('Duração em rodadas','rounds',e.rounds,1,99,'Até desligar')+'</div>'+
    '<label class="carrycheck"><input type="checkbox" data-effect-field="confirm"'+(e.confirm!==false?' checked':'')+'> Pedir confirmação antes de aplicar</label>'+
    '<p class="sectionhint">Alvo · Própria ficha ou sua rolagem, conforme o gatilho.</p>'+button('mechanical-remove','Remover efeito','linkbtn')+'</div></details>';
}
function mechanicalEffectEditor(a,x){
  if(!mechanicsEnabled(a,'effects'))return '';
  return bookDisclosure('Efeitos mecânicos','<div data-custom-effects>'+ (x?.mechanicalEffects||[]).map(e=>mechanicalEffectRow(a,e)).join('')+'</div>'+
    button('mechanical-add',icon('plus')+'Adicionar efeito','skill-book-quiet'),'mechanics-section');
}
function readMechanicalEffects(form){
  const list=form.querySelector('[data-custom-effects]');
  if(!list?.querySelectorAll)return undefined;
  const rows=[...list.querySelectorAll('[data-custom-effect]')];
  if(rows.length>12)throw Error('Use até 12 efeitos por habilidade.');
  return rows.map(row=>{
    const get=key=>mechanicalValue(row,key)?.value.trim()||'';
    const number=(key,min,max)=>{
      const v=Number(get(key));
      if(!get(key)||!Number.isInteger(v)||v<min||v>max)throw Error('Confira os valores do efeito '+get('name')+'.');
      return v;
    };
    const trigger=get('trigger'),op=get('op'),name=get('name');
    if(!mechanicalAvailableOps[trigger]?.includes(op)||!name||name.length>72)throw Error('Confira o nome e a operação do efeito.');
    const effect={id:row.dataset.id,name,description:get('description'),trigger,op,confirm:!!mechanicalValue(row,'confirm')?.checked,
      cost:get('cost')?number('cost',0,999):0};
    if(op==='modifier'&&trigger==='activate'){
      const mod=modifierInput(get('stat'),get('value'),c());
      if(mod.formula)effect.formula=mod.formula;
      else if(Number.isFinite(mod.v)&&Math.abs(mod.v)<10000)effect.value=mod.v;
      else throw Error('Use um valor numérico ou uma fórmula para o buff.');
    }else if(op==='modifier')effect.value=number('value',-9999,9999);
    if(op==='dice'){effect.value=number('value',1,20);effect.sides=number('sides',2,1000)}
    if(op==='reroll'||op==='maximize'){
      effect.value=number('value',1,1000);effect.explosion=!!mechanicalValue(row,'explosion')?.checked;
    }
    if(op==='rd'||op==='resist'||op==='overflow')effect.value=number('value',1,op==='rd'?9999:100);
    for(const key of ['stat','type','defense','round','conditionType'])if(get(key))effect[key]=get(key);
    if(get('uses')){effect.uses=number('uses',1,99);effect.rest=get('rest')}
    if(get('hpLimit'))effect.hpLimit=number('hpLimit',1,100);
    if(trigger==='activate'&&get('rounds'))effect.rounds=number('rounds',1,99);
    return effect;
  });
}
function availableMechanicalEffects(a,triggers,types=[]){
  if(!mechanicsEnabled(a,'effects'))return [];
  return (a.custom||[]).filter(x=>a.abilities.includes(x.id)&&Rules.eligible(a,x)).flatMap(x=>
    (x.mechanicalEffects||[]).filter(e=>triggers.includes(e.trigger)&&mechanicalCondition(a,e,types)&&
      (!e.uses||(abilityCounter(a,mechanicalLimitKey(x.id,e.id))?.spent||0)<e.uses)&&
      (!['resist','immune'].includes(e.op)&&!(e.op==='rd'&&e.type)||mechanicsEnabled(a,'defenses'))&&
      (e.op!=='overflow'||mechanicsEnabled(a,'overflow')))
      .map(e=>({...e,ability:x.id,abilityName:x.name})));
}
function mechanicalEffectChoices(effects){
  return effects.length?'<fieldset><legend>Efeitos disponíveis</legend>'+effects.map(e=>
    '<label class="house-option"><input type="checkbox" name="useEffect" value="'+esc(e.id)+'"'+(e.confirm?'':' checked')+'><span>'+
    esc(e.name)+(e.cost?' · '+e.cost+' pontos de energia':'')+'<small>'+esc(e.abilityName)+' · '+esc(mechanicalOps[e.op])+
    (e.description?' · '+esc(e.description):'')+'</small></span></label>').join('')+'</fieldset>':'';
}
function mechanicalPlan(a,selected,baseCost=0){
  for(const group of [['reroll','maximize'],['type'],['overflow']])if(selected.filter(e=>group.includes(e.op)).length>1)
    throw Error('Escolha apenas um efeito desse tipo para a mesma ação.');
  const cost=selected.reduce((sum,e)=>sum+e.cost,0);
  if(cost+Number(baseCost||0)>resCurrent(a,'pe')+tempOf(a,'pe'))throw Error('Saldo insuficiente para os custos selecionados.');
  const counters=selected.filter(e=>e.uses&&!abilityCounter(a,mechanicalLimitKey(e.ability,e.id))).length;
  if(trackedAbilityUses(a).length+counters>100)throw Error('A ficha atingiu o limite de contadores de usos.');
  return selected;
}
function spendMechanicalEffects(a,plan){
  const cost=plan.reduce((sum,e)=>sum+e.cost,0);
  if(cost)applyRes(a,'pe','sub',cost);
  for(const e of plan)if(e.uses){
    const key=mechanicalLimitKey(e.ability,e.id),existing=abilityCounter(a,key);
    if(existing)Object.assign(existing,{max:e.uses,spent:existing.spent+1,rest:e.rest});
    else (a.abilityUses??=[]).push({key,max:e.uses,spent:1,rest:e.rest});
  }
  return cost;
}
function mechanicalRollResult(a,roll,plan,random=rnd){
  const parts=[],origins=[...(roll.origins||[])],additions=[];
  const extraDice=plan.filter(e=>e.op==='dice');
  for(const e of extraDice){
    const pool=resolvePool([{direction:1,count:e.value,sides:e.sides}],0,false,random);
    roll.total+=pool.total;
    additions.push({name:e.name,sides:e.sides,expression:pool.parts.join(' ')});
  }
  for(const e of plan)if(e.op==='modifier'){roll.total+=e.value;parts.push(sign(e.value)+' '+e.name)}
  const changedType=plan.find(e=>e.op==='type');
  if(changedType){roll.damage=damageMark(a,changedType.type);parts.push('Tipo alterado para '+damageTypeLabel(a,changedType.type))}
  const ignored=plan.filter(e=>e.op==='ignore');
  if(ignored.length)roll.ignoreDefenses=[...new Set(ignored.map(e=>e.defense))];
  for(const e of ignored)parts.push(e.name+' (ignora '+defenseNames[e.defense]+')');
  for(const e of plan)if(e.op==='reroll'||e.op==='maximize')parts.push(mechanicalOps[e.op]+' · '+e.name);
  const cost=plan.reduce((sum,e)=>sum+e.cost,0);
  if(cost)parts.push('Gasto de '+cost+' '+costUnit(a));
  if(additions.length){
    const groups=[...String(roll.expr).matchAll(/\d+d\d+(?: com [^\[]+)?\s*\[/gi)].length;
    while(origins.length<groups)origins.push('');
    for(const added of additions){parts.push(added.name+' '+added.expression);origins.push('Dados adicionais')}
    roll.origins=origins.slice(0,300);
  }
  if(parts.length)roll.expr+=' · '+parts.join(' · ');
  return roll;
}
function mechanicalDicePlan(plan){
  return plan?.find(e=>e.op==='reroll'||e.op==='maximize');
}
const mechanicalActionForms=new WeakMap();
function withMechanicalEffects(a,triggers,types,baseCost,action,only=null){
  const all=()=>availableMechanicalEffects(a,triggers,types).filter(e=>!only||e.id===only);
  const run=(selected)=>action(mechanicalPlan(a,selected,baseCost));
  const effects=all();
  if(!effects.some(e=>e.confirm))return run(effects);
  if(dialog.open)return;
  openModal('Automações da habilidade','<form class="form" id="mechanical-action">'+mechanicalEffectChoices(effects)+
    '<p role="alert" class="attackerror"></p><div class="entryactions">'+button('close','Cancelar ação','btn')+'<button class="add">Confirmar ação</button></div></form>');
  mechanicalActionForms.set($('#mechanical-action'),{a,all,run});
}
function mechanicalBuffAvailable(a,b){
  if(!b.mechanical)return true;
  const {ability,id,core}=b.mechanical;
  if(!mechanicsEnabled(a,'effects')||core!==activeCoreId(a))return false;
  const x=a.custom?.find(row=>row.id===ability);
  return !!x&&a.abilities.includes(x.id)&&Rules.eligible(a,x)&&
    x.mechanicalEffects?.some(e=>e.id===id&&e.trigger==='activate'&&damageTypeUsable(a,e.type)&&damageTypeUsable(a,e.conditionType)&&
      (!['resist','immune'].includes(e.op)&&!(e.op==='rd'&&e.type)||mechanicsEnabled(a,'defenses')));
}
function mechanicalDefense(effect){
  return {id:effect.id,name:effect.name,kind:effect.op,value:effect.op==='immune'?100:effect.value,
    types:effect.type?[effect.type]:[],source:'ability:'+effect.ability,when:'always',active:true};
}
function activateMechanical(a,x,e){
  if(buffList(a).some(b=>b.mechanical?.id===e.id&&b.mechanical.ability===x.id&&b.mechanical.core===activeCoreId(a))){
    notify('Este efeito já está ativo.');return;
  }
  withMechanicalEffects(a,['activate'],[],0,plan=>{
    if(!plan.length)return;
    const effect=plan[0],link={ability:x.id,id:effect.id,core:activeCoreId(a)};
    const effects=effect.op==='modifier'?[{t:effect.stat,...(effect.formula?{formula:effect.formula}:{v:effect.value})}]:
      effect.op==='rd'&&!effect.type?[{t:'rd',v:effect.value}]:[];
    const defenses=effects.length?[]:[mechanicalDefense(effect)];
    trackResources(a,'Ativação · '+effect.name,()=>{
      spendMechanicalEffects(a,plan);
      a.buffs??=[];
      let buff=a.buffs.find(b=>b.mechanical?.ability===x.id&&b.mechanical.id===effect.id&&b.mechanical.core===link.core);
      if(!buff){buff={id:uid(),mechanical:link};a.buffs.push(buff)}
      Object.assign(buff,{name:effect.name,source:x.name,note:effect.description,effects,defenses,active:true});
      updateBuffRounds(buff,effect.rounds??null);if(buff.rounds)buff.roundsLeft=buff.rounds;
      reconcile(a);
    });
    keepOpen=x.id;save();render();notify(effect.name+' · Efeito ativado');
  },e.id);
}
function mechanicalAbilityDetails(a,x){
  if(!mechanicsEnabled(a,'effects')||!x.mechanicalEffects?.length)return '';
  const ready=new Set(availableMechanicalEffects(a,['activate']).map(e=>e.id));
  return bookDisclosure('Automações mecânicas','<ul class="mechanics-list">'+x.mechanicalEffects.map(e=>{
    const left=e.uses!=null?Math.max(0,e.uses-(abilityCounter(a,mechanicalLimitKey(x.id,e.id))?.spent||0)):null;
    return '<li><b>'+esc(e.name)+'</b><p>'+esc(mechanicalTriggers[e.trigger])+' · '+esc(mechanicalOps[e.op])+
      (left!==null?' · '+left+'/'+e.uses+' usos':'')+(e.cost?' · '+esc(pricedRollLabel(a,'Custo',e.cost)):'')+'</p>'+
      (e.description?'<p>'+esc(e.description)+'</p>':'')+
      (ready.has(e.id)?button('mechanical-activate','Ativar efeito','btn small',x.id+'/'+e.id):'')+'</li>';
  }).join('')+'</ul>','mechanics-section');
}
document.addEventListener('change',event=>{
  const input=event.target,key=input.dataset?.effectField;
  if(key!=='op'&&key!=='trigger')return;
  const row=input.closest('[data-custom-effect]'),trigger=mechanicalValue(row,'trigger').value,op=mechanicalValue(row,'op');
  if(key==='trigger')op.innerHTML=mechanicalOptions(trigger,mechanicalAvailableOps[trigger][0]);
  row.querySelector('[data-effect-operation]').innerHTML=mechanicalFields(c(),op.value,{},trigger);
  row.querySelector('[data-effect-duration]').hidden=trigger!=='activate';
});
document.addEventListener('click',event=>{
  const b=event.target.closest('[data-act]'),act=b?.dataset.act;
  if(act==='mechanical-add'){
    const list=b.form?.querySelector('[data-custom-effects]');
    if(list&&list.children.length<12)list.insertAdjacentHTML('beforeend',mechanicalEffectRow(c(),{},true));
  }
  if(act==='mechanical-remove')b.closest('[data-custom-effect]')?.remove();
  if(act==='mechanical-activate'){
    const a=c(),[id,ref]=b.dataset.v.split('/'),x=a?.custom.find(row=>row.id===id),effect=x?.mechanicalEffects?.find(e=>e.id===ref);
    if(effect)try{activateMechanical(a,x,effect)}catch(error){notify(error.message)}
  }
});
document.addEventListener('submit',event=>{
  const f=event.target,current=mechanicalActionForms.get(f);
  if(!current)return;
  event.preventDefault();
  if(current.a!==c())return;
  const ids=new Set(new FormData(f).getAll('useEffect')),selected=current.all().filter(e=>ids.has(e.id));
  if(selected.length!==ids.size){f.querySelector('[role="alert"]').textContent='Um efeito selecionado ficou indisponível.';return}
  mechanicalActionForms.delete(f);dialog.close();
  try{current.run(selected)}catch(error){notify(error.message)}
});
