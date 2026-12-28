/* Equipamentos por tipo: arma (tabela do livro), armadura (uniforme), escudo, acessório e outros itens. */
const gearTypes=[['arma','Arma','Armas','sword'],['armadura','Armadura','Armaduras','shield'],['escudo','Escudo','Escudos','shieldhalf'],
  ['amaldicoada','Ferramenta amaldiçoada','Ferramentas amaldiçoadas','wand'],['artifact','Artefato','Artefatos','gem'],['consumivel','Consumível','Consumíveis','heart'],
  ['acessorio','Acessório','Acessórios','star'],['ferramenta','Ferramenta','Ferramentas','gear'],['item','Outro item','Diversos','folder']];
const typeOf=x=>gearTypes.some(t=>t[0]===x?.type)?x.type:'item';
const gearTypeInfo=t=>gearTypes.find(x=>x[0]===t)||gearTypes.at(-1);
const findWeapon=name=>Equip.weapons.find(w=>w.name===name);
const findAccessory=name=>Equip.accessories.find(w=>w.name===name);
const damageTypeName=code=>({'Ct':'Cortante','Pf':'Perfurante','Im':'Impacto','Ct e Pf':'Cortante e Perfurante'}[code]||code||'');
const catLabel={corpo:'corpo a corpo',distancia:'à distância',arremesso:'de arremesso'};
let gearDraftType='arma';
const initialGearDrafts=new WeakMap();
function catalogGearSlots(x){
  if(x.type==='arma')return findWeapon(x.base)?.slots;
  if(x.type==='armadura')return Equip.uniforms[x.mod||'comum']?.slots;
  if(x.type==='escudo')return Equip.shields[x.shield||'leve']?.slots;
}
function gearSlotsCustom(x){
  const standard=catalogGearSlots(x);
  return x.slotsCustom===true||standard==null||Number(x.slots??1)!==standard;
}
function gearSlotsField(x,fallback){
  const standard=catalogGearSlots(x);
  const slots=x.slots??(x.id?1:standard??fallback);
  return '<div class="arsenal-slot-field">'+field(x.type==='artifact'?'Espaços ocupados':'Espaços por unidade','slots',slots,'number','min="0" max="999" step="0.5" required aria-describedby="gear-slot-mode"')+
    '<div class="arsenal-slot-mode"><small id="gear-slot-mode" role="status"></small>'+
    '<button type="button" class="skill-book-quiet" data-act="gearslotsreset" hidden>Restaurar padrão</button></div></div>';
}
function gearLoadPreview(f,applyStandard=false){
  const {slots,qty,carried,base,mod,shield}=f.elements;
  const standard=catalogGearSlots({type:f.dataset.type,base:base?.value,mod:mod?.value,shield:shield?.value});
  const custom=f.dataset.slotsCustom==='1';
  if(applyStandard&&!custom)slots.value=standard??1;
  f.querySelector('#gear-slot-mode').textContent=standard==null?'Carga manual':custom?'Personalizada · padrão '+fmt(standard):'Automática · catálogo';
  f.querySelector('[data-act="gearslotsreset"]').hidden=standard==null||!custom;
  const preview=f.querySelector('[data-gear-load-preview]');
  if(!slots.validity.valid||!qty.validity.valid){preview.textContent='';return}
  const a=c(),draft={slots:Number(slots.value),qty:Number(qty.value),carried:carried.checked};
  const load=inventory({...a,gear:[...(a.gear||[]).filter(x=>!f.dataset.id||x.id!==f.dataset.id),draft]});
  const status=load.used>load.max?'Acima do máximo':load.overloaded?'Sobrecarregado':'Dentro do limite';
  preview.textContent='Carga prevista · '+fmt(load.used)+' / '+fmt(load.limit)+' espaços normais · '+status;
  preview.dataset.load=load.used>load.max?'over':load.overloaded?'heavy':'normal';
}
function weaponGrip(w,grip){const parts=String(w?.damage||'').split('/');return grip==='2'&&parts[1]?parts[1]:parts[0]}
function weaponDefaultAttr(a,w){
  if(!w)return 'FOR';if(w.cat==='distancia')return 'DES';
  const finesse=w.cat==='arremesso'||w.props.includes('Fineza');
  return finesse&&Rules.mod(a.attrs.DES)>Rules.mod(a.attrs.FOR)?'DES':'FOR';
}
function weaponOptions(current){
  const groups=[['Simples','corpo'],['Simples','distancia'],['Simples','arremesso'],['Complexas','corpo'],['Complexas','distancia'],['Complexas','arremesso']];
  return '<option value="">Arma personalizada (preencher à mão)</option>'+groups.map(([tier,cat])=>'<optgroup label="'+tier+' · '+catLabel[cat]+'">'+Equip.weapons.filter(w=>w.tier===tier&&w.cat===cat).map(w=>'<option value="'+esc(w.name)+'" '+(w.name===current?'selected':'')+'>'+esc(w.name)+(w.damage?' · '+esc(w.damage)+' '+esc(w.type):'')+'</option>').join('')+'</optgroup>').join('');
}
function optionList(values,current){return values.map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(current)?'selected':'')+'>'+esc(l)+'</option>').join('')}
function gradeField(x){return '<label>Grau da ferramenta<select name="grade">'+optionList(Equip.grades.map(g=>[g,g]),x.grade||'Sem grau')+'</select></label>'}
const armorName=x=>x?.protection==='rd'?'Armadura':'Uniforme';
const armorBonusLabel=x=>x?.protection==='rd'?'RD':'Defesa';
function armorDefaultName(protection,mod){
  const name=armorName({protection});
  return mod&&mod!=='comum'?name+' ('+(Equip.uniforms[mod]||Equip.uniforms.comum).name+')':name;
}
function armorOptions(x){
  return optionList(Object.entries(Equip.uniforms).map(([key,u])=>
    [key,key==='comum'?armorName(x)+' comum':u.name+' · '+armorBonusLabel(x)+' +'+u.def]),x.mod||'comum');
}
const armorText=x=>x?.protection==='rd'&&(!x.mod||x.mod==='comum')?'Sem bônus de redução de dano.':
  (Equip.uniforms[x?.mod]||Equip.uniforms.comum).text;
