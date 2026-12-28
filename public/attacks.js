const dieChoices=[4,6,8,10,12,20,100];
function readTerms(input){
  const raw=String(input||'').replaceAll('−','-').trim();
  if(!raw)return [];
  const parts=raw.match(/[+-]?\s*(?:\d*\s*d\s*\d+|\d+)/gi)||[];
  if(!parts.length||parts.join('').replace(/\s/g,'')!==raw.replace(/\s/g,'')||parts.slice(1).some(p=>!/^\s*[+-]/.test(p)))throw Error('Use expressões como 2d6 + 1d8 + 4 − 2.');
  let dice=0;
  return parts.map(part=>{
    const v=part.replace(/\s/g,'').toLowerCase(),direction=v.startsWith('-')?-1:1;
    const [count,sides]=v.replace(/^[+-]/,'').split('d').map(Number);
    if(sides!==undefined){const actual=v.replace(/^[+-]/,'').startsWith('d')?1:count;dice+=actual;
      if(actual<1||dice>100||sides<2||sides>1000)throw Error('Use até 100 dados por expressão, com 2 a 1.000 faces cada.');
      return {direction,count:actual,sides};}
    if(count>100000)throw Error('O modificador deve ser de até 100.000.');
    return {direction,value:count};
  });
}
function addPoolDie(expression,sides){
  const terms=readTerms(expression.trim() ? expression+' + 1d'+sides : '1d'+sides);
  const ordered=[],groups=new Map();
  for(const term of terms){
    if(!term.sides){ordered.push(term);continue}
    const key=term.direction*term.sides;
    if(groups.has(key))groups.get(key).count+=term.count;
    else{groups.set(key,term);ordered.push(term)}
  }
  return ordered.map((t,i)=>(t.direction<0?(i?' - ':'-'):(i?' + ':''))+(t.sides?t.count+'d'+t.sides:t.value)).join('');
}
function resolvePool(terms,reroll,explode,random=rnd,dicePlan=null){
  let total=0,face=0;const parts=[],maxima=[];
  for(const term of terms){
    let sum=0,line;
    if(term.sides){const faces=[],extra=[];
      for(let i=0;i<term.count;i++){
        const first=random(term.sides),eligible=dicePlan&&term.direction>0&&term.origin!=='Dados adicionais'&&first<=dicePlan.value;
        const replace=eligible||reroll>0&&first<=reroll;
        const kept=eligible&&dicePlan.op==='maximize'?term.sides:replace?random(term.sides):first;
        if(!parts.length&&term.direction>0&&term.count===1&&term.sides===20)face=kept;
        faces.push(replace?first+'→'+kept:String(kept));sum+=kept;
        const explosionFace=eligible&&!dicePlan.explosion?first:kept;
        if(explode&&term.direction===1&&explosionFace===term.sides){
          if(explode==='offer')maxima.push(term.sides);
          else{const bonus=explosionDie(term.sides,random).value;extra.push(bonus);sum+=bonus}
        }
      }
      line=term.count+'d'+term.sides+' ['+faces.join(', ')+']'+(extra.length?' + explosão ['+extra.join(', ')+']':'');
    }else{sum=term.value;line=String(sum)}
    parts.push((term.direction<0?'− ':parts.length?'+ ':'')+line);total+=term.direction*sum;
  }
  return {total,parts,face,...(maxima.length?{maxima}:{})};
}
const explosionDie=(sides,random)=>({sides,value:random(sides)});
function spellExplosionAccess(a){
  const has=id=>{
    const ability=abilityById('especialista-em-tecnica-explosao-'+id);
    return ability&&a.abilities.includes(ability.id)&&Rules.eligible(a,ability);
  };
  return has('encadeada')?{maximum:!!has('maxima')}:null;
}
function finishSpellExplosion(original,maxima,maximum,random=rnd){
  const extra=maxima.map(sides=>explosionDie(sides,random));
  const bonus=maximum?4*extra.length:0;
  return {...original,total:original.total+bonus+extra.reduce((sum,d)=>sum+d.value,0),burst:{original:original.total,extra,bonus}};
}
let pendingSpellExplosion=null;
function offerSpellExplosion(a,roll){
  if(!roll.spellExplosion?.maxima?.length){const {spellExplosion,...result}=roll;recordRoll(result);return}
  const {spellExplosion,...original}=roll;
  pendingSpellExplosion={a,original,...spellExplosion};
  const added=spellExplosion.maxima.length;
  openModal('Explosão '+(spellExplosion.maximum?'Máxima':'Encadeada'),'<div class="form"><p>Dano original <b>'+original.total+'</b></p><p>'+
    esc(original.expr)+'</p><p>'+added+' '+(added===1?'dado elegível':'dados elegíveis')+
    (spellExplosion.maximum?' · +'+added*4+' de Explosão Máxima':'')+'</p><div class="entryactions">'+
    button('spell-explosion-skip','Manter original','btn')+button('spell-explosion-apply','Aplicar explosão','add')+'</div></div>');
}
function resolveOfferedExplosion(enabled){
  const pending=pendingSpellExplosion;
  if(!pending)return;
  pendingSpellExplosion=null;
  if(pending.a!==c())return;
  const {original,maxima,maximum}=pending;
  recordRoll(enabled?finishSpellExplosion(original,maxima,maximum):original);
}
const playerAttackUi=globalThis.document?.body?.dataset?.page!=='maldicoes';
if(playerAttackUi)dialog.addEventListener('close',()=>{if(!dialog.open)resolveOfferedExplosion(false)});
const baseTerm=term=>term.sides&&term.direction>0;
function attackPools(cfg){
  if(cfg.baseDice!=null)return {base:readTerms(cfg.baseDice),mods:readTerms(cfg.damageMods),extra:readTerms(cfg.extraDice)};
  const legacy=readTerms(cfg.damage);
  return {base:legacy.filter(baseTerm),mods:legacy.filter(t=>!t.sides),extra:legacy.filter(t=>t.sides&&!baseTerm(t))};
}
function poolFormula(terms){
  return terms.map((t,i)=>(t.direction<0?(i?' - ':'-'):(i?' + ':''))+(t.sides?t.count+'d'+t.sides:t.value)).join('');
}
function attackOptions(values,current){return values.map(([k,label])=>'<option value="'+esc(k)+'" '+(k===current?'selected':'')+'>'+esc(label)+'</option>').join('')}
function exprField(key,label,val,hint){
  return '<label>'+label+'<input name="'+key+'" value="'+esc(val)+'" placeholder="'+esc(hint)+'" maxlength="160" autocomplete="off"></label><div class="poolchips">'+[4,6,8,10,12,20].map(d=>button('appenddie','+ d'+d,'',key+'|'+d)).join('')+'</div>';
}
function rollCostField(a,value,when){
  return field('Gasto de '+resWords(a,'pe').short+' '+when,'peCost',value??'','number','min="0" max="100000" step="1" placeholder="0"');
}
function readRollCost(value){
  const cost=Number(String(value??'').trim());
  if(!Number.isSafeInteger(cost)||cost<0||cost>100000)throw Error('Informe um custo inteiro entre 0 e 100.000.');
  return cost;
}
function pricedRollLabel(a,label,cost){
  const amount=Number(cost)||0;
  return esc(label+(amount>0?' · '+amount+' '+costUnit(a):''));
}
function rollWithEnergy(a,value,makeRoll,trackCost=true){
  const cost=readRollCost(value),unit=costUnit(a);
  if(cost>0&&cost>resCurrent(a,'pe')+tempOf(a,'pe'))throw Error('Saldo insuficiente para gastar '+cost+' '+unit+'.');
  const roll=makeRoll();
  if(!cost)return roll;
  const spend=()=>applyRes(a,'pe','sub',cost);
  const {before,after}=trackCost?trackResources(a,roll.name,spend):spend();
  resFlash={id:a.id,t:'pe',delta:after.cur-before.cur,temp:after.temp-before.temp};
  return {...roll,expr:roll.expr+' · Gasto de '+cost+' '+unit};
}
function attackFields(a,config={},spell=false){
  config=config||{};
  const attr=config.attr||(spell?(a.techniqueAttr||firstClassAttr(a)||'INT'):'FOR');
  const attrs=Object.entries(Rules.attrs);
  const manual=!spell&&!!config.manual, pools=spell?null:attackPools({damage:'1d6',...config});
  const auto=html=>spell?html:'<div class="form" data-auto-attack '+(manual?'hidden':'')+'>'+html+'</div>';
  return '<div class="attackfields">'+(spell?'':'<label class="carrycheck"><input type="checkbox" name="manualAttack" role="switch" '+(manual?'checked':'')+'> Modo manual</label>')+
   (spell?'':rollCostField(a,config.peCost,'ao rolar acerto'))+
   auto('<div class="fgrid"><label>Atributo de acerto<select name="attackAttr">'+attackOptions(attrs,attr)+'</select></label><label>Atributo no dano<select name="damageAttr">'+attackOptions([['','Nenhum'],...attrs],config.damageAttr??(spell?'':'FOR'))+'</select></label></div>'+
   (spell?'<small>Ataque amaldiçoado usa treinamento.</small>':'<label class="carrycheck"><input type="checkbox" name="weaponTrained" '+(config.trained?'checked':'')+'> Treinado com esta arma</label>')+
   '<p class="sectionhint">Acerto = d20 + atributo + metade do nível + treinamento, quando aplicável.</p>')+
   (spell?'':'<div class="form" data-manual-attack '+(manual?'':'hidden')+'><p class="sectionhint">Informe a fórmula completa do acerto. Comece com 1d20 para reconhecer o resultado natural. Atributos, treinamento, buffs e penalidades da ficha ficam fora da rolagem manual.</p>'+
   exprField('manualHit','Fórmula manual de acerto',config.manualHit??'1d20','Ex.: 1d20 + 5')+
   exprField('manualCrit','Fórmula manual de crítico (opcional)',config.manualCrit||'','Em branco, dobra apenas os dados-base.')+'</div>')+
   auto(exprField('hitExtras','Dados e modificadores extras de acerto',config.hit||'','Ex.: 1d4 + 2 - 1'))+
   (spell?exprField('damagePool','Dados e modificadores de dano',config.damage??'','Ex.: 2d6 + 1d8 + 3'):
    exprField('baseDice','Dados-base de dano',poolFormula(pools.base),'Ex.: 2d6')+
    field('Modificadores fixos de dano','damageMods',poolFormula(pools.mods),'text','maxlength="160" placeholder="Ex.: +3 − 1"')+
    exprField('extraDice','Dados adicionais de dano',poolFormula(pools.extra),'Ex.: 1d8'))+
   damageTypeField(a,config.damageType||'')+
   field('Habilidade que modifica o dano (opcional)','effectName',config.effect||'','text','maxlength="72"')+
   exprField('abilityPool','Dados e modificadores dessa habilidade',config.effectDice||'','Ex.: 1d4 + 2')+
   '<label>Rerrolagem de dano<select name="lowRoll">'+attackOptions([['0','Sem rerrolagem'],['1','Rerrolar resultados 1 uma vez'],['2','Rerrolar resultados 1 e 2 uma vez']],String(config.reroll||0))+'</select></label>'+
   (spell?'<label class="carrycheck"><input name="explode" type="checkbox" '+(config.explode?'checked':'')+'> Explosão Encadeada</label><small>Um máximo nos dados de dano do feitiço gera um dado extra igual. Dados extras não ativam outra explosão.</small>':'')+'<p class="attackerror" role="alert"></p></div>';
}
function formAttack(f,spell){
  const val=k=>f.elements[k]?.value.trim()||'',hit=val('hitExtras'),effectDice=val('abilityPool');
  const manual=!spell&&!!f.elements.manualAttack?.checked;
  const cfg={attr:val('attackAttr'),damageAttr:val('damageAttr'),trained:spell||!!f.elements.weaponTrained?.checked,hit,effect:val('effectName'),effectDice,reroll:Number(val('lowRoll')),explode:spell&&!!f.elements.explode?.checked};
  if(val('damageType'))cfg.damageType=val('damageType');
  if(!manual)readTerms(hit);
  readTerms(effectDice);
  if(spell){cfg.damage=val('damagePool');readTerms(cfg.damage);return cfg}
  const baseDice=val('baseDice'),damageMods=val('damageMods'),extraDice=val('extraDice');
  if(readTerms(baseDice).some(t=>!baseTerm(t)))throw Error('Os dados-base aceitam apenas dados positivos, como 2d6 + 1d8.');
  if(readTerms(damageMods).some(t=>t.sides))throw Error('Use apenas números fixos nos modificadores de dano.');
  if(readTerms(extraDice).some(t=>!t.sides))throw Error('Use apenas dados no campo de dados adicionais.');
  const manualHit=val('manualHit'),manualCrit=val('manualCrit');
  if(manual&&!readTerms(manualHit).length)throw Error('Informe uma fórmula de acerto manual.');
  if(manual)readTerms(manualCrit);
  return {...cfg,baseDice,damageMods,extraDice,manual,manualHit,manualCrit,peCost:readRollCost(val('peCost'))};
}
function presetForm(x={}){
  openModal(x.id?'Editar ataque':'Adicionar ataque','<form id="attackform" class="form" data-id="'+esc(x.id||'')+'">'+field('Nome do ataque','name',x.name||'','text','required maxlength="80"')+attackFields(c(),x.attack)+'<button class="add">Salvar ataque</button></form>');
}
function startsWithTestDie(term){
  return term?.direction===1&&term.count===1&&term.sides===20;
}
function hitControl(act,value,name,label,config={},cls='btn'){
  const hit=button(act,label,cls,value);
  if(config.manual){
    try{if(!startsWithTestDie(readTerms(config.manualHit||'1d20')[0]))return hit}
    catch{return hit}
  }
  const checked=!config.manual&&advMode==='vantagem';
  const hint=checked?'Vantagem ativa no rolador. Desmarque para este acerto.':'Usar o maior de dois d20 apenas neste acerto. Vantagem e desvantagem se anulam.';
  return '<span class="hit-control">'+hit+'<label title="'+hint+'"><input type="checkbox" aria-label="Vantagem no acerto de '+esc(name)+'"'+
    (checked?' checked':'')+'>Vantagem</label></span>';
}
// A escolha pertence ao controle clicado. Atalhos sem caixa continuam usando o rolador.
function hitAdvantageCheckbox(button){
  return button.closest?.('.hit-control')?.querySelector('input');
}
function rollControls(x,spell){
  const value=(spell?'s:':'a:')+x.id;
  return hitControl('strike',value,x.name,pricedRollLabel(c(),'Rolar acerto',spell?0:x.attack?.peCost),spell?{}:x.attack)+button('damage','Rolar dano','add',value)+
    (spell?'':button('attackcrit',criticalLabel(c(),value),'',value));
}
function damagePreview(cfg){
  const damage=cfg.baseDice==null?[cfg.damage]:[cfg.baseDice,cfg.damageMods,cfg.extraDice];
  const terms=[...damage,cfg.manual?'':cfg.damageAttr,cfg.effectDice].map(value=>String(value??'').trim()).filter(Boolean);
  const formula=terms.reduce((out,term)=>{
    const negative=/^[-−]/.test(term),value=term.replace(/^[+−-]\s*/,'');
    if(!value)return out;
    return out+(out?(negative?' − ':' + '):(negative?'−':''))+value;
  },'');
  return [formula,cfg.explode?'Explosão Encadeada':''].filter(Boolean).join(' · ');
}
function healingFields(heal={}){
  return exprField('healingPool','Fórmula de cura',heal.formula||'','Ex.: 2d6 + 3')+
    '<label>Atributo na cura<select name="attr">'+attackOptions([['','Nenhum'],...Object.entries(Rules.attrs)],heal.attr||'')+'</select></label>';
}
function readHealingFields(data){
  const formula=String(data.healingPool||'').trim();
  if(!readTerms(formula).length)throw Error('Informe a fórmula de cura.');
  return {formula,attr:Object.hasOwn(Rules.attrs,data.attr)?data.attr:''};
}
const tempHealingHint='Concede apenas PV temporários à sua ficha. Fica o maior valor, até metade dos PV máximos.';
function healingForm(a,id){
  const heal=id?(a.heals||[]).find(item=>item.id===id):{};
  if(!heal)return;
  openModal(id?'Editar habilidade de cura':'Adicionar habilidade de cura',
    '<form id="healingform" class="form" data-id="'+esc(id||'')+'">'+
    field('Nome','name',heal.name||'','text','required maxlength="80"')+
    rollCostField(a,heal.peCost,'ao rolar cura')+
    '<label class="carrycheck"><input type="checkbox" name="temporary"'+(heal.temporary?' checked':'')+'> Cura temporária</label>'+
    '<p class="sectionhint" data-temp-hint'+(heal.temporary?'':' hidden')+'>'+tempHealingHint+'</p>'+healingFields(heal)+
    '<label>Descrição<textarea name="description" maxlength="2000">'+esc(heal.description)+'</textarea></label>'+
    (mechanicsEnabled(a,'overflow')?'<fieldset data-heal-overflow'+(heal.temporary?' hidden disabled':'')+'>'+overflowHealingFields(heal.overflow)+'</fieldset>':'')+
    '<p class="attackerror" role="alert"></p><button class="add">Salvar cura</button></form>');
}
function overflowHealingFields(config){
  return bookDisclosure('Cura excedente','<label class="carrycheck"><input type="checkbox" name="overflowEnabled"'+(config?' checked':'')+'> Converter excedente em PV temporários</label>'+
    '<div class="fgrid" data-overflow-config'+(config?'':' hidden')+'>'+
    field('Conversão (%)','overflowPercent',config?.percent??100,'number','min="1" max="100" step="1"')+
    field('Limite da conversão','overflowCap',config?.cap??'','number','min="0" max="99999" step="1" placeholder="Sem limite adicional"')+
    '<label>Arredondar frações<select name="overflowRound">'+optionList([['','Escolha para conversão parcial'],['down','Para baixo'],['up','Para cima']],config?.round||'')+'</select></label></div>'+
    '<p class="sectionhint">Aplica as regras usuais de PV temporários. O maior valor permanece, até metade do máximo de PV.</p>','mechanics-section');
}
function readOverflowHealing(data){
  if(!data.overflowEnabled)return null;
  const percent=Number(data.overflowPercent),cap=data.overflowCap===''?null:Number(data.overflowCap),round=data.overflowRound;
  if(!Number.isInteger(percent)||percent<1||percent>100||cap!==null&&(!Number.isInteger(cap)||cap<0||cap>99999)||
    percent!==100&&!['up','down'].includes(round))throw Error('Confira o percentual, o limite e o arredondamento da conversão.');
  return {percent,...(cap===null?{}:{cap}),...(round==='up'||round==='down'?{round}:{})};
}
function overflowPoints(excess,overflow){
  const portion=excess*overflow.percent/100;
  return Math.min(overflow.cap??Infinity,overflow.round==='up'?Math.ceil(portion):Math.floor(portion));
}
function applyHealing(a,amount,overflow){
  const {before,after}=applyRes(a,'pv','add',amount),recovered=after.cur-before.cur;
  if(!overflow||deathProgress(a).dead)return {recovered,converted:0,excess:0};
  const excess=Math.max(0,Math.trunc(amount)-recovered),points=overflowPoints(excess,overflow);
  const result=points>0?applyRes(a,'pv','temp',points):null;
  return {recovered,excess,converted:result?result.after.temp-result.before.temp:0};
}
function applyTemporaryHealing(a,amount){
  const {before,after}=applyRes(a,'pv','temp',amount);
  return {recovered:0,converted:after.temp-before.temp,excess:0};
}
function attackCard(title,category,stats,rolls,actions='',entry='',extra=''){
  return '<div class="attackrow sheet-attack"'+entry+'><div class="sheet-attack-heading"><div>'+micro(category)+'<h3>'+esc(title)+'</h3></div>'+
    (actions?sheetMenu('Opções','list',actions):'')+'</div><div class="sheet-attack-stats">'+stats+'</div>'+extra+
    '<div class="entryactions">'+rolls+'</div></div>';
}
const attackStat=(label,value)=>'<span><small>'+label+'</small><b>'+esc(value)+'</b></span>';
function healingFormula(heal){
  const attr=Object.hasOwn(Rules.attrs,heal.attr)?Rules.attrs[heal.attr]:'';
  return [heal.formula,attr].filter(Boolean).join(' + ');
}
function healingRow(a,heal){
  const notes=(heal.description?'<p class="entrydesc">'+esc(heal.description)+'</p>':'')+
    (!heal.temporary&&heal.overflow&&mechanicsEnabled(a,'overflow')?'<p class="sectionhint">'+heal.overflow.percent+'% do excedente pode virar PV temporários.</p>':'');
  return attackCard(heal.name,heal.temporary?'Cura temporária':'Habilidade de cura',attackStat(heal.temporary?'PV temporários':'Cura',healingFormula(heal)),button('healingroll',pricedRollLabel(a,heal.temporary?'Rolar PV temporários':'Rolar cura',heal.peCost),'add',heal.id),
    button('healingedit','Editar','',heal.id)+button('healingremove','Remover','',heal.id),sheetEntryAttr('heal',heal.id),notes);
}
function healingRoll(a,heal,random=rnd){
  const pool=resolvePool(readTerms(heal.formula),0,false,random);
  const attr=Object.hasOwn(Rules.attrs,heal.attr)?Rules.attrs[heal.attr]:'',mod=attr?Rules.mod(eff(a).attrs[heal.attr]):0;
  return {name:(heal.temporary?'Cura temporária · ':'Cura · ')+heal.name,total:pool.total+mod,expr:pool.parts.join(' ')+(attr?' · '+sign(mod)+' '+attr:'')};
}
function useHealing(a,heal){
  // A conversão do excedente só cabe em cura que recupera PV comuns.
  const triggers=heal.temporary?['heal']:['heal','receiveHeal'];
  withMechanicalEffects(a,triggers,[],heal.peCost,plan=>{
    const label=(heal.temporary?'Cura temporária · ':'Cura · ')+heal.name;
    const {roll,recovered,converted,excess}=trackResources(a,label,()=>{
      const roll=rollWithEnergy(a,heal.peCost,()=>mechanicalRollResult(a,healingRoll(a,heal),plan),false);
      spendMechanicalEffects(a,plan);
      if(heal.temporary)return {roll,...applyTemporaryHealing(a,roll.total)};
      const effect=plan.find(e=>e.op==='overflow');
      return {roll,...applyHealing(a,roll.total,effect?{percent:effect.value,round:effect.round}:mechanicsEnabled(a,'overflow')?heal.overflow:null)};
    });
    if(recovered>0||converted>0)resFlash={id:a.id,t:'pv',delta:recovered,temp:converted};
    const result=heal.temporary?converted+' PV temporários ganhos · '+tempOf(a,'pv')+' PV temporários atuais':
      recovered+' PV recuperados'+(excess?' · '+excess+' de excedente · '+converted+' PV temporários ganhos':'');
    recordRoll({...roll,expr:roll.expr+' · '+result});
  });
}
function attacksBody(a){
  const attacks=a.attacks||[],heals=a.heals||[],multi=!Rules.isRestricted(a)&&techList(a).length>1;
  const spells=allSpells(a).filter(x=>(x.attack||x.tempHeal)&&x.kind!=='passive'&&(x.kind!=='maximum'||!maximumAccessError(a)));
  const effective=eff(a),soul=soulState(a),hb=buffSum(a,'hit'),db=buffDamage(a);
  function row(x,spell){
    const preview=x.attack?damagePreview(x.attack):'';
    const actions=spell?button('spelledit','Editar','',x.id):button('attackedit','Editar','',x.id)+button('attackremove','Remover','',x.id);
    const type=x.kind==='maximum'?'Técnica Máxima':(x.kind==='variant'?'Variante':'Feitiço')+' · nível '+spellLevel(x.level);
    const stats=x.attack?attackStat('Acerto',attackHitPreview(a,x.attack,spell,effective,soul.penalty,hb))+attackStat('Dano',preview||'Sem dano configurado')+damageBadge(damageMark(a,x.attack.damageType)):'';
    const healing=spell&&x.tempHeal?attackStat('PV temporários',healingFormula(x.tempHeal)):'';
    const rolls=spell?spellRollControls(a,x,x.kind,x.base,soul):rollControls(x,false);
    return attackCard(x.name,spell?type+(multi?' · '+esc(x.tech):''):'Ataque normal',stats+healing,rolls,actions,spell?'':sheetEntryAttr('attack',x.id));
  }
  const weapons=weaponAttackRows(a,effective,soul.penalty,hb);
  return '<div class="skilltools"><h3>Ataques do personagem</h3>'+'<div class="entryactions">'+button('attacknew',icon('plus')+'Ataque normal','add')+button('healingnew',icon('plus')+'Adicionar cura','btn')+'</div></div>'+(soul.penalty?'<p class="rstatus soul">'+esc(soul.label)+' · −'+soul.penalty+' nos acertos'+(soul.disadvantage?' e desvantagem':'')+'.</p>':'')+(hb||db.length?'<p class="rstatus buffnote">'+icon('sparkles')+[hb?'Acerto '+sign(hb):'',db.length?'Dano +'+db.map(d=>esc(String(d.expr).replace(/^\+/,''))).join(' +'):''].filter(Boolean).join(' · ')+'</p>':'')+weapons+attacks.map(x=>row(x,false)).join('')+spells.map(x=>row(x,true)).join('')+heals.map(heal=>healingRow(a,heal)).join('')+(!attacks.length&&!spells.length&&!heals.length&&!weapons?'<p class="empty">Adicione uma arma em Equipamentos, cadastre um ataque normal ou configure a rolagem de um feitiço na página Técnica.</p>':'');
}
function attackHitParts(a,cfg,spell,e,penalty){
  return [[Rules.mod(e.attrs[cfg.attr]),cfg.attr],...(penalty?[[-penalty,'alma']]:[]),[Math.floor(a.level/2),'nível'],
    ...(spell||cfg.trained?[[Rules.training(a.level),'treino']]:[]),...(spell?spellExtras(a).hit:[])];
}
function attackHitPreview(a,cfg,spell,effective,penalty,buff){
  if(!spell&&cfg.manual)return cfg.manualHit||'1d20';
  try{
    const terms=readTerms(cfg.hit),bonus=attackHitParts(a,cfg,spell,effective,penalty).reduce((total,[value])=>total+value,buff)+
      terms.filter(term=>!term.sides).reduce((total,term)=>total+term.direction*term.value,0);
    return sign(bonus)+terms.filter(term=>term.sides).map(term=>(term.direction>0?' + ':' − ')+term.count+'d'+term.sides).join('');
  }catch{return cfg.hit||'—'}
}
function attackRoll(a,x,spell,damage,random=rnd,critical=false,kokusen=null,explosion=null,dicePlan=null){
  return resolveAttackRoll(a,x,{spell,damage,random,critical,kokusen,explosion,dicePlan});
}
function resolveAttackRoll(a,x,{spell=false,damage=false,random=rnd,critical=false,kokusen=null,explosion=null,dicePlan=null,advantage}={}){
  const cfg=x.attack,parts=[],origins=[],manual=!spell&&cfg.manual,e=manual?a:eff(a);let total=0,face=0,maxima;
  function add(amount,label){total+=amount;parts.push(sign(amount)+' '+label)}
  function rollPool(terms,reroll,explode,label=''){
    const result=resolvePool(terms,reroll,explode,random,damage&&!label?dicePlan:null);
    if(result.parts.length){total+=result.total;parts.push((label?label+' ':'')+result.parts.join(' '))}
    if(damage)for(const term of terms)if(term.sides)origins.push(term.origin||'');
    return result;
  }
  const pool=(expr,reroll,explode,label)=>rollPool(readTerms(expr),reroll,explode,label);
  if(damage){
    if(spell)maxima=pool(cfg.damage,cfg.reroll,explosion?'offer':cfg.explode).maxima;
    else if(critical&&manual&&cfg.manualCrit)pool(cfg.manualCrit,cfg.reroll,false);
    else if(!critical&&cfg.baseDice==null)pool(cfg.damage,cfg.reroll,false);
    else{
      const {base,mods,extra}=attackPools(cfg);
      const dice=base.map(t=>({...t,count:critical?t.count*2:t.count,origin:'Dados-base'}));
      rollPool([...dice,...mods,...extra.map(t=>({...t,origin:'Dados adicionais'}))],cfg.reroll,false);
    }
    if(!(critical&&manual&&cfg.manualCrit)){
      if(!manual&&cfg.damageAttr)add(Rules.mod(e.attrs[cfg.damageAttr]),cfg.damageAttr);
      pool(cfg.effectDice,cfg.reroll,false,cfg.effect||'Habilidade');
      if(!manual)for(const d of buffDamage(a))pool(d.expr,0,false,d.name+(d.type?' · '+damageTypeLabel(a,d.type):''));
    }
    if(kokusen)rollPool([{direction:1,count:kokusen.count,sides:kokusen.sides}],0,false,'Kokusen:');
  }
  else if(manual){
    const terms=readTerms(cfg.manualHit||'1d20');
    if(advantage&&startsWithTestDie(terms[0])){
      const t=rollTestDie(random,true,false);
      face=t.face;total+=face;parts.push(t.expr);
      rollPool(terms.slice(1),0,false);
    }else face=rollPool(terms,0,false).face;
  }
  else{const t=d20Test(a,random,advantage);face=t.face;total+=t.face;parts.push(t.expr);for(const [value,label] of attackHitParts(a,cfg,spell,e,t.penalty))add(value,label);pool(cfg.hit,0,false);const hb=buffSum(a,'hit');if(hb)add(hb,'buffs')}
  return {name:(kokusen?'Dano Kokusen':damage?(critical?'Dano crítico':'Dano'):'Acerto')+' · '+x.name,total,expr:parts.join(' · ')||'0',
    ...(face?{face,sides:20}:{}),...(kokusen?{kokusen:true}:{}),...(origins.some(Boolean)?{origins:origins.slice(0,300)}:{}),
    ...(damage&&cfg.damageType?{damage:damageMark(a,cfg.damageType)}:{}),
    ...(maxima?.length?{spellExplosion:{maxima,maximum:explosion.maximum}}:{})};
}
let pendingKokusen=null;
function kokusenCheck(a,face,sides,random=rnd){
  if(!house(a,'kokusen')||face!==20||!Number.isInteger(sides)||sides<2||sides>1000)return null;
  const checkDie=Number(a.level)<=15?12:10,count=Rules.training(a.level),check=random(checkDie);
  return {checkDie,check,count,sides,success:check<count};
}
function combatHit(a,ref,roll,baseSides,random=rnd){
  pendingKokusen=null;
  const check=kokusenCheck(a,roll.face,baseSides,random);
  if(!check)return roll;
  if(check.success)pendingKokusen={actor:a.id,ref,count:check.count,sides:check.sides};
  return {...roll,kokusen:check.success,...(check.success?{kokusenCue:{id:uid(),at:Date.now()}}:{}),
    expr:roll.expr+' · Kokusen: d'+check.checkDie+' ['+check.check+'] < '+check.count+(check.success?' · +'+check.count+'d'+check.sides+' no dano':' · falhou')};
}
function availableKokusen(a,ref){
  return house(a,'kokusen')&&pendingKokusen?.actor===a?.id&&pendingKokusen.ref===ref?pendingKokusen:null;
}
function criticalLabel(a,ref){return availableKokusen(a,ref)?'Dano Kokusen':'Dano crítico'}
function combatDamage(a,ref,critical,rollDamage){
  const kokusen=availableKokusen(a,ref);
  const roll=rollDamage(critical||!!kokusen,kokusen);
  if(kokusen)pendingKokusen=null;
  return roll;
}
if(playerAttackUi)document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='spell-explosion-apply'||act==='spell-explosion-skip'){resolveOfferedExplosion(act==='spell-explosion-apply');dialog.close();return}
  if(act==='appenddie'){const [key,sides]=v.split('|'),input=b.form.elements[key];try{input.value=addPoolDie(input.value,Number(sides));b.form.querySelector('.attackerror').textContent=''}catch(err){b.form.querySelector('.attackerror').textContent=err.message}input.focus();return}
  if(act==='attacknew')presetForm();
  if(act==='attackedit')presetForm(a.attacks.find(x=>x.id===v));
  if(act==='attackremove')openModal('Remover ataque','<p>'+esc(a.attacks.find(x=>x.id===v).name)+'</p><div class="entryactions">'+button('close','Voltar')+button('attackconfirm','Remover','add',v)+'</div>');
  if(act==='attackconfirm'){a.attacks=a.attacks.filter(x=>x.id!==v);save();dialog.close();render()}
  if(act==='healingnew')healingForm(a);
  if(act==='healingedit')healingForm(a,v);
  if(act==='healingremove'){
    const heal=(a.heals||[]).find(item=>item.id===v);if(!heal)return;
    openModal('Remover habilidade de cura','<p>Retirar '+esc(heal.name)+' da ficha?</p><div class="entryactions">'+
      button('close','Voltar')+button('healingconfirm','Remover','add',v)+'</div>');
  }
  if(act==='healingconfirm'){a.heals=(a.heals||[]).filter(item=>item.id!==v);save();dialog.close();render()}
  if(act==='healingroll'||act==='spelltempheal'){
    try{
      const heal=act==='spelltempheal'?spellTemporaryHealing(a,v):a.heals?.find(item=>item.id===v);
      if(heal)useHealing(a,heal);
    }catch(err){notify(err.message)}
  }
  if(act==='strike'||act==='damage'||act==='attackcrit'){
    const spell=v.startsWith('s:'),entry=spell?locateSpell(a,v.slice(2)):null;
    const x=spell?entry?.spell:a.attacks?.find(x=>x.id===v.slice(2));if(!x?.attack)return;
    if(entry?.kind==='maximum'){const error=maximumAccessError(a);if(error){notify(error);return}}
    const hit=act==='strike',advantage=hit&&hitAdvantageCheckbox(b)?.checked;
    try{withMechanicalEffects(a,[hit?'attack':'damage'],[x.attack.damageType],hit&&!spell?x.attack.peCost:0,plan=>{
      if(entry?.kind==='maximum'&&maximumAccessError(a))throw Error(maximumAccessError(a));
      const explosion=spell&&!hit?spellExplosionAccess(a):null;
      const dicePlan=mechanicalDicePlan(plan);
      const original=spell?resolveAttackRoll(a,x,{spell,damage:!hit,explosion,dicePlan,advantage}):hit?
        rollWithEnergy(a,x.attack.peCost,()=>combatHit(a,v,resolveAttackRoll(a,x,{advantage}),attackPools(x.attack).base[0]?.sides)):
        combatDamage(a,v,act==='attackcrit',(crit,kokusen)=>attackRoll(a,x,false,true,rnd,crit,kokusen,null,dicePlan));
      spendMechanicalEffects(a,plan);
      const roll=mechanicalRollResult(a,original,plan);
      if(explosion)offerSpellExplosion(a,roll);else recordRoll(roll);
    })}catch(err){notify(err.message)}
  }
});
if(playerAttackUi)document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='attackform')return;e.preventDefault();const name=f.elements.name.value.trim();if(!name)return;
  try{const attack=formAttack(f,false),a=c();a.attacks??=[];const prev=a.attacks.find(x=>x.id===f.dataset.id);
    if(prev)Object.assign(prev,{name,attack});else a.attacks.push({id:uid(),name,attack});save();dialog.close();render()
  }catch(err){f.querySelector('.attackerror').textContent=err.message}
});
if(playerAttackUi)document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='healingform')return;e.preventDefault();
  const a=c(),data=Object.fromEntries(new FormData(f));
  const name=data.name?.trim();
  if(!name)return;
  try{
    const previous=(a.heals||[]).find(item=>item.id===f.dataset.id);
    if(f.dataset.id&&!previous)return;
    const heal={name,...readHealingFields(data),description:data.description?.trim()||'',peCost:readRollCost(data.peCost)};
    if(data.temporary||previous?.temporary)heal.temporary=!!data.temporary;
    if(!heal.temporary&&mechanicsEnabled(a,'overflow'))heal.overflow=readOverflowHealing(data);
    if(previous)Object.assign(previous,heal);
    else (a.heals??=[]).push({...heal,id:uid()});
    save();dialog.close();render();notify('Habilidade de cura salva');
  }catch(err){f.querySelector('.attackerror').textContent=err.message}
});
if(playerAttackUi)document.addEventListener('change',e=>{
  if(e.target.name==='temporary'&&e.target.form?.id==='healingform'){
    const f=e.target.form,overflow=f.querySelector('[data-heal-overflow]');
    f.querySelector('[data-temp-hint]').hidden=!e.target.checked;
    if(overflow)overflow.hidden=overflow.disabled=e.target.checked;
  }
  if(e.target.name==='enableTempHeal'&&e.target.form?.id==='spellform'){
    const fields=e.target.form.querySelector('[data-temp-heal]');
    fields.hidden=fields.disabled=!e.target.checked;
  }
  if(e.target.name==='overflowEnabled')e.target.form.querySelector('[data-overflow-config]').hidden=!e.target.checked;
  if(e.target.name==='enableAttack')e.target.form.querySelector('.attackfields').hidden=!e.target.checked;
  if(e.target.name==='manualAttack'){
    const fields=e.target.closest('.attackfields'),manual=e.target.checked;
    for(const group of fields.querySelectorAll('[data-auto-attack]'))group.hidden=manual;
    fields.querySelector('[data-manual-attack]').hidden=!manual;
  }
});
function spellRollEditor(a,x){return '<fieldset><legend>Rolagem do feitiço</legend><label class="carrycheck"><input type="checkbox" name="enableAttack" '+(x.attack?'checked':'')+'> Configurar acerto e dano</label>'+attackFields(a,x.attack,true).replace('class="attackfields"','class="attackfields"'+(x.attack?'':' hidden'))+'</fieldset>'}
