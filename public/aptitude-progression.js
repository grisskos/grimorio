const aptitudeMaxRank=30;
const aptitudeTextFields=[
  ['description','Descrição do nível',1600],['benefits','Benefícios narrativos',1600],
  ['action','Tipo de ação',100],['conditions','Condições especiais',1200],['limitations','Limitações',1200]
];
const aptitudeSettings=['activation','maintenance','outsideLimit','action','conditions','limitations'];
const aptitudeModes=[['add','Cumulativa'],['replace','Substitutiva']];
const aptitudeDrafts=new WeakMap(),aptitudePreviews=new WeakMap();
const aptitudeProgress=x=>x?.category==='Aptidão'?x.progression:null;
const aptitudeRankBadge=(a,x)=>(a.abilities.includes(x.id)?x.progression.rank:0)+'/'+x.progression.max;
const aptitudeModKey=e=>JSON.stringify([e.t,e.k||'']);
const aptitudeTargets=()=>buffTargets.filter(([target])=>!buffOneShot.includes(target));
const aptitudeKeyed=t=>['skill','save','attr'].includes(t);
const aptitudeTemporaryLimit=(p,rank)=>p.intensify?.mode==='levels'?p.max-rank:p.intensify?.limit||0;

function aptitudeBenefits(p,rank,extra=0){
  extra=Math.min(aptitudeTemporaryLimit(p,rank),Math.max(0,extra));
  const effective=rank+extra,end=p.intensify?.mode==='levels'?effective:rank;
  let mods=new Map();
  const info={},text=[];
  const apply=(rows,mode)=>{
    const next=mode==='replace'&&rows.length?new Map():new Map(mods);
    for(const {op,...e} of rows){
      const key=aptitudeModKey(e),before=next.get(key)||mods.get(key)||[];
      next.set(key,(op==='default'?mode:op)==='replace'?[e]:[...before,e]);
    }
    mods=next;
  };
  for(let level=1;level<=end;level++){
    const row=p.levels[level-1]||{};
    apply(row.modifiers||[],p.mode);
    for(const key of aptitudeSettings)if(row[key]!=null)info[key]=row[key];
    if(row.description||row.benefits){
      text.push({level,description:row.description,benefits:row.benefits});
      if(p.mode==='replace'&&text.length>1){
        const prior=text.shift();
        for(const key of ['description','benefits'])if(!text[0][key]&&prior[key])text[0][key]=prior[key];
      }
    }
  }
  if(p.intensify?.mode==='extra')for(let i=0;i<extra;i++)apply(p.intensify.modifiers,'add');
  const effects=[];
  for(const rows of mods.values()){
    const base=rows[0],value=rows.reduce((sum,e)=>sum+(typeof e.v==='number'?e.v:0),0);
    const effect={t:base.t,...(base.k?{k:base.k}:{})};
    const limit=base.t==='damage'?100000:9999;
    for(let rest=value;rest;){
      const v=clamp(rest,-limit,limit);
      effects.push({...effect,v});rest-=v;
    }
    for(const e of rows)if(typeof e.v==='string')effects.push({...effect,v:e.v});
  }
  return {rank,extra,effective,info,text,effects};
}

