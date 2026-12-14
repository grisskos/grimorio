const artifactSubcategories=['Canalizador','Relíquia','Barreira','Ritual','Selamento','Purificação','Amplificação'];
const artifactInfoFields=[['activation','Tempo de ativação',180],['duration','Duração',180],['conditions','Condições de utilização',1600],
  ['limits','Limites de utilização',1000],['consequences','Consequências',2000],['supernatural','Propriedades sobrenaturais',6000]];
const gearModifierModes={equipped:'Enquanto equipado',held:'Enquanto empunhado',active:'Enquanto ativado',manual:'Controle manual'};
const gearModifierStateLabels={equipped:['Equipar','Desequipar'],held:['Empunhar','Soltar'],active:['Ativar','Desativar'],manual:['Ligar bônus manuais','Desligar bônus manuais']};
const gearDestroyed=x=>typeOf(x)==='artifact'&&x.artifact?.cracks===5;
const gearFunctional=x=>x.carried!==false&&!gearDestroyed(x);
const gearModeActive=(x,mode)=>gearFunctional(x)&&(mode==='equipped'?x.equipped===true:x.gearModes?.[mode]===true);
const gearModifiers=x=>Array.isArray(x.gearMods)?x.gearMods:[];
const gearModifierKey=e=>e.t+'|'+(e.k||'');
const gearModTargets=()=>[['spellhit','Acerto de feitiços'],['movement','Deslocamento'],...buffTargets.filter(([id])=>!buffOneShot.includes(id))];

function gearEffects(a){
  const out=[];
  for(const item of a.gear||[]){
    if(!gearFunctional(item))continue;
    const seen=new Set();
    for(const modifier of gearModifiers(item)){
      if(!gearModeActive(item,modifier.when)||seen.has(gearModifierKey(modifier)))continue;
      seen.add(gearModifierKey(modifier));out.push({...modifier,src:item.name,sourceId:item.id});
    }
  }
  return out;
}

const gearOptions=(values,value)=>optionList(Object.entries(values),value);
function gearModRow(a,e={t:'skill',when:'equipped'}){
  const keyed=['skill','attr','save'].includes(e.t);
  return '<div class="arsenal-custom-row" data-gear-mod><label>Estatística<select name="gearModTarget">'+optionList(gearModTargets(),e.t)+'</select></label>'+
    '<label data-gear-mod-key'+(keyed?'':' hidden')+'>Qual<select name="gearModKey">'+(keyed?buffKeyOptions(a,e.t,e.k):'')+'</select></label>'+
    field('Valor','gearModValue',e.v??'','text','maxlength="40" placeholder="Ex.: +5 ou 1d6"')+
    '<label>Quando se aplica<select name="gearModWhen">'+gearOptions(gearModifierModes,e.when)+'</select></label>'+button('artifactrowremove','Remover','skill-book-quiet')+'</div>';
}
function gearModifierEditor(a,x){
  return bookDisclosure('Modificadores da ficha','<div data-artifact-rows="mods">'+gearModifiers(x).map(e=>gearModRow(a,e)).join('')+'</div>'+
    button('artifactrowadd',icon('plus')+'Adicionar modificador','skill-book-quiet','mods'),'arsenal-advanced');
}
function readGearModifiers(form){
  const modifiers=[],keys=new Set();
  for(const row of form.querySelectorAll?.('[data-gear-mod]')||[]){
    const val=key=>row.querySelector('[name='+key+']').value.trim(),t=val('gearModTarget'),when=val('gearModWhen');
    const raw=val('gearModValue').replace(/[−–]/g,'-');if(!raw)continue;
    if(!gearModTargets().some(([id])=>id===t)||!Object.hasOwn(gearModifierModes,when))throw Error('Escolha um modificador válido.');
    const key=val('gearModKey');
    const e={t,when};if(['skill','attr','save'].includes(t))e.k=key;
    if(t==='damage'){readTerms(raw);e.v=raw}
    else{
      if(!(t==='movement'?/^[+-]?\d{1,4}(?:[.,]\d{1,2})?$/:/^[+-]?\d{1,4}$/).test(raw))throw Error('Informe um valor válido para o modificador.');
      e.v=Number(raw.replace(',','.'));if(!e.v)continue;
    }
    if(keys.has(gearModifierKey(e)))throw Error('Use um único modificador por estatística no mesmo equipamento.');
    keys.add(gearModifierKey(e));modifiers.push(e);
  }
  if(modifiers.length>20)throw Error('Use até 20 modificadores por equipamento.');
  return modifiers;
}
function gearModifierDetails(a,x){
  const mods=gearModifiers(x);if(!mods.length)return '';
  return '<section class="arsenal-prose"><h4>Modificadores</h4><ul class="arsenal-mod-list">'+mods.map(e=>{
    const active=gearModeActive(x,e.when),label=e.t==='spellhit'?'Acerto de feitiços '+sign(Number(e.v)):e.t==='movement'?'Deslocamento '+sign(Number(e.v))+' m':effectLabel(a,e);
    return '<li><b>'+label+'</b> <span>'+esc(gearModifierModes[e.when])+' · '+(active?'Ativo':'Inativo')+'</span></li>';
  }).join('')+'</ul></section>';
}
function gearModifierActions(x){
  if(!gearFunctional(x))return '';
  const modes=new Set(gearModifiers(x).map(e=>e.when));
  if(typeOf(x)==='artifact'){modes.add('equipped');modes.add('held')}
  else if(['arma','armadura','escudo'].includes(typeOf(x)))modes.delete('equipped');
  return [...modes].filter(mode=>Object.hasOwn(gearModifierModes,mode)).map(mode=>button('gearmodtoggle',gearModifierStateLabels[mode][Number(gearModeActive(x,mode))],'btn',x.id+'/'+mode)).join('');
}

