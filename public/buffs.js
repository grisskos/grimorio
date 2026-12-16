/* Buffs e bônus automáticos.
   Buffs: bônus de técnicas, feitiços, itens ou aliados que o jogador liga e desliga na aba Buffs.
   Bônus de habilidades: efeitos fixos de habilidades escolhidas (ex.: Melhoria de Vida, Intocável), sempre ligados.
   Os dois entram sozinhos nos cálculos: perícias, atributos, PV, energia e alma máximos, Defesa, RD, Iniciativa, acerto e dano.
   PV e energia temporários de um buff são concedidos quando ele é ligado, seguindo a regra de temporários (p. 366). */
const buffTargets=[
  ['skill','Perícia'],['skills','Todas as perícias'],['save','Teste de resistência'],['saves','Todos os TRs'],['attr','Atributo'],['defense','Defesa'],['pvmax','PV máximos'],['pemax','Energia máxima'],
  ['rd','Redução de dano'],['initiative','Iniciativa'],['attention','Atenção'],['hit','Acerto de ataques'],['damage','Dano de ataques'],['cd','CD da técnica'],['temppv','PV temporários'],['temppe','Energia temporária']
];
const buffOneShot=['temppv','temppe'];
let buffEditing=null,buffPreset={},buffAdjustmentsOpen=false;
function buffTargetName(a,t){const s=resourceClass(a)==='Restringido';if(t==='pemax')return s?'Estamina máxima':'Energia máxima';if(t==='temppe')return s?'Estamina temporária':'Energia temporária';if(t==='soulmax')return 'Integridade máxima';return (buffTargets.find(x=>x[0]===t)||['',t])[1]}
function buffList(a){return (a.buffs||[]).filter(b=>b.active&&(!b.aptitude||aptitudeBuffAvailable(a,b.aptitude))&&(!b.mechanical||mechanicalBuffAvailable(a,b)))}
let abilityIndex=null;
function abilityById(id){if(!abilityIndex)abilityIndex=new Map(Rules.abilities.map(x=>[x.id,x]));return abilityIndex.get(id)}
// Efeitos fixos das habilidades escolhidas.
function featEffects(a){
  const out=[],tr=Rules.training(a.level),L=Number(a.level)||1,val=v=>v==='treino'?tr:v==='meiotreino'?Math.floor(tr/2):v==='nivel'?L:v==='meionivel'?Math.floor(L/2):v;
  for(const id of a.abilities||[]){const x=abilityById(id),fx=x?.fx||AbilityFx[id];if(!fx)continue;
    for(const e of fx){const k=e.k==='@pick'?(a.picks||{})[id]:e.k;if(e.k==='@pick'&&!k)continue;out.push({t:e.t,k,v:val(e.v),src:x.name,sourceId:id})}}
  out.push(...choiceEffects(a),...martialEffectsOf(a),...extEffects(a));
  return out;
}
function effectsOf(a){const out=[];for(const b of buffList(a))for(const e of b.effects||[])out.push({...e,src:b.name,sourceId:b.id,buff:true,...(b.damageType?{damageType:b.damageType}:{})});out.push(...featEffects(a),...gearEffects(a));return out}
function buffSum(a,t,k){let s=0;for(const e of effectsOf(a))if(e.t===t&&(k===undefined||e.k===k)){const n=Number(e.v);if(Number.isFinite(n))s+=n}return s}
function bonusSources(a,t,k){return effectsOf(a).filter(e=>e.t===t&&(k===undefined||e.k===k)&&Number(e.v)).map(e=>e.src+' '+sign(Number(e.v)))}
function buffDamage(a){const out=[];for(const e of effectsOf(a))if(e.t==='damage'&&String(e.v??'').trim()&&String(e.v)!=='0')out.push({expr:String(e.v).trim(),name:e.src,...(e.damageType?{type:e.damageType}:{})});return out}
// Personagem com os bônus aplicados (atributos e ajustes). Os dados salvos não mudam.
function eff(a,fx=effectsOf(a)){
  if(!fx.length)return a;
  const sum=(t,k)=>fx.reduce((s,e)=>s+(e.t===t&&(k===undefined||e.k===k)&&Number.isFinite(Number(e.v))?Number(e.v):0),0);
  const attrs={...a.attrs};for(const k in attrs)attrs[k]=Number(attrs[k])+sum('attr',k);
  return {...a,attrs,pvAdjust:Number(a.pvAdjust||0)+sum('pvmax'),peAdjust:Number(a.peAdjust||0)+sum('pemax'),defenseAdjust:Number(a.defenseAdjust||0)+sum('defense')};
}
function attrBuff(a,k){return buffSum(a,'attr',k)}
function skillModifierEffects(skill,fx){
  return fx.filter(e=>(e.t==='skills'||e.t==='skill'&&e.k===skill?.name||e.t==='attrtests'&&skill?.attr&&e.k===skill.attr)&&Number.isFinite(Number(e.v))&&Number(e.v)!==0);
}
function buffMark(a,title){return '<span class="bmark" title="'+esc(title)+'">'+icon('sparkles')+'<span class="sr-only"> ('+esc(title)+')</span></span>'}
function bonusMark(a,t,k,extra=0){const n=buffSum(a,t,k)+extra;if(!n)return '';const src=bonusSources(a,t,k);return buffMark(a,'Bônus '+sign(n)+(src.length?': '+src.join(', '):''))}
function effectLabel(a,e){
  const v=String(e.v??'').trim(),n=Number(v),val=Number.isFinite(n)?sign(n):(/^[+-]/.test(v)?v:'+'+v);
  if(e.t==='skill')return esc(skillLabel(a,e.k))+' '+esc(val);if(e.t==='attr'||e.t==='save')return esc(e.k)+' '+esc(val);
  if(buffOneShot.includes(e.t))return buffTargetName(a,e.t)+' '+esc(v.replace(/^\+/,''));
  return esc(buffTargetName(a,e.t))+' '+esc(val);
}
function buffChips(a,b){return '<span class="chips">'+(b.effects||[]).map(e=>'<span class="chip'+(buffOneShot.includes(e.t)?' once':'')+'">'+effectLabel(a,e)+'</span>').join('')+'</span>'}
const timedBuffs=a=>buffList(a).filter(b=>b.rounds>0);
const buffRoundsLeft=b=>b.roundsLeft??b.rounds;
const roundsLabel=n=>n===1?'1 rodada':n+' rodadas';
function buffRoundButton(a){return timedBuffs(a).length?button('buffround',icon('clock')+'Avançar rodada','btn small','','Avançar a rodada dos buffs'):''}
function buffRoundsField(value){return field('Duração em rodadas','rounds',value??'','number','min="1" max="99" step="1" placeholder="Manual"')}
function readBuffRounds(value){
  const input=String(value??'').trim(),rounds=Number(input);
  if(input&&(!Number.isInteger(rounds)||rounds<1||rounds>99))throw Error('Informe uma duração de 1 a 99 rodadas.');
  return input?rounds:null;
}
function updateBuffRounds(buff,rounds){
  if((buff.rounds??null)===rounds)return;
  if(rounds){buff.rounds=rounds;if(buff.active)buff.roundsLeft=rounds}
  else{delete buff.rounds;delete buff.roundsLeft}
}
function advanceBuffRound(a){
  const expired=[];
  for(const buff of timedBuffs(a)){
    const left=buffRoundsLeft(buff)-1;
    if(left>0)buff.roundsLeft=left;
    else{buff.active=false;delete buff.roundsLeft;expired.push(buff.name)}
  }
  if(expired.length)reconcile(a);
  return expired;
}
function buffTotals(a){
  const map=new Map(),dice=[],fragile=liveResources(a).fragile;
  for(const b of buffList(a))for(const e of b.effects||[]){
    if(buffOneShot.includes(e.t)||(fragile&&e.t==='rd'))continue;
    const n=Number(e.v);if(e.t==='damage'&&!Number.isFinite(n)){dice.push(String(e.v).trim());continue}
    const key=e.t+'|'+(e.k||'');map.set(key,(map.get(key)||0)+(Number.isFinite(n)?n:0));
  }
  const out=[...map].filter(([,v])=>v).map(([key,v])=>{const [t,k]=key.split('|');return esc(t==='skill'?skillLabel(a,k):t==='attr'||t==='save'?k:buffTargetName(a,t))+' '+sign(v)});
  if(dice.length)out.push('Dano +'+dice.map(esc).join(' +'));
  return out;
}
function buffBody(a){
  const list=a.buffs||[],act=buffList(a),totals=buffTotals(a),live=new Set(act);
  const card=b=>buffEditing===b.id?buffInlineForm(a,b):'<div class="buff'+(live.has(b)?' on':'')+'"'+sheetEntryAttr('buff',b.id)+'><button type="button" class="switch" role="switch" aria-checked="'+!!b.active+'" data-act="bufftoggle" data-v="'+esc(b.id)+'" aria-label="'+(b.active?'Desativar ':'Ativar ')+esc(b.name)+'"><i></i></button>'+
    '<div class="buffinfo"><div class="buffname"><b>'+esc(b.name)+'</b>'+(b.source?'<small>'+esc(b.source)+'</small>':'')+'</div>'+buffChips(a,b)+damageBadge(damageMark(a,b.damageType))+
    (b.aptitude&&!aptitudeBuffAvailable(a,b.aptitude)?'<p class="sectionhint">Buff indisponível neste nível ou núcleo.</p>':'')+
    (b.rounds?'<p class="buff-duration">'+icon('clock')+(b.active?roundsLabel(buffRoundsLeft(b))+(buffRoundsLeft(b)===1?' restante':' restantes'):roundsLabel(b.rounds)+' de duração')+'</p>':'')+(b.note?'<p>'+esc(b.note)+'</p>':'')+'</div>'+
    '<div class="buffacts">'+(live.has(b)?'<span class="buff-live">Ativo</span>':'')+sheetMenu('Opções','list',
      button('buffedit',icon('edit')+'Editar','',b.id,'Editar '+b.name)+button('buffremove',icon('trash')+'Remover','',b.id,'Remover '+b.name))+'</div></div>';
  return '<div class="skilltools"><h3>Buffs da ficha</h3><div class="toolbtns">'+buffRoundButton(a)+(act.length?button('buffsoff','Desligar todos','btn'):'')+(buffEditing==='new'?'':button('buffnew',icon('plus')+'Criar buff','add'))+'</div></div>'+
    (buffEditing==='new'?buffInlineForm(a,null):'')+
    (totals.length?'<div class="bufftotals"><span>'+act.length+(act.length===1?' buff ativo':' buffs ativos')+'</span>'+totals.map(t=>'<b>'+t+'</b>').join('')+'</div>':'')+
    (list.length?[...act,...list.filter(b=>!live.has(b))].map(card).join(''):buffEditing==='new'?'':'<p class="empty">Nenhum buff na ficha.</p>')+
    '<details class="sheet-adjustments skill-book-disclosure"'+(buffAdjustmentsOpen||inlineKey?.startsWith('ext:')?' open':'')+'><summary><span>Bônus e ajustes</span>'+bookExpandMark()+'</summary>'+modifierTable(a)+'</details>';
}
document.addEventListener('toggle',e=>{
  if(e.target.isConnected&&e.target.classList?.contains('sheet-adjustments'))buffAdjustmentsOpen=e.target.open;
},true);
function buffOptions(a,t){return buffTargets.map(([k])=>'<option value="'+k+'" '+(k===t?'selected':'')+'>'+esc(buffTargetName(a,k))+'</option>').join('')}
function buffKeyOptions(a,t,k){const list=t==='attr'?Object.keys(Rules.attrs).map(v=>[v,Rules.attrs[v]]):t==='save'?saveList.map(s=>[s.name,s.name]):Rules.skills.map(s=>[s.name,skillLabel(a,s.name)]);return list.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===k?'selected':'')+'>'+esc(l)+'</option>').join('')}
function buffRow(a,e={t:'defense',v:''}){
  const keyed=e.t==='skill'||e.t==='attr'||e.t==='save';
  return '<div class="buffrow"><select name="t" aria-label="O que o buff altera">'+buffOptions(a,e.t)+'</select><select name="k" aria-label="Qual"'+(keyed?'':' hidden')+'>'+(keyed?buffKeyOptions(a,e.t,e.k):'')+'</select>'+
    '<input name="v" value="'+esc(e.v??'')+'" maxlength="40" autocomplete="off" aria-label="Valor" placeholder="'+(e.t==='damage'?'+2 ou 1d6':buffOneShot.includes(e.t)?'10':'+2')+'">'+
    button('buffdelrow',icon('x'),'iconbtn','','Remover este efeito')+'</div>';
}
// Formulário do buff aberto no próprio lugar (sem janela).
function buffInlineForm(a,b){
  const x=b||{name:buffPreset.name||'',source:buffPreset.source||'',effects:buffPreset.effects?.length?buffPreset.effects:[{t:'defense',v:''}],note:''};
  const effects=buffPreset.aptitude&&buffPreset.sheet===a?buffPreset.effects:x.effects;
  return '<form class="form buffform" id="buffform" data-id="'+esc(b?.id||'')+'" autocomplete="off"><div class="fgrid">'+
    field('Nome','name',x.name,'text','required maxlength="80" placeholder="Ex.: Guarda das Sombras"')+
    field('De onde vem (opcional)','source',x.source||'','text','maxlength="80" placeholder="Técnica, feitiço, item ou aliado"')+'</div>'+
    '<fieldset class="bufffx"><legend>Efeitos</legend><p class="sectionhint">Números entram somados. Em dano, use também dados, como 1d6. PV e energia temporários são dados ao ligar o buff.</p><div data-buffrows>'+(effects?.length?effects:[{t:'defense',v:''}]).map(e=>buffRow(a,e)).join('')+'</div>'+button('buffaddrow',icon('plus')+'Outro efeito','btn small')+'</fieldset>'+
    damageTypeField(a,x.damageType||'')+buffRoundsField(x.rounds)+'<label>Observação<textarea name="note" maxlength="600" rows="2" placeholder="Condição de uso, duração por cena, custo…">'+esc(x.note||'')+'</textarea></label>'+
    (b?'':'<label class="carrycheck"><input type="checkbox" name="active" checked> Ligar ao salvar</label>')+
    '<p class="bufferror" role="alert"></p><div class="entryactions"><button class="add">'+(b?'Salvar buff':'Criar buff')+'</button>'+button('buffcancel','Cancelar','btn')+'</div></form>';
}
function openBuffForm(id,preset={}){
  buffEditing=id||'new';buffPreset=preset;
  if(characterPage()){tab='Buffs';location.hash='ficha';return}
  tab='Buffs';render();const f=$('#buffform');f?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});f?.elements.name.focus({preventScroll:true});
}
function readBuffRows(f,optional=false){
  const rows=[...f.querySelectorAll('.buffrow')],effects=[];
  for(const r of rows){
    const t=r.querySelector('[name=t]').value,k=r.querySelector('[name=k]').value,raw=r.querySelector('[name=v]').value.trim().replace(/[−–]/g,'-');
    if(!raw)continue;
    if(!buffTargets.some(([key])=>key===t))throw Error('Escolha um efeito válido.');
    if(t==='damage'){readTerms(raw);effects.push({t,v:/^[+-]?\d+$/.test(raw)?Number(raw):raw.replace(/^\+\s*/,'')});continue}
    if(!/^[+-]?\d{1,4}$/.test(raw))throw Error('Em '+buffTargetName(c(),t)+', use números inteiros, como +2 ou −1.');
    const n=Number(raw);if(buffOneShot.includes(t)&&n<=0)throw Error(buffTargetName(c(),t)+' precisa de um valor positivo.');
    if(!n)continue;
    effects.push(t==='skill'||t==='attr'||t==='save'?{t,k,v:n}:{t,v:n});
  }
  if(!effects.length&&!optional)throw Error('Informe ao menos um efeito com valor.');
  return effects;
}
function grantBuffTemps(a,b){
  const got=[];for(const e of b.effects||[])if(buffOneShot.includes(e.t)){const t=e.t==='temppv'?'pv':'pe',{before,after}=applyRes(a,t,'temp',Number(e.v));got.push(resWords(a,t).short+' temporários '+before.temp+' → '+after.temp)}
  return got;
}
function setBuff(a,b,on){
  if(on&&b.mechanical)return 'Ative o efeito na habilidade de origem.';
  if(on&&b.aptitude){
    if(!aptitudeBuffAvailable(a,b.aptitude))return 'Adquira o nível correspondente antes de ligar este buff.';
    for(const other of a.buffs||[])if(other!==b&&other.active&&sameAptitude(other.aptitude,b.aptitude)){
      other.active=false;delete other.roundsLeft;
    }
  }
  b.active=on;if(on&&b.rounds)b.roundsLeft=b.rounds;else delete b.roundsLeft;
  const extra=on?grantBuffTemps(a,b):[];reconcile(a);
  return (on?'Ligado: ':'Desligado: ')+b.name+(extra.length?' · '+extra.join(' · '):'');
}
document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]');if(!btn)return;const act=btn.dataset.act,v=btn.dataset.v,a=c();
  if(act==='buffnew'){const [source,name]=(v||'').split('|');openBuffForm(null,{source:name?source:'',name:name||'',effects:name?optionBuffEffects(a,name):null})}
  if(act==='buffedit')openBuffForm(v);
  if(act==='buffcancel'){buffEditing=null;render()}
  if(act==='bufftoggle'){const b=(a.buffs||[]).find(x=>x.id===v);if(!b)return;const msg=trackResources(a,'Buff · '+b.name,()=>setBuff(a,b,!b.active));save();render();notify(msg);const sw=$('.switch[data-v="'+CSS.escape(v)+'"]');sw?.focus({preventScroll:true});sw?.closest('.buff')?.classList.add('pulse')}
  if(act==='buffround'&&a&&timedBuffs(a).length){
    const expired=trackResources(a,'Avanço de rodada',()=>advanceBuffRound(a));
    save();render({keepBuffForm:true});notify(expired.length?'Expiraram: '+expired.join(', '):'Rodada dos buffs avançada.');
  }
  if(act==='buffsoff'){
    trackResources(a,'Buffs desligados',()=>{for(const b of a.buffs||[]){b.active=false;delete b.roundsLeft}reconcile(a)});
    save();render();notify('Todos os buffs desligados');
  }
  if(act==='buffremove'){const b=(a.buffs||[]).find(x=>x.id===v);if(!b)return;const card=btn.closest('.buff');card.classList.add('confirming');card.querySelector('.buffacts').innerHTML='<span class="confirmtext">Remover?</span>'+button('buffconfirm','Remover','add small',b.id)+button('buffkeep','Manter','btn small',b.id)}
  if(act==='buffkeep')render();
  if(act==='buffconfirm'){
    trackResources(a,'Buff removido',()=>{a.buffs=(a.buffs||[]).filter(x=>x.id!==v);reconcile(a)});
    if(buffEditing===v)buffEditing=null;save();render();notify('Buff removido');
  }
  if(act==='buffaddrow'){const box=btn.form.querySelector('[data-buffrows]');box.insertAdjacentHTML('beforeend',buffRow(a,{t:'skill',k:Rules.skills[0].name,v:''}));box.lastElementChild.querySelector('[name=t]').focus()}
  if(act==='buffdelrow'){const row=btn.closest('.buffrow');if(row.parentElement.children.length>1)row.remove();else row.querySelector('[name=v]').value=''}
});
document.addEventListener('change',e=>{
  if(e.target.name!=='t')return;
  const row=e.target.closest('[data-buffrows] .buffrow');if(!row)return;
  const t=e.target.value,key=row.querySelector('[name=k]'),keyed=t==='skill'||t==='attr'||t==='save';
  key.hidden=!keyed;if(keyed)key.innerHTML=buffKeyOptions(c(),t,key.value);
  row.querySelector('[name=v]').placeholder=t==='damage'?'+2 ou 1d6':buffOneShot.includes(t)?'10':'+2';
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.closest?.('#buffform')){buffEditing=null;render()}});
document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='buffform')return;e.preventDefault();
  const a=c(),name=f.elements.name.value.trim();if(!name)return;
  const link=buffPreset.aptitude;
  if(link&&(buffPreset.sheet!==a||!aptitudeBuffAvailable(a,link))){
    f.querySelector('.bufferror').textContent='O nível selecionado não está disponível nesta ficha.';return;
  }
  const prev=(a.buffs||[]).find(x=>x.id===f.dataset.id||link&&sameAptitude(x.aptitude,link)&&x.aptitude.rank===link.rank);
  let effects,rounds;try{effects=readBuffRows(f,!!(link||prev?.aptitude));rounds=readBuffRounds(f.elements.rounds?.value)}catch(err){f.querySelector('.bufferror').textContent=err.message;return}
  a.buffs??=[];const data={name,source:f.elements.source.value.trim(),note:f.elements.note.value.trim(),effects,...(link?{aptitude:link}:{})};
  if(f.elements.damageType?.value||prev?.damageType)data.damageType=f.elements.damageType?.value||null;
  let msg='Buff salvo';
  trackResources(a,'Buff · '+name,()=>{
    if(prev){Object.assign(prev,data);updateBuffRounds(prev,rounds)}
    else{const b={id:uid(),active:false,...data};updateBuffRounds(b,rounds);a.buffs.push(b);if(f.elements.active?.checked)msg=setBuff(a,b,true)}
    reconcile(a);
  });
  if(link)aptitudePreviews.get(a)?.delete(link.id);
  buffEditing=null;buffPreset={};save();render();notify(msg);
});
