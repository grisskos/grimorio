function consumablePools(a,item){
  const energy=resourceClass(a)==='Restringido'?'Estamina':'PE';
  const pools=[['pv','PV'],['pe',energy]];
  if(liveResources(a).stamina!=null||item?.consumable?.recovery?.stamina)pools.push(['stamina','Estamina adicional']);
  return pools;
}

function consumableFields(a,item){
  const data=item.consumable||{},effects=data.effects?.length?data.effects:[{t:'defense',v:''}];
  return field('Nome','name',item.name||'','text','required maxlength="100"')+
    '<fieldset><legend>Recuperação imediata</legend><p class="sectionhint">Use um valor fixo ou uma rolagem, como 8 ou 2d6 + 2.</p><div class="fgrid">'+
    consumablePools(a,item).map(([key,label])=>field('Recuperar '+label,'recover_'+key,data.recovery?.[key]||'','text','maxlength="80" placeholder="Opcional"')).join('')+
    '</div></fieldset><fieldset class="bufffx"><legend>Bônus ao usar</legend>'+formulaHelp()+'<div data-buffrows>'+effects.map(effect=>buffRow(a,effect)).join('')+'</div>'+
    button('buffaddrow',icon('plus')+'Outro efeito','btn small')+
    field('Duração do bônus (opcional)','buffDuration',data.duration||'','text','maxlength="160" placeholder="Ex.: até o fim da cena"')+
    buffRoundsField(data.rounds)+'<p class="sectionhint">Os bônus em rodadas expiram com o avanço de rodada na ficha.</p></fieldset>';
}

function readConsumable(f,draft,item){
  if(!Number.isInteger(item.qty)||item.qty<0||item.qty>999)throw Error('Informe uma quantidade entre 0 e 999.');
  const recovery={};
  for(const key of ['pv','pe','stamina']){
    const value=String(draft['recover_'+key]||'').trim();
    if(!value)continue;
    const terms=readTerms(value),formula=poolFormula(terms);
    if(!terms.some(term=>term.direction>0&&(term.sides||term.value>0)))throw Error('Informe uma recuperação positiva.');
    if(formula.length>80)throw Error('A expressão de recuperação pode ter até 80 caracteres.');
    recovery[key]=formula;
  }
  const effects=readBuffRows(f,true),duration=String(draft.buffDuration||'').trim(),rounds=readBuffRounds(draft.rounds);
  if(effects.length>16||duration.length>160)throw Error('Use até 16 efeitos e uma duração de até 160 caracteres.');
  if(!Object.keys(recovery).length&&!effects.length&&!item.description)throw Error('Informe a recuperação, um bônus ou descreva o efeito do item.');
  return {recovery,effects,duration,...(rounds?{rounds}:{})};
}

function consumableDetails(a,item){
  const data=item.consumable||{}, recovery=consumablePools(a,item).filter(([key])=>data.recovery?.[key]);
  return '<div class="entrymeta">'+recovery.map(([key,label])=>'<span>Recupera <b>'+esc(data.recovery[key])+' '+esc(label)+'</b></span>').join('')+
    (data.effects||[]).map(effect=>'<span>'+effectLabel(a,effect)+'</span>').join('')+
    (data.rounds?'<span>Duração <b>'+roundsLabel(data.rounds)+'</b></span>':'')+
    (data.duration?'<span>'+esc(data.duration)+'</span>':'')+'</div>';
}

function useConsumable(a,item,random=rnd){
  if(!a.gear?.includes(item)||typeOf(item)!=='consumivel'||item.carried===false||!Number.isInteger(item.qty)||item.qty<1)throw Error('Este item não está disponível para uso.');
  const data=item.consumable||{},available=liveResources(a),effects=data.effects||[];
  const rolls=consumablePools(a,item).filter(([key])=>available[key]!=null&&data.recovery?.[key]).map(([key,label])=>{
    const terms=readTerms(data.recovery[key]);
    return {key,label,dice:terms.some(t=>t.sides),...resolvePool(terms,0,false,random)};
  });
  if(!rolls.length&&!effects.length&&!item.description)throw Error('Este item não tem um efeito disponível.');
  item.qty--;
  if(effects.length){
    const buffs=a.buffs||(a.buffs=[]),previous=buffs.find(buff=>buff.itemId===item.id);
    const buff={id:previous?.id||uid(),itemId:item.id,name:item.name,source:'Consumível',note:data.duration||'',effects:structuredClone(effects)};
    if(previous)Object.assign(previous,buff);else buffs.push(buff);
    updateBuffRounds(previous||buff,data.rounds??null);setBuff(a,previous||buff,true);
  }
  const lines=rolls.map(({key,label,total,parts})=>{
    const {before,after}=applyRes(a,key,'add',total);
    return {recovered:after.cur-before.cur,label,expression:parts.join(' ')};
  });
  const recovered=lines.map(line=>'+'+line.recovered+' '+line.label);
  const message=[item.name,...recovered,effects.length?'Bônus em Buffs':'',item.qty+' em estoque'].filter(Boolean).join(' · ');
  const roll=rolls.some(entry=>entry.dice)?{name:item.name,total:lines.reduce((sum,line)=>sum+line.recovered,0),
    expr:lines.map(line=>line.label+' '+line.expression+' → +'+line.recovered).join(' · ')}:null;
  return {message,roll};
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b?.dataset.act!=='consumeitem')return;
  const a=c(),item=a?.gear?.find(x=>x.id===b.dataset.v);
  if(!item)return;
  openModal('Usar '+item.name,'<form id="consumeform" class="form" data-sheet="'+esc(a.id)+'" data-item="'+esc(item.id)+'">'+
    '<p>Usar 1 unidade deste consumível?</p>'+consumableDetails(a,item)+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Confirmar uso</button></div></form>');
});
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id!=='consumeform')return;
  e.preventDefault();
  const a=c(),item=a?.gear?.find(x=>x.id===f.dataset.item);
  if(a?.id!==f.dataset.sheet)return;
  try{
    const {message,roll}=trackResources(a,'Consumível · '+(item?.name||''),()=>useConsumable(a,item));
    dialog.close();
    if(roll)recordRoll(roll);else{save();render()}
    reopenGear(item.id);notify(message);
  }catch(err){f.querySelector('[role="alert"]').textContent=err.message}
});