function artifactPropertyRow(field={}){
  return '<div class="arsenal-custom-row" data-artifact-prop>'+fieldInput('Nome','propertyName',field.name||'',90)+fieldInput('Valor','propertyValue',field.value||'',360)+
    button('artifactrowremove','Remover','skill-book-quiet')+'</div>';
}
const fieldInput=(label,key,value,max)=>field(label,key,value,'text','maxlength="'+max+'"');

function artifactFields(a,x){
  const data=x.artifact||{};
  return '<fieldset><legend>Identificação do artefato</legend><div class="fgrid">'+field('Nome','name',x.name||'','text','required maxlength="100"')+
    field('Subcategoria opcional','artifactSubcategory',data.subcategory||'','text','maxlength="90" list="artifact-subcategories"')+gradeField(x)+'</div>'+
    '<datalist id="artifact-subcategories">'+artifactSubcategories.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist></fieldset>'+
    bookDisclosure('Propriedades e uso','<div class="form topgap">'+artifactInfoFields.map(([key,label,max])=>max>180?
      '<label>'+label+'<textarea name="artifact_'+key+'" maxlength="'+max+'" rows="3">'+esc(data[key])+'</textarea></label>':
      field(label,'artifact_'+key,data[key]||'','text','maxlength="'+max+'"')).join('')+'</div><div data-artifact-rows="props">'+(data.properties||[]).map(artifactPropertyRow).join('')+'</div>'+
    button('artifactrowadd',icon('plus')+'Adicionar propriedade','skill-book-quiet','props'),'arsenal-advanced')+commonBottom(x,1);
}

function artifactFromForm(draft,previous,form){
  const art={},subcategory=String(draft.artifactSubcategory||'').trim().slice(0,90);
  if(subcategory)art.subcategory=subcategory;
  for(const [key,,max] of artifactInfoFields){const value=String(draft['artifact_'+key]||'').trim().slice(0,max);if(value)art[key]=value}
  const custom=[];
  for(const row of form.querySelectorAll?.('[data-artifact-prop]')||[]){
    const name=row.querySelector('[name=propertyName]').value.trim(),value=row.querySelector('[name=propertyValue]').value.trim();
    if(!name&&!value)continue;
    if(!name||!value||name.length>90||value.length>360)throw Error('Preencha nome e valor de cada propriedade.');
    custom.push({name,value});
  }
  if(custom.length>24)throw Error('Use até 24 propriedades personalizadas.');
  if(custom.length)art.properties=custom;
  return art;
}

function artifactDetails(x){
  const data=x.artifact||{};
  return bookFacts([['Subcategoria',data.subcategory],...artifactInfoFields.filter(([,,max])=>max<=180).map(([key,label])=>[label,data[key]])])+
    (x.description?'<p class="skill-book-text">'+esc(x.description)+'</p>':'')+
    (data.properties?.length?'<section class="arsenal-prose"><h4>Propriedades</h4>'+bookFacts(data.properties.map(({name,value})=>[name,value]))+'</section>':'')+
    artifactInfoFields.filter(([key,,max])=>max>180&&data[key]).map(([key,label])=>'<section class="arsenal-prose"><h4>'+label+'</h4><p>'+esc(data[key])+'</p></section>').join('');
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');if(!control)return;
  const {act,v}=control.dataset,a=c();
  if(act==='artifactrowadd'){
    const group=control.form?.querySelector('[data-artifact-rows="'+v+'"]');if(!group)return;
    const props=v==='props';if(group.children.length>=(props?24:20))return;
    group.insertAdjacentHTML('beforeend',props?artifactPropertyRow():gearModRow(a));group.lastElementChild?.querySelector('input,select')?.focus();
  }
  if(act==='artifactrowremove')control.closest('.arsenal-custom-row')?.remove();
  if(act==='gearmodtoggle'){
    const [id,mode]=v.split('/'),x=a?.gear?.find(item=>item.id===id);
    if(!x||!gearFunctional(x)||!Object.hasOwn(gearModifierModes,mode))return;
    if(mode==='equipped'&&['arma','armadura','escudo'].includes(typeOf(x)))return;
    if(mode==='equipped')x.equipped=!x.equipped;
    else{x.gearModes??={};x.gearModes[mode]=!x.gearModes[mode]}
    reconcile(a);save();render();reopenGear(x.id);
  }
});
document.addEventListener('change',event=>{
  const input=event.target;if(input.name!=='gearModTarget')return;
  const row=input.closest('[data-gear-mod]'),label=row.querySelector('[data-gear-mod-key]'),select=label.querySelector('select');
  label.hidden=!['skill','attr','save'].includes(input.value);select.innerHTML=label.hidden?'':buffKeyOptions(c(),input.value,select.value);
});
