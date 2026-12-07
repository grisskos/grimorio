/* Testes de resistência (Livro de Regras, p. 280–281): Astúcia (INT), Fortitude (CON), Integridade (CON), Reflexos (DES) e Vontade (SAB).
   Bônus = modificador + metade do nível + treinamento (se treinado) + metade do treinamento (se mestre) + outros bônus.
   Cada especialização dá treinamento em um TR (o Restringido, em dois); o Teste de Resistência Mestre do 9º nível
   dá um segundo treinamento e maestria no TR da especialização inicial (o Restringido fica mestre nos dois).
   Bônus externos: cada perícia e cada TR têm um campo "outros" para bônus de fora da ficha (item, mestre, técnica de aliado…). */
const saveList=[['Astúcia','INT'],['Fortitude','CON'],['Integridade','CON'],['Reflexos','DES'],['Vontade','SAB']].map(([name,attr])=>({name,attr}));
const classSaves={'Lutador':['Fortitude','Reflexos'],'Especialista em Combate':['Fortitude','Reflexos'],'Especialista em Técnica':['Astúcia','Vontade'],'Controlador':['Astúcia','Vontade'],'Suporte':['Astúcia','Vontade'],'Restringido':['Fortitude','Reflexos']};
const savePages={'Lutador':49,'Especialista em Combate':63,'Especialista em Técnica':78,'Controlador':90,'Suporte':102,'Restringido':114};
const saveAbbr={'Astúcia':'Ast','Fortitude':'For','Integridade':'Int','Reflexos':'Ref','Vontade':'Von'};
// Treinamento vindo de habilidades (ex.: Alma Inquebrável, Resiliência Melhorada): soma um passo ao que foi marcado.
function saveGranted(a,name){let n=0;const src=[];for(const e of effectsOf(a))if(e.t==='savetrain'&&e.k===name){n+=Number(e.v)||1;src.push(e.src)}return {n,src}}
function saveMasterLock(a,name){
  if(!Rules.isMulti(a))return '';
  if(Rules.classLevel(a,a.className)<9)return 'O TR mestre de classe exige nível 9 na especialização principal.';
  const allowed=classSaves[a.className];
  if(!allowed.includes(name))return 'Escolha o TR mestre da especialização principal: '+allowed.join(' ou ')+'.';
  // Fichas antigas podiam marcar vários: o primeiro elegível permanece ativo.
  const master=Object.keys(a.saves||{}).find(n=>allowed.includes(n)&&Number(a.saves[n])>=2);
  return master&&master!==name?'A maestria da especialização principal já está em '+master+'.':'';
}
function saveManual(a,name){
  const rank=clamp(Number(a.saves?.[name]||0),0,2);
  return rank===2&&saveMasterLock(a,name)?1:rank;
}
function saveRank(a,name){return Math.min(2,saveManual(a,name)+saveGranted(a,name).n)}
globalThis.saveRankOf=saveRank;
// Bônus fixos de habilidades base: Gosto pela Luta (Lutador, p. 51) e Esquiva Sobre-humana (Restringido, p. 115).
function saveClassBonus(a,name){
  const L=Number(a.level)||1;
  const lut=Rules.classLevel(a,'Lutador'),le=Rules.effLevel(a,'Lutador');
  if(lut>=5&&name==='Fortitude')return {v:1+[9,13,17].filter(n=>le>=n).length,src:'Gosto pela Luta'};
  if(a.className==='Restringido'&&name==='Reflexos'&&L>=3)return {v:1+[9,16].filter(n=>L>=n).length,src:'Esquiva Sobre-humana'};
  return null;
}
function saveParts(a,name){
  const s=saveList.find(x=>x.name===name);if(!s)return [];
  const e=eff(a),L=Number(a.level)||1,bt=Rules.training(L),rank=saveRank(a,name),parts=[[Rules.mod(e.attrs?.[s.attr]),s.attr],[Math.floor(L/2),'metade do nível']];
  if(rank>=1)parts.push([bt,'treinamento']);
  if(rank>=2)parts.push([a.className==='Restringido'&&L>=10&&['FOR','DES','CON'].includes(s.attr)?bt:Math.floor(bt/2),'maestria']);
  const cls=saveClassBonus(a,name);if(cls)parts.push([cls.v,cls.src]);
  const fx=buffSum(a,'save',name)+buffSum(a,'saves')+buffSum(a,'attrtests',s.attr);if(fx)parts.push([fx,'buffs e habilidades']);
  const adj=Number(a.saveAdjust?.[name]||0);if(adj)parts.push([adj,'outros']);
  return parts;
}
function saveTotal(a,name){return saveParts(a,name).reduce((t,[v])=>t+v,0)}
function saveSources(a,name){const s=saveList.find(x=>x.name===name);return [...bonusSources(a,'save',name),...bonusSources(a,'saves'),...bonusSources(a,'attrtests',s?.attr)]}
// Treinamentos exigidos pela especialização.
function saveProgress(a){
  const cls=classSaves[a.className]?a.className:'Lutador',L=Rules.classLevel(a,cls),list=classSaves[cls],restricted=cls==='Restringido';
  const trainedNeed=(restricted?2:1)+(L>=9&&!restricted?1:0),masterNeed=L>=9?(restricted?2:1):0;
  const manualTrained=saveList.filter(s=>saveManual(a,s.name)>=1).length,manualMaster=saveList.filter(s=>saveManual(a,s.name)>=2).length;
  const req=restricted?list.map(n=>({label:n,ok:saveRank(a,n)>=1})):[{label:list.join(' ou '),ok:list.some(n=>saveRank(a,n)>=1)}];
  if(masterNeed)req.push(restricted?{label:'Mestre em '+list.join(' e '),ok:list.every(n=>saveRank(a,n)>=2)}:{label:'Mestre em '+list.join(' ou '),ok:list.some(n=>saveRank(a,n)>=2)});
  return {trainedNeed,masterNeed,trained:manualTrained,master:manualMaster,req,missing:Math.max(0,trainedNeed-manualTrained)+Math.max(0,masterNeed-manualMaster)};
}
function saveRankButton(a,s,n){
  const r=saveRank(a,s.name),word=n===1?'Treinado':'Mestre',g=saveGranted(a,s.name),pressed=r===n;
  const lock=n===2&&!g.n?saveMasterLock(a,s.name):'';
  const hint=lock||(word+(g.n&&pressed&&saveManual(a,s.name)<n?' por '+g.src.join(', '):''));
  return '<button type="button" class="rank rank'+n+'" data-act="saverank" data-v="'+esc(s.name)+'" data-rank="'+n+'" aria-label="'+word+' em '+esc(s.name)+'" aria-pressed="'+pressed+'"'+(lock?' aria-disabled="true"':'')+' title="'+esc(hint)+'">'+(n===1?'T':'M')+'</button>';
}
// Campo "outros": bônus externo digitado no próprio lugar.
function adjControl(kind,a,name){
  const v=Number((kind==='skill'?a.skillAdjust:a.saveAdjust)?.[name]||0),key=(kind==='skill'?'skilladj:':'saveadj:')+name;
  return inl(key,v?sign(v):'+0','adjval'+(v?' on':''),'');
}
function savesBlock(a,editing=false){
  const p=saveProgress(a),pen=soulState(a).penalty,list=classSaves[a.className]||[];
  const rows=saveList.map(s=>{
    const total=saveTotal(a,s.name)-pen,src=saveSources(a,s.name),parts=saveParts(a,s.name),fx=parts.find(x=>x[1]==='buffs e habilidades');
    const why=parts.map(([v,l])=>l+' '+sign(v)).join(', ')+(pen?', alma −'+pen:'');
    const rank=saveRank(a,s.name);
    return '<div class="pericia save'+(rank?' trained':'')+(list.includes(s.name)?' classsave':'')+'"><span class="pname">'+esc(s.name)+' <small>'+s.attr+'</small></span>'+
      (editing?'<span class="training-tools">'+saveRankButton(a,s,1)+saveRankButton(a,s,2)+adjControl('save',a,s.name)+'</span>':rankLabel(rank))+
      '<button type="button" class="skillroll'+(pen?' penalized':'')+(fx&&fx[0]>0?' buffed':'')+'" data-act="saveroll" data-v="'+esc(s.name)+'" title="Rolar '+esc(s.name)+' ('+esc(why)+')">'+icon('dice')+'<span>'+sign(total)+'</span>'+(fx&&fx[0]>0?buffMark(a,'Bônus '+sign(fx[0])+': '+src.join(', ')):'')+'</button></div>';
  }).join('');
  const guidance=editing?'<div class="training-guide"><p>Escolha T para treinar ou M para marcar maestria'+(p.masterNeed?' (Teste de Resistência Mestre, 9º nível)':'')+'. Clique no valor ao lado para editar o bônus externo.</p>'+
    '<div class="reqs" aria-label="Testes de resistência da especialização">'+p.req.map(r=>'<span class="req '+(r.ok?'ok':'miss')+'">'+(r.ok?icon('tick'):'')+esc(r.label)+'</span>').join('')+'</div>'+
    '<p>Com maestria, superar a CD por 10 ou mais é sucesso crítico. O 20 natural sobe um grau de sucesso (p. 281).</p></div>':'';
  return '<section class="session-tests saves" aria-labelledby="save-heading"><div class="test-heading"><div><h2 id="save-heading">Testes de resistência</h2>'+
    trainingSummary(p.trained,p.trainedNeed,p.master,p.masterNeed)+'</div>'+
    '<button type="button" class="btn small quiet" data-act="trainings" aria-pressed="'+editing+'">'+(editing?'Concluir treinos':'Distribuir treinos')+'</button></div>'+
    guidance+'<div class="saverows">'+rows+'</div></section>';
}
// Atalho no painel de combate: os cinco TRs prontos para rolar.
function saveChips(a){
  const pen=soulState(a).penalty;
  return '<div class="savechips" role="group" aria-label="Testes de resistência">'+saveList.map(s=>'<button type="button" class="savechip'+(saveRank(a,s.name)?' trained':'')+(saveRank(a,s.name)>=2?' master':'')+'" data-act="saveroll" data-v="'+esc(s.name)+'" title="Rolar '+esc(s.name)+'" aria-label="Rolar '+esc(s.name)+', '+sign(saveTotal(a,s.name)-pen)+'"><small>'+saveAbbr[s.name]+'</small><b>'+sign(saveTotal(a,s.name)-pen)+'</b></button>').join('')+'</div>';
}
function pendingSaves(a){const p=saveProgress(a);return Math.max(0,p.trainedNeed-p.trained)+Math.max(0,p.masterNeed-p.master)}
Object.assign(inlineDefs,{
  skilladj:{type:'number',signed:true,label:(a,k)=>'Bônus externo em '+skillLabel(a,k),min:()=>-99,max:()=>99,get:(a,k)=>Number(a.skillAdjust?.[k]||0),set:(a,v,k)=>{const o={...(a.skillAdjust||{})};if(v)o[k]=v;else delete o[k];a.skillAdjust=o}},
  saveadj:{type:'number',signed:true,label:(a,k)=>'Bônus externo em '+k,min:()=>-99,max:()=>99,get:(a,k)=>Number(a.saveAdjust?.[k]||0),set:(a,v,k)=>{const o={...(a.saveAdjust||{})};if(v)o[k]=v;else delete o[k];a.saveAdjust=o}}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='saveroll'){const total=saveTotal(a,v),r=saveRank(a,v);rollTest(v+' (TR'+(r>=2?', mestre':'')+')',total)}
  if(act==='saverank'){
    // Mesmo comportamento das perícias: clicar no grau atual desmarca; o que vem de habilidade não sai.
    const n=Number(b.dataset.rank),g=saveGranted(a,v),total=saveRank(a,v);
    if(n<g.n||(n===g.n&&total===g.n)){notify((g.n>=2?'Maestria':'Treinamento')+' concedido por '+g.src.join(', ')+'.');return}
    const next=(total===n?g.n:n)-g.n,lock=next===2?saveMasterLock(a,v):'';
    if(lock){notify(lock);return}
    const o={...(a.saves||{})};if(next>0)o[v]=next;else delete o[v];a.saves=o;save();render();
  }
});
