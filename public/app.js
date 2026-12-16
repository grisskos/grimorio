const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const seal='<svg aria-hidden="true" viewBox="0 0 50 50" fill="none" stroke="#d98374" stroke-width="1.7"><path d="m25 2 5 11 12-3-4 12 10 6-13 4 1 12-11-6-10 8-1-13-12-4 10-8-4-11 13 3z"/><path d="M7 26q18-25 36-2-16 23-36 2z"/><circle cx="25" cy="25" r="7"/><circle cx="25" cy="25" r="2.6" fill="#d98374"/></svg>';
$('#brandseal').innerHTML=seal;document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
const uid=()=>crypto.randomUUID(),key='grimorio-sheets-2';
function fresh(){return {id:uid(),name:'Novo personagem',kind:'Feiticeiro',origin:'Inato',technique:'',className:'Lutador',level:1,attrs:Object.fromEntries(Object.keys(Rules.attrs).map(k=>[k,10])),aptitudes:{},trained:{},oficios:['',''],abilities:[],custom:[],history:[],damage:0,spent:0,notes:''}}
let state={sheets:[],active:null};
let tab='Habilidades',die=20,modifier=0,lastRoll=null,search='',advMode='normal',keepOpen=null;
let skillTrainingFor=null,diceOptionsOpen=false,notesExpanded=false;
const c=()=>state.sheets.find(x=>x.id===state.active)||state.sheets[0];
function save(){if(gmEdit){gmQueue();return}if(authenticated)queueChanges()}
function notify(msg){const t=$('#toast');t.textContent=msg;t.className='show';clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.className='',2800)}
const sign=n=>n>=0?'+'+n:String(n), clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const maxLevel=a=>house(a,'legendary')?30:Math.max(20,Math.min(30,Number(a?.level)||0));
function button(act,label,cls='',val='',title=''){return '<button type="button" class="'+cls+'" data-act="'+act+'" data-v="'+esc(val)+'"'+(title?' title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+label+'</button>'}
const title=(i,text)=>'<div class="paneltitle">'+icon(i)+'<h2>'+text+'</h2></div>';
const panel=(inner,cls='')=>'<section class="panel pad '+cls+'">'+inner+'</section>';
const micro=t=>'<span class="micro">'+t+'</span>';
function selectOpts(values,current){return values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v==='Ofício 2'?'Segundo ofício':v)+'</option>').join('')}
function stat(i,label,v){return '<div class="statline"><span>'+icon(i)+label+'</span><b>'+v+'</b></div>'}
// Linha com o campo de modificador externo ao lado do valor.
function statExt(i,label,v,k){return '<div class="statline"><span>'+icon(i)+label+'</span><span class="statext">'+extPill(c(),k)+'<b>'+v+'</b></span></div>'}
function gradeOf(L){return L<=4?'Quarto grau':L<=7?'Terceiro grau':L<=13?'Segundo grau':L<=18?'Primeiro grau':L<=20?'Grau especial':'Nível lendário'}
const conditionIcons={
  stable:'activity',hurt:'skull',danger:'skull-cracked',
  'soul-danificada':'heart-fissure','soul-instavel':'heartcrack','soul-critica':'heart-split','soul-destruida':'heart-shattered'
};
function profileCondition(life,soul){
  const soulAffected=soul.key!=='estavel';
  const danger=life.key==='morto'||life.cur*10<=life.max;
  const physical=danger?'danger':life.key==='machucado'?'hurt':'stable';
  const both=soulAffected&&physical!=='stable';
  const badge=(tone,label)=>'<span class="profile-condition" data-condition="'+tone+'">'+icon(conditionIcons[tone])+'<strong>'+esc(label)+'</strong></span>';
  return '<div class="profile-conditions'+(both?' dual':'')+'">'+
    (soulAffected?badge('soul-'+soul.key,soul.label):'')+
    (both||!soulAffected?badge(physical,life.key==='morto'?'Morto':life.key==='portas'?'Morrendo':danger?'Perigo':physical==='hurt'?'Machucado':'Estável'):'')+'</div>';
}
function profile(a){
  const own=!!portraitOf(a),life=lifeState(a),soul=soulState(a),clan=originClan(a);
  const variant=statePortrait(a,life.key,soul.key);
  const mutant=isMutant(a),classes=classEntries(a);
  const name=inl('name','<span class="name-value">'+esc(a.name)+'</span>','nameinl');
  const level=(inlineKey==='level'?'Nível ':'')+inl('level','Nível '+esc(a.level),'level-shortcut');
  const core=mutant?button('cores',icon('layers')+esc(coreLabel(activeCoreId(a),a)),'core-shortcut','','Trocar núcleo de '+a.name):'';
  return '<section class="panel profile'+(sheetAppearance(a).compact?' portrait-compact':'')+'" aria-labelledby="character-name">'+
    '<div class="profile-art'+(own||variant?' own':'')+(life.key?' is-'+life.key:'')+(soul.key!=='estavel'?' soul-'+soul.key:'')+'">'+portraitArt(a,true,variant)+
    button('portraitsettings','<span class="portrait-pencil">'+icon('edit')+'</span>','portrait-shortcut','','Editar retratos de '+a.name)+'</div>'+
    profileCondition(life,soul)+'<div class="profile-body"><h1 id="character-name">'+name+'</h1>'+
    '<p class="character-meta"><span title="'+gradeOf(a.level)+'">'+level+'</span> · '+esc(originLabel(a)+(clan?' (clã '+clan+')':''))+'</p>'+core+
    '<ul class="character-classes">'+classes.map(([cls,n])=>'<li>'+
      button('classedit',esc(cls)+(classes.length>1?' <b>'+n+'</b>':''),'class-shortcut',cls,'Distribuir níveis de especialização: '+cls)+
    '</li>').join('')+'</ul></div></section>';
}
function resource(a,r,type,label,ic,kind){
  const max=r[type],cur=resCurrent(a,type,r),temp=tempOf(a,type),pct=max?Math.max(0,cur)/max*100:0,tpct=max?Math.min(100,temp/max*100):0,tleft=Math.max(0,Math.min(pct,100-tpct));
  const fixedSoul=type==='soul'&&house(a,'lockedSoul');
  const state=type==='pv'?lifeState(a,r).key:type==='soul'?r.soulStatus.key:'',open=resEditing===type;
  const mark=fixedSoul?(r.soulBonuses.length?buffMark(a,r.soulBonuses.map(x=>x.name+' '+sign(x.value)).join(', ')):''):
    type==='stamina'?'':bonusMark(a,type==='pv'?'pvmax':type==='pe'?'pemax':'soulmax');
  const maxControl=fixedSoul&&gmEdit&&permitted?button('gmsoulmax','Ajustar alma máxima','linkbtn',gmEdit.key):'';
  const value='<span class="number">'+cur+'</span><small>/ '+max+mark+'</small>'+(temp?'<span class="temp" title="'+temp+' temporários">+'+temp+'</span>':'');
  return '<div class="resource '+kind+(state?' is-'+state:'')+(open?' editing':'')+'" data-res="'+type+'"><div class="rtop"><span class="resource-label"><span class="rico">'+icon(ic)+'</span><b class="rname">'+label+'</b></span>'+
    button('resedit',value,'rvalue',type,'Alterar '+label+' ('+cur+' de '+max+(temp?', '+temp+' temporários':'')+')')+
    '<div class="rc">'+button('resource',icon('minus'),'',type+':-1',(type==='pe'||type==='stamina'?'Gastar 1 de ':'Tirar 1 de ')+label)+button('resource',icon('plus'),'',type+':1','Recuperar 1 de '+label)+'</div></div>'+
    '<div class="track" data-pct="'+pct.toFixed(2)+'"'+(fixedSoul?' title="'+fmt(Number(pct.toFixed(2)))+'% da alma"':'')+'><i class="ghost" style="width:'+pct+'%"></i><i class="fill" style="width:'+pct+'%"></i>'+(temp?'<i class="tempfill" style="left:'+tleft+'%;width:'+tpct+'%"></i>':'')+'</div>'+
    (open?resEditor(a,type):'')+maxControl+'</div>'}
