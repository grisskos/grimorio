function restDice(a){
  return Object.entries(Rules.lifeDice(primaryCoreSheet(a))).map(([sides,max])=>({sides:Number(sides),max,
    available:Math.max(0,max-(Number(a.restDiceUsed?.[sides])||0))}));
}

function restEnergy(a){
  const pools=liveResources(a);
  return [['pe',pools.resourceLabel],...(pools.stamina!=null?[['stamina','Estamina']]:[])];
}

function shortRest(a,selection,random=rnd){
  const dice=restDice(a),chosen=dice.map(({sides,available})=>{
    const count=Number(selection[sides]??0);
    if(!Number.isInteger(count)||count<0||count>available)throw Error('Escolha até '+available+' dados de vida d'+sides+'.');
    return {sides,count};
  }).filter(({count})=>count>0);
  const primary=primaryCoreSheet(a),modifier=Rules.mod(eff(primary).attrs.CON)+
    (primary.origin==='Restringido'?Math.floor(Rules.training(a.level)/2):0);
  const groups=chosen.map(({sides,count})=>({sides,faces:Array.from({length:count},()=>random(sides))}));
  const healing=Math.max(0,groups.reduce((sum,{faces})=>sum+faces.reduce((subtotal,face)=>subtotal+face+modifier,0),0));
  if(groups.length){
    const used={...a.restDiceUsed};
    for(const {sides,count} of chosen)used[sides]=(Number(used[sides])||0)+count;
    a.restDiceUsed=used;
  }
  const {before,after}=applyRes(a,'pv','add',healing),recovered=after.cur-before.cur;
  const notes=[recovered+' PV recuperados'];
  for(const [key,label] of restEnergy(a)){
    const {before,after}=applyRes(a,key,'add',Math.floor(liveResources(a)[key]/2));
    notes.push((after.cur-before.cur)+' '+(key==='pe'&&resourceClass(a)!=='Restringido'?'PE':label)+' recuperados');
  }
  const regained=rechargeAbilityUses(a,'short');
  restArtifacts(a,'short');
  restSummons(a);
  if(regained)notes.push(regained+(regained===1?' uso recuperado':' usos recuperados'));
  const rolled=groups.map(({sides,faces})=>faces.length+'d'+sides+' ['+faces.join(', ')+']').join(' + ');
  const expression=rolled?(rolled+(modifier?' ('+sign(modifier)+' por dado)':'')+' · '):'';
  return {rolled:!!rolled,roll:{name:'Descanso curto',total:healing,expr:expression+notes.join(' · ')}};
}

function longRest(a){
  a.restDiceUsed={};
  if(a.soulWound>0)a.soulWound-=Math.floor(a.soulWound/2);
  if(!a.deathSaves?.dead){
    applyRes(a,'pv','set',liveResources(a).pv);
    setDeathProgress(a,{...deathProgress(a),failures:0});
  }
  for(const [key] of restEnergy(a))applyRes(a,key,'set',liveResources(a)[key]);
  restSummons(a);
  restArtifacts(a,'long');
  return rechargeAbilityUses(a,'long');
}

function restForm(a,kind){
  const short=kind==='short',energy=restEnergy(a).map(([,label])=>label.toLocaleLowerCase()).join(' e ');
  openModal(short?'Descanso curto':'Descanso longo','<form class="form" id="restform" data-sheet="'+esc(a.id)+'" data-kind="'+kind+'">'+
    (short?'<p class="sectionhint">Escolha quantos dados de vida quer gastar. O descanso recupera até metade do máximo de '+esc(energy)+'.</p><div class="fgrid">'+
      restDice(a).map(({sides,available,max})=>field('d'+sides+' · '+available+'/'+max+' disponíveis','die'+sides,0,'number','required min="0" max="'+available+'" step="1"')).join('')+'</div>':
      '<p>Confirmar o descanso longo? Ele recupera PV, dados de vida e '+esc(energy)+', além de restaurar metade dos PV máximos perdidos por feridas na alma.</p>')+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">'+(short?'Fazer descanso curto':'Confirmar descanso longo')+'</button></div></form>');
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'),a=c();
  if(b?.dataset.act==='rest'&&a&&['short','long'].includes(b.dataset.v))restForm(a,b.dataset.v);
});
document.addEventListener('submit',e=>{
  const f=e.target;
  if(f.id!=='restform')return;
  e.preventDefault();
  const a=c();
  if(a?.id!==f.dataset.sheet)return;
  if(f.dataset.kind==='long'){
    const recovered=trackResources(a,'Descanso longo',()=>longRest(a));
    dialog.close();save();render();notify('Descanso longo concluído.'+(recovered?' Usos recuperados: '+recovered+'.':''));return;
  }
  const selection=Object.fromEntries(restDice(a).map(({sides})=>[sides,f.elements['die'+sides]?.value??0]));
  try{
    const {rolled,roll}=trackResources(a,'Descanso curto',()=>shortRest(a,selection));
    dialog.close();
    if(rolled)recordRoll(roll);else{save();render()}
    notify(roll.expr);
  }catch(err){f.querySelector('[role="alert"]').textContent=err.message}
});
