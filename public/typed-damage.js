const defenseNames={rd:'Redução de dano',resist:'Resistência',immune:'Imunidade',weak:'Vulnerabilidade'};
const damageBounds={rows:12,amount:99999};
const typedDamageDrafts=new WeakMap();
const amountAfterReduction=(amount,reduction)=>Math.max(0,amount-Math.max(0,Number(reduction)||0));
const defenseUnit=(type,value)=>type==='immune'?'':type==='rd'?' '+value:' '+value+'%';
const physicalDamageTypes=['Cortante','Perfurante','Impacto','Cortante e Perfurante'];

function defenseSources(a){
  return [['trait','Característica permanente'],['manual','Modificador personalizado'],
    ...known(a).filter(x=>x.id).map(x=>[(x.category==='Aptidão'?'aptitude:':'ability:')+x.id,x.category+' · '+x.name]),
    ...(a.gear||[]).map(x=>[(x.type==='artifact'?'artifact:':'gear:')+x.id,(x.type==='artifact'?'Artefato':'Equipamento')+' · '+x.name]),
    ...(a.buffs||[]).map(x=>['buff:'+x.id,'Buff · '+x.name])];
}
function defenseSourceState(a,d){
  const cut=d.source.indexOf(':'),type=cut<0?d.source:d.source.slice(0,cut),id=cut<0?'':d.source.slice(cut+1);
  if(type==='trait'||type==='manual')return d.when==='always'||d.active;
  if(type==='ability'||type==='aptitude'){
    const ability=known(a).find(x=>x.id===id);
    return !!ability&&Rules.eligible(a,ability)&&(d.when==='manual'?d.active:true);
  }
  if(type==='buff'){
    const buff=(a.buffs||[]).find(x=>x.id===id);
    return !!buff&&(d.when==='always'||d.when==='manual'&&d.active||d.when==='source'&&buffList(a).includes(buff));
  }
  if(type==='gear'||type==='artifact'){
    const item=(a.gear||[]).find(x=>x.id===id);
    return !!item&&gearFunctional(item)&&(d.when==='always'||d.when==='manual'&&d.active||d.when==='source'&&arsenalInUse(item));
  }
  return false;
}
function currentDefenses(a,r){
  if(!mechanicsEnabled(a,'defenses'))return [];
  const duplicate=new Set(effectsOf(a).filter(e=>e.t==='rd'&&e.sourceId).map(e=>e.sourceId));
  const equipped=wornGear(a);
  if(r.shieldRd&&equipped.shield?.id)duplicate.add(equipped.shield.id);
  if(r.armorRd&&equipped.uniform?.id)duplicate.add(equipped.uniform.id);
  return [...(a.defenses||[]).filter(d=>defenseSourceState(a,d)),...buffList(a).flatMap(b=>b.defenses||[])].filter(d=>
    !(d.kind==='rd'&&duplicate.has(d.source.slice(d.source.indexOf(':')+1)))&&
    !(r.fragile&&['rd','resist'].includes(d.kind)));
}
function officialTypedRD(a,r){
  const {shield}=wornGear(a);
  const physical=r.shieldRd>0&&hasEnc(shield,'Reforçado')?2:0;
  return {general:Math.max(0,r.rd-physical),typed:physical?[{id:'shield-reinforced',name:'Escudo reforçado',kind:'rd',value:physical,types:physicalDamageTypes}]:[]};
}
function damageChoice(settings,key,label){
  if(!settings[key])throw Error('A campanha precisa definir '+label+' nas Regras da Casa.');
  return settings[key];
}
function distinctDefenses(rows){
  const result=new Map();
  for(const row of rows){
    const identity=row.source?.includes(':')?row.source:row.id;
    if(!result.has(identity)||result.get(identity).value<row.value)result.set(identity,row);
  }
  return [...result.values()];
}
function damageResolution(parts,{general,defenses,settings={},penetration=0,ignore=[]}){
  const combined=new Map();
  for(const {type,amount} of parts)combined.set(type,(combined.get(type)||0)+amount);
  const matching=(kind,type)=>ignore.includes(kind)?[]:distinctDefenses(defenses.filter(d=>d.kind===kind&&
    (type==null?!d.types.length:kind==='rd'?d.types.includes(type):!d.types.length||d.types.includes(type))));
  const coefficient=(rows,kind)=>rows.length>1&&damageChoice(settings,'percent','como combinar porcentagens')==='multiply'?
    rows.reduce((factor,row)=>factor*(1+kind*row.value/100),1):1+kind*Math.max(0,...rows.map(row=>row.value))/100;
  const global=ignore.includes('rd')?[]:[...(general?[{id:'general',name:'RD da ficha',value:general}]:[]),...matching('rd',null)];
  const lines=[...combined].map(([type,raw])=>{
    const immunity=matching('immune',type);
    if(immunity.length||!raw)return {type,raw,amount:0,immunity,rd:[],resistance:[],weakness:[],factor:1};
    let resistance=matching('resist',type),weakness=matching('weak',type),cancelled=false;
    if(resistance.length&&weakness.length&&damageChoice(settings,'mixed','a interação de resistência e vulnerabilidade')==='cancel'){
      resistance=[];weakness=[];cancelled=true;
    }
    const rd=matching('rd',type),factor=coefficient(resistance,-1);
    const before=factor!==1&&(global.length||rd.length)?damageChoice(settings,'resist','a ordem de resistência e RD')==='before':true;
    return {type,raw,amount:raw*coefficient(weakness,1)*(before?factor:1),factor:before?1:factor,rd,resistance,weakness,cancelled,immunity};
  });
  const needMode=lines.some(line=>line.rd.length>1||line.rd.length&&global.length)||global.length>1;
  const mode=needMode?damageChoice(settings,'rd','o acúmulo de RD'):'sum';
  const choose=all=>mode==='max'&&all.length?[all.reduce((best,row)=>row.value>best.value?row:best)]:all;
  const globalBudget=choose(global).reduce((sum,d)=>sum+d.value,0);
  const potentialTyped=lines.reduce((sum,line)=>sum+Math.min(line.amount,choose(line.rd).reduce((n,d)=>n+d.value,0)),0);
  const useTyped=mode!=='max'||potentialTyped>=Math.min(globalBudget,lines.reduce((sum,line)=>sum+line.amount,0));
  const useGlobal=mode!=='max'||!useTyped;
  let remainingPenetration=penetration;
  function subtract(line,defense,remaining){
    const possible=Math.min(line.amount,remaining),bypassed=Math.min(possible,remainingPenetration);
    if(possible<=0)return 0;
    remainingPenetration-=bypassed;line.amount=amountAfterReduction(line.amount,possible-bypassed);
    line.reductions.push({name:defense.name,value:possible-bypassed,bypassed});
    return possible;
  }
  for(const line of lines){
    line.reductions=[];
    if(useTyped)for(const row of choose(line.rd))subtract(line,row,row.value);
  }
  if(useGlobal)for(const row of choose(global)){
    let budget=row.value;
    for(const line of lines)budget-=subtract(line,row,budget);
  }
  let total=0;
  for(const line of lines){
    const value=Math.round(line.amount*line.factor*1e8)/1e8;
    if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER)throw Error('O resultado supera o limite numérico da ficha. Revise os percentuais.');
    line.final=Number.isInteger(value)?value:damageChoice(settings,'round','o arredondamento do dano')==='up'?Math.ceil(value):Math.floor(value);
    total+=line.final;
  }
  if(!Number.isSafeInteger(total))throw Error('O dano total supera o limite numérico da ficha.');
  return {total,lines};
}
function previewTypedDamage(a,parts,options,plan=[]){
  const r=liveResources(a),standard=officialTypedRD(a,r),result=damageResolution(parts,{
    general:standard.general,defenses:[...standard.typed,...currentDefenses(a,r),
      ...plan.filter(e=>!(r.fragile&&['rd','resist'].includes(e.op))).map(mechanicalDefense)],settings:mechanicsCatalog(a)?.damage,...options
  });
  const temporary=Math.min(tempOf(a,'pv'),result.total);
  return {...result,temporary,life:result.total-temporary};
}
function damageResolutionText(a,result){
  return result.lines.map(line=>[
    damageTypeLabel(a,line.type)||'Sem tipo',line.raw+' bruto',
    ...line.immunity.map(d=>'Imunidade · '+d.name),
    ...line.resistance.map(d=>'Resistência '+d.value+'% · '+d.name),
    ...line.weakness.map(d=>'Vulnerabilidade '+d.value+'% · '+d.name),
    line.cancelled?'Resistência e vulnerabilidade anuladas':'',
    ...line.reductions.map(d=>'RD '+d.value+' · '+d.name+(d.bypassed?' · '+d.bypassed+' ignorada':'')),
    line.final+' final'
  ].filter(Boolean).join(' · ')).join('\n')+'\n'+result.total+' de dano final · '+result.temporary+' PV temporários consumidos · '+result.life+' PV perdidos';
}
function applyTypedDamage(a,parts,options,plan=[]){
  const result=previewTypedDamage(a,parts,options,plan),damageLog=damageResolutionText(a,result);
  return trackResources(a,'Dano recebido',()=>{
    spendMechanicalEffects(a,plan);
    return {...(result.total?applyRes(a,'pv','sub',result.total):{}),damageLog};
  },true);
}
function openDefenses(a){
  if(!mechanicsEnabled(a,'defenses'))return;
  const r=liveResources(a),active=new Set(currentDefenses(a,r).map(d=>d.id)),sources=new Map(defenseSources(a));
  openModal('Defesas especiais','<p>RD geral da ficha <b>'+r.rd+'</b></p>'+
    '<div class="entryactions">'+button('typed-damage','Aplicar dano com prévia','add')+button('defense-edit','Adicionar defesa','btn')+'</div>'+
    '<ul class="mechanics-list">'+(a.defenses||[]).map(d=>'<li><b>'+esc(d.name)+'</b><p>'+esc(defenseNames[d.kind])+defenseUnit(d.kind,d.value)+' · '+
      esc(sources.get(d.source)||'Fonte indisponível')+' · '+(active.has(d.id)?'Ativa':'Inativa ou já incluída na ficha')+'</p>'+
      (d.types.length?'<div>'+d.types.map(type=>damageBadge(damageMark(a,type))).join(' ')+'</div>':'')+
      '<div class="entryactions">'+(d.when==='manual'?button('defense-toggle',d.active?'Desligar':'Ligar','btn small',d.id):'')+
      button('defense-edit','Editar','btn small',d.id)+button('defense-remove','Remover','linkbtn',d.id)+'</div></li>').join('')+'</ul>');
}
function defenseForm(a,id){
  const d=(a.defenses||[]).find(d=>d.id===id)||{},sources=defenseSources(a),types=damageTypeChoices(a);
  if(d.source&&!sources.some(([key])=>key===d.source))sources.push([d.source,'Fonte indisponível']);
  for(const value of d.types||[])if(!types.some(([key])=>key===value))types.push([value,damageTypeLabel(a,value)+' · Indisponível']);
  openModal(d.id?'Editar defesa':'Adicionar defesa','<form id="mechanics-defense" data-id="'+esc(d.id)+'" class="form">'+
    field('Nome','name',d.name||'','text','required maxlength="72"')+
    '<div class="fgrid"><label>Efeito<select name="kind">'+optionList(Object.entries(defenseNames),d.kind||'rd')+'</select></label>'+
    field('Valor fixo ou porcentagem','value',d.value??1,'number','required min="1" max="99999"')+'</div>'+
    '<label>Tipos de dano<select name="types" multiple size="6">'+types.map(([type,label])=>'<option value="'+esc(type)+'"'+
      (d.types?.includes(type)?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select><small>Uma defesa sem tipos selecionados é geral.</small></label>'+
    '<label>Origem<select name="source">'+optionList(sources,d.source||'trait')+'</select></label>'+
    '<label>Ativação<select name="when">'+optionList([['always','Permanente'],['source','Quando a fonte estiver em uso'],['manual','Controle manual']],d.when||'always')+'</select></label>'+
    '<p role="alert" class="attackerror"></p><div class="entryactions">'+button('special-defenses','Voltar','btn')+'<button class="add">Salvar defesa</button></div></form>');
}
function damagePortion(a,part={}){
  return '<div class="mechanics-portion">'+field('Dano bruto','amount',part.total??0,'number','required min="0" max="99999"')+
    damageTypeField(a,part.damage?.id||'')+button('typed-remove','Retirar parcela','linkbtn')+'</div>';
}
function showTypedDamage(a,master=null){
  const roll=globalThis.tableRollFeed?.latestDamage?.(sheetCampaign(a)?.id);
  openModal('Aplicar dano · '+a.name,'<form id="typed-damage-form" class="form">'+
    '<div data-damage-parts>'+damagePortion(a)+'</div>'+button('typed-add','Adicionar parcela','skill-book-quiet')+
    (roll?button('typed-import','Trazer última rolagem de dano da mesa','skill-book-quiet'):'')+
    field('Penetração de RD','penetration',0,'number','required min="0" max="99999"')+
    bookDisclosure('Ignorar defesas','<div class="form">'+Object.entries(defenseNames).map(([kind,name])=>
      '<label class="carrycheck"><input name="ignore" type="checkbox" value="'+kind+'"> '+esc(name)+'</label>').join('')+'</div>')+
    '<div data-incoming-effects></div><output class="mechanics-preview" aria-live="polite"></output><button type="submit" class="add" disabled>Confirmar dano</button></form>');
  const form=$('#typed-damage-form');typedDamageDrafts.set(form,{a,master,roll});updateTypedPreview(form);
}
function readTypedDamage(form){
  const parts=[...form.querySelectorAll('.mechanics-portion')].map(row=>({
    type:row.querySelector('[name=damageType]').value,amount:Number(row.querySelector('[name=amount]').value)
  })).filter(row=>row.amount>0);
  const data=new FormData(form);
  return {parts,options:{penetration:Number(form.elements.penetration.value),ignore:data.getAll('ignore')},selected:new Set(data.getAll('useEffect'))};
}
function incomingDamageEffects(a,parts){
  return parts.length?availableMechanicalEffects(a,['receiveDamage'],parts.map(p=>p.type)).map(e=>
    e.conditionType&&!e.type?{...e,type:e.conditionType}:e):[];
}
function updateTypedPreview(form){
  const draft=typedDamageDrafts.get(form),{a}=draft,output=form.querySelector('output'),confirm=form.querySelector('[type=submit]');
  confirm.disabled=true;
  try{
    const {parts,options}=readTypedDamage(form),available=incomingDamageEffects(a,parts),key=JSON.stringify(available);
    if(draft.effectsKey!==key){
      draft.effectsKey=key;
      form.querySelector('[data-incoming-effects]').innerHTML=mechanicalEffectChoices(available);
    }
    if(!form.checkValidity()||!parts.length){output.textContent='Informe o dano de cada parcela.';return}
    const {selected}=readTypedDamage(form),plan=mechanicalPlan(a,available.filter(e=>selected.has(e.id)));
    output.textContent=damageResolutionText(a,previewTypedDamage(a,parts,options,plan));confirm.disabled=false;
  }catch(error){output.textContent=error.message}
}
async function openMasterTypedDamage(key){
  const campaign=gmCampaign(key);
  if(!gmView||!permitted||!campaign?.mechanics?.enabled.defenses||gmQuickPending.has(key))return;
  const generation=gmGeneration;
  gmQuickPending.add(key);
  try{
    if(gmEdit?.key===key){showTypedDamage(c());return}
    const response=await apiFetch('/api/master/sheet?key='+encodeURIComponent(key),{cache:'no-store'});
    if(!response.ok)throw Error('Não foi possível carregar a ficha para a prévia.');
    const rec=await response.json();
    if(gmGeneration!==generation||!gmView||!permitted)return;
    if(!rec.campaign?.mechanics?.enabled.defenses)throw Error('A campanha mudou. Confira as regras novamente.');
    rec.sheet[campaignOverride]=rec.campaign;
    showTypedDamage(rec.sheet,{key,generation,revision:rec.revision,portrait:safePortrait(rec.portrait)});
  }catch(error){notify(error.message)}
  finally{gmQuickPending.delete(key)}
}
document.addEventListener('click',event=>{
  const b=event.target.closest('[data-act]'),act=b?.dataset.act;
  if(act==='gm-typed-damage'){void openMasterTypedDamage(b.dataset.v);return}
  const a=c();
  if(act==='special-defenses'){openDefenses(a);return}
  if(act==='typed-damage'&&mechanicsEnabled(a,'defenses')){showTypedDamage(a);return}
  if(act==='defense-edit'&&mechanicsEnabled(a,'defenses')){defenseForm(a,b.dataset.v);return}
  if(['defense-remove','defense-remove-confirm','defense-toggle'].includes(act)&&mechanicsEnabled(a,'defenses')){
    const d=(a.defenses||[]).find(row=>row.id===b.dataset.v);if(!d)return;
    if(act==='defense-remove'){
      openModal('Remover defesa','<p>'+esc(d.name)+'</p><div class="entryactions">'+button('special-defenses','Cancelar','btn')+
        button('defense-remove-confirm','Remover','add',d.id)+'</div>');return;
    }
    if(act==='defense-remove-confirm')a.defenses=a.defenses.filter(x=>x!==d);
    else if(d.when==='manual')d.active=!d.active;
    save();render();openDefenses(a);return;
  }
  if(act==='typed-add'||act==='typed-remove'||act==='typed-import'){
    const f=b.form,draft=typedDamageDrafts.get(f);if(!draft)return;
    const list=f.querySelector('[data-damage-parts]');
    if(act==='typed-add'&&list.children.length<damageBounds.rows)list.insertAdjacentHTML('beforeend',damagePortion(draft.a));
    if(act==='typed-remove'&&list.children.length>1)b.closest('.mechanics-portion').remove();
    if(act==='typed-import'&&draft.roll){
      list.innerHTML=damagePortion(draft.a,draft.roll);
      for(const input of f.querySelectorAll('[name=ignore]'))input.checked=draft.roll.ignoreDefenses?.includes(input.value)||false;
    }
    updateTypedPreview(f);
  }
});
for(const eventName of ['input','change'])document.addEventListener(eventName,event=>{
  if(typedDamageDrafts.has(event.target.form))updateTypedPreview(event.target.form);
});
document.addEventListener('submit',async event=>{
  const form=event.target,draft=typedDamageDrafts.get(form);
  if(form.id==='mechanics-defense'){
    event.preventDefault();
    const a=c();if(!mechanicsEnabled(a,'defenses'))return;
    const f=form.elements,id=form.dataset.id||uid(),old=(a.defenses||[]).find(d=>d.id===id),value=f.kind.value==='immune'?100:Number(f.value.value);
    const types=[...f.types.selectedOptions].map(option=>option.value);
    if(value>(f.kind.value==='rd'?99999:100)||types.length>24||!f.name.value.trim()||!old&&(a.defenses||[]).length>=60){
      form.querySelector('[role="alert"]').textContent='Confira o valor, o nome e a quantidade de tipos selecionados.';return;
    }
    const row={id,name:f.name.value.trim(),kind:f.kind.value,value,types,source:f.source.value,when:f.when.value,active:old?.active===true};
    if(JSON.stringify(old)!==JSON.stringify(row)){a.defenses=[...(a.defenses||[]).filter(d=>d.id!==id),row];save();render()}
    openDefenses(a);return;
  }
  if(!draft)return;
  event.preventDefault();
  const confirm=form.querySelector('[type=submit]');
  if(confirm.disabled||!form.checkValidity()||draft.saving)return;
  const {a,master}=draft,{parts,options,selected}=readTypedDamage(form);
  if(master?(!gmView||!permitted||gmGeneration!==master.generation||gmQuickPending.has(master.key)):a!==c()||!mechanicsEnabled(a,'defenses'))return;
  draft.saving=true;confirm.disabled=true;
  try{
    if(master&&JSON.stringify(gmCampaign(master.key)?.mechanics)!==JSON.stringify(mechanicsCatalog(a)))
      throw Error('As regras da campanha mudaram. Abra a prévia novamente.');
    const plan=mechanicalPlan(a,incomingDamageEffects(a,parts).filter(e=>selected.has(e.id)));
    if(plan.length!==selected.size)throw Error('Um efeito selecionado ficou indisponível. Abra a prévia novamente.');
    if(!master){applyTypedDamage(a,parts,options,plan);save();dialog.close();render();return}
    gmQuickPending.add(master.key);
    const thumb=master.portrait?await makeThumb(master.portrait):null;
    if(gmGeneration!==master.generation||!dialog.open||!form.isConnected)return;
    const sheet={...a};applyTypedDamage(sheet,parts,options,plan);
    const {response,snapshot}=await gmWriteSheet(master.key,master.revision,sheet,master.portrait,thumb);
    if(response.status===409)throw Error('A ficha mudou. Abra a prévia novamente para conferir o dano.');
    if(!response.ok)throw Error('Não foi possível salvar o dano.');
    const {revision}=await response.json();
    if(gmGeneration===master.generation){gmUpdateSheetSummary(master.key,revision,sheet,snapshot);if(form.isConnected)dialog.close();gmPaint()}
  }catch(error){form.querySelector('output').textContent=error.message}
  finally{if(master)gmQuickPending.delete(master.key);draft.saving=false}
});
