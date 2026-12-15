/* Técnica marcial (Livro de Regras, p. 124 e 247–251), no padrão do Restringido:
   - Estilo marcial com o Fundamento Marcial (equivale ao Funcionamento Básico).
   - Técnicas marciais de nível 1 a 4, custando 2, 5, 8 e 12 (estamina no Restringido; PE para os demais, pela regra da casa).
   - Começa com 2 técnicas e ganha mais uma nos níveis ímpares de 3 a 19; níveis 2, 3 e 4 liberam nos níveis 5, 9 e 15.
   - Técnicas de ataque (p. 250–251): ataques = nível (completa +1, bônus pela metade), efeitos no nível da técnica,
     um nível abaixo para cada efeito além do primeiro; cada ataque a menos reforça o efeito.
   - Passivas (p. 249) reduzem o máximo de estamina (ou energia) em 2 × nível. */
const martialCosts=[0,2,5,8,12];
const martialKinds=[['ataque','Ataque'],['auxiliar','Auxiliar'],['passiva','Passiva']];
const martialCategories=[['ofensiva','Ofensiva'],['defensiva','Defensiva'],['mobilidade','Mobilidade'],['reacao','Reação'],['controle','Controle'],['postura','Postura']];
const martialEffects=[['acerto','Bônus de acerto'],['dano','Dano adicional'],['rd','Ignorar redução de dano'],['condicao','Aplicar condição']];
const condTiers=['Fraca','Média','Forte','Extrema'];
function martialAllowed(a){return Rules.isRestricted(a)||house(a,'martialAll')}
let martialTab=null;
function martialStyles(a){
  if(Array.isArray(a.martialStyles))return a.martialStyles;
  const m=a.martial;
  return m?[{...m,id:m.id||'estilo-legado',name:m.name||'',basics:m.basics||'',techniques:Array.isArray(m.techniques)?m.techniques:[]}]:[];
}
function martialActive(a){
  const styles=martialStyles(a);
  return styles.find(style=>style.id===martialTab)||styles[0];
}
function editableMartialStyles(a){
  const styles=martialStyles(a);
  a.martialStyles=styles;delete a.martial;
  return styles;
}
const allMartialTechniques=a=>martialStyles(a).flatMap(style=>style.techniques||[]);
function martialLimit(a){const L=Math.min(19,Number(a.level)||1);return 2+Math.max(0,Math.floor((L-1)/2))}
function martialAccess(a){const L=Number(a.level)||1;return L>=15?4:L>=9?3:L>=5?2:1}
const martialUnlock=[0,1,5,9,15];
function martialCostText(a,lv){return martialCosts[lv]+' '+costUnit(a)}
function martialBuild(t){
  const lv=clamp(Number(t.level)||1,1,4),action=t.action||'Comum',warn=[];
  let base=lv;if(action==='Completa')base+=1;
  if(action==='Bônus'){if(lv===1)warn.push('Nível 1 não pode ser ação bônus (p. 250).');base=Math.max(1,Math.floor(lv/2))}
  const fewer=clamp(Number(t.fewer)||0,0,base-1),attacks=base-fewer;
  const fx=martialEffects.map(e=>e[0]).filter(k=>(t.effects||[]).includes(k)),el=lv-(fx.length-1),lines=[];
  const out={lv,action,attacks,fewer,hit:0,dmg:0,rd:0,cond:[],lines,warn};
  if(fx.length&&el<1){warn.push('Efeitos demais para o nível '+lv+': cada efeito além do primeiro baixa um nível (p. 250).');return out}
  for(const k of fx){
    if(k==='acerto'){out.hit=el+2*fewer;lines.push('+'+out.hit+' no acerto de cada ataque')}
    if(k==='dano'){out.dmg=4*el*(1+fewer);lines.push('+'+out.dmg+' de dano em cada ataque')}
    if(k==='rd'){out.rd=[0,8,12,16,20][el]+3*fewer;lines.push('ignora '+out.rd+' de RD em cada ataque')}
    if(k==='condicao'){out.cond=condTiers.slice(0,Math.min(4,el)).map((n,i)=>({tier:n,hits:Math.max(1,i+1-fewer),name:(t.conditions||{})[n]||''}));
      lines.push('condição por acertos, com um TR no fim: '+out.cond.map(c=>c.tier+(c.name?' ('+c.name+')':'')+' com '+c.hits+(c.hits===1?' acerto':' acertos')).join('; '))}
  }
  return out;
}
// Passivas reduzem o máximo de estamina ou energia.
function martialEffectsOf(a){if(!martialAllowed(a))return [];return allMartialTechniques(a).filter(t=>t.kind==='passiva').map(t=>({t:'pemax',v:-2*clamp(Number(t.level)||1,1,4),src:'Técnica marcial passiva: '+t.name}))}
function martialRow(a,t,state){
  const b=t.kind==='ataque'?martialBuild(t):null,level=clamp(Number(t.level)||1,1,4),passive=t.kind==='passiva';
  const category=martialCategories.find(([key])=>key===t.bookCategory),kind=(martialKinds.find(([key])=>key===t.kind)||martialKinds[0])[1];
  const available=level>martialAccess(a)?'Libera no '+martialUnlock[level]+'º nível':'';
  const cost=passive?'−'+2*level+' '+costUnit(a)+' máx.':martialCostText(a,level);
  const rolls=t.attack?button('mstrike',pricedRollLabel(a,'Rolar acerto',t.attack.peCost),'btn',t.id)+button('mdamage','Rolar dano','add',t.id)+button('mcrit',criticalLabel(a,'m:'+t.id),'btn',t.id):'';
  const tools=button('medit',icon('edit')+'Editar','skill-book-quiet',t.id)+
    button('buffnew',icon('sparkles')+'Criar buff','skill-book-quiet','Técnica marcial|'+t.name)+button('mremove','Remover','linkbtn',t.id);
  const detail=bookFacts([[passive?'Redução permanente':'Custo',cost],['Tipo',kind],['Categoria',category?.[1]],['Ação',b?.action],['Ataques',b?.attacks],['Dano',t.attack?damagePreview(t.attack):''],['Requisitos',t.requirements]])+
    (b?'<ul class="mlines">'+[...b.lines,...b.warn.map(w=>'⚠ '+w)].map(line=>'<li>'+esc(line)+'</li>').join('')+(b.lines.length?'':'<li>Sem efeito adicional escolhido.</li>')+'</ul>':'')+
    (t.description?'<p class="skill-book-text">'+esc(t.description)+'</p>':'')+bookCardActions(rolls,tools);
  return bookCard({id:t.id,name:t.name,kind:category?.[1]||kind,symbol:passive?'shield':t.kind==='auxiliar'?'sparkles':'swords',level:'Nível '+level,
    tone:category?.[0]||'martial',labels:[cost,b?.action,available],detail,favorite:bookFavorite({record:t}),open:state?.open.has(t.id)});
}
function renderMartialPage(a){
  const m=martialActive(a),lim=martialLimit(a),acc=martialAccess(a),restricted=Rules.isRestricted(a),L=Number(a.level)||1;
  const intro='<div class="intro skill-book-intro"><div><div class="eyebrow">'+esc(a.name)+'</div><h1>Artes marciais</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,'marcial')+'</div></div>';
  if(!martialAllowed(a)){
    $('#main').innerHTML=intro+'<section class="panel pad emptystate">'+icon('swords')+'<p>O estilo marcial é do Restringido (p. 124). O mestre pode liberar “Técnica marcial para todos” nas regras da campanha.</p></section>';return;
  }
  const create=button('mstylenew',icon('plus')+'Novo estilo marcial','techadd');
  if(!m){$('#main').innerHTML=intro+panel('<p>Crie um estilo para adicionar suas técnicas marciais.</p>'+create,'emptystate');return}
  const tabs='<div class="tech-nav skill-book-nav"><div class="techtabs" id="martial-tablist" role="tablist" aria-label="Estilos marciais">'+martialStyles(a).map(style=>
    '<button type="button" id="martial-tab-'+esc(style.id)+'" role="tab" class="techtab skill-book-tab" data-act="mstyletab" data-v="'+esc(style.id)+'" aria-controls="martial-view" tabindex="'+(style.id===m.id?0:-1)+'" aria-selected="'+(style.id===m.id)+'"'+bookColorStyle('martial',style)+'>'+bookSymbol('martial',style)+'<span>'+esc(style.name||'Sem nome')+'</span><small>'+(style.techniques||[]).length+'</small></button>').join('')+'</div>'+create+'</div>';
  const techniques=m.techniques||[];
  const values=[['Técnicas do estilo',String(techniques.length)],['Níveis liberados','1'+(acc>1?' a '+acc:'')],['Recurso',esc(costUnit(a))]];
  if(restricted&&L>=4)values.push(['Implemento Celeste','+'+(2+[8,16].filter(n=>L>=n).length)+' na CD']);
  const style=bookHero({kind:'martial',record:m,title:m.name||'Estilo sem nome',label:'Estilo marcial',
    actions:button('mstyleedit',icon('edit')+'Editar estilo','skill-book-quiet',m.id),metrics:bookMetrics(values),body:
    bookCapacity('Técnicas cadastradas em todos os estilos',allMartialTechniques(a).length,lim)+
    bookProse('Fundamento marcial',m.basics,'Descreva como este estilo luta.')+
    bookDisclosure('Progressão e custos','<p class="sectionhint">Níveis 1 a 4 · '+martialCosts.slice(1).join(' / ')+' '+esc(costUnit(a))+'.</p><p class="sectionhint">Dois espaços iniciais, mais um por nível ímpar, do 3º ao 19º (p. 124).</p>','skill-book-note')});
  const library={scope:bookLibraryScope(a,'martial',m.id),title:'Técnicas marciais',levels:[1,2,3,4],
    entries:techniques.map(t=>({record:t,level:clamp(Number(t.level)||1,1,4),category:t.bookCategory||'uncategorized',
      search:fold([t.name,t.description,t.requirements,...Object.values(t.conditions||{})].filter(Boolean).join(' '))})),
    categories:[['','Todas as categorias'],...martialCategories,['uncategorized','Sem categoria']],
    actions:button('mnew',icon('plus')+'Nova técnica marcial','add'),empty:'Adicione técnicas de ataque, auxiliares ou passivas seguindo o estilo.',
    row:({record},state)=>martialRow(a,record,state)};
  $('#main').innerHTML=intro+tabs+'<div class="skill-book skill-book-martial" id="martial-view" role="tabpanel" aria-labelledby="martial-tab-'+esc(m.id)+'">'+style+bookLibrary(library)+'</div>';
  bookKeepTabInView('martial-tablist');
  bindBookLibrary(library);
}
function martialStyleForm(m){
  openModal(m?'Editar estilo marcial':'Novo estilo marcial','<form class="form" id="martialstyleform" data-id="'+esc(m?.id||'')+'">'+
    field('Nome do estilo','name',m?.name||'','text','required maxlength="80" placeholder="Ex.: Estilo do Esmagador"')+
    '<label>Fundamento marcial<textarea name="basics" rows="5" maxlength="6000" placeholder="Propósito do estilo, modo de lutar e efeitos">'+esc(m?.basics||'')+'</textarea></label>'+
    '<p class="sectionhint">Equivale ao Funcionamento Básico (p. 247) e não muda os atributos de ataques ou testes de resistência (p. 248).</p>'+
    bookArtworkEditor('martial',m)+
    '<div class="entryactions"><button class="add">Salvar estilo</button>'+(m?button('mstyleremove',icon('trash')+'Remover estilo','skill-book-quiet',m.id):'')+'</div></form>');
}
function martialForm(id){
  const a=c(),m=martialActive(a);if(!m||!martialAllowed(a))return;
  const t=id?m.techniques?.find(x=>x.id===id):{level:1,kind:'ataque',action:'Comum',fewer:0,effects:['dano']};
  if(!t)return;
  const acc=martialAccess(a);
  const lvOpts=[1,2,3,4].map(n=>'<option value="'+n+'" '+(Number(t.level)===n?'selected':'')+'>Nível '+n+' · '+martialCostText(a,n)+(n>acc?' · libera no '+martialUnlock[n]+'º':'')+'</option>').join('');
  openModal(t.id?'Editar técnica marcial':'Nova técnica marcial','<form class="form" id="martialform" data-id="'+esc(t.id||'')+'" data-style="'+esc(m.id)+'">'+field('Nome','name',t.name||'','text','required maxlength="90"')+
    '<div class="fgrid"><label>Nível<select name="level">'+lvOpts+'</select></label><label>Tipo<select name="kind">'+martialKinds.map(([k,l])=>'<option value="'+k+'" '+(t.kind===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    '<label>Categoria visual<select name="bookCategory">'+[['','Sem categoria'],...martialCategories].map(([key,label])=>'<option value="'+key+'"'+(t.bookCategory===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
    '<fieldset class="mattack"'+(t.kind==='ataque'?'':' hidden')+'><legend>Montar o ataque (p. 250–251)</legend><div class="fgrid"><label>Ação<select name="action">'+['Comum','Completa','Bônus'].map(x=>'<option '+(t.action===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('Ataques a menos','fewer',t.fewer||0,'number','min="0" max="4"')+'</div>'+
    '<div class="mfx">'+martialEffects.map(([k,l])=>'<label class="carrycheck"><input type="checkbox" name="fx" value="'+k+'" '+((t.effects||[]).includes(k)?'checked':'')+'> '+l+'</label>').join('')+'</div>'+
    '<div class="mconds"'+((t.effects||[]).includes('condicao')?'':' hidden')+'><p class="sectionhint">Escolha uma condição para cada grau que a técnica alcança.</p><div class="fgrid">'+condTiers.map(n=>field('Condição '+n.toLowerCase(),'cond_'+n,(t.conditions||{})[n]||'','text','maxlength="40"')).join('')+'</div></div>'+
    '<p class="mbuild" id="mbuild" role="status"></p></fieldset>'+
    '<p class="sectionhint mpassive"'+(t.kind==='passiva'?'':' hidden')+'>Passiva: reduz o máximo de '+(resourceClass(a)==='Restringido'?'estamina':'energia')+' em 2 × nível enquanto estiver na ficha (p. 249).</p>'+
    '<label>Descrição e efeitos<textarea name="description" maxlength="6000">'+esc(t.description||'')+'</textarea></label>'+
    field('Requisitos','requirements',t.requirements||'','text','maxlength="160"')+
    '<fieldset><legend>Rolagem</legend><label class="carrycheck"><input type="checkbox" name="enableAttack" '+(t.attack?'checked':'')+'> Configurar acerto e dano</label>'+attackFields(a,t.attack||{damage:'1d8',attr:'FOR',damageAttr:'FOR'},false).replace('class="attackfields"','class="attackfields" '+(t.attack?'':'hidden'))+'<p class="sectionhint">No modo automático, o bônus de acerto e o dano adicional da técnica entram na rolagem.</p></fieldset>'+
    '<button class="add">Salvar técnica</button></form>');
  updateMartialPreview($('#martialform'));
}
function readMartialForm(f){
  const d=Object.fromEntries(new FormData(f)),fx=[...f.querySelectorAll('[name=fx]:checked')].map(x=>x.value),conditions={};
  for(const n of condTiers){const v=(d['cond_'+n]||'').trim();if(v)conditions[n]=v}
  return {name:(d.name||'').trim(),level:clamp(Number(d.level)||1,1,4),kind:d.kind,action:d.action,fewer:Math.max(0,Number(d.fewer)||0),effects:fx,conditions,description:(d.description||'').trim()};
}
function updateMartialPreview(f){
  if(!f)return;const t=readMartialForm(f),b=martialBuild(t);
  f.querySelector('.mattack').hidden=t.kind!=='ataque';f.querySelector('.mpassive').hidden=t.kind!=='passiva';f.querySelector('.mconds').hidden=!t.effects.includes('condicao');
  f.elements.fewer.max=Math.max(0,(t.action==='Completa'?t.level+1:t.action==='Bônus'?Math.max(1,Math.floor(t.level/2)):t.level)-1);
  $('#mbuild').innerHTML='<b>Ação '+esc(b.action.toLowerCase())+' · '+b.attacks+(b.attacks===1?' ataque':' ataques')+'</b>'+(b.lines.length?': '+esc(b.lines.join('; ')):'')+(b.warn.length?'<span class="mwarn">'+esc(b.warn.join(' '))+'</span>':'');
}
function martialRoll(a,t,damage,crit=false,kokusen=null,random=rnd,dicePlan=null){
  const b=martialBuild(t),cfg={...t.attack};
  if(!cfg.manual&&b.hit)cfg.hit=(cfg.hit?cfg.hit+' + ':'')+b.hit;
  if(!cfg.manual&&b.dmg){cfg.effect=t.name;cfg.effectDice=(cfg.effectDice?cfg.effectDice+' + ':'')+b.dmg}
  const r=attackRoll(a,{name:t.name,attack:cfg},false,damage,random,crit,kokusen,null,dicePlan);
  return {...r,name:r.name+(b.attacks>1?' (1 de '+b.attacks+')':'')};
}
document.addEventListener('change',e=>{const f=e.target.form;if(f?.id==='martialform')updateMartialPreview(f)});
document.addEventListener('input',e=>{
  const f=e.target.form;if(f?.id==='martialform'&&e.target.name==='fewer')updateMartialPreview(f);
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='mstylenew'&&a&&martialAllowed(a))martialStyleForm();
  if(act==='mstyleedit'&&a&&martialAllowed(a)){const style=martialStyles(a).find(m=>m.id===v);if(style)martialStyleForm(style)}
  if(act==='mstyletab'){martialTab=v;render();$('#martial-tablist [aria-selected="true"]')?.focus?.()}
  if(act==='mstyleremove'){
    const style=martialStyles(a).find(m=>m.id===v);if(!style)return;
    openModal('Remover estilo marcial','<p>Remover '+esc(style.name||'este estilo')+' e suas técnicas?</p><div class="entryactions">'+button('close','Voltar')+button('mstyleconfirm','Remover estilo','add',style.id)+'</div>');
  }
  if(act==='mstyleconfirm'){
    a.martialStyles=editableMartialStyles(a).filter(m=>m.id!==v);martialTab=null;reconcile(a);save();dialog.close();render();
  }
  if(act==='mnew')martialForm();
  if(act==='medit')martialForm(v);
  if(act==='mremove'){const t=allMartialTechniques(a).find(x=>x.id===v);if(t)openModal('Remover técnica marcial','<p>Retirar '+esc(t.name)+' do estilo?</p><div class="entryactions">'+button('close','Voltar')+button('mconfirm','Remover','add',t.id)+'</div>')}
  if(act==='mconfirm'){
    const m=editableMartialStyles(a).find(style=>style.techniques?.some(x=>x.id===v));if(!m)return;
    m.techniques=m.techniques.filter(x=>x.id!==v);reconcile(a);save();dialog.close();render();
  }
  if(act==='mstrike'||act==='mdamage'||act==='mcrit'){
    const t=allMartialTechniques(a).find(x=>x.id===v);if(!t?.attack)return;
    const ref='m:'+t.id;
    const hit=act==='mstrike';
    try{withMechanicalEffects(a,[hit?'attack':'damage'],[t.attack.damageType],hit?t.attack.peCost:0,plan=>{
      const roll=hit?rollWithEnergy(a,t.attack.peCost,()=>combatHit(a,ref,martialRoll(a,t,false),attackPools(t.attack).base[0]?.sides)):
        combatDamage(a,ref,act==='mcrit',(crit,kokusen)=>martialRoll(a,t,true,crit,kokusen,rnd,mechanicalDicePlan(plan)));
      spendMechanicalEffects(a,plan);recordRoll(mechanicalRollResult(a,roll,plan));
    })}catch(err){notify(err.message)}
  }
});
document.addEventListener('submit',e=>{
  if(e.target.id==='martialstyleform'){
    e.preventDefault();const a=c(),f=e.target;if(!a||!martialAllowed(a)||bookArtworkPending(f))return;
    const d=Object.fromEntries(new FormData(f)),name=String(d.name||'').trim().slice(0,80);
    if(!name)return;
    const list=editableMartialStyles(a),old=list.find(m=>m.id===f.dataset.id);if(f.dataset.id&&!old)return;
    const style=old||{id:uid(),techniques:[]};
    Object.assign(style,{name,basics:String(d.basics||'').trim().slice(0,6000)});if(!old)list.push(style);
    bookStoreArtwork(f,style,d);
    martialTab=style.id;save();dialog.close();render();return;
  }
  const f=e.target;if(f.id!=='martialform')return;e.preventDefault();
  const a=c(),m=martialStyles(a).find(style=>style.id===f.dataset.style),t=readMartialForm(f);
  if(!m||!t.name||!martialAllowed(a))return;
  try{t.attack=f.elements.enableAttack.checked?formAttack(f,false):null}catch(err){f.querySelector('.attackerror').textContent=err.message;return}
  if(t.kind!=='ataque'){delete t.action;delete t.fewer;t.effects=[];t.conditions={}}
  const list=[...(m.techniques||[])],i=list.findIndex(x=>x.id===f.dataset.id);
  if(f.dataset.id&&i<0)return;
  const entry={...list[i],...t,id:list[i]?.id||uid()};
  const category=f.elements.bookCategory?.value;
  if(martialCategories.some(([key])=>key===category))entry.bookCategory=category;
  else if(typeof category==='string')delete entry.bookCategory;
  if(f.elements.requirements)entry.requirements=f.elements.requirements.value.trim().slice(0,160);
  if(i>=0)list[i]=entry;else list.push(entry);
  editableMartialStyles(a).find(style=>style.id===m.id).techniques=list;
  reconcile(a);save();dialog.close();render();notify('Técnica marcial salva');bookJumpTo(entry.id);
});