function aptitudeModifierRow(a,e={}){
  const target=e.t||'rd',keyed=aptitudeKeyed(target);
  return '<div class="aptitude-modifier" data-aptitude-modifier><label>Estatística<select data-aptitude-target>'+
    optionList(aptitudeTargets().map(([t])=>[t,buffTargetName(a,t)]),target)+'</select></label>'+
    '<label data-aptitude-key'+(keyed?'':' hidden')+'>Qual<select>'+ (keyed?buffKeyOptions(a,target,e.k):'')+'</select></label>'+
    '<label>Valor<input data-aptitude-value maxlength="40" value="'+esc(e.v??'')+'" placeholder="+2"></label>'+
    '<label>Combinação<select data-aptitude-op>'+optionList([['default','Da progressão'],['add','Somar'],['replace','Substituir']],e.op||'default')+'</select></label>'+
    button('aptitudedelmod','Remover','skill-book-quiet')+'</div>';
}
function aptitudeModifierEditor(a,mods=[]){
  return '<fieldset><legend>Modificadores para buff</legend><div data-aptitude-modifiers>'+
    mods.map(e=>aptitudeModifierRow(a,e)).join('')+'</div>'+button('aptitudeaddmod',icon('plus')+'Adicionar modificador','skill-book-quiet')+'</fieldset>';
}
function aptitudeLevelEditor(a,row){
  return '<div class="fgrid">'+field('Custo de ativação (PE)','aptActivation',row.activation??'','number','min="0" max="999"')+
    field('Custo de manutenção (PE)','aptMaintenance',row.maintenance??'','number','min="0" max="999"')+
    '<label>Limite de PE na manutenção<select name="aptOutside">'+optionList([['','Manter anterior'],['yes','Não contabilizar'],['no','Contabilizar']],row.outsideLimit===true?'yes':row.outsideLimit===false?'no':row.outsideLimit||'')+'</select></label>'+
    field('Tipo de ação','apt_action',row.action||'','text','maxlength="100"')+'</div>'+
    aptitudeTextFields.filter(([key])=>key!=='action').map(([key,label,max])=>
      '<label>'+label+'<textarea name="apt_'+key+'" maxlength="'+max+'" rows="2">'+esc(row[key])+'</textarea></label>').join('')+
    aptitudeModifierEditor(a,row.modifiers);
}
function aptitudeProgressEditor(x,kind){
  const p=aptitudeProgress(x),extra=p?.intensify;
  return '<fieldset class="aptitude-editor" data-aptitude-editor'+(kind==='Aptidão'?'':' hidden disabled')+'><legend>Progressão da aptidão</legend>'+
    '<label class="carrycheck"><input name="aptEnabled" type="checkbox"'+(p?' checked':'')+'> Habilitar progressão por níveis</label>'+
    '<fieldset data-aptitude-settings'+(p?'':' hidden disabled')+'><div class="fgrid">'+
    field('Nível adquirido','aptRank',p?.rank||1,'number','required min="1" max="'+(p?.max||10)+'"')+
    field('Nível máximo','aptMax',p?.max||10,'number','required min="1" max="'+aptitudeMaxRank+'"')+
    '<label>Progressão<select name="aptMode">'+optionList(aptitudeModes,p?.mode||'add')+'</select></label></div>'+
    '<div data-aptitude-tabs class="aptitude-editor-tabs" role="group" aria-label="Escolher nível para editar"></div>'+
    '<div data-aptitude-copy hidden></div>'+
    '<div data-aptitude-level class="form"></div>'+
    '<label>Intensificar<select name="aptIntensify">'+optionList([['','Desativado'],['levels','Usar níveis existentes'],['extra','Benefícios por nível adicional']],extra?.mode||'')+'</select></label>'+
    '<fieldset data-aptitude-extra'+(extra?.mode==='extra'?'':' hidden disabled')+'><legend>Por nível adicional</legend>'+
    field('Máximo de níveis adicionais','aptExtraLimit',extra?.limit||1,'number','required min="1" max="'+aptitudeMaxRank+'"')+
    aptitudeModifierEditor(c(),extra?.modifiers)+'</fieldset></fieldset></fieldset>';
}
function readAptitudeModifierDraft(panel){
  return [...panel.querySelectorAll('[data-aptitude-modifier]')].map(row=>({
    t:row.querySelector('[data-aptitude-target]').value,k:row.querySelector('[data-aptitude-key] select').value,
    v:row.querySelector('[data-aptitude-value]').value,op:row.querySelector('[data-aptitude-op]').value
  }));
}
function captureAptitudeLevel(panel){
  const row=Object.fromEntries(aptitudeTextFields.map(([key])=>[key,panel.querySelector('[name=apt_'+key+']').value]));
  return {...row,activation:panel.querySelector('[name=aptActivation]').value,maintenance:panel.querySelector('[name=aptMaintenance]').value,
    outsideLimit:panel.querySelector('[name=aptOutside]').value,modifiers:readAptitudeModifierDraft(panel)};
}
function selectAptitudeLevel(form,next,initial=false){
  const draft=aptitudeDrafts.get(form),panel=form.querySelector('[data-aptitude-level]');
  if(!initial)draft.levels[draft.selected-1]=captureAptitudeLevel(panel);
  const max=clamp(Number(form.elements.aptMax.value)||1,1,aptitudeMaxRank);
  draft.selected=clamp(next,1,max);
  form.elements.aptRank.max=String(max);
  form.querySelector('[data-aptitude-tabs]').innerHTML=Array.from({length:max},(_,i)=>
    '<button type="button" class="skill-book-quiet" data-act="aptitudeeditlevel" data-v="'+(i+1)+'" aria-pressed="'+(draft.selected===i+1)+'">NV '+(i+1)+'</button>').join('');
  const copy=form.querySelector('[data-aptitude-copy]');
  copy.hidden=draft.selected<=1;copy.innerHTML=copy.hidden?'':button('aptitudecopylevel','Copiar nível anterior','skill-book-quiet');
  panel.innerHTML=aptitudeLevelEditor(c(),draft.levels[draft.selected-1]||{});
}
function initAptitudeEditor(form,x){
  if(!form?.matches?.('#custom'))return;
  aptitudeDrafts.set(form,{levels:structuredClone(aptitudeProgress(x)?.levels||[]),selected:1});
  selectAptitudeLevel(form,1,true);
}
const aptitudeInteger=(value,min,max)=>/^\d+$/.test(String(value))&&Number.isInteger(+value)&&+value>=min&&+value<=max;
function readAptitudeModifiers(rows){
  const modifiers=[],seen=new Set();
  for(const row of rows){
    const raw=String(row.v??'').trim().replace(/[−–]/g,'-');
    if(!raw)continue;
    const {t,k,op}=row,key=aptitudeModKey(row);
    if(!aptitudeTargets().some(([target])=>target===t)||!['default','add','replace'].includes(op)||aptitudeKeyed(t)&&!k||seen.has(key))
      throw Error('Use um único modificador válido por estatística em cada nível.');
    if(t==='damage')readTerms(raw);
    else if(!/^[+-]?\d{1,4}$/.test(raw))throw Error('Use um número inteiro de até quatro dígitos no modificador.');
    if(raw.length>40)throw Error('A expressão de dano deve ter até 40 caracteres.');
    const v=/^[+-]?\d+$/.test(raw)?Number(raw):raw;
    modifiers.push({t,...(aptitudeKeyed(t)?{k}:{}),v,op});
    seen.add(key);
  }
  if(modifiers.length>12)throw Error('Use até 12 modificadores por nível.');
  return modifiers;
}
function readAptitudeProgress(form){
  if(form.elements?.category?.value!=='Aptidão'||!form.elements.aptEnabled?.checked)return null;
  const {aptRank,aptMax,aptMode,aptIntensify,aptExtraLimit}=form.elements,draft=aptitudeDrafts.get(form);
  if(!draft||!aptitudeInteger(aptMax.value,1,aptitudeMaxRank)||!aptitudeInteger(aptRank.value,1,+aptMax.value))
    throw Error('Informe um nível adquirido entre 1 e o nível máximo configurado, até 30.');
  if(!['add','replace'].includes(aptMode.value)||!['','levels','extra'].includes(aptIntensify.value))throw Error('Confira as opções de progressão.');
  draft.levels[draft.selected-1]=captureAptitudeLevel(form.querySelector('[data-aptitude-level]'));
  const levels=Array.from({length:+aptMax.value},(_,index)=>{
    const row=draft.levels[index]||{},level={};
    try{
      for(const [key,label,max] of aptitudeTextFields){
        const value=String(row[key]||'').trim();
        if(value.length>max)throw Error(label+' ultrapassa o limite de caracteres.');
        if(value)level[key]=value;
      }
      for(const key of ['activation','maintenance'])if(row[key]!=null&&row[key]!==''){
        if(!aptitudeInteger(row[key],0,999))throw Error('Informe um custo inteiro entre 0 e 999 PE.');
        level[key]=+row[key];
      }
      if(row.outsideLimit!==undefined&&row.outsideLimit!=='')level.outsideLimit=row.outsideLimit===true||row.outsideLimit==='yes';
      const mods=readAptitudeModifiers(row.modifiers||[]);
      if(mods.length)level.modifiers=mods;
    }catch(error){throw Error('NV '+(index+1)+' · '+error.message)}
    return level;
  });
  const p={rank:+aptRank.value,max:+aptMax.value,mode:aptMode.value,levels};
  if(aptIntensify.value==='levels')p.intensify={mode:'levels'};
  if(aptIntensify.value==='extra'){
    if(!aptitudeInteger(aptExtraLimit.value,1,aptitudeMaxRank))throw Error('Informe de 1 a 30 níveis adicionais.');
    p.intensify={mode:'extra',limit:+aptExtraLimit.value,modifiers:readAptitudeModifiers(readAptitudeModifierDraft(form.querySelector('[data-aptitude-extra]')))};
  }
  return p;
}

