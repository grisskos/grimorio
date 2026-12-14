export const arenaTeamsScript = String.raw`
const editSlots={A:0,B:0};
let catalogTarget=null;
const numberFormat=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
const arenaNumber=value=>numberFormat.format(value);
const arenaSigned=value=>(value>0?'+':value<0?'−':'')+arenaNumber(Math.abs(value));

function arenaDisclosure(title,cls=''){
  const section=arenaElement('details','arena-disclosure '+cls),summary=arenaElement('summary');
  const icon=arenaElement('span','arena-plus');
  icon.setAttribute('aria-hidden','true');
  summary.append(arenaElement('span','',title),icon);
  section.append(summary);
  return section;
}
function arenaInput(label,type='text',value=''){
  const field=arenaElement('label'),input=arenaElement('input');
  field.textContent=label;
  input.type=type;input.value=value;
  field.append(input);
  return {field,input};
}
function arenaNumeric(label,value,min,max,commit){
  const {field,input}=arenaInput(label,'number',value);
  input.min=String(min);input.max=String(max);input.step='any';input.inputMode='decimal';
  input.onchange=()=>commit(input.value,input);
  return field;
}
function arenaSelect(label,options,value,change){
  const field=arenaElement('label'),select=arenaElement('select');
  field.textContent=label;
  for(const [id,title] of options){
    const option=arenaElement('option','',title);
    option.value=id;select.append(option);
  }
  select.value=value;select.onchange=()=>change(select.value);field.append(select);
  return {field,select};
}
function arenaCheck(label,checked,change){
  const control=arenaElement('label','arena-trait-check'),input=arenaElement('input');
  input.type='checkbox';input.checked=checked;input.onchange=()=>change(input.checked);
  control.append(input,arenaElement('span','',label));
  return control;
}
function groupedTraits(){
  const groups=new Map();
  for(const row of Balance.definitions){
    if(!groups.has(row[2]))groups.set(row[2],[]);
    groups.get(row[2]).push(row);
  }
  return groups;
}
const clearTrait=(entry,key)=>{for(const scope of ['traits','temporary'])entry[scope]=(entry[scope]||[]).filter(row=>Balance.traitKey(row)!==key)};
function setTrait(entry,scope,row){
  clearTrait(entry,Balance.traitKey(row));
  entry[scope]=Balance.selectedTraits([...(entry[scope]||[]),row]);
}
function fighterTraitEditor(host,entry,changed,permanentOnly=false,defaultsOnly=false){
  const root=defaultsOnly?host:arenaDisclosure('Características e modificadores','arena-trait-editor');
  const body=arenaElement('div','arena-trait-body');
  if(defaultsOnly)root.replaceChildren(body);
  else {root.append(body);host.replaceChildren(root)}
  const scopes=permanentOnly?[['traits','Permanente']]:[['traits','Permanente'],['temporary','Só neste confronto']];
  const warning=arenaElement('p','arena-trait-warning');
  warning.setAttribute('role','status');
  const paintWarning=()=>{warning.textContent=defaultsOnly?'':Balance.individual(entry,balance).warnings.join(' ')};
  const change=()=>{paintWarning();changed()};
  body.append(warning);paintWarning();
  if(!defaultsOnly)body.append(arenaElement('p','arena-hint',permanentOnly?'O catálogo guarda as características permanentes.':
    'Use o padrão da Arena ou informe um ajuste individual. As vantagens contra grupos entram apenas quando selecionadas.'));
  for(const [category,list] of defaultsOnly?[]:groupedTraits()){
    const block=arenaDisclosure(category,'arena-trait-category'),items=arenaElement('div','arena-trait-list');
    for(const [preset,label,,initial] of list){
      const key=Balance.traitKey({preset}),selected=scope=>(entry[scope]||[]).find(row=>row.preset===preset);
      let scope=!permanentOnly&&selected('temporary')?'temporary':selected('traits')?'traits':
        category==='Condições negativas'&&!permanentOnly?'temporary':'traits';
      let active=Boolean(selected(scope));
      const row=arenaElement('div','arena-trait-row'),options=arenaElement('div','arena-trait-options');
      const number=arenaNumeric('Ajuste individual',selected(scope)?.value??'',-100000,100000,raw=>{
        if(active){
          setTrait(entry,scope,{preset,value:raw.trim()===''?null:Number(raw)});change();
        }
      });
      number.lastElementChild && (number.lastElementChild.placeholder=arenaSigned(balance.traits[preset]??initial));
      if(!permanentOnly)options.append(arenaSelect('Duração',scopes,scope,value=>{
        const existing=selected(scope);scope=value;
        if(active){setTrait(entry,scope,existing);change()}
      }).field);
      options.append(number);
      options.hidden=!active;
      row.append(arenaCheck(label+' ('+arenaSigned(balance.traits[preset]??initial)+')',active,value=>{
        active=value;options.hidden=!value;
        if(value)setTrait(entry,scope,{preset,value:null});else clearTrait(entry,key);
        change();
      }),options);
      items.append(row);
    }
    block.append(items);body.append(block);
  }
  const customs=arenaDisclosure(defaultsOnly?'Biblioteca de modificadores personalizados':'Características personalizadas','arena-trait-category');
  const list=arenaElement('div','arena-custom-list'),editor=arenaElement('div','arena-fields arena-custom-editor');
  const name=arenaInput('Nome'),category=arenaInput('Categoria'),desc=arenaInput('Descrição');
  name.input.maxLength=100;category.input.maxLength=60;desc.input.maxLength=400;
  const {field:amountField,input:amount}=arenaInput('Modificador','number','0');
  amount.min='-100000';amount.max='100000';amount.step='any';
  let scope='traits',editKey=null;
  const scopeInput=arenaSelect('Duração',scopes,scope,value=>{scope=value});
  const status=arenaElement('p','arena-hint arena-wide');
  status.setAttribute('role','status');
  function reset(){
    editKey=null;name.input.value=category.input.value=desc.input.value='';amount.value='0';
    scope=scopeInput.select.value='traits';
  }
  function paint(){
    const rows=scopes.flatMap(([key,title])=>(entry[key]||[]).filter(row=>!row.preset).map(row=>{
      const line=arenaElement('div','arena-custom-row');
      line.append(arenaElement('span','',row.name+' · '+row.category+' · '+arenaSigned(row.value)+' · '+title),
        catalogButton('Editar',()=>{
          editKey=Balance.traitKey(row);scope=scopeInput.select.value=key;
          name.input.value=row.name;desc.input.value=row.description;category.input.value=row.category;amount.value=row.value;
          name.input.focus?.();
        }),catalogButton('Remover',()=>{clearTrait(entry,Balance.traitKey(row));reset();paint();change()}));
      return line;
    }));
    const available=defaultsOnly?[]:balance.custom.filter(row=>!scopes.some(([key])=>
      (entry[key]||[]).some(value=>Balance.traitKey(value)===Balance.traitKey(row))));
    const library=arenaElement('div','arena-actions');
    for(const row of available)library.append(catalogButton('Usar '+row.name,()=>{
      editKey=null;name.input.value=row.name;category.input.value=row.category;desc.input.value=row.description;
      amount.value=row.value;name.input.focus?.();
    }));
    list.replaceChildren(...rows,...(available.length?[library]:[]));
  }
  const saveButton=catalogButton('Salvar característica',()=>{
    const [row]=Balance.selectedTraits([{name:name.input.value,category:category.input.value,description:desc.input.value,value:amount.value}]);
    if(!row||!amount.value||!amount.reportValidity()){status.textContent='Preencha o nome e um modificador válido.';return}
    const key=Balance.traitKey(row),all=[...(entry.traits||[]),...(entry.temporary||[])];
    if(key!==editKey&&all.some(value=>Balance.traitKey(value)===key)){
      status.textContent='Já existe uma característica com esse nome neste combatente.';return;
    }
    if(editKey)clearTrait(entry,editKey);
    setTrait(entry,scope,row);reset();paint();change();status.textContent='';
  });
  editor.append(name.field,category.field,desc.field,amountField);
  if(!permanentOnly)editor.append(scopeInput.field);
  const actions=arenaElement('div','arena-actions arena-wide');
  actions.append(saveButton,catalogButton('Limpar campos',()=>{reset();status.textContent=''}));
  editor.append(actions,status);customs.append(list,editor);body.append(customs);paint();
}

function openTeamFighter(side,index,open=true){
  if(!roster(side)[index])return;
  editSlots[side]=index;
  bindFighter(side);
  setEditor(open?side:null,open);
  update(false);
}
function addTeamFighter(side){
  if(reserves[side].length>=4)return;
  reserves[side].push(makeFighter());
  openTeamFighter(side,reserves[side].length);save();
}
function removeTeamFighter(side,index){
  const entries=roster(side);
  if(entries.length<2||!entries[index])return;
  entries.splice(index,1);[fighters[side],...reserves[side]]=entries;catalogTarget=null;
  openTeamFighter(side,Math.min(index,entries.length-1),false);save();
}
function chooseCatalogSlot(side,index){
  catalogTarget={side,index};
  setEditor();
  $('catalog').open=true;
  $('catalog-destination').textContent='Selecione com “Usar como '+side+'” para substituir a posição '+(index+1)+'.';
  void loadCatalog();revealAt('catalog');
}
function replaceTeamFighter(side,entry){
  const target=catalogTarget?.side===side?catalogTarget.index:0;
  const fighter=restoreFighter({...entry,temporary:[]});
  if(target>0&&reserves[side][target-1])reserves[side][target-1]=fighter;
  else fighters[side]=fighter;
  catalogTarget=null;$('catalog-destination').textContent='';
  openTeamFighter(side,target,false);backToSetup();save();
}

function lineOfStats(values){
  const list=arenaElement('dl','arena-breakdown-stats');
  for(const [label,value] of values){
    const section=arenaElement('div');
    section.append(arenaElement('dt','',label),arenaElement('dd','',value));
    list.append(section);
  }
  return list;
}
function teamBreakdown(side,lineup,result,individualModifiers=true){
  const block=arenaElement('div','arena-team-breakdown'),group=lineup.length>1;
  if(group){
    const coord=Balance.coordination.find(row=>row[0]===result.coordination)[1];
    block.append(lineOfStats([['Poder coletivo',arenaNumber(result.total)],['Coordenação dos apoios',coord+' · ×'+arenaNumber(result.multiplier)],
      ['Ajustes da equipe',arenaSigned(result.collectivePoints)]]));
    if(result.modifiers.length)block.append(arenaElement('p','arena-hint',
      result.modifiers.map(row=>row.label+' '+arenaSigned(row.value)).join(' · ')));
  }
  for(const member of result.members){
    const entry=lineup[member.index],section=arenaElement('section','arena-breakdown-member');
    if(group)section.append(arenaElement('h4','',displayFighter(entry,side,member.index)));
    section.append(lineOfStats([['Original',arenaNumber(entry.power)],['Equivalente',arenaNumber(member.base)],
      ['Bônus',arenaSigned(member.bonuses)],['Penalidades',arenaSigned(member.penalties)],['Efetivo',arenaNumber(member.effective)],
      ...(group?[['Contribuição',arenaNumber(member.contribution)+' · '+arenaNumber(member.weight)+'%']]:[])]));
    if(individualModifiers&&member.modifiers.length){
      const rows=arenaElement('ul','arena-modifiers-list');
      for(const mod of member.modifiers)rows.append(arenaElement('li','',
        mod.label+' '+arenaSigned(mod.value)+(mod.temporary?' · temporário':'')+
        (mod.description?' · '+mod.description:'')));
      section.append(rows);
    }
    for(const warning of member.warnings)section.append(arenaElement('p','arena-trait-warning',warning));
    block.append(section);
  }
  return block;
}
function paintTeam(side,lineup,score){
  const host=$(side+'roster');
  const visible=score.members.slice(1).flatMap(member=>{
    const {name,img}=lineup[member.index];return [member.index,name,img,member.effective];
  });
  const signature=[presenting,...visible],previous=host.squadSignature;
  if(!previous||previous.length!==signature.length||signature.some((value,i)=>value!==previous[i])){
    host.squadSignature=signature;
    host.replaceChildren(...score.members.slice(1).map(member=>{
      const entry=lineup[member.index],button=catalogButton('',()=>openTeamFighter(side,member.index),'arena-roster-member');
      button.disabled=presenting;
      button.setAttribute('aria-label','Editar '+displayFighter(entry,side,member.index));
      button.append(catalogPortrait(entry),arenaElement('span','',displayFighter(entry,side,member.index)),
        arenaElement('b','',arenaNumber(member.effective)));
      return button;
    }));
  }
  host.hidden=lineup.length===1;
  $(side+'add').disabled=lineup.length>=5;
  $(side+'team-settings').hidden=lineup.length===1;
  $(side+'ledger-label').textContent=lineup.length===1?
    'Poder efetivo '+arenaNumber(score.total):'Poder coletivo '+arenaNumber(score.total);
  const ledger=$(side+'ledger');
  const detailsSignature=JSON.stringify([score,lineup.map(entry=>[entry.name,entry.power])]);
  if(ledger.scoreSignature!==detailsSignature){
    ledger.scoreSignature=detailsSignature;ledger.replaceChildren(teamBreakdown(side,lineup,score));
  }
}
function teamControls(){
  for(const side of sides){
    const host=$(side+'team-controls'),cfg=teamsConfig[side];
    const coordination=arenaSelect('Coordenação',Balance.coordination.map(([id,label])=>
      [id,label+' · ×'+arenaNumber(balance.coordination[id])]),cfg.coordination,value=>{cfg.coordination=value;update()});
    const list=arenaElement('div','arena-team-checks');
    for(const [id,label] of Balance.collective)list.append(arenaCheck(label+' ('+arenaSigned(balance.collective[id])+')',cfg.modifiers.includes(id),checked=>{
      cfg.modifiers=checked?[...cfg.modifiers,id]:cfg.modifiers.filter(value=>value!==id);update();
    }));
    host.replaceChildren(coordination.field,list);
  }
}
function narrativeImpact(result){
  if(!result.floor||$('allow').value!=='both')return '';
  return (result.applied?'Piso narrativo aplicado · ':'Piso narrativo disponível · ')+
    'chance natural A '+fmt(result.natural)+' · B '+fmt(1-result.natural)+' · piso '+fmt(result.floor);
}
function narrativeControls(){
  const host=$('arena-narrative-editor'),cfg=narrative;
  const {field:mode}=arenaSelect('Piso de vitória do azarão',Balance.narrativeModes.map(([id,label])=>
    [id,Object.hasOwn(balance.floors,id)?label+' · '+arenaNumber(balance.floors[id])+'%':label]),cfg.mode,value=>{
    cfg.mode=value;custom.hidden=value!=='custom';update();
  });
  const custom=arenaNumeric('Piso personalizado (%)',cfg.custom,0,50,raw=>{
    cfg.custom=Balance.narrativeSettings({...cfg,custom:raw}).custom;update();
  });
  custom.hidden=cfg.mode!=='custom';
  const fields=arenaElement('div','arena-fields');
  fields.append(mode,custom);
  const factors=arenaElement('div','arena-team-factors');
  for(const side of sides){
    const section=arenaDisclosure('Fatores narrativos · '+side,'arena-trait-category');
    const list=arenaElement('div','arena-team-checks');
    for(const [id,name] of Balance.factors)list.append(arenaCheck(name,cfg.factors[side].includes(id),checked=>{
      cfg.factors[side]=checked?[...cfg.factors[side],id]:cfg.factors[side].filter(value=>value!==id);update();
    }));
    section.append(list);factors.append(section);
  }
  host.replaceChildren(fields,factors);
}
function balanceControls(){
  const host=$('arena-balance-editor'),weights=arenaElement('div','arena-fields arena-weight-fields');
  weights.append(arenaElement('p','arena-hint arena-wide','O primeiro combatente contribui com 100%. Os pesos seguintes são decrescentes e valem para os dois lados.'));
  for(let i=1;i<5;i++)weights.append(arenaNumeric('Posição '+(i+1)+' (%)',balance.weights[i],0,100,(raw,input)=>{
    const next=balance.weights.slice();next[i]=raw;
    balance=Balance.settings({...balance,weights:next});
    input.value=balance.weights[i];
    [...weights.querySelectorAll?.('input')||[]].forEach((field,j)=>field.value=balance.weights[j+1]);
    update();
  }));
  const controls=[weights];
  const group=(title,type,entries,min,max)=>{
    const details=arenaDisclosure(title,'arena-trait-category'),fields=arenaElement('div','arena-fields');
    for(const [id,label] of entries)fields.append(arenaNumeric(label,balance[type][id],min,max,(raw,input)=>{
      balance=Balance.settings({...balance,[type]:{...balance[type],[id]:raw}});
      input.value=balance[type][id];teamControls();narrativeControls();update();
    }));
    details.append(fields);return details;
  };
  controls.push(group('Multiplicadores de coordenação','coordination',Balance.coordination,0,100),
    group('Modificadores coletivos','collective',Balance.collective,-100000,100000),
    group('Pisos narrativos (%)','floors',Balance.narrativeModes.slice(1,5),0,50));
  for(const [title,entries] of groupedTraits())controls.push(group(title,'traits',entries,-100000,100000));
  const library=arenaElement('div'),entry={traits:balance.custom,temporary:[]};
  fighterTraitEditor(library,entry,()=>{
    balance=Balance.settings({...balance,custom:entry.traits});
    update();
  },true,true);
  controls.push(library);
  host.replaceChildren(...controls);
}
function refreshTeamEditors(){
  teamControls();narrativeControls();balanceControls();
}
function startTeamEditor(){
  for(const side of sides)$(side+'add').onclick=()=>addTeamFighter(side);
  $('arena-balance-reset').onclick=()=>{
    if(!confirm('Restaurar os valores padrão de balanceamento da Arena?'))return;
    balance=Balance.settings();refreshTeamEditors();
    for(const side of sides)bindFighter(side);
    setEditor();update();
  };
  $('arena-data-export').onclick=async()=>{
    const hasCatalog=await loadCatalog();
    downloadArena('grimorio-arena.json',JSON.stringify({version:2,arena:snapshot(),animate:$('animate').checked,
      history:packHistory(),...(hasCatalog?{combatants:catalogEntries}:{})},null,2),'application/json');
  };
  refreshTeamEditors();
}
`;
