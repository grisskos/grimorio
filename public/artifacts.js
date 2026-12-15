const artifactSubcategories=['Canalizador','Relíquia','Barreira','Ritual','Selamento','Purificação','Amplificação'];
const artifactInfoFields=[['activation','Tempo de ativação',180],['duration','Duração',180],['conditions','Condições de utilização',1600],
  ['limits','Limites de utilização',1000],['consequences','Consequências',2000],['supernatural','Propriedades sobrenaturais',6000]];
const gearModifierModes={equipped:'Enquanto equipado',held:'Enquanto empunhado',active:'Enquanto ativado',manual:'Controle manual'};
const gearModifierStateLabels={equipped:['Equipar','Desequipar'],held:['Empunhar','Soltar'],active:['Ativar','Desativar'],manual:['Ligar bônus manuais','Desligar bônus manuais']};
const artifactResets={manual:'Manual',short:'Descanso curto',long:'Descanso longo'};
const artifactUsageModes={fixed:'Limite fixo',stat:'Estatística da ficha',manual:'Manual ou sem limite'};
const artifactStats={training:'Bônus de treinamento',level:'Nível do personagem',FOR:'Força',DES:'Destreza',CON:'Constituição',INT:'Inteligência',SAB:'Sabedoria',PRE:'Presença'};
const artifactDisplays={number:'Número',bar:'Barra',segments:'Segmentos'};
const crackStates=['Íntegro','Danificado','Danificado','Comprometido','À beira da destruição','Destruído'];
const artifactCracks=x=>Number.isInteger(x.artifact?.cracks)?clamp(x.artifact.cracks,0,5):null;
const gearDestroyed=x=>typeOf(x)==='artifact'&&artifactCracks(x)===5;
const gearFunctional=x=>x.carried!==false&&!gearDestroyed(x);
const canCorrectArtifact=()=>permitted===true&&!!gmEdit?.key&&!gmEdit.artifactCorrection;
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
function gearModifierLabel(a,e){
  if(e.t==='spellhit')return 'Acerto de feitiços '+sign(Number(e.v));
  if(e.t==='movement')return 'Deslocamento '+sign(Number(e.v))+' m';
  return effectLabel(a,e);
}
function gearModifierDetails(a,x){
  const mods=gearModifiers(x);if(!mods.length)return '';
  return '<section class="arsenal-prose"><h4>'+(typeOf(x)==='artifact'?'Bônus mecânicos':'Modificadores')+'</h4><ul class="arsenal-mod-list">'+mods.map(e=>{
    const active=gearModeActive(x,e.when),label=gearModifierLabel(a,e);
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

const artifactCounters=x=>Array.isArray(x.artifact?.counters)?x.artifact.counters:[];
function artifactCounterRow(counter={}){
  return '<div class="arsenal-custom-row arsenal-counter-editor" data-artifact-counter data-id="'+esc(counter.id||'')+'">'+
    fieldInput('Nome','counterName',counter.name||'',80)+field('Atual','counterValue',counter.value??0,'number','step="1"')+
    field('Mínimo','counterMin',counter.min??0,'number','step="1"')+field('Máximo opcional','counterMax',counter.max??'','number','step="1"')+
    fieldInput('Unidade','counterUnit',counter.unit||'',35)+field('Cor HEX','counterColor',counter.color||'','text','pattern="#[0-9a-fA-F]{6}" maxlength="7" placeholder="#80C5AC"')+
    '<label>Apresentação<select name="counterDisplay">'+gearOptions(artifactDisplays,counter.display||'number')+'</select></label>'+
    '<label>Redefinir<select name="counterReset">'+gearOptions(artifactResets,counter.reset||'manual')+'</select></label>'+
    fieldInput('Descrição','counterDescription',counter.description||'',360)+button('artifactrowremove','Remover','skill-book-quiet')+'</div>';
}
function artifactTrackerFields(x){
  const usage=x.artifact?.usage||{};
  return bookDisclosure('Contadores e utilizações','<p class="sectionhint">Na redefinição, contadores voltam ao máximo cadastrado ou ao mínimo quando não têm máximo.</p><div data-artifact-rows="counters">'+
    artifactCounters(x).map(artifactCounterRow).join('')+'</div>'+button('artifactrowadd',icon('plus')+'Adicionar contador','skill-book-quiet','counters')+
    '<fieldset class="arsenal-usage-editor"><legend>Registro de utilizações</legend><label class="carrycheck"><input type="checkbox" name="trackUsage"'+(x.artifact?.usage?' checked':'')+'> Contabilizar usos concluídos</label>'+
    '<div class="fgrid" data-artifact-usage-settings'+(x.artifact?.usage?'':' hidden')+'><label>Tipo de limite<select name="usageMode">'+gearOptions(artifactUsageModes,usage.mode||'fixed')+'</select></label>'+
    '<div data-usage-limit'+(usage.mode==='stat'?' hidden':'')+'>'+field('Limite numérico','usageLimit',usage.limit??'','number','step="1" min="0" max="999999"')+'</div>'+
    '<label data-usage-stat'+(usage.mode==='stat'?'':' hidden')+'>Estatística do limite<select name="usageStat">'+gearOptions(artifactStats,usage.stat||'training')+'</select></label>'+
    '<label>Redefinir utilizações<select name="usageReset">'+gearOptions(artifactResets,usage.reset||'manual')+'</select></label></div></fieldset>','arsenal-advanced');
}
function artifactCrackFields(x){
  const cracks=artifactCracks(x),damaged=cracks>0;
  return bookDisclosure('Rachaduras','<div class="form topgap"><label class="carrycheck"><input type="checkbox" name="trackCracks"'+
    (cracks!==null?' checked':'')+(damaged?' disabled':'')+'> Usar o sistema de cinco rachaduras</label>'+
    '<label class="carrycheck"><input type="checkbox" name="crackOveruse"'+(x.artifact?.usage?.overcrack?' checked':'')+'> Uma rachadura por uso acima do limite</label>'+
    '<p class="sectionhint">Rachaduras permanecem após descansos e redefinições. A quinta destrói o artefato.</p></div>','arsenal-advanced');
}
function artifactInt(raw,min,max,label){
  if(!/^-?\d+$/.test(String(raw))||!Number.isSafeInteger(Number(raw))||Number(raw)<min||Number(raw)>max)throw Error('Confira o valor de '+label+'.');
  return Number(raw);
}
function readArtifactTrackers(draft,previous,form){
  const counters=[];
  for(const row of form.querySelectorAll?.('[data-artifact-counter]')||[]){
    const val=key=>row.querySelector('[name='+key+']').value.trim(),name=val('counterName');
    if(!name||name.length>80)throw Error('Dê um nome a cada contador.');
    const min=artifactInt(val('counterMin')||0,-999999,999999,'mínimo do contador'),rawMax=val('counterMax');
    const max=rawMax?artifactInt(rawMax,min,999999,'máximo do contador'):null;
    const value=artifactInt(val('counterValue')||min,min,max??999999,'valor atual do contador');
    const unit=val('counterUnit'),description=val('counterDescription'),color=bookHex(val('counterColor'));
    if(val('counterColor')&&!color)throw Error('A cor do contador usa o formato #RRGGBB.');
    const display=val('counterDisplay'),reset=val('counterReset');
    if(!Object.hasOwn(artifactDisplays,display)||!Object.hasOwn(artifactResets,reset))throw Error('Escolha um tipo de contador válido.');
    counters.push({id:row.dataset.id||uid(),name,min,value,...(max!=null?{max}:{}),...(unit?{unit:unit.slice(0,35)}:{}),
      ...(description?{description:description.slice(0,360)}:{}),...(color?{color}:{}),display,reset});
  }
  if(counters.length>12)throw Error('Use até 12 contadores por artefato.');
  if(!draft.trackUsage)return counters.length?{counters}:{};
  const mode=draft.usageMode,rawLimit=String(draft.usageLimit??'').trim(),reset=draft.usageReset;
  if(!Object.hasOwn(artifactUsageModes,mode)||!Object.hasOwn(artifactResets,reset))throw Error('Escolha como o limite e a redefinição funcionam.');
  const limit=mode==='fixed'||mode==='manual'&&rawLimit?artifactInt(rawLimit,0,999999,'limite de utilização'):null;
  if(mode==='stat'&&!Object.hasOwn(artifactStats,draft.usageStat))throw Error('Escolha uma estatística da ficha para o limite.');
  const saved=previous?.artifact?.usage;
  return {...(counters.length?{counters}:{}),usage:{mode,reset,count:saved?.count||0,...(saved?.lastAt?{lastAt:saved.lastAt}:{}),
    ...(mode==='stat'?{stat:draft.usageStat}:limit!=null?{limit}:{})}};
}
function artifactLimit(a,usage){
  if(usage.mode==='stat'){
    const value=usage.stat==='training'?Rules.training(a.level):usage.stat==='level'?Number(a.level):Number(eff(a).attrs[usage.stat]);
    return Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
  }
  return usage.limit??null;
}
function artifactCounterView(x,counter){
  const max=counter.max,min=counter.min,value=counter.value,ref=x.id+'/'+counter.id;
  const range=max!=null&&max>min,ratio=range?(value-min)/(max-min)*100:0;
  const segments=counter.display==='segments'&&range&&max-min<=20;
  return '<div class="arsenal-counter" style="--counter-tone:'+(bookHex(counter.color)||'#80C5AC')+'"><div><strong>'+esc(counter.name)+'</strong>'+
    '<span class="arsenal-counter-value">'+fmt(value)+(max!=null?' / '+fmt(max):'')+(counter.unit?' '+esc(counter.unit):'')+'</span></div>'+
    (counter.description?'<p class="sectionhint">'+esc(counter.description)+'</p>':'')+
    (range&&counter.display!=='number'?'<div class="arsenal-counter-meter'+(segments?' segments':'')+'" style="--segments:'+(max-min)+'" role="progressbar" aria-label="'+esc(counter.name)+'" aria-valuemin="'+min+'" aria-valuemax="'+max+'" aria-valuenow="'+value+'"><i style="width:'+ratio+'%"></i></div>':'')+
    (gearFunctional(x)?'<div class="arsenal-row-controls">'+(value>min?button('artifactcounter',icon('minus'),'skill-book-quiet',ref+'/down','Diminuir '+counter.name):'')+
      (value<(max??999999)?button('artifactcounter',icon('plus'),'skill-book-quiet',ref+'/up','Aumentar '+counter.name):'')+
      (value!==(max??min)?button('artifactcounter','Redefinir','skill-book-quiet',ref+'/reset'):'')+'</div>':'')+'</div>';
}
function artifactTrackers(a,x){
  const counters=artifactCounters(x),usage=x.artifact?.usage;
  if(!counters.length&&!usage)return '';
  const limit=usage?artifactLimit(a,usage):null,functional=gearFunctional(x);
  const counterCards=counters.length?'<section class="arsenal-prose"><h4>Contadores</h4><div class="arsenal-counters">'+
    counters.map(counter=>artifactCounterView(x,counter)).join('')+'</div></section>':'';
  const usageCard=usage?'<section class="arsenal-prose"><h4>Utilizações</h4><div class="arsenal-counter"><div><strong>Usos concluídos</strong>'+
    '<span class="arsenal-counter-value">'+fmt(usage.count)+(limit==null?'':' / '+fmt(limit))+'</span></div>'+
    (limit!=null?'<p class="sectionhint">Limite de utilizações'+(usage.mode==='stat'?' · '+esc(artifactStats[usage.stat]||'Estatística'):'')+'</p>':'')+
    (functional&&usage.count>0?'<div class="arsenal-row-controls">'+button('artifactusagereset','Redefinir utilizações','skill-book-quiet',x.id)+'</div>':'')+
    '</div></section>':'';
  return counterCards+usageCard;
}
function artifactUseAction(a,x){
  return artifactUseCheck(a,x).allowed?button('artifactuse','Registrar uso concluído','add',x.id):'';
}
function artifactUseCheck(a,x){
  const usage=x.artifact?.usage,cracks=artifactCracks(x),limit=usage?artifactLimit(a,usage):null;
  const excess=!!usage&&limit!==null&&usage.count>=limit;
  const damage=excess&&usage.overcrack===true&&cracks!==null;
  return {allowed:gearFunctional(x)&&!!usage&&usage.count<999999&&(!excess||damage),cracks,limit,damage,breaks:damage&&cracks===4};
}
function applyArtifactCrack(x,source){
  const cracks=artifactCracks(x);if(cracks===null||cracks>=5)return false;
  x.artifact.cracks=cracks+1;
  if(cracks===4){
    x.equipped=false;delete x.gearModes;
    x.artifact.destruction={at:Date.now(),source,...(source==='overuse'?{use:x.artifact.usage.count}:{})};
  }
  return true;
}
function completeArtifactUse(a,x){
  const step=artifactUseCheck(a,x);if(!step.allowed)throw Error('O artefato não pode ser utilizado.');
  x.artifact.usage.count++;x.artifact.usage.lastAt=Date.now();
  if(step.damage)applyArtifactCrack(x,'overuse');
  return step;
}
function artifactIntegrity(x){
  const cracks=artifactCracks(x);if(cracks===null)return '';
  const label=crackStates[cracks],damaged=x.artifact.destruction;
  const crack='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m11 1-4 7 6 3-4 8M7 8 2 10m11 1 5-3"/></svg>';
  return '<section class="arsenal-integrity" data-cracks="'+cracks+'"><div class="arsenal-integrity-head"><h4>Integridade</h4><strong>'+label+' · '+cracks+'/5</strong></div>'+
    '<div class="arsenal-cracks" role="img" aria-label="'+cracks+' de 5 rachaduras">'+Array.from({length:5},(_,index)=>'<span'+(index<cracks?' class="cracked"':'')+'>'+crack+'</span>').join('')+'</div>'+
    (cracks===4?'<p class="arsenal-break-warning">A próxima rachadura destruirá permanentemente este artefato.</p>':'')+
    (cracks===5&&damaged?.use?'<p class="sectionhint">Destruído na utilização '+fmt(damaged.use)+'.</p>':'')+
    (cracks<5?button('artifactcrack',icon('plus')+'Adicionar rachadura','skill-book-quiet',x.id):
      canCorrectArtifact()?button('artifactcorrect','Corrigir registro (mestre)','skill-book-quiet',x.id):'')+'</section>';
}
function restArtifacts(a,kind){
  for(const x of a.gear||[]){
    if(typeOf(x)!=='artifact'||gearDestroyed(x))continue;
    for(const counter of artifactCounters(x))if(counter.reset===kind)counter.value=counter.max??counter.min;
    if(x.artifact?.usage?.reset===kind)x.artifact.usage.count=0;
  }
}

function refreshArtifact(a,x,{close=false,recalculate=false}={}){
  if(recalculate)reconcile(a);
  save();if(close)dialog.close();render();reopenGear(x.id);
}
function artifactUseForm(a,x){
  const step=artifactUseCheck(a,x);if(!step.allowed)return;
  const text=step.breaks?'Este uso ultrapassa o limite e causará a quinta rachadura. O artefato será destruído permanentemente.':
    step.damage?'Este uso ultrapassa o limite e adicionará uma rachadura permanente.':'Registrar uma utilização já concluída?';
  openModal('Registrar uso · '+x.name,'<form class="form" id="artifactuseform" data-sheet="'+esc(a.id)+'" data-id="'+esc(x.id)+'" data-count="'+x.artifact.usage.count+
    '" data-cracks="'+esc(step.cracks??'')+'" data-limit="'+esc(step.limit??'')+'"><p'+(step.damage?' class="arsenal-break-warning"':'')+'>'+text+
    '</p><p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">'+(step.breaks?'Registrar uso e destruir':'Registrar uso')+'</button></div></form>');
}

async function confirmArtifactCorrection(control,a,x){
  const edit=gmEdit;
  if(!canCorrectArtifact()||!gearDestroyed(x)||!dialog.open||control.disabled)return;
  control.disabled=true;
  try{
    while(gmEdit===edit&&(edit.saving||gmBody()!==edit.lastBody)){
      if(!await gmFlush(edit)){notify('Aguarde o salvamento da ficha antes de corrigir o artefato.');return}
    }
    if(gmEdit!==edit||a!==c()||!dialog.open||!control.isConnected||!gearDestroyed(x))return;
    edit.artifactCorrection=x.id;
    x.artifact.cracks=4;delete x.artifact.destruction;
    x.equipped=false;delete x.gearModes;
    refreshArtifact(a,x,{close:true,recalculate:true});
    if(await gmFlush(edit)&&gmEdit===edit&&c()===a&&artifactCracks(x)===4)notify('Registro corrigido para quatro rachaduras.');
  }finally{control.disabled=false}
}

function artifactFields(a,x){
  const data=x.artifact||{};
  return '<fieldset><legend>Identificação do artefato</legend><div class="fgrid">'+field('Nome','name',x.name||'','text','required maxlength="100"')+
    field('Subcategoria opcional','artifactSubcategory',data.subcategory||'','text','maxlength="90" list="artifact-subcategories"')+gradeField(x)+'</div>'+
    '<datalist id="artifact-subcategories">'+artifactSubcategories.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist>'+damageTypeField(a,x.damageType||'')+'</fieldset>'+
    bookDisclosure('Propriedades e uso','<div class="form topgap">'+artifactInfoFields.map(([key,label,max])=>max>180?
      '<label>'+label+'<textarea name="artifact_'+key+'" maxlength="'+max+'" rows="3">'+esc(data[key])+'</textarea></label>':
      field(label,'artifact_'+key,data[key]||'','text','maxlength="'+max+'"')).join('')+'</div><div data-artifact-rows="props">'+(data.properties||[]).map(artifactPropertyRow).join('')+'</div>'+
    button('artifactrowadd',icon('plus')+'Adicionar propriedade','skill-book-quiet','props'),'arsenal-advanced')+artifactTrackerFields(x)+artifactCrackFields(x)+commonBottom(x,1);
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
  const trackers=readArtifactTrackers(draft,previous,form),cracks=artifactCracks(previous||{}),tracking=draft.trackCracks||cracks>0;
  if(tracking)art.cracks=cracks??0;
  if(draft.crackOveruse){
    if(!tracking||!trackers.usage||trackers.usage.mode!=='stat'&&trackers.usage.limit==null)throw Error('Para gerar rachaduras por excesso, configure o sistema e um limite de utilização.');
    trackers.usage.overcrack=true;
  }
  if(previous?.artifact?.destruction)art.destruction=previous.artifact.destruction;
  return {...art,...trackers};
}

function artifactDetails(a,x){
  const data=x.artifact||{};
  const supernatural=gearTextSection('Propriedades sobrenaturais',data.supernatural,'arsenal-narrative');
  const rules=artifactInfoFields.filter(([key,,max])=>max>180&&key!=='supernatural').map(([key,label])=>gearTextSection(label,data[key])).join('');
  const properties=data.properties?.length?'<section class="arsenal-prose"><h4>Propriedades</h4><dl class="arsenal-property-list">'+
    data.properties.map(({name,value})=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl></section>':'';
  const trackers=artifactTrackers(a,x)+artifactIntegrity(x);
  return supernatural+(rules?'<div class="arsenal-artifact-rules">'+rules+'</div>':'')+properties+
    (trackers?'<div class="arsenal-artifact-trackers">'+trackers+'</div>':'');
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');if(!control)return;
  const {act,v}=control.dataset,a=c();
  if(act==='artifactrowadd'){
    const group=control.form?.querySelector('[data-artifact-rows="'+v+'"]');if(!group)return;
    const max={props:24,mods:20,counters:12}[v];if(!max||group.children.length>=max)return;
    group.insertAdjacentHTML('beforeend',v==='props'?artifactPropertyRow():v==='counters'?artifactCounterRow():gearModRow(a));group.lastElementChild?.querySelector('input,select')?.focus();
  }
  if(act==='artifactrowremove')control.closest('.arsenal-custom-row')?.remove();
  if(act==='artifactcorrect'||act==='artifactcorrectconfirm'){
    const item=a?.gear?.find(item=>item.id===v);if(!item||!gearDestroyed(item)||!canCorrectArtifact())return;
    if(act==='artifactcorrect')openModal('Correção administrativa','<p>Confirme somente se a quinta rachadura foi registrada por engano. O artefato voltará a quatro rachaduras, com os bônus desligados e o contador de usos preservado.</p><div class="entryactions">'+
      button('close','Cancelar','btn')+button('artifactcorrectconfirm','Confirmar correção','add',item.id)+'</div>');
    else void confirmArtifactCorrection(control,a,item);
  }
  if(act==='artifactcrack'||act==='artifactcrackconfirm'){
    const [id,expected]=v.split('/'),x=a?.gear?.find(item=>item.id===id);
    if(!x||typeOf(x)!=='artifact')return;
    const cracks=artifactCracks(x);if(cracks===null||cracks>=5)return;
    if(act==='artifactcrack'){
      if(dialog.open)return;
      openModal('Adicionar rachadura · '+x.name,'<p>'+(cracks===4?'A próxima rachadura destruirá permanentemente este artefato.':'Registrar mais uma rachadura permanente?')+'</p><div class="entryactions">'+
        button('close','Cancelar','btn')+button('artifactcrackconfirm',cracks===4?'Confirmar destruição':'Adicionar rachadura','add',id+'/'+cracks)+'</div>');
      return;
    }
    if(!dialog.open||Number(expected)!==cracks)return;
    applyArtifactCrack(x,'manual');refreshArtifact(a,x,{close:true,recalculate:true});
  }
  if(act==='gearmodtoggle'){
    const [id,mode]=v.split('/'),x=a?.gear?.find(item=>item.id===id);
    if(!x||!gearFunctional(x)||!Object.hasOwn(gearModifierModes,mode))return;
    if(mode==='equipped'&&['arma','armadura','escudo'].includes(typeOf(x)))return;
    if(mode==='equipped')x.equipped=!x.equipped;
    else{x.gearModes??={};x.gearModes[mode]=!x.gearModes[mode]}
    reconcile(a);save();render();reopenGear(x.id);
  }
  if(['artifactuse','artifactusagereset','artifactcounter'].includes(act)){
    const [id,counterId,op]=v.split('/'),x=a?.gear?.find(item=>item.id===id);
    if(!x||typeOf(x)!=='artifact'||!gearFunctional(x))return;
    if(act==='artifactuse'){if(!dialog.open)artifactUseForm(a,x);return}
    if(act==='artifactusagereset'){
      if(x.artifact?.usage?.count){x.artifact.usage.count=0;refreshArtifact(a,x)}
      return;
    }
    const counter=artifactCounters(x).find(entry=>entry.id===counterId);if(!counter||!['up','down','reset'].includes(op))return;
    const next=op==='reset'?counter.max??counter.min:clamp(counter.value+(op==='up'?1:-1),counter.min,counter.max??999999);
    if(next!==counter.value){counter.value=next;refreshArtifact(a,x)}
  }
});
document.addEventListener('submit',event=>{
  const form=event.target;if(form.id!=='artifactuseform')return;
  event.preventDefault();if(form.dataset.consumed||!dialog.open)return;
  const a=c(),x=a?.gear?.find(item=>item.id===form.dataset.id),usage=x?.artifact?.usage;
  if(a?.id!==form.dataset.sheet||!x||!usage||!gearFunctional(x)||Number(form.dataset.count)!==usage.count){form.querySelector('[role="alert"]').textContent='O artefato foi atualizado. Abra o controle de uso novamente.';return}
  const step=artifactUseCheck(a,x);
  if(!step.allowed||String(step.cracks??'')!==form.dataset.cracks||String(step.limit??'')!==form.dataset.limit){form.querySelector('[role="alert"]').textContent='O limite ou a integridade mudou. Abra o controle novamente.';return}
  form.dataset.consumed='true';completeArtifactUse(a,x);refreshArtifact(a,x,{close:true,recalculate:step.damage});
});
document.addEventListener('change',event=>{
  const input=event.target,form=input.form;
  if(form?.id==='gearform'&&input.name==='trackUsage'){form.querySelector('[data-artifact-usage-settings]').hidden=!input.checked;return}
  if(form?.id==='gearform'&&input.name==='usageMode'){
    form.querySelector('[data-usage-limit]').hidden=input.value==='stat';form.querySelector('[data-usage-stat]').hidden=input.value!=='stat';return;
  }
  if(input.name!=='gearModTarget')return;
  const row=input.closest('[data-gear-mod]'),label=row.querySelector('[data-gear-mod-key]'),select=label.querySelector('select');
  label.hidden=!['skill','attr','save'].includes(input.value);select.innerHTML=label.hidden?'':buffKeyOptions(c(),input.value,select.value);
});
