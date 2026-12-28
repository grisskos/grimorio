const masterRolls=[];
let masterShareTable=null;
let masterDiceCount='1';
const gmAttackStorage=()=> 'grimorio-master-attacks:'+account;
const gmAttackId=/^[a-z0-9-]{1,64}$/i;

function masterAttacks(){
  try{
    const saved=JSON.parse(localStorage.getItem(gmAttackStorage())||'[]');
    return Array.isArray(saved)?saved.filter(x=>gmAttackId.test(x?.id??'')&&typeof x.name==='string'&&x.attack?.manual===true):[];
  }catch{return []}
}
function saveMasterAttacks(attacks){
  try{localStorage.setItem(gmAttackStorage(),JSON.stringify(attacks));return true}
  catch{notify('Não foi possível salvar os ataques neste navegador.');return false}
}
function trackMasterTools(table){
  const share=$('#gm-share-roll');
  if(!share)return;
  if(masterShareTable!==table){share.checked=false;masterShareTable=table}
  share.disabled=!table;
  share.title=table?'':'Selecione uma mesa para compartilhar.';
}
function paintMasterRoller(){
  const host=$('#gm-roller');
  if(!host)return;
  const focus=host.contains?.(document.activeElement)?document.activeElement.dataset:null;
  host.innerHTML=dicePanel(null,{beforeRoll:'<label class="gm-dice-count" for="gm-dice-count">Quantidade<input id="gm-dice-count" '+
    'type="number" inputmode="numeric" min="1" max="100" step="1" required value="'+esc(masterDiceCount)+'"></label>',
    rollButton:button('gm-roll',icon('dice')+'<span>'+masterRollLabel()+'</span>','rollbtn')});
  if(focus?.act)[...host.querySelectorAll('[data-act]')].find(btn=>btn.dataset.act===focus.act&&btn.dataset.v===focus.v)?.focus({preventScroll:true});
}
function masterRollLabel(){
  const count=Number(masterDiceCount),prefix=count>1&&count<=100?count:'';
  const dice=!prefix&&die===20&&advMode!=='normal'?'2d20 com '+advMode:prefix+'d'+die;
  return 'Rolar '+dice+(modifier?' '+sign(modifier):'');
}
function rollMasterDice(){
  const input=$('#gm-dice-count'),count=Number(input.value);
  if(!input.reportValidity()||!Number.isSafeInteger(count)||count<1||count>100){input.focus();return}
  if(count===1){roll('Rolagem livre',die,modifier);return}
  const {total,parts}=resolvePool([{direction:1,count,sides:die}],0,false);
  recordMasterRoll({name:'Rolagem livre',total:total+modifier,sides:die,
    expr:parts[0]+(modifier?' '+sign(modifier):''),free:true});
}
function paintMasterAttacks(){
  const host=$('#gm-attacks'),attacks=masterAttacks();
  if(!host)return;
  host.innerHTML=attacks.length?attacks.map(x=>{
    const cfg=x.attack;
    const damage=[cfg.baseDice,cfg.damageMods,cfg.extraDice].filter(Boolean).map((value,i)=>
      i&&!/^[+−-]/.test(value)?'+ '+value:value).join(' ');
    return '<article class="gm-attack"><h3>'+esc(x.name)+'</h3><p>'+esc(cfg.manualHit||'1d20')+' · '+esc(damage)+'</p><div class="entryactions">'+
      hitControl('gm-attack-hit',x.id,x.name,'Rolar acerto',cfg,'btn small')+button('gm-attack-damage','Rolar dano','add small',x.id)+
      button('gm-attack-critical','Dano crítico','btn small',x.id)+button('gm-attack-edit','Editar','btn small',x.id)+
      button('gm-attack-remove','Remover','btn small quiet',x.id)+'</div></article>';
  }).join(''):'<p class="empty">Cadastre os ataques dos adversários para usar durante o combate.</p>';
}
function paintMasterRolls(){
  const list=$('#gm-local-rolls');
  if(!list)return;
  if(list.firstElementChild)paintRollHistory(list,masterRolls,'Mestre',emptyMasterRolls);
  else{
    list.innerHTML=rollHistoryHtml(masterRolls,'Mestre',emptyMasterRolls);
    rememberRollHistory(list,masterRolls,'Mestre');
  }
}
function recordMasterRoll(result){
  const share=permitted&&$('#gm-share-roll')?.checked&&!$('#gm-share-roll').disabled;
  const roll=identifyRoll({...result,visibility:share?'Enviando à mesa…':'Privada'});
  masterRolls.unshift(roll);
  masterRolls.length=Math.min(masterRolls.length,10);
  paintMasterRolls();
  showRoll({name:'Mestre'},roll);
  if(share)globalThis.tableRollFeed.master(roll).then(sent=>{
    roll.visibility=sent?'Na mesa':'Não enviada';
    paintMasterRolls();
  });
}
function masterAttackForm(entry){
  const x=entry?.attack||{};
  openModal(entry?'Editar ataque do mestre':'Novo ataque do mestre',
    '<form class="form" id="gm-attack-form" data-id="'+esc(entry?.id||'')+'">'+
    field('Nome','name',entry?.name||'','text','maxlength="72" required')+
    exprField('hit','Fórmula de acerto',x.manualHit??'1d20','Ex.: 1d20 + 8')+
    exprField('base','Dados-base de dano',x.baseDice??'1d6','Ex.: 2d6')+
    field('Modificadores fixos de dano','mods',x.damageMods||'','text','maxlength="160" placeholder="Ex.: +4"')+
    exprField('extra','Dados adicionais de dano',x.extraDice||'','Ex.: 1d4')+
    damageTypeField(masterAttackCampaign(),x.damageType||'')+
    '<p class="sectionhint">No crítico, apenas os dados-base dobram.</p><p class="attackerror" role="alert"></p>'+
    '<button class="add" type="submit">Salvar ataque</button></form>');
}
document.addEventListener('click',event=>{
  const element=event.target.closest('[data-act]');
  const act=element?.dataset.act;
  if(act==='gm-roll'&&gmView&&permitted){rollMasterDice();return}
  if(!act?.startsWith('gm-attack-')||!gmView||!permitted)return;
  const id=element.dataset.v,attacks=masterAttacks(),x=attacks.find(entry=>entry.id===id);
  if(act==='gm-attack-new'){masterAttackForm();return}
  if(!x)return;
  if(act==='gm-attack-edit'){masterAttackForm(x);return}
  if(act==='gm-attack-remove'){
    openModal('Remover ataque','<p>Remover <b>'+esc(x.name)+'</b> dos ataques do mestre?</p><div class="entryactions">'+
      button('close','Voltar')+button('gm-attack-confirm','Remover','add',id)+'</div>');
    return;
  }
  if(act==='gm-attack-confirm'){
    if(saveMasterAttacks(attacks.filter(entry=>entry.id!==id))){dialog.close();paintMasterAttacks()}
    return;
  }
  try{
    const hit=act==='gm-attack-hit';
    const check=hit&&hitAdvantageCheckbox(element);
    recordMasterRoll(resolveAttackRoll(masterAttackCampaign(),x,{damage:!hit,critical:act==='gm-attack-critical',advantage:check?.checked}));
    if(check)check.checked=check.defaultChecked;
  }
  catch(error){notify(error.message)}
});
document.addEventListener('input',event=>{
  if(event.target.id!=='gm-dice-count')return;
  masterDiceCount=event.target.value;
  $('#gm-roller .rollbtn span').textContent=masterRollLabel();
});
document.addEventListener('keydown',event=>{
  if(event.target.id==='gm-dice-count'&&event.key==='Enter'&&gmView&&permitted){event.preventDefault();rollMasterDice()}
});
document.addEventListener('submit',event=>{
  const form=event.target;
  if(form.id!=='gm-attack-form'||!gmView||!permitted)return;
  event.preventDefault();
  const value=key=>form.elements[key].value.trim();
  const name=value('name'),manualHit=value('hit'),baseDice=value('base'),damageMods=value('mods'),extraDice=value('extra');
  const error=form.querySelector('.attackerror');
  try{
    if(!name||!readTerms(manualHit).length)throw Error('Informe o nome e a fórmula de acerto.');
    const base=readTerms(baseDice);
    if(!base.length||base.some(term=>!baseTerm(term)))throw Error('Informe apenas dados positivos na base do dano.');
    if(readTerms(damageMods).some(term=>term.sides))throw Error('Use apenas números fixos nos modificadores de dano.');
    if(readTerms(extraDice).some(term=>!term.sides))throw Error('Use apenas dados no campo de dados adicionais.');
    const attacks=masterAttacks(),id=form.dataset.id||uid(),index=attacks.findIndex(x=>x.id===id);
    const entry={id,name,attack:{manual:true,manualHit,baseDice,damageMods,extraDice}};
    if(form.elements.damageType?.value)entry.attack.damageType=form.elements.damageType.value;
    if(index<0)attacks.push(entry);else attacks[index]=entry;
    if(saveMasterAttacks(attacks)){dialog.close();paintMasterAttacks()}
  }catch(err){error.textContent=err.message}
});
