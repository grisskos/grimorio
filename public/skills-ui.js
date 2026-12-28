const skillFilters={all:'Todas',favorites:'Favoritas',trained:'Treinadas',master:'Maestria'};
const trainingRanks=['Sem treinamento','Treinado','Maestria'];
const trainingMarks=['—','T','M'];
const ptSkillOrder=new Intl.Collator('pt-BR',{sensitivity:'base'});
const skillVisualPrefs=new Map();
let skillFilter='all';

function skillPrefsKey(a){
  return 'grimorio-skill-sections:'+JSON.stringify([account,gmEdit?.key||a.id]);
}
function skillPrefs(a){
  const key=skillPrefsKey(a);
  if(!skillVisualPrefs.has(key)){
    let value;
    try{value=JSON.parse(localStorage.getItem(key))}catch{}
    skillVisualPrefs.set(key,value&&typeof value==='object'&&!Array.isArray(value)?value:{});
  }
  return skillVisualPrefs.get(key);
}
function setSkillPref(a,key,value){
  const prefs=skillPrefs(a);prefs[key]=value;
  try{localStorage.setItem(skillPrefsKey(a),JSON.stringify(prefs))}catch{}
}
const skillFavorites=a=>Array.isArray(a.skillFavorites)?a.skillFavorites:[];
const canRollSkill=(a,s)=>!!s&&(!s.requiresTraining||skillRank(a,s.name)>0);

