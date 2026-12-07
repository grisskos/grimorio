/* Progressão por nível (Livro de Regras, p. 45–46 e 173; níveis 21 a 30: Guia do Narrador, p. 25–26)
   e treinamentos de perícia por especialização (p. 44, 49, 63, 78, 90, 102 e 114).
   Regra da mesa: o maior modificador entre Inteligência e Sabedoria, quando positivo, soma treinamentos extras. */
const classSkills={
  'Lutador':{ofi:1,choice:[['Atletismo','Acrobacia']],free:3,page:49},
  'Especialista em Combate':{ofi:2,choice:[['Atletismo','Acrobacia']],free:3,page:63},
  'Especialista em Técnica':{ofi:2,fixed:['Feitiçaria','Ocultismo'],free:2,page:78},
  'Controlador':{ofi:1,fixed:['Percepção','Persuasão'],free:2,page:90},
  'Suporte':{ofi:2,fixed:['Medicina','Prestidigitação'],free:3,page:102},
  'Restringido':{ofi:1,free:4,banned:['Feitiçaria'],page:114}
};
const mentalNames={INT:'Inteligência',SAB:'Sabedoria'};
// Habilidades que dão treinamentos ou maestrias além da conta da especialização.
const extraTrainings={'artesao-amaldicoado':1},extraMasteries={'especialista-em-tecnica-especializacao':3,'conhecimento-iluminado':3};
function mentalBest(a){return ['INT','SAB'].map(k=>({k,mod:Rules.mod(a.attrs?.[k])})).reduce((x,y)=>y.mod>x.mod?y:x)}
function skillProgress(a){
  const cls=classSkills[a.className]||classSkills['Lutador'],best=mentalBest(a),bonus=Math.max(0,best.mod),has=id=>(a.abilities||[]).includes(id);
  const classCount=(cls.ofi||0)+(cls.fixed||[]).length+(cls.choice||[]).length+cls.free;
  const extra=Object.entries(extraTrainings).reduce((s,[id,n])=>s+(has(id)?n:0),0)+buffSum(a,'trainslots'),total=classCount+bonus+extra;
  const manual=Rules.skills.filter(s=>Number(a.trained?.[s.name]||0)>=1&&!originRank(a,s.name)).map(s=>s.name);
  const fromOrigin=Rules.skills.filter(s=>originRank(a,s.name)).map(s=>skillLabel(a,s.name));
  const req=[];
  if(cls.ofi)req.push({label:skillLabel(a,'Ofício'),ok:!!skillRank(a,'Ofício')});
  if(cls.ofi>1)req.push({label:skillLabel(a,'Ofício 2'),ok:!!skillRank(a,'Ofício 2')});
  for(const s of cls.fixed||[])req.push({label:s,ok:!!skillRank(a,s)});
  for(const g of cls.choice||[])req.push({label:g.join(' ou '),ok:g.some(s=>skillRank(a,s))});
  const banned=(cls.banned||[]).filter(s=>Number(a.trained?.[s]||0)>=1);
  const masteryNeed=((Number(a.level)||1)>=10?1:0)+Object.entries(extraMasteries).reduce((s,[id,n])=>s+(has(id)?n:0),0)+buffSum(a,'masteryslots');
  const masteryUsed=Rules.skills.filter(s=>Number(a.trained?.[s.name]||0)>=2&&originRank(a,s.name)<2).length;
  // Um treinamento extra pode virar maestria numa perícia já treinada (p. 283): maestrias além das exigidas gastam treinamentos.
  const masteryExtra=Math.max(0,masteryUsed-masteryNeed),used=manual.length+masteryExtra;
  return {cls,classCount,best,bonus,extra,total,used,left:total-used,fromOrigin,req,banned,masteryNeed,masteryUsed:Math.min(masteryUsed,masteryNeed),masteryExtra};
}
const evensAbove20=L=>L>20?Math.floor((L-20)/2):0,oddsAbove20=L=>L>20?Math.ceil((L-20)/2):0;
function abilityProgress(a){
  const L=clamp(Number(a.level)||1,1,maxLevel(a)),restricted=a.className==='Restringido',o=a.origin;
  const trackAptitudes=!restricted&&!house(a,'noAptLevels');
  // Até o 20º: uma escolha por nível. Nos níveis lendários: a cada dois níveis (22, 24, 26, 28 e 30).
  // Multiclasse: o 1º nível de cada especialização extra dá só a habilidade base dela (p. 47).
  const extraClasses=Object.keys(Rules.classLevels(a)).length-1,ups=Math.max(0,Math.min(L,20)-1+evensAbove20(L)-extraClasses);
  const chosen=[...Rules.abilities,...(a.custom||[])].filter(x=>(a.abilities||[]).includes(x.id));
  let spec=chosen.filter(x=>x.category==='Especialização').length,tal=chosen.filter(x=>x.category==='Talento').length;
  const apts=chosen.filter(x=>x.category==='Aptidão');let apt=apts.length;
  const melh=chosen.filter(x=>x.category==='Melhoria').length,lend=chosen.filter(x=>x.category==='Lendária').length;
  const take=(need,have)=>Math.max(0,Math.min(need,have)),rows=[];
  const inato=o==='Inato'?(L>=4?2:1):0,semFlex=o==='Sem Técnica'?(L>=10?2:1):0,semSpec=o==='Sem Técnica'?[6,15,19].filter(n=>L>=n).length:0,semTal=o==='Sem Técnica'&&L>=19?1:0,aura=o==='Derivado'&&trackAptitudes?1:0;
  const favored=(a.abilities||[]).includes('favorecido-pela-energia')&&trackAptitudes?2:0;
  const gotInato=take(inato,tal);tal-=gotInato;
  const gotSemTal=take(semTal,tal);tal-=gotSemTal;
  const gotSemSpec=take(semSpec,spec);spec-=gotSemSpec;
  const gotAura=take(aura,apts.filter(x=>x.group==='Aura').length);apt-=gotAura;
  const aptNeed=trackAptitudes?ups+favored:0,gotApt=take(aptNeed,apt);apt-=gotApt;
  const gotST=take(ups,spec+tal),fromSpec=Math.min(spec,gotST);spec-=fromSpec;tal-=gotST-fromSpec;
  const gotFlex=take(semFlex,tal+apt),fromTal=Math.min(tal,gotFlex);tal-=fromTal;apt-=gotFlex-fromTal;
  rows.push({label:'Especialização ou talento',have:gotST,need:ups,kind:'Especialização',hint:(L>20?'Uma por nível até o 20º; depois, nos níveis 22, 24, 26, 28 e 30.':'Uma por nível, do 2º em diante; escolha entre as duas listas.')+(extraClasses?' O 1º nível de cada especialização extra não dá escolha (p. 47).':'')});
  if(trackAptitudes)rows.push({label:'Aptidões amaldiçoadas',have:gotApt,need:aptNeed,kind:'Aptidão',hint:'Uma por nível até o 20º; nos níveis lendários, a cada dois níveis.'+(favored?' Favorecido pela Energia soma mais 2.':'')});
  if(inato)rows.push({label:'Talento Natural',have:gotInato,need:inato,kind:'Talento',hint:'Origem Inato: um talento no 1º nível e outro, uma vez, do 4º em diante.'});
  if(semFlex)rows.push({label:'Empenho Implacável: talento ou aptidão',have:gotFlex,need:semFlex,kind:'Talento',hint:'Origem Sem Técnica: nos níveis 1 e 10.'});
  if(semSpec)rows.push({label:'Empenho Implacável: especialização',have:gotSemSpec,need:semSpec,kind:'Especialização',hint:'Origem Sem Técnica: nos níveis 6, 15 e 19.'});
  if(semTal)rows.push({label:'Empenho Implacável: talento',have:gotSemTal,need:semTal,kind:'Talento',hint:'Origem Sem Técnica: no 19º nível.'});
  if(aura)rows.push({label:'Energia Antinatural: aptidão de Aura',have:gotAura,need:aura,kind:'Aptidão',hint:'Origem Derivado.'});
  if(legendaryActive(a)&&L>20){
    rows.push({label:'Melhorias superiores',have:Math.min(melh,oddsAbove20(L)),need:oddsAbove20(L),kind:'Lendário',hint:'Nos níveis ímpares: 21, 23, 25, 27 e 29.'});
    if(L>=22)rows.push({label:'Habilidades lendárias',have:Math.min(lend,evensAbove20(L)),need:evensAbove20(L),kind:'Lendário',hint:'Nos níveis pares: 22, 24, 26, 28 e 30.'});
  }
  // Opções dentro das habilidades (estilos, posturas, manobras, dádivas…).
  const ch=choiceStatus(a);if(ch.need)rows.push({label:'Opções das habilidades',have:ch.have,need:ch.need,kind:'@choice',hint:'Estilos, posturas, manobras, dádivas e outras listas das habilidades na ficha.'});
  const extraLegend=Math.max(0,melh-oddsAbove20(L))+Math.max(0,lend-evensAbove20(L));
  // Níveis de aptidão: um a cada nível par e mais um nos níveis 10 e 20 (p. 173). Nos níveis lendários, não aumentam mais.
  const aptLevels=trackAptitudes?{have:Object.values(a.aptitudes||{}).reduce((s,v)=>s+(Number(v)||0),0),need:Math.floor(Math.min(L,20)/2)+(L>=10?1:0)+(L>=20?1:0)}:null;
  const missing=rows.reduce((s,r)=>s+Math.max(0,r.need-r.have),0);
  return {L,rows,over:spec+tal+(house(a,'noAptLevels')?0:apt)+extraLegend,aptLevels,missing,pending:missing+(aptLevels?Math.max(0,aptLevels.need-aptLevels.have):0)};
}
function levelGrants(a,L){
  const restricted=a.className==='Restringido',o=a.origin,g=[];
  const trackAptitudes=!restricted&&!house(a,'noAptLevels');
  if(L>20){
    if(L%2){g.push('Melhoria superior')}else{g.push('Especialização ou talento');if(trackAptitudes)g.push('Aptidão amaldiçoada');g.push('Habilidade lendária','PV e energia aumentam')}
    if(L===21||L===26)g.push('Treinamento +1');
    return g;
  }
  // Na multiclasse, a linha do tempo considera primeiro os níveis da especialização principal, depois os das extras.
  const t=classAtLevel(a,L),mc=Rules.isMulti(a);
  if(L===1)g.push('Habilidade base da especialização');else if(t.n===1){g.push('1º nível de '+t.cls+': só a habilidade base');if(trackAptitudes)g.push('Aptidão amaldiçoada')}else{g.push('Especialização ou talento');if(trackAptitudes)g.push('Aptidão amaldiçoada')}
  for(const x of Rules.abilities)if(x.category==='Base'&&x.className===t.cls&&(!x.primaryOnly||x.className===a.className)&&(x.level||1)===t.n&&(t.n>1||L>1))g.push((mc?'Base de '+t.cls+' ':'Base: ')+(mc?'(nível '+t.n+'): ':'')+x.name);
  if(trackAptitudes&&L%2===0)g.push(L===10||L===20?'2 níveis de aptidão':'1 nível de aptidão');
  if(L%4===0)g.push('2 pontos de atributo');
  if([5,9,13,17].includes(L))g.push('Treinamento +1');
  if(L===10)g.push('Mestre em uma perícia');
  if(o==='Inato'&&L===1)g.push('Talento Natural');if(o==='Inato'&&L===4)g.push('Talento Natural (uma vez, do 4º em diante)');
  if(o==='Sem Técnica'&&(L===1||L===10))g.push('Talento ou aptidão');if(o==='Sem Técnica'&&[6,15,19].includes(L))g.push('Especialização extra');if(o==='Sem Técnica'&&L===19)g.push('Talento extra');
  if(o==='Derivado'&&L===1&&trackAptitudes)g.push('Aptidão de Aura');
  return g;
}
function classAtLevel(a,L){let left=L;for(const [cls,n] of Object.entries(Rules.classLevels(a))){if(left<=n)return {cls,n:left};left-=n}return {cls:a.className,n:L}}
function pips(have,need){
  const n=Math.max(need,have);
  if(!n)return '<span class="pips none" aria-hidden="true"></span>';
  if(n>12)return '<span class="pips bar" aria-hidden="true"><i style="width:'+Math.min(100,have/Math.max(1,need)*100)+'%"></i></span>';
  return '<span class="pips" aria-hidden="true">'+Array.from({length:n},(_,i)=>'<i class="'+(i<have?(i<need?'on':'over'):'')+'"></i>').join('')+'</span>';
}
function progRow(label,have,need,hint,act=''){
  const left=need-have,state=left>0?'left':left<0?'over':'ok';
  return '<div class="prow '+state+'"'+(hint?' title="'+esc(hint)+'"':'')+'><span class="plabel">'+esc(label)+'</span>'+pips(have,need)+'<span class="pcount"><b>'+have+'</b>/'+need+'</span>'+(left>0&&act?act:'')+'</div>';
}
function progressHead(title,missing,doneText){
  return '<div class="proghead"><b>'+title+'</b>'+(missing>0?'<span class="pending">'+(missing===1?'falta 1':'faltam '+missing)+'</span>':'<span class="done">'+icon('tick')+doneText+'</span>')+'</div>';
}
function extraChoicesWarning(count){
  return count>0?'<p class="calc warn">'+count+(count===1?' habilidade escolhida':' habilidades escolhidas')+' acima do previsto. Confira com o mestre: algumas vêm de outras habilidades.</p>':'';
}
function abilityProgressCard(a,p){
  if(!p.pending)return '';
  const rows=p.rows.filter(r=>r.need||r.have).map(r=>progRow(r.label,r.have,r.need,r.hint,r.kind==='@choice'?button('choicejump',icon('plus')+'Escolher','tinytext','','Ir para a próxima opção pendente'):button('catalog',icon('plus')+'Escolher','tinytext',r.kind,'Escolher '+r.label.toLowerCase()))).join('');
  const apt=p.aptLevels&&(p.aptLevels.need||p.aptLevels.have)?progRow('Níveis de aptidão',p.aptLevels.have,p.aptLevels.need,'Um a cada nível par e mais um nos níveis 10 e 20 (p. 173).')+
    '<div class="aptlevels" aria-label="Níveis de aptidão">'+Object.entries(Rules.aptitudes).map(([k,v])=>'<span class="aptchip" title="'+esc(v)+'">'+k+' '+inl('apt:'+k,String(a.aptitudes?.[k]||0),'aptval')+'</span>').join('')+'</div>':'';
  return '<section class="progress" aria-label="Escolhas por nível">'+progressHead('Escolhas até o '+p.L+'º nível',p.pending)+'<div class="progrows">'+rows+apt+'</div>'+extraChoicesWarning(p.over)+'</section>';
}
function levelHistory(a,p){
  const list=Array.from({length:p.L},(_,i)=>i+1).map(L=>'<li'+(L>20?' class="legend"':'')+'><b>'+L+'º</b><span>'+levelGrants(a,L).map(esc).join('; ')+'</span></li>').join('');
  return '<details class="levels"><summary>O que cada nível concedeu</summary>'+
    (!p.pending?extraChoicesWarning(p.over):'')+
    (Rules.isMulti(a)?'<p class="calc">Ordem considerada: '+esc(Object.entries(Rules.classLevels(a)).map(([cls,n])=>cls+' '+n).join(', depois '))+'.</p>':'')+
    '<ol>'+list+'</ol></details>';
}
function skillProgressCard(a){
  const p=skillProgress(a),cls=a.className,ment=mentalNames[p.best.k];
  const calc=esc(cls)+' '+p.classCount+' + '+ment+' '+sign(p.best.mod)+(p.bonus?'':' (não soma)')+(p.extra?' + habilidades '+p.extra:'')+' = <b>'+p.total+'</b> treinamentos'+(Rules.isMulti(a)?' (a multiclasse não dá treinamentos novos, p. 47)':'');
  const missing=Math.max(0,p.left)+Math.max(0,p.masteryNeed-p.masteryUsed);
  return '<section class="progress" aria-label="Treinamentos em perícias">'+progressHead('Treinamentos em perícias',missing,'Tudo distribuído')+'<div class="progrows">'+
    progRow('Perícias treinadas',p.used,p.total,'Clique em T para treinar uma perícia.'+(p.masteryExtra?' Maestrias além das exigidas contam como treinamento (p. 283).':''))+
    (p.masteryNeed?progRow('Maestrias',p.masteryUsed,p.masteryNeed,'Uma no 10º nível'+(p.masteryNeed>1?' e as de habilidades como Especialização ou Conhecimento Iluminado':'')+'. Clique em M.'):'')+'</div>'+
    '<p class="calc">'+calc+'. O livro dá treinamentos pelo modificador de Inteligência ou Sabedoria (p. 283); a mesa usa o maior dos dois.'+(p.masteryExtra?' '+p.masteryExtra+(p.masteryExtra===1?' maestria extra conta':' maestrias extras contam')+' como treinamento.':'')+'</p>'+
    (p.fromOrigin.length?'<p class="calc">Pela origem: '+p.fromOrigin.map(esc).join(', ')+'. Não contam no total.</p>':'')+
    '<div class="reqs" aria-label="Perícias da especialização">'+p.req.map(r=>'<span class="req '+(r.ok?'ok':'miss')+'">'+(r.ok?icon('tick'):'')+esc(r.label)+'</span>').join('')+'</div>'+
    (p.banned.length?'<p class="calc warn">Restringidos não podem ser treinados em '+p.banned.map(esc).join(', ')+'.</p>':'')+'</section>';
}
function pendingChoices(a){return abilityProgress(a).pending}
function pendingSkills(a){const p=skillProgress(a);return Math.max(0,p.left)+Math.max(0,p.masteryNeed-p.masteryUsed)}
