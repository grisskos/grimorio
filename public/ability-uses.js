const abilityRestLabels={short:'Curto ou longo',long:'Apenas longo',manual:'Manual'};
const trackedAbilityUses=a=>Array.isArray(a.abilityUses)?a.abilityUses:[];
const abilityCounter=(a,key)=>trackedAbilityUses(a).find(entry=>entry.key===key);
const availableAbilityUses=counter=>counter.max-counter.spent;

function abilityUseControls(key,counter){
  const action=(act,label,disabled)=>'<button type="button" class="btn small" data-act="'+act+'" data-v="'+esc(key)+'"'+
    (disabled?' disabled':'')+'>'+label+'</button>';
  return '<div class="ability-use-controls">'+(counter?
    '<span>'+esc(abilityRestLabels[counter.rest])+(counter.shortGain?' · +'+counter.shortGain+' no curto':'')+'</span>'+
    action('abilityuse','Gastar 1 uso',counter.spent>=counter.max)+action('abilityreturn','Devolver 1',!counter.spent):'')+
    button('abilityuseconfig',counter?'Editar contador':'Limitar usos','linkbtn',key)+'</div>';
}

function abilityUseForm(a,x){
  const key=choiceKey(x),counter=abilityCounter(a,key),rest=counter?.rest||'long';
  openModal('Usos · '+x.name,'<form class="form" id="abilityuseform" data-key="'+esc(key)+'" data-sheet="'+esc(a.id)+'" data-core="'+activeCoreId(a)+'">'+
    '<div class="fgrid">'+field('Máximo de usos','max',counter?.max??'','number','min="1" max="99" step="1"')+
    '<label>Recarga<select name="rest">'+Object.entries(abilityRestLabels).map(([value,label])=>
      '<option value="'+value+'"'+(rest===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
    '<div data-short-recovery'+(rest==='short'?'':' hidden')+'>'+field('Usos recuperados no curto','shortGain',counter?.shortGain??'','number','min="1" max="99" step="1" placeholder="Todos"')+'</div>'+
    '<p class="sectionhint">Um descanso longo recupera todos os usos dos contadores vinculados a descansos. O máximo vazio remove o contador.</p>'+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+'<button type="submit" class="add">Salvar contador</button></div></form>');
}

function rechargeAbilityUses(a,kind){
  let recovered=0;
  for(const core of [a,...Object.values(a.cores||{})])for(const usage of trackedAbilityUses(core)){
    if(usage.rest==='manual'||(kind==='short'&&usage.rest!=='short'))continue;
    const gain=kind==='short'&&usage.shortGain?Math.min(usage.spent,usage.shortGain):usage.spent;
    usage.spent-=gain;recovered+=gain;
  }
  return recovered;
}

function changeAbilityUse(a,key,delta){
  const counter=abilityCounter(a,key);
  if(!counter)return false;
  const next=clamp(counter.spent+delta,0,counter.max);
  if(next===counter.spent)return false;
  counter.spent=next;
  return true;
}

document.addEventListener('click',e=>{
  const control=e.target.closest('[data-act]'),a=c();if(!control||!a)return;
  const {act,v}=control.dataset;
  if(!['abilityuseconfig','abilityuse','abilityreturn'].includes(act))return;
  const ability=known(a).find(entry=>choiceKey(entry)===v);if(!ability)return;
  if(act==='abilityuseconfig'){abilityUseForm(a,ability);return}
  if(!changeAbilityUse(a,v,act==='abilityuse'?1:-1))return;
  keepOpen=v;save();render();
});

document.addEventListener('change',e=>{
  const input=e.target,form=input.form;
  if(form?.id==='abilityuseform'&&input.name==='rest')form.querySelector('[data-short-recovery]').hidden=input.value!=='short';
});

document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='abilityuseform')return;
  e.preventDefault();
  const a=c(),{sheet,core,key}=f.dataset;
  if(a?.id!==sheet||activeCoreId(a)!==core||!known(a).some(entry=>choiceKey(entry)===key))return;
  const error=message=>{f.querySelector('[role="alert"]').textContent=message};
  const counters=trackedAbilityUses(a),existing=abilityCounter(a,key),raw=f.elements.max.value.trim();
  if(raw){
    const max=Number(raw),rest=f.elements.rest.value,gain=rest==='short'?f.elements.shortGain.value.trim():'';
    if(!Number.isInteger(max)||max<1||max>99||!Object.hasOwn(abilityRestLabels,rest))return error('Informe um máximo de 1 a 99 usos.');
    if(gain&&(!Number.isInteger(Number(gain))||Number(gain)<1||Number(gain)>max))return error('A recuperação no curto deve caber no máximo de usos.');
    if(!existing&&counters.length>=100)return error('A ficha permite até 100 contadores por núcleo.');
    const counter={key,max,rest,spent:Math.min(existing?.spent||0,max),...(gain?{shortGain:Number(gain)}:{})};
    a.abilityUses=existing?counters.map(entry=>entry===existing?counter:entry):[...counters,counter];
  }else a.abilityUses=counters.filter(entry=>entry!==existing);
  keepOpen=key;save();dialog.close();render();notify(raw?'Contador de usos salvo.':'Contador removido.');
});