const enchantText=(e,x)=>e.name==='Blindado'&&x.protection==='rd'?'+2 na RD da armadura.':e.text;
function uniqueRow(u={}){return '<div class="uniquerow"><div class="uniquehead"><span class="micro">Encantamento único</span>'+button('gearuniqueremove','Remover','tinytext')+'</div><input name="uname" maxlength="80" placeholder="Nome (opcional)" value="'+esc(u.name||'')+'"><textarea name="utext" maxlength="2000" placeholder="Efeito do encantamento">'+esc(u.text||'')+'</textarea></div>'}
function uniqueBox(x){return '<fieldset class="uniquebox"><legend>Encantamentos únicos (homebrew)</legend><div id="uniquelist">'+(x.unique||[]).map(uniqueRow).join('')+'</div>'+button('gearunique',icon('plus')+'Encantamento único','btn')+'</fieldset>'}
function commonBottom(x,slots,minQty=1){return '<div class="fgrid">'+(x.type==='artifact'?'<input type="hidden" name="qty" value="1">':field('Quantidade','qty',x.qty??1,'number','min="'+minQty+'" max="999" required'))+gearSlotsField(x,slots??1)+'</div><label class="carrycheck"><input type="checkbox" name="carried" '+(x.carried!==false?'checked':'')+'> Carregado pelo personagem</label><p class="sectionhint arsenal-load-preview" data-gear-load-preview role="status"></p><label>'+(x.type==='artifact'?'Descrição':'Anotações')+'<textarea name="description" maxlength="6000">'+esc(x.description)+'</textarea></label>'+gearAppearanceFields(x)+
  '<div data-gear-mod-editor'+(x.type==='armadura'||gearCanTheme(x)||gearModifiers(x).length?'':' hidden')+'>'+gearModifierEditor(c(),x)+'</div><p class="attackerror" id="gearerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+'<button type="submit" class="add">Salvar</button></div>'}
function gearFields(a,type,x){
  x={...x,type};
  if(type==='artifact')return artifactFields(a,x);
  if(type==='arma'){
    const w=findWeapon(x.base);
    return '<label>Arma do livro<select name="base">'+weaponOptions(x.base||'')+'</select></label><div id="gearinfo" class="gearinfo"></div>'+
      field('Nome','name',x.name||'','text','required maxlength="100"')+
      '<div class="fgrid"><label id="gripbox">Empunhadura<select name="grip">'+optionList([['1','Uma mão'],['2','Duas mãos']],x.grip||'1')+'</select></label>'+
      field('Dano base','damage',x.damage??'','text','maxlength="40" placeholder="Ex.: 1d8 ou 1d12 + 1d4"')+
      '<label>Tipo de dano<select name="dmgType">'+optionList(damageTypeChoices(a,damageTypeName(x.dmgType)||'Cortante',['Cortante e Perfurante',...Equip.allDamageTypes]),damageTypeName(x.dmgType)||'Cortante')+'</select></label>'+
      field('Níveis de dano extras','levels',x.levels||0,'number','min="-6" max="12" step="1"')+
      field('Crítico a partir de','crit',x.crit||w?.crit||20,'number','min="2" max="20" step="1"')+
      '<label>Atributo<select name="attr">'+optionList([['FOR','Força'],['DES','Destreza']],x.attr||'FOR')+'</select></label></div>'+
      '<div class="gearpreview" id="gearpreview" aria-live="polite"></div>'+
      rollCostField(a,x.peCost,'ao rolar acerto')+
      '<label class="carrycheck"><input type="checkbox" name="trained" '+(x.trained?'checked':'')+'> Treinado com esta arma</label>'+
      '<label class="carrycheck"><input type="checkbox" name="showAttack" '+(x.showAttack!==false?'checked':'')+'> Mostrar na aba Ataques</label>'+
      '<fieldset><legend>Propriedades extras</legend><div class="propchecks" id="propchecks"></div>'+field('Outras propriedades','extraText',x.extraText||'','text','maxlength="200" placeholder="Ex.: Mortal d8, Pesada [14], Modular Pf"')+'</fieldset>'+
      gradeField(x)+'<fieldset id="enchbox" class="enchbox"></fieldset>'+uniqueBox(x)+commonBottom(x,1);
  }
  if(type==='armadura'){
    return '<div class="fgrid"><label>Proteção<select name="protection">'+optionList([['ca','Uniforme (Defesa)'],['rd','Armadura (RD)']],x.protection||'ca')+'</select></label>'+
      '<label>Revestimento<select name="mod">'+armorOptions(x)+'</select></label></div><div id="gearinfo" class="gearinfo"></div>'+
      field('Nome','name',x.name||armorDefaultName(x.protection,x.mod),'text','required maxlength="100"')+
      '<label class="carrycheck"><input type="checkbox" name="equipped" '+(x.equipped!==false?'checked':'')+'> Vestindo</label>'+
      gradeField(x)+'<fieldset id="enchbox" class="enchbox"></fieldset>'+uniqueBox(x)+commonBottom(x,1);
  }
  if(type==='escudo'){
    return '<label>Escudo<select name="shield">'+optionList(Object.entries(Equip.shields).map(([k,s])=>[k,s.name+' · RD '+s.rd]),x.shield||'leve')+'</select></label><div id="gearinfo" class="gearinfo"></div>'+
      field('Nome','name',x.name||'','text','required maxlength="100"')+
      '<label class="carrycheck"><input type="checkbox" name="equipped" '+(x.equipped!==false?'checked':'')+'> Empunhando (conta RD e penalidade)</label>'+
      gradeField(x)+'<fieldset id="enchbox" class="enchbox"></fieldset>'+uniqueBox(x)+commonBottom(x,1);
  }
  if(type==='acessorio'){
    const costs=[1,2,3,4];
    return '<label>Acessório do livro<select name="base"><option value="">Acessório personalizado</option>'+costs.map(n=>'<optgroup label="Custo '+n+'">'+Equip.accessories.filter(o=>o.cost===n).map(o=>'<option value="'+esc(o.name)+'" '+(o.name===x.base?'selected':'')+'>'+esc(o.name)+'</option>').join('')+'</optgroup>').join('')+'</select></label><div id="gearinfo" class="gearinfo"></div>'+
      field('Nome','name',x.name||'','text','required maxlength="100"')+field('Efeito (para acessórios personalizados)','effect',x.effect||'','text','maxlength="200"')+commonBottom(x,1);
  }
  if(type==='consumivel')return consumableFields(a,x)+commonBottom(x,0.5,0);
  return field('Nome','name',x.name||'','text','required maxlength="100"')+'<div class="fgrid">'+gradeField(x).replace('Grau da ferramenta','Grau')+field('Categoria','kind',x.kind||'','text','maxlength="160"')+field(type==='amaldicoada'?'Propriedade especial':'Dano ou bônus','effect',x.effect||'','text','maxlength="160"')+'</div><p class="sectionhint">Padrão 1 espaço · consumível 0,5 · item pesado 2 · arma massiva 4.</p>'+commonBottom(x,1);
}
function gearForm(id){
  const a=c(),x=(a.gear||[]).find(o=>o.id===id),type=x?typeOf(x):gearDraftType;
  if(x&&gearDestroyed(x))return;
  openModal(x?'Editar '+x.name:'Adicionar equipamento',(x?'':'<div class="cattabs geartabs" role="tablist" aria-label="Tipo de equipamento">'+gearTypes.map(([k,l])=>'<button type="button" role="tab" class="cattab" data-act="geartype" data-v="'+k+'" aria-selected="'+(k===type)+'">'+l+'</button>').join('')+'</div>')+'<form class="form" id="gearform" data-id="'+esc(x?.id||'')+'" data-type="'+type+'">'+gearFields(a,type,x||{})+'</form>');
  const f=$('#gearform');f.dataset.base=x?.base||'';
  f.dataset.slotsCustom=x&&gearSlotsCustom(x)?'1':'';
  gearSync(f,'',x);gearLoadPreview(f);
  initialGearDrafts.set(f,gearFormSnapshot(f));
  watchGearImages(f);
}
function gearDraft(f){
  const fd=new FormData(f),d=Object.fromEntries(fd),el=f.elements;
  d.enchant=fd.getAll('ench');d.xprop=fd.getAll('xprop');
  d.unique=fd.getAll('utext').map((t,i)=>({name:(fd.getAll('uname')[i]||'').trim(),text:String(t).trim()})).filter(u=>u.text||u.name);
  for(const k of ['trained','showAttack','equipped','carried'])d[k]=!!el[k]?.checked;
  return d;
}
const gearFormSnapshot=f=>JSON.stringify([gearDraft(f),f.dataset.slotsCustom]);
function draftToItem(d,type){
  const item={type,name:String(d.name||'').trim(),qty:type==='consumivel'?Number(d.qty):Number(d.qty)||1,slots:Number(d.slots),carried:d.carried,description:String(d.description||'').trim()};
  if(type==='arma'){const w=findWeapon(d.base);Object.assign(item,{base:w?w.name:'',grip:d.grip||'1',damage:String(d.damage||'').trim(),dmgType:d.dmgType,levels:clamp(Math.trunc(Number(d.levels)||0),-6,12),crit:clamp(Math.trunc(Number(d.crit)||20),2,20),attr:d.attr==='DES'?'DES':'FOR',trained:d.trained,showAttack:d.showAttack,extraProps:d.xprop,extraText:String(d.extraText||'').trim(),grade:d.grade,enchant:d.enchant,unique:d.unique})}
  if(type==='armadura')Object.assign(item,{protection:d.protection==='rd'?'rd':'ca',mod:Equip.uniforms[d.mod]?d.mod:'comum',equipped:d.equipped,grade:d.grade,enchant:d.enchant,unique:d.unique});
  if(type==='escudo')Object.assign(item,{shield:Equip.shields[d.shield]?d.shield:'leve',equipped:d.equipped,grade:d.grade,enchant:d.enchant,unique:d.unique});
  if(type==='acessorio'){const o=findAccessory(d.base);Object.assign(item,{base:o?o.name:'',effect:String(d.effect||'').trim()})}
  if(['item','ferramenta','amaldicoada'].includes(type))Object.assign(item,{grade:d.grade,kind:String(d.kind||'').trim(),effect:String(d.effect||'').trim()});
  return item;
}
// Propriedades efetivas da arma: as do livro, as extras marcadas e as de texto livre.
function weaponProps(x){
  const w=findWeapon(x.base),list=[...(w?.props||[]),...(x.extraProps||[]),...String(x.extraText||'').split(',').map(s=>s.trim()).filter(Boolean)];
  if(hasEnc(x,'Defensora')&&!list.some(p=>Equip.propKey(p)==='Aparar'))list.push('Aparar');
  return [...new Set(list)];
}
function weaponStats(a,x){
  const w=findWeapon(x.base),props=weaponProps(x),gi=Equip.gradeIndex(x.grade);
  const each=w?.name==='Chicote Espinhento';
  let dice=x.damage||'';
  if(Equip.parseDice(dice)){
    if(each){const p=Equip.parseDice(dice);dice=p.dice.map(d=>Equip.shiftDamage('1d'+d,x.levels||0)).join(' + ')+(p.flat?' + '+p.flat:'')}
    else dice=Equip.shiftDamage(dice,x.levels||0);
  }
  const baseDice=dice;
  if(hasEnc(x,'Potente'))dice=Equip.addDie(baseDice);
  const flat=[[Equip.weaponBonus[gi],'grau'],[hasEnc(x,'Cruel')?3:0,'Cruel'],[hasEnc(x,'Poderosa')?2:0,'Poderosa']].filter(([v])=>v);
  let fatal=Number(Equip.propValue(props,'Fatal'))||0;
  if(hasEnc(x,'Afiada'))fatal=fatal?({4:6,6:8,8:10,10:12}[fatal]||fatal):8;
  return {w,props,dice,baseDice,flat,flatTotal:flat.reduce((s,[v])=>s+v,0),hit:hasEnc(x,'Precisa')?2:0,crit:clamp((Number(x.crit)||w?.crit||20)-(hasEnc(x,'Certeira')?1:0),2,20),
    fatal,mortal:Number(Equip.propValue(props,'Mortal'))||0,destroy:hasEnc(x,'Destruidora'),attr:x.attr==='DES'?'DES':'FOR',type:x.dmgType||damageTypeName(w?.type)};
}
function damageLine(a,x,st=weaponStats(a,x),{showType=true}={}){
  if(!Equip.parseDice(st.dice))return st.w&&!st.w.damage?(st.w.name==='Rede'?'Sem dano (enreda)':'Usa o seu dano desarmado'):'Dano não configurado';
  return st.dice+(st.flat.length?' + '+st.flatTotal:'')+' '+st.attr+(showType&&st.type?' · '+damageTypeLabel(a,st.type):'');
}
function shownProps(x,st){const list=st.props.map(p=>Equip.propKey(p)==='Fatal'&&hasEnc(x,'Afiada')?'Fatal d'+st.fatal+' (Afiada)':p);if(hasEnc(x,'Afiada')&&!st.props.some(p=>Equip.propKey(p)==='Fatal'))list.push('Fatal d'+st.fatal+' (Afiada)');return list}
function weaponPropertyEntries(props){
  const seen=new Set();
  return props.flatMap(name=>{
    const key=Equip.propKey(name);
    if(seen.has(key))return [];
    seen.add(key);return [[name,Equip.props[key]||'']];
  });
}
function propList(props){
  return '<ul class="proplist">'+weaponPropertyEntries(props).map(([name,text])=>'<li><b>'+esc(name)+'</b>'+(text?' — '+esc(text):'')+'</li>').join('')+'</ul>';
}
function weaponInfo(w){
  if(!w)return '<p class="sectionhint">Escolha uma arma do livro para preencher dano, crítico, propriedades e espaços, ou preencha à mão.</p>';
  return '<div class="infohead"><b>'+esc(w.name)+'</b><span>'+esc(w.tier)+' · '+catLabel[w.cat]+' · '+(w.group?'grupo '+esc(w.group):'sem grupo')+' · custo '+w.cost+' · p. '+w.page+'</span></div>'+
    '<div class="infostats"><span>Dano <b>'+esc(w.damage||'—')+' '+esc(w.type)+'</b></span><span>Crítico <b>'+w.crit+'</b></span><span>Espaços <b>'+w.slots+'</b></span></div>'+
    propList(w.props)+(Equip.special[w.name]?'<p class="special"><b>Especial:</b> '+esc(Equip.special[w.name])+'</p>':'');
}
function enchantState(type,x,name,req){
  const gi=Equip.gradeIndex(x.grade),list=x.enchant||[],w=type==='arma'?findWeapon(x.base):null,dmg=String(x.dmgType||damageTypeName(w?.type)||'');
  const ok={cortepf:()=>/Cortante|Perfurante/.test(dmg),distancia:()=>!w||w.cat==='distancia',corpo:()=>!w||w.cat==='corpo',arremesso:()=>!w||w.cat==='arremesso'||(w.props||[]).some(p=>Equip.propKey(p)==='Arremessável'),
    grau2:()=>gi>=3,grau1:()=>gi>=4,cruel:()=>list.includes('Cruel'),outroEnc:()=>list.some(n=>n!==name),semDestruidora:()=>!list.includes('Destruidora'),semCerteira:()=>!list.includes('Certeira'),
    destruidor:()=>list.includes('Destruidor'),espinhoso:()=>list.includes('Espinhoso'),escudoLeveMedio:()=>['leve','medio'].includes(x.shield),propulsor:()=>list.includes('Propulsor'),revestimentoPesado:()=>['medio','robusto'].includes(x.mod)};
  return !req||!ok[req]||ok[req]();
}
function renderEnchants(f,type,x,original){
  const box=$('#enchbox');if(!box)return;
  if(original&&!box.dataset.ready)x={...x,enchant:original.enchant||[]};box.dataset.ready='1';
  const max=Equip.enchantSlots[type][Equip.gradeIndex(x.grade)],list=Equip.enchantments[type];
  // Remove marcações que deixaram de valer (grau menor, pré-requisito perdido).
  let chosen=(x.enchant||[]).filter(n=>list.some(e=>e.name===n));
  for(let changed=true;changed;){changed=false;for(const n of chosen){const e=list.find(o=>o.name===n);if(!enchantState(type,{...x,enchant:chosen},n,e.req)){chosen=chosen.filter(o=>o!==n);changed=true}}}
  chosen=chosen.slice(0,max);x.enchant=chosen;
  const special=Equip.gradeIndex(x.grade)===5?'<p class="sectionhint">Ferramentas de grau especial ganham uma habilidade única: registre-a como Encantamento único abaixo.</p>':'';
  const charges=chosen.some(n=>list.find(e=>e.name===n)?.charges)?'<p class="sectionhint">Encantamentos com cargas dividem '+Rules.training(c().level)+' cargas por descanso longo (bônus de treinamento).</p>':'';
  box.innerHTML='<legend>Encantamentos · '+chosen.length+' de '+max+'</legend>'+(max?'':'<p class="sectionhint">'+(x.grade&&x.grade!=='Sem grau'?'Este grau ainda não recebe encantamentos.':'Escolha o grau para liberar os encantamentos.')+'</p>')+
    '<div class="enchlist">'+list.map(e=>{const on=chosen.includes(e.name),allowed=enchantState(type,{...x,enchant:chosen},e.name,e.req),full=!on&&chosen.length>=max,dis=!on&&(!allowed||full);
      return '<label class="enchopt'+(dis?' off':'')+'"><input type="checkbox" name="ench" value="'+esc(e.name)+'" '+(on?'checked':'')+' '+(dis?'disabled':'')+'><span><b>'+esc(e.name)+'</b>'+(e.charges?' <small>cargas</small>':'')+'<small>'+esc(enchantText(e,x))+'</small>'+(e.req?'<small class="'+(allowed?'muted':'unmet')+'">'+esc(Equip.reqText[e.req])+'</small>':'')+'</span></label>'}).join('')+'</div>'+special+charges;
}
function gearSync(f,changed,original){
  const a=c(),type=f.dataset.type,d=gearDraft(f),el=f.elements,baseChanged=['base','mod','shield'].includes(changed);
  if(type==='arma'){
    const w=findWeapon(d.base),prev=findWeapon(f.dataset.base);
    if(baseChanged){
      if(w){
        if(!d.name.trim()||d.name===prev?.name)el.name.value=w.name;
        el.grip.value=w.props.includes('Duas Mãos')?'2':'1';el.damage.value=weaponGrip(w,el.grip.value);
        el.dmgType.value=damageTypeName(w.type)||'Cortante';el.crit.value=w.crit;el.attr.value=weaponDefaultAttr(a,w);
      }
      f.dataset.base=w?w.name:'';
    }
    if(changed==='grip'&&w)el.damage.value=weaponGrip(w,el.grip.value);
    $('#gripbox').hidden=!(w&&w.props.includes('Versátil'));
    $('#gearinfo').innerHTML=weaponInfo(w);
    const box=$('#propchecks');
    if(baseChanged||!box.dataset.ready){const have=new Set((w?.props||[]).map(Equip.propKey)),chosen=new Set(original?.extraProps||d.xprop);
      box.innerHTML=Equip.extraProps.filter(p=>!have.has(p)).map(p=>'<label class="chip"><input type="checkbox" name="xprop" value="'+esc(p)+'" '+(chosen.has(p)?'checked':'')+'> '+esc(p)+'</label>').join('');box.dataset.ready='1'}
    const item=draftToItem(gearDraft(f),type);renderEnchants(f,type,item,original);
    const item2=draftToItem(gearDraft(f),type),st=weaponStats(a,item2);
    $('#gearpreview').innerHTML='<b>Dano final:</b> '+esc(damageLine(a,item2,st))+' · <b>Crítico:</b> '+st.crit+(st.fatal?' (Fatal d'+st.fatal+')':'')+(st.mortal?' (Mortal d'+st.mortal+')':'')+(st.hit?' · <b>Acerto:</b> +'+st.hit:'');
    return;
  }
  if(type==='armadura'){
    const u=Equip.uniforms[d.mod]||Equip.uniforms.comum;
    if(changed==='protection')el.mod.innerHTML=armorOptions(d);
    if(baseChanged||changed==='protection'){
      const names=['ca','rd'].flatMap(kind=>Object.keys(Equip.uniforms).map(mod=>armorDefaultName(kind,mod)));
      if(!d.name.trim()||names.includes(d.name))el.name.value=armorDefaultName(d.protection,d.mod);
    }
    $('#gearinfo').innerHTML='<div class="infostats"><span>'+armorBonusLabel(d)+' <b>+'+u.def+'</b></span><span>Penalidade <b>'+(u.pen?'−'+u.pen+' em Destreza':'nenhuma')+'</b></span><span>Espaços <b>'+u.slots+'</b></span><span>Custo <b>'+(u.cost||'—')+'</b></span></div><p class="sectionhint">'+esc(armorText(d))+' Livro, p. 140.</p>';
  }
  if(type==='escudo'){
    const s=Equip.shields[d.shield]||Equip.shields.leve;
    if(baseChanged||!d.name.trim()){const names=Object.values(Equip.shields).map(o=>o.name);if(!d.name.trim()||names.includes(d.name))el.name.value=s.name}
    $('#gearinfo').innerHTML='<div class="infostats"><span>RD <b>'+s.rd+'</b></span><span>Penalidade <b>'+(s.pen?'−'+s.pen+' em Destreza':'nenhuma')+'</b></span><span>Dano <b>'+s.damage+' Im</b></span><span>Espaços <b>'+s.slots+'</b></span><span>Custo <b>'+s.cost+'</b></span></div><p class="sectionhint">'+esc(s.text)+' Atacando com o escudo, ele deixa de dar RD até o seu próximo turno. Livro, p. 141.</p>';
  }
  if(type==='acessorio'){
    const o=findAccessory(d.base),prev=findAccessory(f.dataset.base);
    if(baseChanged&&o&&(!d.name.trim()||d.name===prev?.name))el.name.value=o.name;
    f.dataset.base=o?o.name:'';
    $('#gearinfo').innerHTML=o?'<div class="infohead"><b>'+esc(o.name)+'</b><span>Custo '+o.cost+' · p. '+o.page+'</span></div><p>'+esc(o.text)+'</p>':'<p class="sectionhint">Escolha um acessório do livro ou descreva o efeito do seu.</p>';
    el.effect.closest('label').hidden=!!o;
  }
  if(type==='armadura'||type==='escudo')renderEnchants(f,type,draftToItem(d,type),original);
}
document.addEventListener('change',e=>{
  const {form:f,name}=e.target;if(f?.id!=='gearform')return;
  gearSync(f,name);
  if(['base','mod','shield','protection'].includes(name))gearLoadPreview(f,f.dataset.type!=='acessorio');
  if(name==='carried')gearLoadPreview(f);
});
document.addEventListener('input',e=>{const {form:f,name}=e.target;if(f?.id!=='gearform')return;
  if(name==='slots')f.dataset.slotsCustom='1';
  if(name==='slots'||name==='qty')gearLoadPreview(f);
  if(!['damage','levels','crit','extraText','name'].includes(name))return;
  if(f.dataset.type==='arma'){const a=c(),item=draftToItem(gearDraft(f),'arma'),st=weaponStats(a,item);$('#gearpreview').innerHTML='<b>Dano final:</b> '+esc(damageLine(a,item,st))+' · <b>Crítico:</b> '+st.crit+(st.fatal?' (Fatal d'+st.fatal+')':'')+(st.mortal?' (Mortal d'+st.mortal+')':'')+(st.hit?' · <b>Acerto:</b> +'+st.hit:'')}});
// A primeira peça conserva os benefícios normais. A segunda é identificada pelo
// id, independentemente da ordenação do inventário ou das edições de cada peça.
const uniformBenefits={ca:'Defesa (CA)',rd:'Redução de dano',skills:'Bônus sob medida',enchant:'Encantamentos',mods:'Modificadores da ficha',defenses:'Defesas especiais'};
function uniformConflict(a,existing){
  const {uniform,secondary}=wornGear(a);
  if(!secondary||existing===uniform||existing===secondary)return '';
  return 'Desequipe uma das duas peças antes de vestir outra.';
}
function syncUniformSlots(a,item){
  const slot=a.secondUniform;
  if(item?.equipped&&item.type==='armadura'){
    const others=a.gear.filter(x=>x!==item&&x.type==='armadura'&&x.equipped);
    if(!secondUniformUnlocked(a)){
      for(const x of others)x.equipped=false;
    }else if(others.some(x=>x.carried!==false)&&!others.some(x=>x.id===slot.id)){
      slot.id=item.id;
    }
  }
  if(slot&&!wornGear(a).secondary)slot.id='';
}
function uniformOptionsDialog(a){
  const slot=a.secondUniform,{uniform,secondary}=wornGear(a);
  const links=known(a).filter(x=>x.id&&Rules.hasAbility(a,x.id)).map(x=>[x.id,x.name]);
  if(slot?.ability&&!links.some(([id])=>id===slot.ability))links.push([slot.ability,'Habilidade indisponível']);
  openModal('Segundo uniforme','<form class="form" id="uniformoptions">'+
    '<label class="carrycheck"><input type="checkbox" name="enabled" '+(slot?'checked':'')+'> Permitir dois uniformes ou armaduras</label>'+
    '<div class="sectionhint">Vista as peças pelo inventário. A primeira mantém todos os benefícios. A carga e as penalidades das duas peças em uso continuam valendo.</div>'+
    (secondary?'<label>Segunda peça<select name="piece">'+optionList([secondary,uniform].map(x=>[x.id,x.name]),secondary.id)+'</select></label>':'')+
    '<label>Habilidade necessária (opcional)<select name="ability">'+optionList([['','Nenhuma'],...links],slot?.ability||'')+'</select></label>'+
    '<fieldset class="enchbox"><legend>Benefícios da segunda peça</legend><div class="fgrid">'+Object.entries(uniformBenefits).map(([key,label])=>
      '<label class="carrycheck"><input type="checkbox" name="'+key+'" '+(!slot||slot[key]?'checked':'')+'> '+label+'</label>').join('')+'</div></fieldset>'+
    '<p class="sectionhint">Blindado depende também da proteção correspondente. Sem a habilidade vinculada, os efeitos da segunda peça ficam suspensos.'+
    (secondary?' Desativar a opção desequipa a segunda peça, mantendo-a no inventário.':'')+'</p>'+
    '<div class="entryactions">'+button('close','Cancelar','btn')+'<button class="add" type="submit">Salvar</button></div></form>');
}
document.addEventListener('submit',event=>{
  const f=event.target;if(f.id!=='uniformoptions')return;
  event.preventDefault();
  const a=c(),el=f.elements,{secondary}=wornGear(a);
  const next=el.enabled.checked?{id:el.piece?.value||'',ability:el.ability.value,
    ...Object.fromEntries(Object.keys(uniformBenefits).map(key=>[key,el[key].checked]))}:null;
  if(JSON.stringify(next)===JSON.stringify(a.secondUniform??null)){dialog.close();return}
  if(next)a.secondUniform=next;
  else{
    if(secondary)secondary.equipped=false;
    delete a.secondUniform;
  }
  reconcile(a);save();dialog.close();render();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,a=c();
  if(act==='seconduniform'){uniformOptionsDialog(a);return}
  if(act==='geartype'){
    const f=$('#gearform');if(!f||f.dataset.type===b.dataset.v)return;
    const custom=f.dataset.slotsCustom==='1',slots=f.elements.slots.value;
    gearDraftType=b.dataset.v;
    document.querySelectorAll('.geartabs .cattab').forEach(t=>t.setAttribute('aria-selected',String(t.dataset.v===gearDraftType)));
    releaseGearImage(f);f.dataset.type=gearDraftType;f.dataset.base='';f.innerHTML=gearFields(a,gearDraftType,{});
    if(custom)f.elements.slots.value=slots;
    gearSync(f,'');gearLoadPreview(f);f.elements.name?.focus();
  }
  if(act==='gearslotsreset'){
    const f=b.form;if(!f||b.hidden)return;
    f.dataset.slotsCustom='';gearLoadPreview(f,true);f.elements.slots.focus();
  }
  if(act==='gearunique'){$('#uniquelist').insertAdjacentHTML('beforeend',uniqueRow());$('#uniquelist').lastElementChild.querySelector('textarea').focus()}
  if(act==='gearuniqueremove')b.closest('.uniquerow').remove();
  if(act==='gearqty'){
    const [id,change]=b.dataset.v.split('/'),x=a?.gear?.find(o=>o.id===id);if(!x||typeOf(x)!=='consumivel')return;
    const qty=Number(x.qty??1),next=qty+(change==='up'?1:-1);if(!['up','down'].includes(change)||!Number.isInteger(next)||next<0||next>999)return;
    const old=inventory(a),load=inventory({...a,gear:a.gear.map(row=>row===x?{...x,qty:next}:row)});
    if(load.used>load.max&&load.used>old.used){notify('A unidade adicional excederia a carga máxima.');return}
    x.qty=next;save();render();reopenGear(x.id);
  }
  if(act==='gearcopy'){
    const x=a?.gear?.find(o=>o.id===b.dataset.v);if(!x||typeOf(x)==='artifact')return;
    const item={...structuredClone(x),id:uid(),name:String(x.name).slice(0,90)+' · Cópia',qty:1,equipped:false};
    delete item.favorite;delete item.gearModes;
    const old=inventory(a),next=inventory({...a,gear:[...a.gear,item]});
    if(next.used>next.max&&next.used>old.used){notify('A cópia excederia a carga máxima.');return}
    a.gear.push(item);save();render();focusArsenalItem(item.id);notify('Item duplicado');
  }
  if(act==='gearequip'){
    const x=(a?.gear||[]).find(o=>o.id===b.dataset.v);
    if(!x||x.carried===false||!['arma','armadura','escudo'].includes(typeOf(x)))return;
    const conflict=!x.equipped&&x.type==='armadura'&&uniformConflict(a,x);
    if(conflict){notify(conflict);return}
    x.equipped=!x.equipped;
    if(x.type==='armadura')syncUniformSlots(a,x);
    if(x.equipped&&x.type==='escudo')for(const o of a.gear)if(o!==x&&o.type===x.type)o.equipped=false;
    if(x.gearMods?.length||x.type==='armadura')reconcile(a);
    save();render();reopenGear(x.id);notify(x.equipped?'Em uso · '+x.name:'Desequipado · '+x.name);
  }
  if(act==='wstrike'||act==='wdamage'||act==='wcrit'){
    const x=(a.gear||[]).find(o=>o.id===b.dataset.v);if(!x)return;
    const ref='w:'+x.id;
    const hit=act==='wstrike',advantage=hit&&hitAdvantageCheckbox(b)?.checked;
    try{withMechanicalEffects(a,[hit?'attack':'damage'],[weaponStats(a,x).type],hit?x.peCost:0,plan=>{
      const roll=hit?rollWithEnergy(a,x.peCost,()=>combatHit(a,ref,weaponHit(a,x,rnd,advantage),Number(String(x.damage||'').match(/d\s*(\d+)/i)?.[1]))):
        combatDamage(a,ref,act==='wcrit',(crit,kokusen)=>weaponDamage(a,x,crit,rnd,kokusen,mechanicalDicePlan(plan)));
      spendMechanicalEffects(a,plan);recordRoll(mechanicalRollResult(a,roll,plan));reopenGear(x.id);
    })}catch(err){notify(err.message)}
  }
});
document.addEventListener('submit',async e=>{
  const f=e.target;if(f.id!=='gearform')return;e.preventDefault();
  const artwork=gearImageDrafts.get(f);if(artwork?.pending||f.dataset.saving)return;
  if(f.dataset.id&&!artwork?.blob&&!artwork?.clear&&initialGearDrafts.get(f)===gearFormSnapshot(f)){dialog.close();return}
  const a=c(),type=f.dataset.type,draft=gearDraft(f),item=draftToItem(draft,type);
  if(f.dataset.slotsCustom==='1'&&catalogGearSlots(item)!=null)item.slotsCustom=true;
  if(!item.name){$('#gearerror').textContent='Dê um nome ao item.';return}
  if(type==='arma'&&item.damage&&!Equip.parseDice(item.damage)){$('#gearerror').textContent='Use um dano como 1d8, 2d6 ou 1d12 + 1d4.';return}
  if(type==='arma'){
    try{item.peCost=readRollCost(draft.peCost)}catch(err){$('#gearerror').textContent=err.message;return}
  }
  if(type==='consumivel'){
    try{item.consumable=readConsumable(f,draft,item)}catch(err){$('#gearerror').textContent=err.message;return}
  }
  if(Equip.enchantSlots[type]){const max=Equip.enchantSlots[type][Equip.gradeIndex(item.grade)];item.enchant=(item.enchant||[]).slice(0,max)}
  const rows=a.gear||[],existing=rows.find(x=>x.id===f.dataset.id);
  const wasWorn=existing?.equipped&&existing.carried!==false;
  if(existing&&gearDestroyed(existing))return;
  if(type==='armadura'){
    if(!item.carried)item.equipped=false;
    const conflict=item.equipped&&uniformConflict(a,existing);
    if(conflict){$('#gearerror').textContent=conflict;return}
  }
  try{
    if(type==='artifact')Object.assign(item,{qty:1,grade:draft.grade==='Sem grau'?null:draft.grade,artifact:artifactFromForm(draft,existing,f),damageType:draft.damageType||null});
    const mods=readGearModifiers(f);if(mods.length||existing?.gearMods)item.gearMods=mods;
  }catch(error){$('#gearerror').textContent=error.message;return}
  const old=inventory(a),next=inventory({...a,gear:[...rows.filter(x=>x!==existing),item]});
  if(next.used>next.max&&next.used>old.used){$('#gearerror').textContent='Carga de '+fmt(next.used)+' espaços acima do máximo de '+fmt(next.max)+'. Reduza a quantidade ou desmarque “Carregado pelo personagem”.';return}
  for(const [key,max] of [['gearOrigin',1000],['gearHistory',6000]])if(typeof draft[key]==='string')item[key]=draft[key].trim().slice(0,max);
  if(gearCanTheme(item)&&typeof draft.themeColor==='string'){
    const color=bookHex(draft.themeColor);if(!color){$('#gearerror').textContent='Informe uma cor HEX válida.';return}
    item.gearColor=color===gearDefaultColor(item)?null:color;
  }
  if(artwork?.blob){
    f.dataset.saving='true';f.inert=true;
    try{item.gearImage=await uploadGearImage(artwork.blob,existing?.gearImage)}
    catch(error){$('#gearerror').textContent=error.message;return}
    finally{delete f.dataset.saving;f.inert=false}
    if(c()!==a||!f.isConnected||!dialog.open)return;
  }else if(artwork?.clear)item.gearImage=null;
  if(item.equipped&&type==='escudo')for(const o of rows)if(o!==existing&&o.type===type)o.equipped=false;
  if(existing){
    if(item.slotsCustom!==true)delete existing.slotsCustom;
    Object.assign(existing,item);
  }else rows.push({...item,id:uid()});
  a.gear=rows;
  if(type==='armadura')syncUniformSlots(a,wasWorn?null:existing||rows.at(-1));
  if(type==='armadura'||item.gearMods||existing?.gearMods)reconcile(a);
  save();dialog.close();render();notify(existing?'Item atualizado':'Item adicionado');
});
// Lista do inventário
function reopenGear(id){
  if(characterPage()!=='Equipamentos')return;
  arsenalState(c()).open.add(id);
  [...document.querySelectorAll('.gearrow')].find(el=>el.dataset.id===id)?.setAttribute('open','');
}
function gearMeta(x){
  const t=typeOf(x),g=x.grade&&x.grade!=='Sem grau'?' · '+x.grade:'';
  if(t==='arma'){const w=findWeapon(x.base);return 'Arma'+(w?' · '+w.name+(w.group?' ('+w.group+')':''):'')+g}
  if(t==='armadura')return armorName(x)+(x.mod&&x.mod!=='comum'?' · '+(Equip.uniforms[x.mod]||Equip.uniforms.comum).name:'')+g;
  if(t==='escudo')return 'Escudo · '+(Equip.shields[x.shield]||Equip.shields.leve).name+g;
  if(t==='acessorio'){const o=findAccessory(x.base);return 'Acessório'+(o?' · custo '+o.cost:'')}
  if(t==='consumivel')return 'Consumível';
  return gearTypeInfo(t)[1]+(x.kind?' · '+x.kind:'')+g;
}
function gearItemState(x){return gearDestroyed(x)?'Destruído':x.carried===false?'Guardado':arsenalInUse(x)?'Em uso':'Carregado'}
function gearShortValue(a,x){
  const t=typeOf(x);
  if(t==='arma'){const st=weaponStats(a,x);return Equip.parseDice(st.dice)?damageLine(a,x,st):''}
  if(t==='armadura'){const u=uniformStats(x,a);return sign(u.def+u.rd)+' '+armorBonusLabel(x)}
  if(t==='escudo')return 'RD '+shieldStats(x).rd;
  return '';
}
function gearTextSection(title,text,cls=''){
  return text?'<section class="arsenal-prose'+(cls?' '+cls:'')+'"><h4>'+esc(title)+'</h4><p>'+esc(text)+'</p></section>':'';
}
function gearIndicators(values){
  return '<dl class="arsenal-indicators">'+values.filter(([,value])=>value!==''&&value!=null).map(([label,value,detail,primary])=>
    '<div'+(primary?' class="arsenal-indicator-main"':'')+'><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd>'+
    (detail?'<dd class="arsenal-indicator-note">'+esc(detail)+'</dd>':'')+'</div>').join('')+'</dl>';
}
function weaponPropertyDetails(props){
  const entries=weaponPropertyEntries(props);
  return entries.length?'<section class="arsenal-prose"><h4>Propriedades da arma</h4><ul class="arsenal-property-tags">'+
    entries.map(([name])=>'<li>'+esc(name)+'</li>').join('')+'</ul><dl class="arsenal-property-list">'+
    entries.filter(([,text])=>text).map(([name,text])=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(text)+'</dd></div>').join('')+'</dl></section>':'';
}
function enchantList(a,type,x){
  const list=Equip.enchantments[type]||[],rows=(x.enchant||[]).map(n=>list.find(e=>e.name===n)).filter(Boolean);
  const uniq=(x.unique||[]);
  if(!rows.length&&!uniq.length)return '';
  const cards=rows.map(enchant=>{
    const text=enchantText(enchant,x),requirement=Equip.reqText[enchant.req]||'';
    const separatesRequirement=requirement&&text.endsWith(' '+requirement);
    const description=separatesRequirement?text.slice(0,-requirement.length-1):text;
    const modifier=description.match(/^(?:[+−]\d|Margem de crítico|Mais um dado|Um dado de dano|RD \d)[^.]*\.?/)?.[0]||'';
    const remainder=description.slice(modifier.length).trim();
    return '<li><h5>'+esc(enchant.name)+'</h5>'+(modifier?'<p class="arsenal-enchant-mod">'+esc(modifier)+'</p>':'')+
      (remainder?'<p>'+esc(remainder)+'</p>':'')+(requirement?'<p class="arsenal-enchant-constraint">'+esc(requirement)+'</p>':'')+'</li>';
  });
  const unique=uniq.map(u=>'<li><h5>'+esc(u.name||'Encantamento único')+'</h5>'+
    (u.name?'<p class="arsenal-enchant-mod">Encantamento único</p>':'')+'<p>'+esc(u.text)+'</p></li>');
  return '<section class="arsenal-prose"><h4>Encantamentos</h4><ul class="arsenal-enchant-grid">'+cards.concat(unique).join('')+'</ul>'+
    (rows.some(e=>e.charges)?'<p class="sectionhint">Cargas: '+Rules.training(a.level)+' por descanso longo, divididas entre os encantamentos com cargas.</p>':'')+'</section>';
}
function gearLoadIndicators(x){
  const qty=x.qty??1,slots=x.slots??1;
  const mode=catalogGearSlots(x)==null?'':gearSlotsCustom(x)?' · Personalizada':' · Automática';
  return [['Carga',fmt(Number(qty)*Number(slots))+' esp.',fmt(Number(qty))+' un. · '+fmt(Number(slots))+' esp. por unidade'+mode]];
}
function gearDetail(a,x,actions=''){
  const t=typeOf(x),load=gearLoadIndicators(x),note=gearTextSection(t==='artifact'?'Descrição':'Anotações',x.description,'arsenal-narrative');
  const finish=(stats,details)=>gearIndicators([...stats,...load])+actions+gearModifierDetails(a,x)+details+note;
  if(t==='artifact'){
    const data=x.artifact||{};
    return gearIndicators([...load,['Tempo de ativação',data.activation],['Duração',data.duration],['Tipo de dano',damageTypeLabel(a,x.damageType)]])+
      actions+gearModifierDetails(a,x)+note+artifactDetails(a,x);
  }
  if(t==='arma'){
    const st=weaponStats(a,x),w=st.w,configured=Equip.parseDice(st.dice);
    const formula=configured?st.dice+(st.flat.length?' + '+st.flatTotal:''):damageLine(a,x,st);
    const critical=[st.fatal?'Fatal d'+st.fatal:'',st.mortal?'Mortal d'+st.mortal:'',st.destroy?'+1 dado (Destruidora)':''].filter(Boolean).join(' · ');
    const stats=[['Dano',formula,st.flat.map(([value,source])=>sign(value)+' '+source).join(' · '),true],
      ['Tipo de dano',damageTypeLabel(a,st.type)],['Margem de crítico',st.crit,critical],
      ['Atributo',st.attr==='DES'?'Destreza':'Força'],['Treinamento',x.trained?'Treinado':'Sem treinamento'],['Bônus de acerto',st.hit?sign(st.hit):'',st.hit?'Precisa':'']];
    const group=w?.group,groupEffect=Equip.critEffects[group];
    return finish(stats,weaponPropertyDetails(shownProps(x,st))+
      (group?gearTextSection(groupEffect?'Efeito crítico do grupo · '+group:'Grupo da arma',
        groupEffect?'Quando liberado, aplica '+groupEffect.charAt(0).toLowerCase()+groupEffect.slice(1):group,'arsenal-critical-effect'):'')+
      gearTextSection('Efeito especial',w&&Equip.special[w.name])+enchantList(a,t,x));
  }
  if(t==='armadura'){
    const u=uniformStats(x,a);
    return finish([[armorBonusLabel(x),sign(u.def+u.rd),(u.def||u.rd)&&uniformAllows(a,x,'enchant')&&hasEnc(x,'Blindado')?'+2 Blindado':'',true],
      ['Penalidade',u.pen?'−'+u.pen:'Nenhuma',u.pen?'Perícias de Destreza':''],['Situação',wornGear(a).secondary===x?(secondUniformUnlocked(a)?'Segunda peça':'Suspensa'):x.equipped?'Vestindo':'Não está vestindo']],
      gearTextSection('Proteção',armorText(x))+enchantList(a,t,x));
  }
  if(t==='escudo'){
    const s=shieldStats(x),lv=hasEnc(x,'Avassalador')?3:hasEnc(x,'Destruidor')?2:hasEnc(x,'Espinhoso')?1:0;
    const bonus=[s.gradeRd?'+'+s.gradeRd+' grau':'',hasEnc(x,'Reforçado')?'+2 físico, Reforçado':''].filter(Boolean).join(' · ');
    return finish([['RD',s.rd,bonus,true],['Dano ao atacar',Equip.shiftDamage(s.base.damage,lv),'Impacto'],
      ['Penalidade',s.pen?'−'+s.pen:'Nenhuma',s.pen?'Perícias de Destreza':''],['Situação',x.equipped?'Empunhando':'Não está empunhando']],
      gearTextSection('Proteção',s.base.text)+enchantList(a,t,x));
  }
  if(t==='acessorio'){
    const o=findAccessory(x.base);
    return finish(o?[['Custo',o.cost,'Livro, p. '+o.page]]:[],gearTextSection('Efeito',o?o.text:x.effect||'Sem efeito descrito.'));
  }
  if(t==='consumivel')return finish([],'<section class="arsenal-prose"><h4>Efeitos do consumível</h4>'+consumableDetails(a,x)+'</section>');
  return finish([],gearTextSection(t==='amaldicoada'?'Propriedade especial':'Dano ou bônus',x.effect));
}
function gearActions(a,x){
  const t=typeOf(x);
  const equip=x.carried!==false&&['arma','armadura','escudo'].includes(t)?button('gearequip',x.equipped?'Desequipar':'Equipar','btn',x.id):'';
  if(t==='arma')return weaponControls(a,x)+equip;
  if(t==='armadura'||t==='escudo')return equip;
  if(t==='consumivel'){
    const qty=Number(x.qty??1);
    return (x.carried!==false&&qty>0?button('consumeitem','Usar 1','add',x.id):'')+
      (qty>0?button('gearqty',icon('minus')+'1 unidade','skill-book-quiet',x.id+'/down','Retirar uma unidade de '+x.name):'')+
      (qty<999?button('gearqty',icon('plus')+'1 unidade','skill-book-quiet',x.id+'/up','Adicionar uma unidade de '+x.name):'');
  }
  return '';
}
function gearRow(a,x){
  const t=typeOf(x),[,category,,symbol]=gearTypeInfo(t),grade=Equip.gradeIndex(x.grade),destroyed=gearDestroyed(x);
  const subcategory=x.artifact?.subcategory||x.kind,spaces=fmt(Number(x.slots??1)*Number(x.qty??1));
  const actionButtons=destroyed?'':gearActions(a,x)+gearModifierActions(x)+(t==='artifact'?artifactUseAction(a,x):'');
  const actions=actionButtons?'<div class="entryactions arsenal-combat-actions" role="group" aria-label="Ações do equipamento">'+actionButtons+'</div>':'';
  const tools=(destroyed?'':button('entryedit',icon('edit')+'Editar','skill-book-quiet',x.id))+
    (t==='artifact'?'':button('gearcopy','Duplicar','skill-book-quiet',x.id))+button('entryremove','Remover','linkbtn',x.id);
  const theme=!destroyed&&gearCanTheme(x)?' data-gear-themed style="--gear-theme:'+(bookHex(x.gearColor)||gearDefaultColor(x))+'"':'';
  const provenance=gearTextSection('Origem',x.gearOrigin,'arsenal-narrative')+gearTextSection('História',x.gearHistory,'arsenal-narrative');
  const art=gearArt(x);
  const portrait='<span class="arsenal-card-art" aria-hidden="true">'+icon(symbol)+art+'</span>';
  const brief=[(x.qty??1)+' un.',spaces+' esp.',gearShortValue(a,x)].filter(Boolean);
  return '<article class="arsenal-item" data-gear-category="'+t+'" data-gear-grade="'+grade+'"'+(art?' data-gear-has-art':'')+(destroyed?' data-destroyed':'')+theme+'>'+
    arsenalFavorite(x)+'<details class="entryrow gearrow skill-book-disclosure"'+sheetEntryAttr('gear',x.id)+' data-id="'+esc(x.id)+'"'+(arsenalState(a).open.has(x.id)?' open':'')+'>'+
    '<summary class="arsenal-item-heading"><span class="arsenal-item-title"><span class="arsenal-item-category">'+esc(category)+'</span><strong>'+esc(x.name)+'</strong>'+
    '<span class="arsenal-item-summary">'+(x.grade&&x.grade!=='Sem grau'?'<span class="arsenal-grade">'+esc(x.grade)+'</span>':'')+
    (subcategory?'<span>'+esc(subcategory)+'</span>':'')+'<span class="arsenal-state">'+gearItemState(x)+'</span>'+
    brief.map(text=>'<span class="arsenal-compact-fact">'+esc(text)+'</span>').join('')+'</span></span>'+portrait+bookExpandMark()+'</summary>'+
    '<div class="arsenal-item-detail">'+gearDetail(a,x,actions)+provenance+
    '<div class="entryactions arsenal-admin-actions" role="group" aria-label="Administração do equipamento">'+tools+'</div></div></details></article>';
}
function gearBody(a){
  const favorites=(a.gear||[]).filter(x=>x.favorite===true);
  return '<div class="arsenal-inventory-head"><h2>Inventário</h2>'+button('entrynew',icon('plus')+'Adicionar item','add')+'</div>'+arsenalFilters(a)+
    (favorites.length?bookDisclosure('Favoritos','<div class="arsenal-quick">'+favorites.map(x=>button('arsenaljump',esc(x.name),'skill-book-quiet',x.id)).join('')+'</div>','arsenal-quick-drawer'):'')+
    '<div id="arsenal-results">'+arsenalRows(a)+'</div>';
}
function wornPanel(a){
  const {uniform,secondary,uniforms,shield}=wornGear(a),r=liveResources(a);
  const rows=[uniform,secondary,shield,...(a.gear||[]).filter(x=>!['armadura','escudo'].includes(typeOf(x))&&arsenalInUse(x))].filter(Boolean).map(x=>{
    const type=typeOf(x),[,category,,symbol]=gearTypeInfo(type),standard=['arma','armadura','escudo'].includes(type);
    const info=type==='arma'?damageLine(a,x):type==='escudo'?'RD '+r.shieldRd:type==='armadura'?
      x===secondary&&!secondUniformUnlocked(a)?'Suspensa · falta a habilidade':x.protection==='rd'?'RD '+(r.fragile?0:uniformStats(x,a).rd):sign(uniformStats(x,a).def)+' Defesa':x.artifact?.subcategory||x.effect;
    const modes=Object.keys(gearModifierModes).filter(mode=>gearModeActive(x,mode));
    const states=modes.map(mode=>({equipped:'Equipado',held:'Empunhado',active:'Ativado',manual:'Bônus manuais ativos'})[mode]);
    if(x===secondary)states.unshift('Segunda peça');
    const mods=gearModifiers(x).filter(e=>uniformAllows(a,x,'mods')&&gearModeActive(x,e.when));
    const properties=uniformAllows(a,x,'enchant')?(x.enchant||[]).slice(0,3):[];
    const mode=modes[0],builtIn=mode==='equipped'&&standard;
    return '<li data-gear-category="'+type+'"><span class="arsenal-worn-icon">'+icon(symbol)+gearArt(x)+'</span><div>'+button('arsenaljump',esc(x.name),'arsenal-worn-name',x.id,'Abrir '+x.name+' no inventário')+
      '<small>'+esc([category,Equip.gradeIndex(x.grade)?x.grade:'',...states,info].filter(Boolean).join(' · '))+'</small>'+
      (properties.length?'<small>'+esc(properties.join(' · '))+'</small>':'')+
      (mods.length?'<small>'+mods.map(e=>gearModifierLabel(a,e)).join(' · ')+'</small>':'')+'</div>'+
      (mode?button(builtIn?'gearequip':'gearmodtoggle',icon('minus'),'skill-book-quiet',x.id+(builtIn?'':'/'+mode),gearModifierStateLabels[mode][1]+' · '+x.name):'')+'</li>';
  });
  const pen=uniforms.reduce((n,x)=>n+uniformStats(x,a).pen,0)+(shield?shieldStats(shield).pen:0);
  return '<section class="panel pad arsenal-worn"><div class="arsenal-side-heading">'+icon('swords')+'<h2>Arsenal em uso</h2></div>'+
    button('seconduniform',icon('layers')+'Segundo uniforme'+(a.secondUniform?(secondUniformUnlocked(a)?' · Ativo':' · Suspenso'):''),'btn small')+
    (rows.length?'<ul>'+rows.join('')+'</ul>':'<p class="empty">Nenhum equipamento em uso.</p>')+(pen?stat('DES','Perícias de Destreza','−'+pen):'')+'</section>';
}
// Armas na aba Ataques
function weaponControls(a,x){
  return hitControl('wstrike',x.id,x.name,pricedRollLabel(a,'Rolar acerto',x.peCost))+button('wdamage','Rolar dano','add',x.id)+button('wcrit',criticalLabel(a,'w:'+x.id),'',x.id);
}
function weaponAttackRows(a,effective,penalty,buff){
  return (a.gear||[]).filter(x=>typeOf(x)==='arma'&&x.showAttack!==false&&x.carried!==false).map(x=>{
    const stats=weaponStats(effective,x),parts=weaponHitParts(a,x,stats,effective,buff,penalty);
    const hit=parts.reduce((total,[value])=>total+value,0);
    const entryStats=attackStat('Acerto',sign(hit))+attackStat('Dano',damageLine(a,x,stats,{showType:false}))+attackStat('Margem',stats.crit+'+')+damageBadge(damageMark(a,stats.type));
    return attackCard(x.name,'Arma'+(stats.w?' · '+esc(stats.w.name):'')+(x.grade&&x.grade!=='Sem grau'?' · '+esc(x.grade):''),entryStats,weaponControls(a,x));
  }).join('');
}
function weaponHitParts(a,x,stats,effective,buff,penalty){
  return [[Rules.mod(effective.attrs[stats.attr]),stats.attr],[Math.floor(a.level/2),'nível'],
    ...(x.trained?[[Rules.training(a.level),'treino']]:[]),...(stats.hit?[[stats.hit,'Precisa']]:[]),
    ...(buff?[[buff,'buffs']]:[]),...(penalty?[[-penalty,'alma']]:[])];
}
function weaponHit(a,x,random=rnd,advantage){
  const e=eff(a),st=weaponStats(e,x),t=d20Test(a,random,advantage),parts=weaponHitParts(a,x,st,e,buffSum(a,'hit'),t.penalty);
  const tag=t.face===20?' · crítico':t.face===1?' · desastre':t.face>=st.crit?' · crítico se acertar':'';
  return {name:'Acerto · '+x.name+tag,total:parts.reduce((total,[value])=>total+value,t.face),
    expr:[t.expr,...parts.map(([value,label])=>(label==='alma'?'−'+Math.abs(value):sign(value))+' '+label)].join(' · '),face:t.face,sides:20,critFrom:st.crit};
}
function weaponDamage(a,x,crit,random=rnd,kokusen=null,dicePlan=null){
  const e=eff(a),st=weaponStats(e,x),p=Equip.parseDice(crit?st.baseDice:st.dice);
  if(!p||!p.dice.length&&!p.flat)throw Error('Defina o dano desta arma em Equipamentos.');
  let dice=p.dice.slice(),extra=[];
  if(crit&&dice.length){
    if(hasEnc(x,'Potente'))extra.push(Math.max(...dice));
    if(st.fatal){const top=Math.max(...dice);if(top<st.fatal)dice=dice.map(d=>d<st.fatal?st.fatal:d);else extra.push(st.fatal)}
    dice=[...dice,...dice];if(st.mortal)extra.push(st.mortal);if(st.destroy)extra.push(Math.max(...p.dice));
  }
  const expr=Equip.formatDice({dice:[...dice,...extra],flat:p.flat});
  const result=resolvePool(readTerms(expr),0,false,random,dicePlan),mod=Rules.mod(e.attrs[st.attr]);
  const parts=[result.parts.join(' '),sign(mod)+' '+st.attr,...st.flat.map(([v,l])=>'+'+v+' '+l)];let buffExtra=0;
  for(const d of buffDamage(a)){const r=resolvePool(readTerms(d.expr),0,false,random);buffExtra+=r.total;parts.push(d.name+' '+r.parts.join(' ')+(d.type?' · '+damageTypeLabel(a,d.type):''))}
  if(kokusen){
    const r=resolvePool([{direction:1,count:kokusen.count,sides:kokusen.sides}],0,false,random);
    buffExtra+=r.total;parts.push('Kokusen: '+r.parts.join(' '));
  }
  return {name:(kokusen?'Dano Kokusen · ':crit?'Dano crítico · ':'Dano · ')+x.name,total:result.total+mod+st.flatTotal+buffExtra,
    expr:parts.join(' · ')+(st.type?' · '+damageTypeLabel(a,st.type):''),...(st.type?{damage:damageMark(a,st.type)}:{}),...(kokusen?{kokusen:true}:{})};
}