function stats(a){
  const fx=effectsOf(a),e=eff(a,fx),pen=soulState(a).penalty;
  return '<div class="attributes">'+Object.entries(Rules.attrs).map(([key,label])=>{
    const editing=inlineKey==='attr:'+key,score=e.attrs[key],delta=Number(score)-Number(a.attrs[key]),modifier=sign(Rules.mod(score)-pen);
    const sources=fx.filter(effect=>effect.t==='attr'&&effect.k===key&&Number(effect.v)).map(effect=>effect.src+' '+sign(Number(effect.v)));
    const rollText='Rolar '+label+', atributo '+score+', modificador '+modifier+(pen?' com a penalidade da alma':'');
    const edit=inl('attr:'+key,icon('edit'),'attrval',delta?' (com bônus '+sign(delta)+')':'');
    return '<div class="attrtile'+(delta?' buffed':'')+(editing?' editing':'')+'"><div class="attribute"'+(editing?'':' aria-hidden="true"')+'>'+icon(key)+'<span class="ab">'+key+'</span>'+
      (editing?edit:'<b>'+esc(score)+'</b>')+'</div>'+button('attribute',icon('dice')+'<span>'+modifier+'</span>','attrroll'+(pen?' is-penalized':''),key,rollText)+
      (editing?'':edit)+(delta?'<span class="abuff" title="'+esc('Valor base '+a.attrs[key]+' · '+sources.join(', '))+'">'+sign(delta)+'</span>':'')+'</div>';
  }).join('')+'</div>';
}
function known(a){return [...traits(a),...Rules.abilities.filter(x=>x.category==='Base'?Rules.eligible(a,x):a.abilities.includes(x.id)),...a.custom.filter(x=>a.abilities.includes(x.id))]}
function abilityMeta(x){const lv=x.level||1,mc=x.className&&Rules.isMulti(c());if(x.category==='Base')return (mc?'Base de '+x.className:'Base')+' · Nível '+lv;if(x.category==='Origem')return x.originCustom?'Origem personalizada'+(lv>1?' · Nível '+lv:''):'Origem';if(x.category==='Personalizada')return 'Personalizada · Nível '+lv;
 if(legendCats.includes(x.category))return (x.group||legendGroups[legendCats.indexOf(x.category)])+' · Nível '+lv+(x.custom?' · personalizada':'');
 if(x.category==='Especialização')return (mc?x.className:'Especialização')+' · '+lv+'º nível'+(x.custom?' · personalizada':'');return x.category+' · '+(x.custom?'personalizada':x.group||'')+(lv>1?' · Nível '+lv:'')}
