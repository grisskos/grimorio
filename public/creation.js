// Livro de Regras v2.5.2, p. 18. A rolagem usa a variante escolhida para o Grimório.
const creationPointBudget=17;
const creationPointCosts={8:-2,9:-1,10:0,11:2,12:3,13:4,14:5,15:7};
const creationRolls=new WeakMap();

function creationAttributeFields(a){
  const keys=Object.keys(Rules.attrs);
  const methods=[['fixed','Todos em 10'],['buy','Point buy'],['rolled','Rolagem']];
  return '<fieldset class="creation-attributes"><legend>Atributos</legend>'+
    '<div class="creation-methods" role="group" aria-label="Método de atributos">'+methods.map(([id,label])=>
      '<label><input type="radio" name="attributeMethod" value="'+id+'"'+(id==='fixed'?' checked':'')+'><span>'+label+'</span></label>').join('')+'</div>'+
    '<fieldset class="creation-mode" data-attr-mode="fixed" aria-label="Todos em 10"><div class="attrsedit">'+
      keys.map(k=>field(Rules.attrs[k],k,a.attrs[k],'number','readonly')).join('')+'</div></fieldset>'+
    '<fieldset class="creation-mode" data-attr-mode="buy" aria-label="Point buy" hidden disabled>'+
      '<p class="creation-budget" role="status">17 pontos disponíveis</p><p class="creation-hint">Valores de 8 a 15. Reduzir um atributo abaixo de 10 devolve pontos.</p>'+
      '<div class="attrsedit">'+keys.map(k=>field(Rules.attrs[k],k,10,'number','required min="8" max="15"')).join('')+'</div></fieldset>'+
    '<fieldset class="creation-mode" data-attr-mode="rolled" aria-label="Rolagem de atributos" hidden disabled>'+
      '<p class="creation-hint">Role 7 vezes, some os 3 maiores dados de cada grupo e distribua os 6 maiores resultados.</p>'+
      button('creationroll',icon('dice')+'Rolar 7 × 5d6kh3','add small')+
      '<fieldset class="attrsedit creation-assignments" aria-label="Distribuição dos resultados" hidden disabled>'+keys.map(k=>
        '<label>'+Rules.attrs[k]+'<select name="'+k+'" required><option value="">Escolher valor</option></select></label>').join('')+'</fieldset></fieldset></fieldset>';
}

function creationRollPanel(){
  return '<aside class="creation-rolls" aria-labelledby="creation-roll-title" hidden>'+
    '<h3 id="creation-roll-title">'+icon('dice')+'Resultados dos atributos</h3>'+
    '<div class="creation-roll-scores"></div><p class="creation-roll-progress" role="status"></p>'+
    '<details><summary>Ver os 7 grupos de dados</summary><ol class="creation-roll-details"></ol></details></aside>';
}

function rollCreationAttributes(roll=rnd){
  return Array.from({length:Object.keys(Rules.attrs).length+1},(_,i)=>{
    const dice=Array.from({length:5},()=>roll(6)).sort((a,b)=>b-a);
    return {id:String(i+1),dice,value:dice.slice(0,3).reduce((sum,n)=>sum+n,0)};
  }).sort((a,b)=>b.value-a.value);
}

function editorAttributes(form,data){
  const keys=Object.keys(Rules.attrs);
  const attrs=Object.fromEntries(keys.map(k=>[k,Number(data[k])]));
  if(form.dataset.new!=='true')return {attrs};
  if(data.attributeMethod==='fixed')return {attrs:Object.fromEntries(keys.map(k=>[k,10]))};
  if(data.attributeMethod==='buy'){
    const costs=keys.map(k=>creationPointCosts[attrs[k]]);
    if(costs.includes(undefined))return {error:'No point buy, use valores inteiros de 8 a 15.'};
    if(costs.reduce((total,cost)=>total+cost,0)>creationPointBudget)return {error:'O point buy ultrapassou o orçamento de 17 pontos.'};
    return {attrs};
  }
  if(data.attributeMethod==='rolled'){
    const rolls=creationRolls.get(form);
    if(!rolls)return {error:'Role os dados para gerar os valores dos atributos.'};
    const available=rolls.slice(0,-1);
    const assigned=keys.map(k=>available.find(roll=>roll.id===data[k]));
    if(assigned.includes(undefined)||new Set(assigned).size!==keys.length)
      return {error:'Distribua os seis resultados da rolagem, usando cada um uma vez.'};
    return {attrs:Object.fromEntries(keys.map((k,i)=>[k,assigned[i].value]))};
  }
  return {error:'Escolha um método para os atributos.'};
}

