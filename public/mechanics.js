const mechanicsIcons={flame:'Chama',bolt:'Raio',clock:'Relógio',sparkles:'Centelha',sun:'Sol',moon:'Lua',gem:'Cristal',shield:'Escudo',skull:'Caveira',layers:'Camadas'};
const damagePresets=[
  ['Infernal','#D45054','flame','Dano demoníaco que pode deixar queimaduras negras e feridas persistentes.'],
  ['Caótico','#A477DF','sparkles','Distorções da realidade, rupturas dimensionais e energia imprevisível.'],
  ['Temporal','#80BDD4','clock','Distorção do tempo que pode envelhecer, rejuvenescer ou deteriorar tecidos.'],
  ['Espiritual','#91C7BD','layers','Atinge a essência energética de um ser vivo e abala sua harmonia.'],
  ['Puro','#EFE1AE','gem','Energia que retorna à forma mais primitiva, oposta à energia caótica.'],
  ['Solar','#E2A65B','sun','Luz abrasadora que queima a matéria e deixa marcas douradas.'],
  ['Lunar','#9FADE4','moon','Lâminas de luz lunar que cortam e drenam a vitalidade.'],
  ['Limbo','#888FA9','gem','Dano raro que surge do próprio limbo.'],
  ['Sagrado','#DABC72','sparkles','Manifesta-se pela energia reversa de maldições purificadas e seres únicos.'],
  ['Maldito','#C16E9B','skull','Essência de maldições condensada em corrupção.']
];
const mechanicsCatalog=a=>sheetCampaign(a)?.mechanics;
const mechanicsEnabled=(a,key)=>mechanicsCatalog(a)?.enabled?.[key]===true;
const campaignDamageTypes=a=>mechanicsCatalog(a)?.types||[];
function masterAttackCampaign(){return {[campaignOverride]:gmData.mesas.tables.find(table=>table.id===gmFilter)||null}}
function damageTypeDetails(a,id){
  if(!id)return null;
  const custom=campaignDamageTypes(a).find(type=>type.id===id);
  if(custom)return {...custom,unavailable:custom.archived||!mechanicsEnabled(a,'damageTypes')};
  return id.startsWith('hb-')?{id,name:'Tipo de outra campanha',unavailable:true}:{id,name:id};
}
function damageTypeLabel(a,id){return damageTypeDetails(a,id)?.name||''}
const damageTypeUsable=(a,id)=>!damageTypeDetails(a,id)?.unavailable;
function damageTypeChoices(a,current='',official=Equip.allDamageTypes){
  const choices=[...official.map(name=>[name,name]),...(mechanicsEnabled(a,'damageTypes')?campaignDamageTypes(a).filter(x=>!x.archived).map(x=>[x.id,x.name+' · Homebrew']):[])];
  if(current&&!choices.some(([id])=>id===current)){
    const ref=damageTypeDetails(a,current);
    choices.unshift([current,ref.name+(ref.unavailable?' · Indisponível':'')]);
  }
  return choices;
}
function damageTypeField(a,current=''){
  const choices=[['','Sem tipo definido'],...damageTypeChoices(a,current)];
  return '<label>Tipo de dano<select name="damageType">'+optionList(choices,current)+'</select></label>';
}
function damageMark(a,id){
  const ref=damageTypeDetails(a,id);
  return ref&&!ref.unavailable?{id:ref.id,name:ref.name,...(ref.color?{color:ref.color,icon:ref.icon}:{})}:undefined;
}
function damageBadge(mark){
  if(!mark?.name)return '';
  const tone=bookHex(mark.color),glyph=Object.hasOwn(mechanicsIcons,mark.icon)?icon(mark.icon):'';
  return '<span class="mechanics-tag"'+(tone?' style="--damage-tone:'+tone+'"':'')+'>'+glyph+esc(mark.name)+'</span>';
}
const damagePresentation={
  Cortante:['sword','#A9BBD0','Cortes provocados por lâminas e superfícies afiadas.'],
  Perfurante:['target','#B3A589','Perfurações provocadas por pontas e projéteis.'],
  Impacto:['FOR','#C3A37D','Pancadas, colisões e outros impactos físicos.'],
  'Cortante e Perfurante':['swords','#A9BBD0'],
  Ácido:['gem','#94AE6D','Dano provocado por substâncias corrosivas.'],
  Congelante:['gem','#8FC9DF','Dano causado por frio intenso e gelo.'],
  Chocante:['bolt','#E4BE67','Dano causado por descargas elétricas.'],
  Queimante:['flame','#E98D65','Dano causado por fogo e calor intenso.'],
  Sônico:['activity','#9CBDE1','Dano causado pelo som e por vibrações.'],
  Energético:['sparkles','#B49CE2','Dano provocado por energia concentrada.'],
  'Energia Reversa':['heart','#D4A3C0','Dano associado à energia reversa.'],
  Psíquico:['INT','#BB9CD9','Dano que afeta a mente.'],
  Radiante:['sun','#E0C081','Dano causado por luz e radiação.'],
  Necrótico:['skull','#99A4BC','Dano associado à deterioração e à morte.'],
  Venenoso:['ghost','#92B98C','Dano provocado por venenos e toxinas.']
};
function damageVisual(ref){
  const [glyph,tone,description]=Object.hasOwn(damagePresentation,ref.id)?damagePresentation[ref.id]:[];
  return {...ref,icon:Object.hasOwn(mechanicsIcons,ref.icon)?ref.icon:glyph||'gem',
    color:bookHex(ref.color)||tone,description:ref.description||description||''};
}
const damageTone=ref=>ref.color?' style="--damage-tone:'+ref.color+'"':'';
const damageEmblem=ref=>'<span class="damage-emblem"'+damageTone(ref)+'>'+icon(ref.icon)+'</span>';
function damageCatalogCard(ref,{editable=false,open=false}={}){
  const kind=editable||ref.id.startsWith('hb-')?'Homebrew':'Oficial';
  const visual=damageVisual({...ref,name:ref.name||'Novo tipo de dano'});
  return '<details class="skill-book-disclosure damage-catalog-card" data-damage-label="'+esc(visual.name)+'" data-damage-description="'+esc(visual.description)+'"'+
    (editable?' data-mechanics-row="types" data-id="'+esc(ref.id)+'"':'')+
    (editable&&ref.preset!=null?' data-preset="'+ref.preset+'"':'')+damageTone(visual)+(open?' open':'')+'>'+
    '<summary>'+damageEmblem(visual)+'<span class="damage-card-title"><strong>'+esc(visual.name)+'</strong><small>'+kind+(ref.archived?' · Arquivado':'')+'</small></span>'+bookExpandMark()+
    '<span class="damage-card-excerpt">'+esc(visual.description||'Sem descrição cadastrada.')+'</span></summary>'+
    '<p class="damage-card-description">'+esc(visual.description||'Sem descrição cadastrada.')+'</p>'+
    (editable?'<div class="damage-catalog-edit"><details class="skill-book-disclosure mechanics-rule"'+(open?' open':'')+'><summary><span>Editar tipo</span>'+bookExpandMark()+'</summary>'+
      mechanicsRowFields('types',ref)+'</details></div>':'')+'</details>';
}
function damageCodex(types,editable=false,actions=''){
  const official=Equip.allDamageTypes.map(id=>damageCatalogCard({id,name:id})).join('');
  const homebrew=types.map(ref=>damageCatalogCard(ref,{editable})).join('');
  return '<div class="damage-codex" data-damage-codex data-filter="official">'+
    '<div class="damage-codex-tools"><div class="damage-filters" role="group" aria-label="Filtrar catálogo">'+
    '<button type="button" data-damage-filter="official" aria-pressed="true">Oficiais</button>'+
    '<button type="button" data-damage-filter="homebrew" aria-pressed="false">Homebrew</button></div>'+
    '<label class="damage-search"><span>Buscar tipos de dano</span><input type="search" data-damage-search placeholder="Nome ou descrição"></label></div>'+
    (actions?'<div class="entryactions damage-codex-actions">'+actions+'</div>':'')+
    '<div class="damage-catalog-grid" data-damage-group="official">'+official+'</div>'+
    '<div class="damage-catalog-grid" data-damage-group="homebrew"'+(editable?' data-mechanics-list="types"':'')+' hidden>'+homebrew+'</div>'+
    '<p class="damage-empty" data-damage-empty="'+(editable?'Nenhum tipo homebrew cadastrado.':'Nenhum tipo homebrew disponível nesta campanha.')+'" role="status" hidden></p></div>';
}
function filterDamageCodex(root,filter=root.dataset.filter){
  root.dataset.filter=filter;
  const term=fold(root.querySelector('[data-damage-search]').value.trim());
  for(const button of root.querySelectorAll('[data-damage-filter]'))button.setAttribute('aria-pressed',String(button.dataset.damageFilter===filter));
  let count=0;
  for(const group of root.querySelectorAll('[data-damage-group]')){
    group.hidden=group.dataset.damageGroup!==filter;
    if(group.hidden)continue;
    for(const card of group.children){
      card.hidden=!fold(card.dataset.damageLabel+' '+card.dataset.damageDescription).includes(term);
      if(!card.hidden)count++;
    }
  }
  const empty=root.querySelector('[data-damage-empty]');
  empty.hidden=count>0;
  empty.textContent=term?'Nenhum tipo corresponde à busca.':empty.dataset.damageEmpty;
}
function mechanicalModules(){
  return [
    ['damageTypes','Tipos de dano','Disponibiliza tipos homebrew no catálogo da campanha.'],
    ['defenses','Defesas especiais','Libera a aplicação de dano por tipo e os registros de defesa na ficha.'],
    ['overflow','Cura excedente','Permite que habilidades de cura convertam parte do excedente em PV temporários.'],
    ['effects','Efeitos mecânicos de habilidades','Libera gatilhos e operações declarativas nas habilidades personalizadas.']
  ];
}
const damageSettings=[
  ['rd','Acúmulo de RD',[['sum','Somar RD'],['max','Usar a maior RD entre a geral e a específica']]],
  ['resist','Resistência com RD',[['before','Resistência antes da RD'],['after','Resistência depois da RD']]],
  ['round','Arredondar cada parcela fracionária',[['down','Para baixo'],['up','Para cima']]],
  ['percent','Resistências ou vulnerabilidades do mesmo tipo',[['max','Usar o maior percentual de cada categoria'],['multiply','Aplicar sucessivamente']]],
  ['mixed','Resistência e vulnerabilidade na mesma parcela',[['multiply','Aplicar as duas'],['cancel','Uma anula a outra']]]
];
function damageConfigFields(config,keys){
  return keys.map(key=>{
    const [,label,options]=damageSettings.find(row=>row[0]===key);
    return '<label>'+label+'<select name="damage:'+key+'">'+optionList([['','Definir quando necessário'],...options],config?.damage?.[key]||'')+'</select></label>';
  }).join('');
}
const mechanicModuleOption=(key,label,hint,config)=>'<label class="house-option"><input type="checkbox" name="mechanic:'+key+'"'+
  (config?.enabled?.[key]?' checked':'')+'><span>'+esc(label)+'<small>'+esc(hint)+'</small></span></label>';