function bookRef(x){return x.page?' <small class="bookref">'+(x.src?esc(x.src)+', ':'')+'p. '+esc(x.page)+'</small>':''}
// Texto da habilidade: o integral do livro quando o PDF foi carregado; senão, o resumo.
function abilityText(x,full=bookFull(x)){return full?'<div class="booktext">'+esc(full)+bookRef(x)+'</div>':'<p class="summary">'+esc(x.description)+bookRef(x)+'</p>'}
function advToggle(cls=''){return '<div class="advtoggle '+cls+'" role="group" aria-label="Vantagem nos testes de d20">'+[['desvantagem','Desvantagem','minus'],['normal','Normal',''],['vantagem','Vantagem','plus']].map(([k,l,i])=>'<button type="button" data-act="advmode" data-v="'+k+'" aria-pressed="'+(advMode===k)+'" class="adv-'+k+'">'+(i?icon(i):'')+l+'</button>').join('')+'</div>'}
function tabBody(a){
  if(tab==='Ataques')return attacksBody(a);if(tab==='Habilidades')return abilitiesBody(a);if(tab==='Buffs')return buffBody(a);
  if(tab==='Relações')return relationshipsBody(a);
  if(tab==='Anotações')return '<div class="session-notes'+(notesExpanded?' expanded':'')+'"><div class="notes-heading"><label class="fieldlabel" for="notes">Notas de sessão</label>'+
    '<button type="button" class="skill-book-quiet" data-act="notes-expand" aria-controls="notes" aria-expanded="'+notesExpanded+'">'+notesToggleLabel()+'</button></div>'+
    '<textarea id="notes" rows="9" placeholder="Registre pistas, votos e detalhes da sessão…">'+esc(a.notes)+'</textarea></div>';
  return skillsPane(a);
}
const notesToggleLabel=()=>icon(notesExpanded?'minus':'plus')+(notesExpanded?'Recolher editor':'Ampliar editor');
const dieShapes={
 4:['M60 8 112 104H8Z','M60 8V72M8 104 60 72l52 32',[60,97,17]],
 6:['M24 14H96Q106 14 106 24V96Q106 106 96 106H24Q14 106 14 96V24Q14 14 24 14Z','M30 30H90V90H30ZM16 16 30 30M104 16 90 30M104 104 90 90M16 104 30 90',[60,68,24]],
 8:['M60 6 110 60 60 114 10 60Z','M60 6 88 72H32ZM32 72 10 60M88 72 110 60M32 72 60 114 88 72',[60,60,19]],
 10:['M60 6 110 52 60 114 10 52Z','M60 6 40 64 60 76 80 64ZM40 64 10 52M80 64 110 52M60 76V114',[60,58,19]],
 12:['M60 8 111.4 45.3 91.7 105.7H28.3L8.6 45.3Z','M60 32 88.5 52.7 77.6 86.3H42.4L31.5 52.7ZM60 8V32M111.4 45.3 88.5 52.7M91.7 105.7 77.6 86.3M28.3 105.7 42.4 86.3M8.6 45.3 31.5 52.7',[60,67,19]],
 20:['M60 5 107 31 113 83 62 113 9 85 13 34Z','M60 5 36 39 13 34m23 5 49-1L60 5m25 33 22-7M36 39 9 85l21-4 32 32 29-33 22 3-28-45M30 81l6-42 49-1 6 42-61 1ZM36 39l25 49 24-50M30 81l31 7 30-8m-30 8 1 25',[60,64,19]],
 100:['M60 6 110 52 60 114 10 52Z','M60 6 40 64 60 76 80 64ZM40 64 10 52M80 64 110 52M60 76V114',[60,58,15]]
};
function dicePanel(a=c(),{beforeRoll='',rollButton='',embedded=false}={}){
  const s=a?soulState(a):{},note=s.penalty?esc(s.label)+': os testes aplicam −'+s.penalty+(s.disadvantage?' e desvantagem':'')+'.':'';
  const settings=(advMode==='normal'?'':advMode[0].toUpperCase()+advMode.slice(1)+' · ')+(modifier?'Modificador '+sign(modifier):'Opções de rolagem');
  return panel((embedded?'':'<h2>Rolador de dados</h2>')+
    '<div class="diceopts" role="group" aria-label="Dado">'+[4,6,8,10,12,20,100].map(d=>'<button type="button" data-act="dieselect" data-v="'+d+'" class="'+(d===die?'chosen':'')+'" aria-pressed="'+(d===die)+'">d'+d+'</button>').join('')+'</div>'+
    beforeRoll+(rollButton||button('roll',icon('dice')+'Rolar '+(die===20&&advMode!=='normal'?'2d20 com '+advMode:'d'+die)+(modifier?' '+sign(modifier):''),'rollbtn'))+
    '<details class="dice-settings"'+(diceOptionsOpen?' open':'')+'><summary>'+esc(settings)+'</summary>'+advToggle('tray')+
    '<div class="dicecontrols"><span>Modificador</span>'+button('mod',icon('minus'),'tiny',-1,'Diminuir modificador')+inl('mod',sign(modifier),'modval')+button('mod',icon('plus'),'tiny',1,'Aumentar modificador')+'</div>'+
    (note?'<p class="dicenote">'+note+'</p>':'')+'</details>','dicecard compact-roller')}