function updateCreationBudget(form){
  const mode=form.querySelector('[data-attr-mode="buy"]'),status=mode.querySelector('.creation-budget');
  const costs=[...mode.querySelectorAll('input')].map(input=>creationPointCosts[Number(input.value)]);
  if(costs.includes(undefined)){
    status.classList.add('over');
    status.textContent='Use valores inteiros de 8 a 15.';
    return;
  }
  const left=creationPointBudget-costs.reduce((total,cost)=>total+cost,0);
  status.classList.toggle('over',left<0);
  status.textContent=left<0?(-left===1?'1 ponto acima do limite':-left+' pontos acima do limite'):
    left===1?'1 ponto disponível':left+' pontos disponíveis';
}

function updateCreationAssignments(form){
  const available=creationRolls.get(form).slice(0,-1);
  const selects=[...form.querySelectorAll('.creation-assignments select')];
  const used=new Map(selects.filter(input=>input.value).map(input=>[input.value,input.name]));
  for(const select of selects){
    for(const option of select.options)option.disabled=used.has(option.value)&&used.get(option.value)!==select.name;
  }
  form.querySelector('.creation-roll-scores').innerHTML=available.map(({id,value})=>{
    const attr=used.get(id);
    return '<span class="creation-score'+(attr?' assigned':'')+'" title="Rolagem '+id+(attr?' · '+Rules.attrs[attr]:'')+'"><b>'+value+'</b><small>'+(attr||('#'+id))+'</small></span>';
  }).join('');
  form.querySelector('.creation-roll-progress').textContent=used.size+' de '+available.length+' distribuídos';
}

function showCreationRolls(form,rollButton){
  const rolls=rollCreationAttributes();
  creationRolls.set(form,rolls);
  const options=rolls.slice(0,-1).map(({id,value})=>'<option value="'+id+'">'+value+' · rolagem '+id+'</option>').join('');
  const assignments=form.querySelector('.creation-assignments');
  for(const select of assignments.querySelectorAll('select'))select.insertAdjacentHTML('beforeend',options);
  form.querySelector('.creation-roll-details').innerHTML=rolls.map(({id,dice,value},i)=>{
    const discarded=i===rolls.length-1;
    return '<li'+(discarded?' class="discarded"':'')+'><span>#'+id+'</span><span>'+dice.slice(0,3).join(' + ')+' <s aria-label="Dados descartados">'+dice.slice(3).join(', ')+'</s></span><b>'+value+'</b>'+
      (discarded?'<small>Resultado descartado</small>':'')+'</li>';
  }).join('');
  updateCreationAssignments(form);
  assignments.disabled=assignments.hidden=false;
  form.querySelector('.creation-rolls').hidden=false;
  rollButton.hidden=true;
  assignments.querySelector('select').focus();
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act="creationroll"]'),form=b?.form;
  if(form?.id==='editor'&&form.dataset.new==='true'&&!creationRolls.has(form))showCreationRolls(form,b);
});
document.addEventListener('change',e=>{
  const input=e.target,form=input.form;
  if(form?.id!=='editor'||form.dataset.new!=='true')return;
  if(input.name==='attributeMethod'){
    for(const mode of form.querySelectorAll('[data-attr-mode]'))mode.disabled=mode.hidden=mode.dataset.attrMode!==input.value;
    form.querySelector('.creation-rolls').hidden=input.value!=='rolled'||!creationRolls.has(form);
    refreshMulti(form);
  }else if(creationRolls.has(form)&&input.closest('.creation-assignments')){
    updateCreationAssignments(form);
    refreshMulti(form);
  }
});
document.addEventListener('input',e=>{
  const input=e.target,form=input.form;
  if(form?.id==='editor'&&form.dataset.new==='true'&&input.closest('[data-attr-mode="buy"]')){
    updateCreationBudget(form);
    refreshMulti(form);
  }
});