function mechanicsRowFields(kind,x){
  return '<div class="form mechanics-row-fields">'+field('Nome','ruleName',x.name||'','text','required maxlength="72"')+
    '<label>Descrição<textarea name="ruleDescription" rows="3" maxlength="2000">'+esc(x.description)+'</textarea></label>'+
    (kind==='types'?'<div class="fgrid">'+field('Cor HEX','ruleColor',x.color||'#9C86CF','text','required maxlength="7" pattern="#[A-Fa-f0-9]{6}"')+
      '<label>Ícone<select name="ruleIcon">'+optionList(Object.entries(mechanicsIcons),x.icon||'gem')+'</select></label></div>':'')+
    '<label class="carrycheck"><input name="ruleArchived" type="checkbox"'+(x.archived?' checked':'')+'> Arquivar</label>'+
    button('mechanicsduplicate','Duplicar','skill-book-quiet')+'</div>';
}
function mechanicsRow(kind,x={},open=false){
  if(kind==='types')return damageCatalogCard({...x,id:x.id||'hb-'+uid()},{editable:true,open});
  return '<details class="skill-book-disclosure mechanics-rule" data-mechanics-row="'+kind+'" data-id="'+esc(x.id||uid())+'"'+(open?' open':'')+'><summary><span><b>'+esc(x.name||'Nova regra')+'</b>'+
    '<small>'+ (x.archived?'Arquivada':'Homebrew')+'</small></span>'+bookExpandMark()+'</summary>'+mechanicsRowFields(kind,x)+'</details>';
}
function mechanicsCampaignEditor(config){
  const group=(kind,label)=>'<div data-mechanics-list="'+kind+'">'+(config?.[kind]||[]).map(x=>mechanicsRow(kind,x)).join('')+'</div>'+
    button('mechanicsadd',icon('plus')+label,'skill-book-quiet',kind);
  const typeModule=mechanicalModules().find(([key])=>key==='damageTypes');
  const energy=new Set(['doublePE','lockedSoul','stamina']);
  return '<div class="mechanics-central">'+bookDisclosure('Regras da casa',houseSettings(config?.house,key=>!energy.has(key)),'mechanics-section')+
    bookDisclosure('Tipos de dano',mechanicModuleOption(...typeModule,config)+
      damageCodex(config?.types||[],true,button('mechanicsadd',icon('plus')+'Adicionar tipo','skill-book-quiet','types')+
        button('mechanicspresets','Adicionar conjunto homebrew','skill-book-quiet')),'mechanics-section')+
    bookDisclosure('Reduções de dano',mechanicModuleOption(...mechanicalModules().find(([key])=>key==='defenses'),config)+
      damageConfigFields(config,['rd'])+'<p class="sectionhint">A RD geral e a penetração são aplicadas uma vez por ataque. Quando for preciso distribuir RD entre parcelas, vale a ordem informada na prévia.</p>','mechanics-section')+
    bookDisclosure('Resistências, imunidades e vulnerabilidades',damageConfigFields(config,['resist','round','percent','mixed']),'mechanics-section')+
    bookDisclosure('Cura e recuperação',mechanicModuleOption(...mechanicalModules().find(([key])=>key==='overflow'),config),'mechanics-section')+
    bookDisclosure('Automações de rolagem','<p class="sectionhint">Oficial · Explosão Encadeada e Explosão Máxima seguem as habilidades adquiridas.</p>'+
      mechanicModuleOption(...mechanicalModules().find(([key])=>key==='effects'),config),'mechanics-section')+
    bookDisclosure('Energia amaldiçoada',houseSettings(config?.house,key=>energy.has(key)),'mechanics-section')+
    bookDisclosure('Regras personalizadas',group('rules','Adicionar regra'),'mechanics-section')+'</div>';
}
function readMechanicsRule(row){
  const value=name=>row.querySelector('[name='+name+']');
  const base={id:row.dataset.id,name:value('ruleName').value.trim(),description:value('ruleDescription').value.trim(),archived:value('ruleArchived').checked};
  if(row.dataset.mechanicsRow!=='types')return base;
  return {...base,color:bookHex(value('ruleColor').value),icon:value('ruleIcon').value,
    ...(row.dataset.preset!=null?{preset:Number(row.dataset.preset)}:{})};
}
function readCampaignMechanics(form,data){
  const rows=kind=>[...form.querySelectorAll('[data-mechanics-row="'+kind+'"]')].map(readMechanicsRule);
  const types=rows('types'),rules=rows('rules'),enabled=Object.fromEntries(mechanicalModules().filter(([key])=>data.has('mechanic:'+key)).map(([key])=>[key,true]));
  if(types.some(type=>!type.name||!type.color)||rules.some(rule=>!rule.name))throw Error('Confira os nomes e as cores das regras.');
  const damage=Object.fromEntries(damageSettings.map(([key])=>[key,data.get('damage:'+key)]).filter(([,value])=>value));
  return Object.keys(enabled).length||types.length||rules.length||Object.keys(damage).length?
    {enabled,types,rules,...(Object.keys(damage).length?{damage}:{})}:undefined;
}
function viewCampaignMechanics(a){
  const campaign=sheetCampaign(a);if(!campaign)return;
  const config=campaign.mechanics,types=config?.types.filter(type=>!type.archived&&config.enabled.damageTypes)||[];
  const rules=config?.rules.filter(rule=>!rule.archived)||[];
  const active=houseRules.filter(([key])=>campaign.house?.[key]).map(([,label,hint])=>'<li><b>'+esc(label)+'</b><p>'+esc(hint)+'</p></li>').join('');
  openModal('Regras da campanha · '+campaign.name,'<div class="mechanics-central">'+
    damageCodex(types)+
    (active?bookDisclosure('Regras da casa ativas','<ul class="mechanics-list">'+active+'</ul>','mechanics-section'):'')+
    (config?.enabled.defenses?bookDisclosure('Configuração de dano','<ul class="mechanics-list">'+damageSettings.map(([key,label,opts])=>
      '<li><b>'+esc(label)+'</b><p>'+esc(opts.find(([code])=>code===config.damage?.[key])?.[1]||'A mesa define quando necessário.')+'</p></li>').join('')+'</ul>','mechanics-section'):'')+
    (config?.enabled.overflow?bookDisclosure('Cura e recuperação','<p>Habilidades configuradas podem converter cura excedente em PV temporários, respeitando o limite e a substituição usuais.</p>','mechanics-section'):'')+
    (config?.enabled.effects?bookDisclosure('Automações de rolagem','<p>Os efeitos mecânicos configurados nas habilidades aprendidas podem ser utilizados nesta campanha.</p>','mechanics-section'):'')+
    (rules.length?bookDisclosure('Regras personalizadas ativas','<ul class="mechanics-list">'+rules.map(rule=>'<li><b>'+esc(rule.name)+'</b><p>'+esc(rule.description)+'</p></li>').join('')+'</ul>','mechanics-section'):'')+'</div>');
}
document.addEventListener('click',event=>{
  const filter=event.target.closest('[data-damage-filter]');
  if(filter){filterDamageCodex(filter.closest('[data-damage-codex]'),filter.dataset.damageFilter);return}
  const control=event.target.closest('[data-act]'),act=control?.dataset.act;
  if(act==='campaign-rules'){viewCampaignMechanics(c());return}
  if(!['mechanicsadd','mechanicsduplicate','mechanicspresets'].includes(act)||!gmView||!permitted)return;
  const form=control.form;if(form?.id!=='gmhouseform')return;
  const row=control.closest('[data-mechanics-row]'),kind=act==='mechanicspresets'?'types':row?.dataset.mechanicsRow||control.dataset.v;
  const list=form.querySelector('[data-mechanics-list="'+kind+'"]'),limit=kind==='types'?48:40;
  const insert=(x,open)=>list.children.length<limit&&list.insertAdjacentHTML('beforeend',mechanicsRow(kind,x,open));
  if(act==='mechanicspresets'){
    const installed=new Set([...list.children].map(item=>item.dataset.preset));
    damagePresets.forEach(([name,color,glyph,description],i)=>{
      if(!installed.has(String(i)))insert({name,color,icon:glyph,description,preset:i},false);
    });
    form.elements['mechanic:damageTypes'].checked=true;
  }else{
    const x=row?readMechanicsRule(row):{};
    if(row){delete x.id;delete x.preset;x.name=(x.name||'Regra').slice(0,64)+' · Cópia'}
    insert(x,true);
  }
  if(kind==='types'){
    const codex=list.closest('[data-damage-codex]');
    codex.querySelector('[data-damage-search]').value='';
    filterDamageCodex(codex,'homebrew');
  }
  if(act!=='mechanicspresets')list.lastElementChild?.querySelector('input')?.focus();
});
document.addEventListener('input',event=>{
  const input=event.target;
  if(input.matches('[data-damage-search]'))filterDamageCodex(input.closest('[data-damage-codex]'));
  const card=input.closest('.damage-catalog-edit')?.closest('[data-mechanics-row="types"]');
  if(!card)return;
  const ref=damageVisual(readMechanicsRule(card));
  const name=ref.name||'Novo tipo de dano',description=ref.description||'Sem descrição cadastrada.';
  card.dataset.damageLabel=name;
  card.dataset.damageDescription=ref.description;
  card.querySelector('.damage-card-title strong').textContent=name;
  card.querySelector('.damage-card-title small').textContent=ref.archived?'Homebrew · Arquivado':'Homebrew';
  for(const element of card.querySelectorAll('.damage-card-excerpt,.damage-card-description'))element.textContent=description;
  const emblem=card.querySelector('.damage-emblem');
  emblem.innerHTML=icon(ref.icon);
  for(const element of [card,emblem])element.style.setProperty('--damage-tone',ref.color||'');
});
document.addEventListener('invalid',event=>{
  const card=event.target.closest('.damage-catalog-card[data-mechanics-row]');
  if(!card)return;
  const codex=card.closest('[data-damage-codex]');
  if(card.hidden||codex.dataset.filter!=='homebrew'){
    codex.querySelector('[data-damage-search]').value='';
    filterDamageCodex(codex,'homebrew');
  }
  card.open=true;
  card.querySelector('.mechanics-rule').open=true;
  codex.closest('details').open=true;
},true);