function sheetRollsPanel(a,keepHistory){
  const feed=globalThis.tableRollFeed;
  const tabs='<div class="roll-source" role="group" aria-label="Origem das rolagens">'+
    '<button type="button" data-act="table-rolls-source" data-v="mine" aria-pressed="true" aria-controls="sheet-roll-history">Minhas rolagens</button>'+
    '<button type="button" data-act="table-rolls-source" data-v="table" aria-pressed="false" aria-controls="table-rolls"'+
    (!feed||gmEdit||!sheetCampaign(a)?' disabled title="Ficha sem mesa disponível"':'')+'>Mesa</button></div>';
  return panel('<h2>Rolagens</h2>'+dicePanel(a,{embedded:true})+tabs+rollHistory(a,keepHistory,true)+(feed?.slot(true)||''),'rolls-panel');
}
function sheetMenu(label,glyph,actions){
  return '<details class="sheet-menu"><summary>'+icon(glyph)+label+'</summary><div class="sheet-menu-body">'+actions+'</div></details>';
}
function sheetToolbar(a,page){
  const actions=button('portraitsettings',icon('camera')+'Editar retratos')+button('sheetappearance',icon('layers')+'Aparência da ficha')+
    (sheetCampaign(a)?button('campaign-rules',icon('book')+'Regras da campanha'):'');
  return '<div class="sheet-toolbar"><nav class="sheet-pages" aria-label="Páginas do personagem">'+pageLinks(a,page)+'</nav>'+
    '<div class="sheet-admin"><span class="saved">'+icon('check')+esc(gmEdit?gmEdit.status:syncLabel)+'</span>'+
    button('edit',icon('edit')+'Editar ficha','btn sheet-edit')+
    sheetMenu('Descansar','moon',button('rest','Descanso curto','','short')+button('rest','Descanso longo','','long'))+
    sheetMenu('Mais','list',actions)+'</div></div>';
}
const sheetAccentNames={default:'Padrão',gold:'Dourado',red:'Vermelho',blue:'Azul',purple:'Roxo'};
const sheetAccentAttr=a=>{
  const accent=sheetAppearance(a).accent;
  return Object.hasOwn(sheetAccentNames,accent)?' data-sheet-accent="'+accent+'"':'';
};
const sheetSubnav=(a,page)=>'<div class="session-sheet session-subnav"'+sheetAccentAttr(a)+'>'+sheetToolbar(a,page)+'</div>';
const sheetAppearanceKey=a=>'grimorio-sheet-appearance:'+JSON.stringify([account,gmEdit?.key||a.id]);
function sheetAppearance(a){
  try{return JSON.parse(localStorage.getItem(sheetAppearanceKey(a)))||{}}catch{return {}}
}
function sheetAppearanceForm(a){
  const prefs=sheetAppearance(a);
  openModal('Aparência da ficha','<form class="form" id="sheet-appearance-form"><fieldset><legend>Cor de destaque</legend><div class="sheet-palette">'+
    Object.entries(sheetAccentNames).map(([key,label])=>'<label data-sheet-accent="'+key+'"><input type="radio" name="accent" value="'+key+'"'+
      (key===(prefs.accent||'default')?' checked':'')+'><span></span>'+label+'</label>').join('')+'</div></fieldset>'+
    '<label class="carrycheck"><input type="checkbox" name="compact"'+(prefs.compact?' checked':'')+'> Compactar retrato no desktop</label>'+
    '<p class="sectionhint">Preferências deste personagem neste navegador.</p><button type="submit" class="add">Aplicar</button></form>');
}
function render({keepBuffForm=false}={}){
  const page=characterPage(),a=c();
  if(page!=='Registro')registryLeave();
  if(gmEdit?.inlineRelations){gmPaintRelationships(a);paintMasterRoller();trackPlayerEncounter(a);return}
  if(gmView){paintMasterRoller();return}
  if(!a){
    trackRelationshipDirectory(null);
    $('#main').innerHTML='<div class="layout"><div class="col main">'+panel('<h1>Minhas fichas</h1><p class="empty">Você ainda não tem fichas.</p>'+button('new',icon('plus')+'Nova ficha','add'),'emptystate')+'</div><div class="col tools" id="roller">'+dicePanel()+'</div></div>';
    trackPlayerEncounter(a);
    return;
  }
  if(page){trackRelationshipDirectory(null);renderCharacterPage(a,page);trackPlayerEncounter(a);return}
  const focused=document.activeElement?.closest?.('.session-sheet button[data-act]');
  const rollFocus=document.activeElement?.closest?.('.roll-entry > summary');
  const oldHistory=$('#sheet-roll-history'),keepHistory=oldHistory?.dataset?.rollScope===sheetRollScope(a);
  const oldTable=$('#table-rolls'),keepTable=oldTable?.isConnected;
  const tabScroll=$('.session-sheet .tabbar')?.scrollLeft;
  const buffForm=keepBuffForm&&tab==='Buffs'?$('#main #buffform'):null;
  const r=liveResources(a);
  const e=eff(a),dex=Rules.mod(e.attrs.DES)-Rules.mod(a.attrs.DES),act=buffList(a);
  const rdSources=[r.shieldRd&&'Escudo '+r.shieldRd,r.armorRd&&'Armadura '+r.armorRd,...(r.rdBonus?bonusSources(a,'rd'):[])].filter(Boolean);
  const metric=(label,value,glyph='')=>'<div class="combat-metric"><span>'+(glyph?icon(glyph):'')+label+'</span><b>'+value+'</b></div>';
  const conditions=conditionsHtml(a),initiative=sign(testShown(a,r.initiative));
  const effectChips=act.length?buffTotals(a):[];
  const special=mechanicsEnabled(a,'defenses'),official=special?officialTypedRD(a,r):null;
  if(official?.typed.length)rdSources.push('A RD física do escudo aparece nas defesas específicas.');
  const generalRD=String(official?.general??r.rd)+(rdSources.length?buffMark(a,rdSources.join(' · ')):'');
  const combat=panel('<h2>Combate</h2><p id="combat-turn" class="combat-turn" role="status" hidden></p>'+deathCombatPanel(a,r)+'<div class="combat-primary">'+
    metric('Defesa (CA)',String(r.defense)+bonusMark(a,'defense',undefined,dex),'shield')+
    '<div id="combat-initiative" class="combat-metric combat-initiative"><div role="status"><span class="initiative-label">Iniciativa</span><small class="initiative-error" hidden></small></div>'+
    button('initiative',icon('dice')+'<span class="initiative-modifier"><span class="initiative-value">'+initiative+'</span>'+bonusMark(a,'initiative',undefined,dex)+'</span><span class="initiative-action" hidden>Rolar iniciativa</span>','statroll','','Rolar iniciativa '+initiative)+'</div>'+
    metric('Deslocamento',inl('movement',fmt(r.movement)+' m'),'speed')+'</div><div class="combat-secondary">'+
    metric('Atenção',String(r.attention))+metric('Treinamento',sign(Rules.training(a.level)))+metric('RD geral',generalRD)+'</div>'+
    (special?defenseCombatSummary(a,r,official.typed):'')+
    '<div class="session-saves-shortcuts"><h3>Testes de resistência</h3>'+saveChips(a)+'</div>'+
    (act.length||conditions?'<div class="combat-status-tools">'+(act.length?button('tab',icon('sparkles')+'<span>'+(act.length===1?'1 buff ativo':act.length+' buffs ativos')+'</span>','buffslink','Buffs','Ver buffs ativos')+buffRoundButton(a):'')+
      (conditions||effectChips.length?bookDisclosure(conditions?'Condições e efeitos':'Efeitos ativos',conditions+
        (effectChips.length?'<div class="chips combat-effect-chips">'+effectChips.map(t=>'<span class="chip">'+t+'</span>').join('')+'</div>':''),'condition-notes'):'')+'</div>':''),'secondary combat');
  const restrictedStamina=resourceClass(a)==='Restringido';
  const resourceStatus=statusLine(a,'pv',r)+statusLine(a,'soul',r);
  const resources=panel('<div class="resource-heading"><h2>Recursos</h2>'+button('resourcejournal',icon('clock')+'Histórico','linkbtn','','Histórico de recursos')+'</div><div class="resource-grid">'+resource(a,r,'pv','Pontos de vida','heart','health')+
    resource(a,r,'pe',r.resourceLabel,restrictedStamina?'gauge':'bolt',restrictedStamina?'stamina':'energy')+
    (r.stamina!=null?resource(a,r,'stamina','Estamina','gauge','stamina'):'')+
    resource(a,r,'soul','Integridade da alma','flame','soul')+'</div>'+(resourceStatus?'<div class="resource-status">'+resourceStatus+'</div>':''),'resources');
  const tabs=['Habilidades','Perícias','Ataques','Buffs',...(relationshipsEnabled(a)?['Relações']:[]),'Anotações'];
  if(!tabs.includes(tab))tab='Habilidades';
  const pend=pendingChoices(a),pendingLabel=pend+(pend===1?' escolha pendente':' escolhas pendentes');
  const badge=t=>t==='Habilidades'&&pend?'<span class="tabbadge pending-choices" title="'+pendingLabel+'">'+pend+'<span class="sr-only"> '+(pend===1?'escolha pendente':'escolhas pendentes')+'</span></span>':'';
  const sheetTabs='<section class="panel sheetpanel"><div class="sheet-tabtools"><div class="tabbar" role="group" aria-label="Seções da ficha">'+tabs.map(t=>'<button type="button" data-act="tab" data-v="'+t+'" class="'+(tab===t?'selected':'')+'" aria-pressed="'+(tab===t)+'"><span>'+t+'</span>'+badge(t)+'</button>').join('')+'</div>'+
    '<button type="button" class="sheet-find" data-act="sheetfind" data-v="" aria-label="Buscar na ficha" title="Buscar na ficha (Ctrl+K)" aria-keyshortcuts="Control+K Meta+K">'+icon('search')+'</button></div><div class="pad tabbody">'+tabBody(a)+'</div></section>';
  $('#main').innerHTML='<div class="session-sheet"'+sheetAccentAttr(a)+'>'+sheetToolbar(a)+'<div class="layout"><div class="col side">'+profile(a)+panel('<h2>Atributos</h2>'+stats(a),'attrpanel')+'</div><div class="col main">'+resources+'<div id="sheet-shortcuts">'+sessionShortcuts(a)+'</div>'+sheetTabs+'</div><div class="col tools" id="roller">'+combat+sheetRollsPanel(a,keepHistory)+'</div></div></div>';
  if(keepHistory){
    $('#sheet-roll-history').replaceWith(oldHistory);
    paintRollHistory(oldHistory,recentSheetRolls(a),a.name,emptySheetRolls);
  }else rememberRollHistory($('#sheet-roll-history'),recentSheetRolls(a),a.name);
  if(keepTable)$('#table-rolls')?.replaceWith(oldTable);
  trackPlayerEncounter(a);
  if(rollFocus?.isConnected)rollFocus.focus({preventScroll:true});
  if(tabScroll) $('.session-sheet .tabbar').scrollLeft=tabScroll;
  if(buffForm)$('#main #buffform')?.replaceWith(buffForm);
  if(focused){
    const {act,v,rank}=focused.dataset;
    const next=[...document.querySelectorAll('.session-sheet button[data-act]')].find(b=>b.dataset.act===act&&b.dataset.v===v&&b.dataset.rank===rank);
    next?.focus({preventScroll:true});
  }
  afterRender(a);
  trackRelationshipDirectory(a);
}
const dialog=$('#modal');function openModal(name,html,{creation=false}={}){dialog.dataset.creation=String(creation);$('#dialogtitle').textContent=name;$('#dialogbody').innerHTML=html;if(!dialog.open)dialog.showModal()}
function field(label,key,value,type='text',attrs=''){return '<label>'+esc(label)+'<input type="'+type+'" name="'+key+'" value="'+esc(value)+'" '+attrs+'></label>'}
function select(label,key,vals,current){return '<label>'+label+'<select name="'+key+'">'+selectOpts(vals,current)+'</select></label>'}
function editor(a,isNew=false){
  const classes=primaryClassChoices(a.origin,a),primary=classes.includes(a.className)?a.className:classes[0];
  const restricted=Rules.isRestricted({origin:a.origin,className:primary});
  const techniqueFields='<div data-technique-for="cursed"'+(restricted?' hidden':'')+'>'+field('Técnica principal','technique',a.techniques?.[0]?.name??a.technique??'','text','maxlength="80"')+'</div>'+
    '<div data-technique-for="martial"'+(restricted?'':' hidden')+'>'+field('Nome da técnica marcial','martialName',martialStyles(a)[0]?.name||'','text','maxlength="80"')+'</div>';
  openModal(isNew?'Criar ficha':'Editar ficha','<form class="form" id="editor" data-new="'+isNew+'"><div class="form character-fields">'+field('Nome','name',a.name,'text','required maxlength="72"')+
  (isMutant(a)?field('Nome do núcleo','coreName',coreLabel(activeCoreId(a),a),'text','maxlength="60"'):'')+
  '<div class="fgrid">'+select('Tipo','kind',['Feiticeiro','Maldição'],a.kind)+originForm(a)+'</div><div id="originopts" class="fgrid">'+originConfig(a)+'</div>'+select('Especialização principal','className',classes,primary)+techniqueFields+
  field('Nível','level',a.level,'number','required min="1" max="'+maxLevel(a)+'"')+
  '<fieldset class="multifield"'+(allowsMulticlass(a.origin,primary)?'':' hidden')+'><legend>Multiclasse</legend>'+multiFields(a,primary)+'</fieldset>'+
  (isNew?creationAttributeFields(a):'<fieldset><legend>Atributos</legend><div class="attrsedit">'+Object.keys(Rules.attrs).map(k=>field(k,k,a.attrs[k],'number','required min="1" max="40"')).join('')+'</div></fieldset>')+
  '<div class="fgrid">'+field('Primeiro ofício','oficio0',(a.oficios||[])[0]||'','text','maxlength="40" placeholder="Ex.: Ferreiro"')+field('Segundo ofício','oficio1',(a.oficios||[])[1]||'','text','maxlength="40" placeholder="Ex.: Canalizador"')+'</div>'+
  '<details data-technique-for="cursed"'+(restricted?' hidden':'')+'><summary>Aptidões e energia</summary><div class="form topgap"><div class="fgrid" data-aptitude-fields'+(house(a,'noAptLevels')?' hidden':'')+'>'+Object.entries(Rules.aptitudes).map(([k,v])=>field(v,k,a.aptitudes[k]||0,'number','min="0" max="5"')).join('')+'</div>'+select('Atributo-chave de energia','techniqueAttr',['Padrão da classe','INT','SAB','PRE'],a.techniqueAttr||'Padrão da classe')+'</div></details>'+
  (isNew?modifierSettings(a):'')+
  (isNew?'':'<details><summary>Retrato</summary><div class="form topgap" id="portrait-settings">'+portraitSettings(a)+'</div></details>')+
  '<button class="add" type="submit">'+(isNew?'Criar ficha':'Salvar alterações')+'</button></div>'+(isNew?creationRollPanel():'')+'</form>',{creation:isNew})}
