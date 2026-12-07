/* Portas da Morte, Livro de Regras v2.5.2, p. 313. */
const deathDC=pv=>15+Math.floor(Math.max(0,-pv)/5);
const deathProgress=a=>a.deathSaves||{successes:0,failures:0};

function setDeathProgress(a,progress){
  if(progress.successes||progress.failures||progress.lastTurn||progress.dead)a.deathSaves=progress;
  else delete a.deathSaves;
}

function markDeathFailure(a,count=1){
  const progress=deathProgress(a),failures=Math.min(3,progress.failures+count);
  setDeathProgress(a,{...progress,failures,...(failures===3?{dead:'failures'}:{})});
}

function deathRound(a){
  const view=playerEncounter,combat=view?.combat;
  return view?.sheet===a.id&&playerEncounterMatches(view)&&combat?.phase==='active'&&!encounterSeconds(view)?combat.id+':'+combat.round:'';
}

function stabilizeDeath(a,label){
  trackResources(a,label,()=>applyRes(a,'pv','set',1));
}

function makeDeathSave(a,random=rnd){
  const r=liveResources(a),life=lifeState(a,r),progress=deathProgress(a),round=deathRound(a);
  if(life.key!=='portas'||r.soulStatus.key==='destruida'||!r.pv)throw Error('O teste de morte está indisponível.');
  if(round&&progress.lastTurn===round)throw Error('O teste de morte desta rodada já foi registrado.');
  const face=random(20),success=face>=10,count=face===1||face===20?2:1;
  if(round)setDeathProgress(a,{...progress,lastTurn:round});
  if(success)setDeathProgress(a,{...deathProgress(a),successes:Math.min(3,progress.successes+count)});
  else markDeathFailure(a,count);
  const {dead,successes}=deathProgress(a),stable=successes===3;
  if(stable)stabilizeDeath(a,'Estabilizado · Teste de morte');
  const outcome=success?(count===1?'1 sucesso':'2 sucessos'):(count===1?'1 falha':'2 falhas');
  return {name:'Teste de morte',face,sides:20,total:face,expr:'1d20 ['+face+'] · '+outcome+
    (stable?' · Estabilizado com 1 PV. Pode se levantar na próxima rodada.':dead?' · Morreu.':'')};
}

function deathCombatPanel(a,r){
  const life=lifeState(a,r),{successes,failures,dead}=deathProgress(a);
  if(r.soulStatus.key==='destruida'||!['portas','morto'].includes(life.key))return '';
  const points=[0,1,2].map(i=>'<i class="death-dot'+(i<successes?' success':'')+(i<failures?' failure':'')+'"></i>').join('');
  const scores=successes+(successes===1?' sucesso':' sucessos')+' · '+failures+(failures===1?' falha':' falhas');
  return '<section class="death-combat"><div class="death-combat-head"><h3>'+icon('skull-cracked')+(dead?'Morto':'Portas da Morte')+'</h3>'+
    '<span class="death-dots" aria-hidden="true">'+points+'</span></div><p class="death-score" role="status">'+scores+'</p>'+
    (dead?'<p class="sectionhint">'+(dead==='damage'?'Morte por dano massivo.':'Três falhas nos testes de morte.')+'</p>':
      '<div class="death-combat-tools"><span>Socorro · <b>DT '+deathDC(life.cur)+'</b> em Medicina</span>'+
      (r.pv?button('deathmedicine','Registrar socorro','linkbtn'):'')+'</div>'+
      (r.pv?button('deathroll',icon('dice')+'Rolar teste de morte','add small'):
        '<p class="sectionhint">Recupere PV máximos para poder se estabilizar com 1 PV.</p>'))+'</section>';
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]'),a=c();
  if(!a||!['deathroll','deathmedicine'].includes(control?.dataset.act))return;
  if(control.dataset.act==='deathroll'){
    try{recordRoll(makeDeathSave(a))}catch(err){notify(err.message)}
    return;
  }
  const life=lifeState(a),r=liveResources(a);
  if(life.key!=='portas'||!life.max||r.soulStatus.key==='destruida')return;
  openModal('Socorro · '+a.name,'<form id="deathmedicine" class="form" data-sheet="'+esc(a.id)+'">'+
    '<p>Medicina · DT <b>'+deathDC(life.cur)+'</b>. Quem presta socorro usa uma ação comum e precisa estar a até 1,5 m.</p>'+
    field('Total do teste de Medicina','total','','number','required step="1"')+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button type="submit" class="add">Registrar resultado</button></div></form>');
});

document.addEventListener('submit',event=>{
  const form=event.target;if(form.id!=='deathmedicine')return;event.preventDefault();
  const a=c();if(a?.id!==form.dataset.sheet)return;
  const r=liveResources(a),life=lifeState(a,r),total=Number(form.elements.total.value),dc=deathDC(life.cur);
  if(life.key!=='portas'||!life.max||r.soulStatus.key==='destruida'){dialog.close();return}
  if(!Number.isSafeInteger(total)||total<dc){form.querySelector('[role="alert"]').textContent='O teste precisa atingir DT '+dc+' para estabilizar.';return}
  stabilizeDeath(a,'Estabilizado · Medicina');dialog.close();save();render();notify('Estabilizado com 1 PV.');
});