function aptitudeBuffAvailable(a,link){
  if(!a||link.core!==activeCoreId(a)||!a.abilities?.includes(link.id))return false;
  const x=a.custom?.find(entry=>entry.id===link.id),p=aptitudeProgress(x);
  return !!p&&link.rank<=p.rank&&link.extra<=aptitudeTemporaryLimit(p,link.rank)&&Rules.eligible(a,x);
}
function sameAptitude(a,b){return !!a&&!!b&&a.id===b.id&&a.core===b.core}
function aptitudeBuffLink(a,x,rank,extra){return {id:x.id,core:activeCoreId(a),rank,extra}}
function aptitudePreview(a,x){
  const p=aptitudeProgress(x),stored=aptitudePreviews.get(a)?.get(x.id);
  const active=(a.buffs||[]).find(b=>b.active&&sameAptitude(b.aptitude,aptitudeBuffLink(a,x))&&aptitudeBuffAvailable(a,b.aptitude));
  const rank=clamp(stored?.rank??p.rank,1,p.rank);
  return aptitudeBenefits(p,rank,stored?.extra??(active?.aptitude.rank===rank?active.aptitude.extra:0));
}
function setAptitudePreview(a,x,rank,extra){
  if(!aptitudePreviews.has(a))aptitudePreviews.set(a,new Map());
  aptitudePreviews.get(a).set(x.id,{rank,extra});
}
function aptitudeInfo(info){
  return bookFacts([
    ['Ativação',info.activation!=null?info.activation+' PE':''],
    ['Manutenção',info.maintenance!=null?info.maintenance+' PE':''],
    ['Limite de PE',info.outsideLimit==null?'':info.outsideLimit?'Manutenção fora do limite':'Manutenção conta no limite'],
    ['Ação',info.action]
  ])+[ ['Condições',info.conditions],['Limitações',info.limitations] ].filter(([,text])=>text).map(([label,text])=>
    '<p class="aptitude-prose"><b>'+label+'</b> '+esc(text)+'</p>').join('');
}
function aptitudeEffects(a,effects){
  return effects.length?'<ul class="aptitude-effects">'+effects.map(e=>'<li>'+effectLabel(a,e)+
    (e.op==='add'?' <small>Somar</small>':e.op==='replace'?' <small>Substituir</small>':'')+'</li>').join('')+'</ul>':'';
}
function aptitudeLevelText(row){
  return [row.description,row.benefits].filter(Boolean).map(value=>'<p class="aptitude-prose">'+esc(value)+'</p>').join('');
}
function aptitudeSummary(a,x){
  const p=aptitudeProgress(x),result=aptitudePreview(a,x),available=Rules.eligible(a,x),{rank,extra,effective,info,text,effects}=result;
  const selection='<label>Nível do buff<select data-aptitude-preview-rank data-id="'+esc(x.id)+'">'+
    optionList(Array.from({length:p.rank},(_,i)=>[i+1,'NV '+(i+1)]),rank)+'</select></label>';
  const limit=aptitudeTemporaryLimit(p,rank);
  const intensify=p.intensify?'<label>Intensificar<select data-aptitude-preview-extra data-id="'+esc(x.id)+'">'+
    optionList(Array.from({length:limit+1},(_,i)=>[i,i?'+'+i:'Sem níveis adicionais']),extra)+'</select></label>':'';
  return '<div class="aptitude-summary"><div class="aptitude-level-bar" role="img" aria-label="Nível adquirido '+p.rank+' de '+p.max+'">'+
    Array.from({length:p.max},(_,i)=>'<span data-state="'+(i+1===p.rank?'current':i+1<p.rank?'learned':'future')+'" title="NV '+(i+1)+'"></span>').join('')+'</div>'+
    (available?'<div class="aptitude-preview-control">'+selection+intensify+'</div>':'')+
    bookFacts([['Adquirido','NV '+p.rank],['Adicionais na prévia',extra?'+'+extra:''],['Efetivo na prévia','NV '+effective]])+
    aptitudeInfo(info)+aptitudeEffects(a,effects)+text.map(aptitudeLevelText).join('')+'</div>';
}
function aptitudeDetails(a,x,{consult=false}={}){
  const p=aptitudeProgress(x);if(!p)return '';
  const acquired=a.abilities.includes(x.id)?p.rank:0;
  const levels=p.levels.map((row,i)=>{
    const label='NV '+(i+1)+(i+1===acquired?' · Atual':i+1<acquired?' · Adquirido':' · Não adquirido');
    return bookDisclosure(label,aptitudeLevelText(row)+aptitudeInfo(row)+aptitudeEffects(a,row.modifiers||[]),'aptitude-level-detail');
  }).join('');
  return '<section class="aptitude-progression" data-aptitude-card="'+esc(x.id)+'">'+(consult?'':aptitudeSummary(a,x))+
    bookDisclosure('Progressão por nível',levels,'aptitude-all-levels')+'</section>';
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]'),act=control?.dataset.act;
  if(!act?.startsWith('aptitude'))return;
  if(act==='aptitudebuff'){
    const a=c(),x=a?.custom.find(entry=>entry.id===control.dataset.v);
    if(!aptitudeProgress(x)||!a.abilities.includes(x.id)||!Rules.eligible(a,x))return;
    const {rank,extra,effects}=aptitudePreview(a,x),link=aptitudeBuffLink(a,x,rank,extra);
    const existing=(a.buffs||[]).find(b=>sameAptitude(b.aptitude,link)&&b.aptitude.rank===rank);
    openBuffForm(existing?.id,{name:x.name.slice(0,65)+' · NV '+rank,source:'Aptidão personalizada',effects,aptitude:link,sheet:a});
    return;
  }
  const form=control.form,draft=aptitudeDrafts.get(form);if(!draft)return;
  if(act==='aptitudeeditlevel'){selectAptitudeLevel(form,Number(control.dataset.v));form.querySelector('[aria-pressed="true"][data-act=aptitudeeditlevel]')?.focus();return}
  if(act==='aptitudecopylevel'){
    draft.levels[draft.selected-1]=structuredClone(draft.levels[draft.selected-2]||{});
    selectAptitudeLevel(form,draft.selected,true);return;
  }
  if(act==='aptitudeaddmod'){
    const list=control.previousElementSibling;
    if(list.children.length<12){list.insertAdjacentHTML('beforeend',aptitudeModifierRow(c()));list.lastElementChild.querySelector('select').focus()}
  }
  if(act==='aptitudedelmod')control.closest('[data-aptitude-modifier]')?.remove();
});
document.addEventListener('change',event=>{
  const input=event.target,form=input.form,draft=aptitudeDrafts.get(form);
  if(draft){
    if(input.name==='category'){
      const editor=form.querySelector('[data-aptitude-editor]');editor.hidden=editor.disabled=input.value!=='Aptidão';
    }
    if(input.name==='aptEnabled'){
      const options=form.querySelector('[data-aptitude-settings]');options.hidden=options.disabled=!input.checked;
    }
    if(input.name==='aptMax'&&aptitudeInteger(input.value,1,aptitudeMaxRank)){
      if(+form.elements.aptRank.value>+input.value)form.elements.aptRank.value=input.value;
      selectAptitudeLevel(form,draft.selected);
    }
    if(input.name==='aptIntensify'){
      const extra=form.querySelector('[data-aptitude-extra]');extra.hidden=extra.disabled=input.value!=='extra';
    }
    if(input.matches?.('[data-aptitude-target]')){
      const key=input.closest('[data-aptitude-modifier]').querySelector('[data-aptitude-key]');
      key.hidden=!aptitudeKeyed(input.value);key.querySelector('select').innerHTML=key.hidden?'':buffKeyOptions(c(),input.value,'');
    }
  }
  if(!input.matches?.('[data-aptitude-preview-rank],[data-aptitude-preview-extra]'))return;
  const a=c(),x=a?.custom.find(entry=>entry.id===input.dataset.id);
  if(!aptitudeProgress(x)||!a.abilities.includes(x.id))return;
  const selected=aptitudePreview(a,x),changesRank=input.hasAttribute('data-aptitude-preview-rank');
  setAptitudePreview(a,x,changesRank?Number(input.value):selected.rank,changesRank?0:Number(input.value));
  for(const block of document.querySelectorAll('[data-aptitude-card]'))if(block.dataset.aptitudeCard===x.id&&block.querySelector('.aptitude-summary')){
    block.querySelector('.aptitude-summary').outerHTML=aptitudeSummary(a,x);
    if(block===input.closest('[data-aptitude-card]'))block.querySelector(changesRank?'[data-aptitude-preview-rank]':'[data-aptitude-preview-extra]')?.focus();
  }
});