function sheets(){openModal('Minhas fichas',state.sheets.map(a=>button('switch','<span class="thumb">'+portraitArt(a,true)+'</span><span class="sheetinfo"><b>'+esc(a.name)+'</b><small>'+esc(a.kind)+' · '+esc(classLabel(a))+' · Nível '+esc(a.level)+'</small></span>','sheetpick',a.id)).join('')+button('new',icon('plus')+'Nova ficha','add'))}
const fold=v=>String(v||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLocaleLowerCase();
function customAbilityActions(x,from){
  const key=from+'/'+x.id;
  return button('customedit',icon('edit')+'Editar','btn small',key,'Editar '+x.name)+
    button('customremove','Excluir da lista','btn small quiet',key,'Excluir '+x.name+' da lista de personalizadas');
}
function customAbilityKinds(a,x){
  const kinds=Object.keys(abilityKinds);
  if(legendaryActive(a))kinds.push('Lendária');
  if(x?.category&&!kinds.includes(x.category))kinds.push(x.category);
  return kinds;
}
const customAbilityMin=kind=>kind==='Lendária'?22:1;
function customAbilityScope(a,x,from){
  return ' data-sheet="'+esc(a.id)+'" data-core="'+esc(activeCoreId(a))+'" data-entry="'+esc(x?.id)+'" data-from="'+from+'"';
}
function returnFromCustom(a,from){
  if(from==='manage')customAbilityCatalog(a);
  else if(from==='catalog')catalog();
  else dialog.close();
}
function customForm(a,x=null,from='catalog'){
  const kind=x?.category||(catTab==='Lendário'?'Lendária':catTab),min=customAbilityMin(kind);
  openModal(x?'Editar habilidade personalizada':'Habilidade personalizada',
    '<form class="form" id="custom"'+customAbilityScope(a,x,from)+'>'+
    field('Nome','name',x?.name,'text','required maxlength="90"')+
    select('Tipo','category',customAbilityKinds(a,x),kind)+
    '<label>Descrição<textarea name="description" required maxlength="4000">'+esc(x?.description)+'</textarea></label>'+
    field('Nível mínimo','level',x?.level??min,'number','required min="'+min+'" max="30"')+
    aptitudeProgressEditor(x,kind)+
    mechanicalEffectEditor(a,x)+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('customback','Cancelar','btn',from)+
    '<button type="submit" class="add">Salvar habilidade</button></div></form>');
  initAptitudeEditor($('#custom'),x);
}
function customDeleteForm(a,x,from){
  openModal('Excluir habilidade personalizada','<form class="form" id="customdelete"'+customAbilityScope(a,x,from)+'>'+
    '<p>Excluir <strong>'+esc(x.name)+'</strong> da lista de personalizadas? Se estiver na ficha, ela também será retirada. Esta exclusão não pode ser desfeita.</p>'+
    '<div class="entryactions">'+button('customback','Cancelar','btn',from)+
    '<button type="submit" class="add">Excluir habilidade</button></div></form>');
}
function submitCustomAbility(a,f,d){
  const {sheet,core,entry,from}=f.dataset;
  if(!a||a.id!==sheet||activeCoreId(a)!==core)return;
  const index=entry?a.custom.findIndex(x=>x.id===entry):-1,previous=a.custom[index];
  if(entry&&!previous)return;
  if(f.id==='customdelete'){
    if(!previous)return;
    a.custom.splice(index,1);
    a.abilities=a.abilities.filter(id=>id!==entry);
    if(a.picks)delete a.picks[entry];
    if(a.choices)delete a.choices[entry];
    if(a.abilityUses)a.abilityUses=a.abilityUses.filter(x=>x.key!==entry);
    if(a.sheetPins)a.sheetPins=a.sheetPins.filter(pin=>pin!=='ability:'+entry);
    reconcile(a);save();render();returnFromCustom(a,from);
    notify('Habilidade excluída da lista de personalizadas.');
    return;
  }
  const name=d.name?.trim(),description=d.description?.trim(),category=d.category,level=Number(d.level);
  const error=message=>{f.querySelector('[role="alert"]').textContent=message};
  if(!name||name.length>90||!description||description.length>4000)return error('Preencha o nome e a descrição da habilidade.');
  if(!customAbilityKinds(a,previous).includes(category))return error('Escolha um tipo de habilidade disponível.');
  const min=customAbilityMin(category);
  if(!Number.isInteger(level)||level<min||level>30)return error('Informe um nível inteiro de '+min+' a 30.');
  const x={...previous,id:previous?.id||uid(),name,description,category,level,custom:true};
  const legend=legendCats.indexOf(category);
  if(legend>=0){
    x.legendary=true;
    if(previous?.category!==category||!x.group)x.group=legendGroups[legend];
  }else if(legendCats.includes(previous?.category)){
    delete x.legendary;
    delete x.group;
  }
  try{
    const effects=mechanicsEnabled(a,'effects')?readMechanicalEffects(f):undefined;
    if(effects!==undefined){if(effects.length)x.mechanicalEffects=effects;else delete x.mechanicalEffects}
    const progression=readAptitudeProgress(f);
    if(progression){
      const before=aptitudeProgress(previous)?.rank||1;
      if(progression.rank>before&&(!Rules.eligible(a,x)||previous&&!a.abilities.includes(x.id)))
        return error('Adicione a aptidão à ficha e cumpra os requisitos antes de aumentar o nível adquirido.');
      x.progression=progression;
    }else delete x.progression;
  }catch(err){return error(err.message)}
  const learned=!previous&&Rules.eligible(a,x);
  if(previous)a.custom[index]=x;
  else a.custom.push(x);
  if(learned)a.abilities.push(x.id);
  if(from==='catalog')catTab=legend>=0?'Lendário':abilityKinds[category]?category:catTab;
  if(from==='sheet')keepOpen=x.id;
  reconcile(a);save();render();returnFromCustom(a,from);
  if(from==='catalog'&&!Rules.eligible(a,x)){
    $('#locked').checked=true;
    catalogList();
  }
  notify(previous?'Habilidade atualizada.':learned?'Habilidade adicionada à ficha.':'Habilidade salva para a progressão futura.');
}
function rnd(n){const v=new Uint32Array(1),limit=Math.floor(4294967296/n)*n;do{crypto.getRandomValues(v)}while(v[0]>=limit);return v[0]%n+1}
// Rolagem livre: no d20, vantagem e desvantagem valem também (p. 282).
function roll(name,sides,bonus){
  if(sides===20&&advMode!=='normal'){const f1=rnd(20),f2=rnd(20),face=advMode==='vantagem'?Math.max(f1,f2):Math.min(f1,f2);recordRoll({name:name+' com '+advMode,total:face+bonus,expr:'2d20 com '+advMode+' ['+f1+', '+f2+']'+(bonus?' '+sign(bonus):''),face,sides,free:true});return}
  const face=rnd(sides),total=face+bonus;recordRoll({name,total,expr:'1d'+sides+' ['+face+']'+(bonus?' '+sign(bonus):''),face,sides,free:true})}
function storeRollFor(a,result){
  const roll=identifyRoll(result);
  a.history.unshift(roll);a.history=a.history.slice(0,50);save();globalThis.tableRollFeed?.player(a,roll);
  return roll;
}
function recordRoll(result){if(gmView)return recordMasterRoll(result);const a=c();lastRoll=a?storeRollFor(a,result):identifyRoll(result);render();showRoll(a,lastRoll)}
function reconcile(a){
  if(a.multi?.length)a.multi=Rules.normalizeMulti(a);
  if(a.abilityFavorites?.length)pruneAbilityFavorites(a);
  for(const buff of a.buffs||[]){
    if(!buff.active)continue;
    const core=activeCoreId(a),aptitudeLost=buff.aptitude?.core===core&&!aptitudeBuffAvailable(a,buff.aptitude);
    const effectLost=buff.mechanical?.core===core&&!mechanicalBuffAvailable(a,buff);
    if(aptitudeLost||effectLost){buff.active=false;delete buff.roundsLeft}
  }
  const r=liveResources(a);
  a.spent=clamp(Number(a.spent)||0,0,r.pe);
  a.damage=clamp(Number(a.damage)||0,0,Number.MAX_SAFE_INTEGER);
  if(a.deathSaves?.successes&&!a.deathSaves.dead&&resCurrent(a,'pv',r)>0)setDeathProgress(a,{...a.deathSaves,successes:0});
  if(r.stamina!=null&&a.staminaSpent!=null)a.staminaSpent=clamp(Number(a.staminaSpent)||0,0,r.stamina);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=c(),v=b.dataset.v;switch(b.dataset.act){
case 'sheet':location.hash='ficha';dialog.close();window.scrollTo({top:0,behavior:'smooth'});break;
case 'sheets':sheets();break;case 'switch':location.hash='ficha';state.active=v;lastRoll=null;tab='Habilidades';advMode='normal';inlineKey=null;resEditing=null;buffEditing=null;dialog.close();save();render();break;
case 'close':dialog.close();break;case 'new':editor(fresh(),true);break;case 'edit':editor(a);break;
case 'dice':{const tray=$('#roller .dicecard');if(!tray)break;tray.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});$('#roller .rollbtn').focus({preventScroll:true});break}
case 'dieselect':die=Number(v);render();break;case 'mod':modifier=clamp(modifier+Number(v),-99,99);render();break;case 'roll':roll('Rolagem livre',die,modifier);break;
case 'advmode':advMode=v;render();notify(v==='normal'?'Rolagens normais':'Testes de d20 com '+v);break;
case 'attribute':rollTest(Rules.attrs[v],Rules.mod(eff(a).attrs[v]));break;
case 'initiative':if(!rollEncounterInitiative(a))rollTest('Iniciativa',liveResources(a).initiative);break;
case 'skill':if(a&&canRollSkill(a,Rules.skills.find(s=>s.name===v)))rollTest(skillLabel(a,v),skillTotal(a,v));break;
case 'level':{const top=maxLevel(a),level=Number(a.level)||1,next=clamp(level+Number(v),1,top);if(next===level){notify(top===20&&Number(v)>0?'O mestre pode liberar os níveis 21 a 30 nas regras da campanha.':'Níveis disponíveis de 1 a '+top+'.');break}const available=Rules.abilities.filter(x=>Rules.eligible(a,x)).length;a.level=next;reconcile(a);save();render();const diff=Rules.abilities.filter(x=>Rules.eligible(a,x)).length-available;const pend=pendingChoices(a);notify('Nível '+next+(pend?' · '+(pend===1?'1 escolha pendente':pend+' escolhas pendentes'):'')+(diff>0?' · '+diff+' habilidades liberadas no catálogo':''));break}
case 'resource':{const [type,value]=v.split(':'),delta=Number(value),res=adjustResource(a,type,delta<0?'sub':'add',Math.abs(delta));resFlash={id:a.id,t:type,delta:res.after.cur-res.before.cur,temp:res.after.temp-res.before.temp};save();render();break}
case 'tab':if(v!=='Perícias'||tab!==v)skillTrainingFor=null;tab=v;render();break;
case 'trainings':skillTrainingFor=skillTrainingFor===a.id?null:a.id;render();break;
case 'sheetappearance':if(a)sheetAppearanceForm(a);break;
case 'notes-expand':notesExpanded=!notesExpanded;b.closest('.session-notes')?.classList.toggle('expanded',notesExpanded);b.setAttribute('aria-expanded',String(notesExpanded));b.innerHTML=notesToggleLabel();break;
case 'catalog':catalog(v);break;case 'cattab':if(Object.hasOwn(catalogKinds(a),v)){catTab=v;catalogList({resetScroll:true})}break;
case 'custom':customForm(a);break;
case 'custommanage':customAbilityCatalog(a);break;
case 'customback':returnFromCustom(a,v);break;
case 'customedit':
case 'customremove':{
  const split=v.indexOf('/'),from=v.slice(0,split),id=v.slice(split+1);
  const x=a?.custom.find(x=>x.id===id);
  if(!x||!['sheet','catalog','manage'].includes(from))break;
  if(b.dataset.act==='customedit')customForm(a,x,from);
  else customDeleteForm(a,x,from);
  break;
}
case 'learn':{const x=[...Rules.abilities,...a.custom].find(i=>i.id===v);if(x&&Rules.eligible(a,x)&&!a.abilities.includes(v))a.abilities.push(v);reconcile(a);save();render();catalogList();notify('Habilidade adicionada'+(x?.pick?': escolha '+(x.pick==='attr'?'o atributo':'a perícia')+' na habilidade':''));break}
case 'forget':a.abilities=a.abilities.filter(i=>i!==v);if(a.picks)delete a.picks[v];reconcile(a);save();render();notify('Habilidade retirada da ficha');break;
}});
document.addEventListener('input',e=>{if(e.target.id==='catq')catalogList({resetScroll:true});if(e.target.id==='notes'){c().notes=e.target.value;save()}});
document.addEventListener('submit',e=>{
  if(e.target.id!=='sheet-appearance-form'||!c())return;
  e.preventDefault();
  const key=sheetAppearanceKey(c()),data=new FormData(e.target);
  const accent=data.get('accent');
  try{localStorage.setItem(key,JSON.stringify({compact:data.has('compact'),accent:Object.hasOwn(sheetAccentNames,accent)?accent:'default'}))}
  catch{notify('O navegador impediu salvar a aparência local.');return}
  dialog.close();render();
});
document.addEventListener('click',e=>{
  for(const menu of document.querySelectorAll('.sheet-menu[open]')){
    const action=e.target.closest?.('.sheet-menu-body button');
    if(!menu.contains(e.target)||action){
      if(action&&menu.contains(action))menu.querySelector('summary').focus({preventScroll:true});
      menu.open=false;
    }
  }
},true);
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape')return;
  const menu=e.target.closest?.('.sheet-menu[open]');
  if(menu){menu.open=false;menu.querySelector('summary').focus();e.preventDefault()}
});
document.addEventListener('change',e=>{
  if(e.target.id==='locked')catalogList({resetScroll:true});
  if(e.target.form?.id==='custom'&&e.target.name==='category'){
    const input=e.target.form.elements.level,min=customAbilityMin(e.target.value);
    input.min=String(min);
    if(Number(input.value)<min)input.value=String(min);
  }
});
document.addEventListener('toggle',e=>{if(e.target.classList?.contains('dice-settings'))diceOptionsOpen=e.target.open},true);
function submitCharacterEditor(f,d){
  if(!d.name.trim())return;
  const isNew=f.dataset.new==='true';
  const {attrs,error:attributeError}=editorAttributes(f,d);
  if(attributeError){notify(attributeError);f.querySelector('.creation-attributes')?.scrollIntoView({block:'nearest'});return}
  const a=isNew?fresh():c();
  const multi=chosenMultiRows(f,d.origin,d.className);
  const level=clamp(Number(d.level),1,maxLevel(a));
  const probe={...a,level,origin:d.origin,attrs};
  const error=multiIssues(probe,d.className,multi).errors[0];
  if(error){notify(error);f.querySelector('.multistatus')?.scrollIntoView({block:'nearest'});return}
  for(const key of ['name','kind','origin','className'])a[key]=d[key].trim();
  a.clan=d.origin==='Herdado'?d.clan:'';
  a.originSkills=[d.pick0,d.pick1].filter(Boolean);
  a.originMode=d.originMode||'Treinado';a.shadowEyes=!!d.shadowEyes;
  syncAnatomy(a);applyCustomOrigin(a,d);
  if(isMutant(a)&&d.coreName!==undefined)a.coreName=d.coreName.trim().slice(0,60);
  if(Rules.isRestricted(a)){
    const name=(d.martialName||'').trim().slice(0,80);
    if(name){
      const styles=editableMartialStyles(a);
      if(styles[0])styles[0].name=name;
      else styles.push({id:uid(),name,basics:'',techniques:[]});
    }
  }else{
    const list=techList(a),name=(d.technique||'').trim().slice(0,80);
    if(list[0])list[0].name=name||list[0].name;
    else if(name)list.push({id:uid(),name,basics:'',attr:'',spells:[]});
    delete a.technique;
    a.techniqueAttr=d.techniqueAttr==='Padrão da classe'?null:d.techniqueAttr;
    for(const key of Object.keys(Rules.aptitudes))a.aptitudes[key]=Number(d[key]);
  }
  delete a.step;
  a.level=level;
  applyModifierSettings(a,d);
  a.oficios=[d.oficio0.trim(),d.oficio1.trim()];
  a.attrs=attrs;
  a.multi=multi;
  if(isNew){location.hash='ficha';state.sheets.push(a);state.active=a.id;lastRoll=null;tab='Habilidades'}
  reconcile(a);save();dialog.close();render();notify('Ficha salva');
}
document.addEventListener('submit',e=>{
  const f=e.target;
  if(!['editor','custom','customdelete'].includes(f.id))return;
  e.preventDefault();
  const d=Object.fromEntries(new FormData(f));
  if(f.id==='editor')submitCharacterEditor(f,d);
  if(f.id==='custom'||f.id==='customdelete')submitCustomAbility(c(),f,d);
});
dialog.addEventListener('cancel',e=>{if(dialog.dataset.creation==='true')e.preventDefault()});
dialog.addEventListener('click',e=>{if(e.target===dialog&&dialog.dataset.creation!=='true'){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
