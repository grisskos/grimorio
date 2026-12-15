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
  return ref?{id:ref.id,name:ref.name,...(ref.color?{color:ref.color,icon:ref.icon}:{})}:undefined;
}
function damageBadge(mark){
  if(!mark?.name)return '';
  const tone=bookHex(mark.color),glyph=Object.hasOwn(mechanicsIcons,mark.icon)?icon(mark.icon):'';
  return '<span class="mechanics-tag"'+(tone?' style="--damage-tone:'+tone+'"':'')+'>'+glyph+esc(mark.name)+'</span>';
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
function mechanicsRow(kind,x={},open=false){
  const type=kind==='types',key=x.id|| (type?'hb-':'')+uid();
  return '<details class="skill-book-disclosure mechanics-rule" data-mechanics-row="'+kind+'" data-id="'+esc(key)+'"'+
    (x.preset!=null?' data-preset="'+x.preset+'"':'')+(open?' open':'')+'><summary><span><b>'+esc(x.name||(type?'Novo tipo de dano':'Nova regra'))+'</b>'+
    '<small>'+ (x.archived?'Arquivada':'Homebrew')+'</small></span>'+bookExpandMark()+'</summary>'+
    '<div class="form mechanics-row-fields">'+field('Nome','ruleName',x.name||'','text','required maxlength="72"')+
    '<label>Descrição<textarea name="ruleDescription" rows="2" maxlength="2000">'+esc(x.description)+'</textarea></label>'+
    (type?'<div class="fgrid">'+field('Cor HEX','ruleColor',x.color||'#9C86CF','text','required maxlength="7" pattern="#[A-Fa-f0-9]{6}"')+
      '<label>Ícone<select name="ruleIcon">'+optionList(Object.entries(mechanicsIcons),x.icon||'gem')+'</select></label></div>':'')+
    '<label class="carrycheck"><input name="ruleArchived" type="checkbox"'+(x.archived?' checked':'')+'> Arquivar</label>'+
    button('mechanicsduplicate','Duplicar','skill-book-quiet')+'</div></details>';
}
function mechanicsCampaignEditor(config){
  const group=(kind,label)=>'<div data-mechanics-list="'+kind+'">'+(config?.[kind]||[]).map(x=>mechanicsRow(kind,x)).join('')+'</div>'+
    button('mechanicsadd',icon('plus')+label,'skill-book-quiet',kind);
  const typeModule=mechanicalModules().find(([key])=>key==='damageTypes');
  const energy=new Set(['doublePE','lockedSoul','stamina']);
  return '<div class="mechanics-central">'+bookDisclosure('Regras da casa',houseSettings(config?.house,key=>!energy.has(key)),'mechanics-section')+
    bookDisclosure('Tipos de dano',mechanicModuleOption(...typeModule,config)+
      bookDisclosure('Tipos oficiais','<p>'+Equip.allDamageTypes.map(esc).join(' · ')+'</p>','mechanics-section')+
      group('types','Adicionar tipo')+button('mechanicspresets','Adicionar conjunto homebrew','skill-book-quiet'),'mechanics-section')+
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
    bookDisclosure('Tipos de dano oficiais','<p>'+Equip.allDamageTypes.map(esc).join(' · ')+'</p>','mechanics-section')+
    (types.length?bookDisclosure('Tipos de dano homebrew','<ul class="mechanics-list">'+types.map(type=>'<li>'+damageBadge(type)+'<p>'+esc(type.description)+'</p></li>').join('')+'</ul>','mechanics-section'):'')+
    (active?bookDisclosure('Regras da casa ativas','<ul class="mechanics-list">'+active+'</ul>','mechanics-section'):'')+
    (config?.enabled.defenses?bookDisclosure('Configuração de dano','<ul class="mechanics-list">'+damageSettings.map(([key,label,opts])=>
      '<li><b>'+esc(label)+'</b><p>'+esc(opts.find(([code])=>code===config.damage?.[key])?.[1]||'A mesa define quando necessário.')+'</p></li>').join('')+'</ul>','mechanics-section'):'')+
    (config?.enabled.overflow?bookDisclosure('Cura e recuperação','<p>Habilidades configuradas podem converter cura excedente em PV temporários, respeitando o limite e a substituição usuais.</p>','mechanics-section'):'')+
    (config?.enabled.effects?bookDisclosure('Automações de rolagem','<p>Os efeitos mecânicos configurados nas habilidades aprendidas podem ser utilizados nesta campanha.</p>','mechanics-section'):'')+
    (rules.length?bookDisclosure('Regras personalizadas ativas','<ul class="mechanics-list">'+rules.map(rule=>'<li><b>'+esc(rule.name)+'</b><p>'+esc(rule.description)+'</p></li>').join('')+'</ul>','mechanics-section'):'')+'</div>');
}
document.addEventListener('click',event=>{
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
    insert(x,true);list.lastElementChild?.querySelector('input')?.focus();
  }
});