function trainingMeters(used,total,mastery,masteryTotal){
  return '<div class="test-meters">'+[[used,total,'Treinamentos'],[mastery,masteryTotal,'Maestrias']].map(([count,limit,label],i)=>
    '<div class="test-meter" data-grade="'+(i+1)+'"><span>'+label+'</span><b>'+count+' / '+limit+'</b>'+
    '<progress aria-label="'+label+'" aria-valuetext="'+count+' de '+limit+'" max="'+Math.max(1,limit)+'" value="'+clamp(count,0,Math.max(0,limit))+'"></progress></div>').join('')+'</div>';
}
function trainingBadge(rank){
  if(!rank)return '';
  const grade=rank>=2?2:1;
  return '<span class="test-rank-mark" data-grade="'+grade+'" title="'+trainingRanks[grade]+'">'+trainingMarks[grade]+'<span class="sr-only"> '+trainingRanks[grade]+'</span></span>';
}
function trainingButtons(act,name,label,rank,change){
  return '<span class="test-rank-controls" role="group" aria-label="Grau em '+esc(label)+'">'+trainingRanks.map((word,grade)=>{
    const active=grade===rank,error=active?'':change(grade).error;
    return '<button type="button" data-act="'+act+'" data-v="'+esc(name)+'" data-rank="'+grade+'" data-grade="'+grade+'" aria-pressed="'+active+'"'+
      (error?' aria-disabled="true"':'')+' aria-label="'+esc(word+' · '+label+(error?' · '+error:''))+'" title="'+esc(error||word)+'">'+trainingMarks[grade]+'</button>';
  }).join('')+'</span>';
}
function skillRankChange(a,s,wanted,p){
  const granted=originRank(a,s.name),rank=skillRank(a,s.name);
  if(wanted===rank)return {};
  if(wanted<granted)return {error:'Grau concedido pela origem.'};
  if(wanted>rank&&p.cls.banned?.includes(s.name))return {error:'A especialização não pode treinar esta perícia.'};
  const next=wanted===granted?0:wanted;
  const {used}=skillSlotsUsed(a,p.masteryNeed,{name:s.name,rank:next});
  if(used>p.total&&used>p.used)return {error:'Limite de treinamentos atingido.'};
  return {next};
}
function testRollButton(act,name,label,total,{locked=false,extraClass='',hint=''}={}){
  const title=locked?label+' exige treinamento':'Rolar '+label+', '+sign(total)+(hint?' · '+hint:'');
  return '<button type="button" class="test-roll '+extraClass+'" data-act="'+act+'" data-v="'+esc(name)+'" aria-label="'+esc(title)+'" title="'+esc(title)+'"'+
    (locked?' disabled':'')+'>'+icon('dice')+'<span>'+sign(total)+'</span></button>';
}
function skillLine(a,s,{editing,progress,effective,fx,soul,favorites},showAttr=false){
  const rank=skillRank(a,s.name),label=skillLabel(a,s.name),star=favorites.has(s.name),locked=!canRollSkill(a,s);
  const modifier=skillModifier(a,s,fx,effective),total=modifier.total-soul.penalty;
  const favoriteLabel=(star?'Remover dos favoritos: ':'Adicionar aos favoritos: ')+label;
  const granted=editing&&originRank(a,s.name);
  return '<div class="skill-line"'+sheetEntryAttr('skill',s.name)+' data-test-attr="'+esc(s.attr)+'">'+
    '<button type="button" class="skill-star'+(star?' is-favorite':'')+'" data-act="skillfavorite" data-v="'+esc(s.name)+'" aria-pressed="'+star+'" aria-label="'+esc(favoriteLabel)+'" title="'+esc(favoriteLabel)+'">'+icon('star')+'</button>'+
    '<div class="skill-line-name">'+button('skillparts',esc(label),'skill-name',s.name,'Detalhar '+label)+
    (showAttr?'<abbr class="test-attr-tag" title="'+esc(Rules.attrs[s.attr])+'">'+esc(s.attr)+'</abbr>':'')+
    (granted?'<small title="Grau concedido pela origem">Origem</small>':'')+'</div>'+
    (editing?'<div class="test-edit-tools">'+trainingButtons('rank',s.name,label,rank,n=>skillRankChange(a,s,n,progress))+adjControl('skill',a,s.name)+'</div>':trainingBadge(rank))+
    testRollButton('skill',s.name,label,total,{locked,hint:soul.penalty?'Inclui −'+soul.penalty+' da alma':''})+'</div>';
}
function skillGroup(key,name,items,body,open,attribute=''){
  return '<details class="skill-group" data-skill-section="'+key+'"'+(attribute?' data-test-attr="'+attribute+'"':'')+(open?' open':'')+'>'+
    '<summary data-skill-toggle><span class="skill-group-mark">'+icon(attribute||'star')+'</span><strong>'+name+'</strong>'+
    (attribute?'<span class="test-attr-tag">'+attribute+'</span>':'')+'<span class="skill-group-count" aria-label="'+items.length+' perícias">'+items.length+'</span>'+bookExpandMark()+'</summary>'+body+'</details>';
}
function skillRows(a,editing=skillTrainingFor===a.id,progress=editing?skillProgress(a):null){
  const terms=fold(search).trim().split(/\s+/).filter(Boolean),prefs=skillPrefs(a),favorites=new Set(skillFavorites(a));
  const skills=Rules.skills.filter(s=>{
    const rank=skillRank(a,s.name),text=fold([skillLabel(a,s.name),s.name,Rules.attrs[s.attr],s.attr].join(' '));
    return terms.every(term=>text.includes(term))&&(skillFilter==='all'||skillFilter==='favorites'&&favorites.has(s.name)||
      skillFilter==='trained'&&rank>=1||skillFilter==='master'&&rank>=2);
  }).sort((x,y)=>ptSkillOrder.compare(skillLabel(a,x.name),skillLabel(a,y.name)));
  if(!skills.length)return '<p class="empty skill-empty">'+(skillFilter==='favorites'&&!terms.length?'Nenhuma perícia favoritada.':'Nenhuma perícia encontrada.')+'</p>';
  const fx=effectsOf(a),view={editing,progress,fx,effective:eff(a,fx),soul:soulState(a),favorites};
  const shortlisted=!editing&&!terms.length&&skillFilter==='all'?skills.filter(s=>favorites.has(s.name)):[];
  const hideDuplicates=shortlisted.length&&prefs.favorites!==false&&prefs.dedupe!==false;
  const quick=shortlisted.length?skillGroup('favorites','Favoritas',shortlisted,
    '<label class="skill-dedupe"><input type="checkbox" data-skill-dedupe'+(prefs.dedupe!==false?' checked':'')+'> Ocultar repetidas nos grupos</label>'+
    shortlisted.map(s=>skillLine(a,s,view,true)).join(''),prefs.favorites!==false):'';
  const groups=Object.entries(Rules.attrs).map(([attr,label])=>{
    const list=skills.filter(s=>s.attr===attr&&(!hideDuplicates||!favorites.has(s.name)));
    return list.length?skillGroup(attr,label,list,list.map(s=>skillLine(a,s,view)).join(''),terms.length>0||prefs[attr]!==false,attr):'';
  }).join('');
  return quick+groups;
}
function skillsPane(a){
  const editing=skillTrainingFor===a.id,p=skillProgress(a);
  return '<div class="session-skills tests-ui'+(editing?' distributing':'')+'">'+savesBlock(a,editing)+
    '<section class="session-tests" aria-labelledby="skill-heading"><div class="test-heading"><h2 id="skill-heading">Perícias</h2>'+
    '<label class="skill-advantage" title="Usar o maior de dois d20 no próximo teste de perícia. Vantagem e desvantagem se anulam.">'+
    '<input type="checkbox" id="skill-advantage"'+(advMode==='vantagem'?' checked':'')+'> Vantagem <span>2d20</span></label></div>'+
    trainingMeters(p.used,p.total,p.masteryUsed,p.masteryNeed)+(editing?skillTrainingGuide(a,p):'')+
    '<div class="skill-filters"><label class="skill-search">'+icon('search')+'<span class="sr-only">Buscar perícia ou atributo</span><input type="search" id="skillsearch" value="'+esc(search)+'" placeholder="Buscar perícia ou atributo"></label>'+
    '<div class="skill-filter-choices" role="group" aria-label="Filtrar perícias">'+Object.entries(skillFilters).map(([key,label])=>
      '<button type="button" data-act="skillfilter" data-v="'+key+'" aria-pressed="'+(key===skillFilter)+'">'+label+'</button>').join('')+'</div></div>'+
    '<div id="skillrows" class="skill-list">'+skillRows(a,editing,p)+'</div></section></div>';
}
function skillEffectCategory(a,e){
  if(e.buff)return 'Buff temporário';
  const item=e.sourceId&&(a.gear||[]).find(x=>x.id===e.sourceId);
  if(item)return typeOf(item)==='artifact'?'Artefato':'Equipamento';
  return e.src==='Modificador externo'?'Ajuste da ficha':'Habilidade';
}
function skillDetails(a,s){
  const fx=effectsOf(a),soul=soulState(a);
  const {base,gear,effects,total}=skillModifier(a,s,fx,eff(a,fx));
  const attrEffects=fx.filter(e=>e.t==='attr'&&e.k===s.attr&&Number.isFinite(Number(e.v))&&Number(e.v));
  const parts=[...base,...gear,...effects.map(e=>[Number(e.v),e.src,skillEffectCategory(a,e)]),[-soul.penalty,soul.label,'Penalidade da alma']];
  const notes=attrEffects.map(e=>'<li>'+esc(e.src)+' '+sign(Number(e.v))+' no atributo <small>'+esc(skillEffectCategory(a,e))+'</small></li>').join('');
  const rows=parts.map(([value,label,category])=>value||category==='Atributo'&&notes?
    '<div'+(value<0?' class="is-penalty"':'')+'><dt>'+esc(label)+'<small>'+esc(category)+'</small></dt><dd>'+sign(value)+'</dd>'+
    (category==='Atributo'&&notes?'<ul class="skill-attr-sources">'+notes+'</ul>':'')+'</div>':'').join('');
  openModal(skillLabel(a,s.name),'<div class="skill-breakdown" data-test-attr="'+esc(s.attr)+'"><div class="skill-breakdown-total"><span>Modificador total</span><strong>'+sign(total-soul.penalty)+'</strong></div>'+
    (rows?'<dl>'+rows+'</dl>':'<p>Nenhum modificador aplicado.</p>')+
    (soul.disadvantage?'<p>'+esc(soul.label)+' aplica desvantagem aos testes.</p>':'')+
    (!canRollSkill(a,s)?'<p>Esta perícia exige treinamento para rolar.</p>':'')+'</div>');
}
function refreshSkillRows(a){const list=$('#skillrows');if(list)list.innerHTML=skillRows(a)}
document.addEventListener('input',event=>{
  if(event.target.id==='skillsearch'){search=event.target.value;refreshSkillRows(c())}
});
document.addEventListener('change',event=>{
  if(!event.target.matches?.('[data-skill-dedupe]'))return;
  const a=c();setSkillPref(a,'dedupe',event.target.checked);refreshSkillRows(a);
  $('[data-skill-dedupe]')?.focus({preventScroll:true});
});
document.addEventListener('click',event=>{
  const summary=event.target.closest('[data-skill-toggle]');
  if(summary){
    const details=summary.parentElement,key=details.dataset.skillSection,a=c();
    event.preventDefault();details.open=!details.open;
    if(search.trim())return;
    setSkillPref(a,key,details.open);
    if(key==='favorites'){refreshSkillRows(a);$('[data-skill-section=favorites]>summary')?.focus({preventScroll:true})}
    return;
  }
  const b=event.target.closest('[data-act]');if(!b)return;
  const {act,v,rank}=b.dataset,a=c();
  if(!a)return;
  if(act==='skillfilter'&&Object.hasOwn(skillFilters,v)){
    skillFilter=v;
    for(const item of document.querySelectorAll('.skill-filter-choices button'))item.setAttribute('aria-pressed',String(item.dataset.v===v));
    refreshSkillRows(a);return;
  }
  if(!['skillfavorite','skillparts','rank'].includes(act))return;
  const s=Rules.skills.find(skill=>skill.name===v);if(!s)return;
  if(act==='skillparts'){skillDetails(a,s);return}
  if(act==='skillfavorite'){
    const favorites=new Set(skillFavorites(a));if(favorites.has(v))favorites.delete(v);else favorites.add(v);
    a.skillFavorites=[...favorites];save();refreshSkillRows(a);
    const next=[...document.querySelectorAll('.skill-star')].find(item=>item.dataset.v===v&&item.getClientRects().length)||$('#skillsearch');
    next?.focus({preventScroll:true});return;
  }
  const n=Number(rank);
  if(skillTrainingFor!==a.id||!Number.isInteger(n)||n<0||n>2)return;
  const {error,next}=skillRankChange(a,s,n,skillProgress(a));
  if(error){notify(error);return}
  if(next===undefined)return;
  const trained={...a.trained};if(next)trained[v]=next;else delete trained[v];
  a.trained=trained;save();render();
});
