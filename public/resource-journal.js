const journalResources=['pv','pe','stamina','soul'];
const journalStored=['damage','spent','tempPV','tempPE','staminaSpent','tempStamina','soulDamage','soulWound'];

function resourceSnapshot(a){
  const r=liveResources(a);
  return journalResources.map(type=>r[type]==null?null:{current:resCurrent(a,type,r),max:r[type],temp:tempOf(a,type)});
}

function storedResources(a){
  return journalStored.map(key=>a[key]==null||!Number.isFinite(Number(a[key]))?null:Number(a[key]));
}

function trackResources(a,label,change,manual=false){
  const before=resourceSnapshot(a),storedBefore=manual?storedResources(a):null;
  const deathBefore=manual?(a.deathSaves??null):null;
  const result=change();
  const after=resourceSnapshot(a);
  const changes=journalResources.flatMap((type,index)=>{
    const start=before[index],end=after[index];
    if(!start||!end||start.current===end.current&&start.max===end.max&&start.temp===end.temp)return [];
    const unit=type==='soul'?'Alma':type==='stamina'||type==='pe'&&resourceClass(a)==='Restringido'?'Estamina':type==='pv'?'PV':'PE';
    return [{type,unit,before:start,after:end}];
  });
  if(changes.length||result?.damageLog){
    const entry={id:uid(),at:Date.now(),label:String(label).slice(0,120),changes,
      ...(result?.damageLog?{damage:result.damageLog.slice(0,10000)}:{})};
    if(manual&&changes.length)entry.undo={before:storedBefore,after:storedResources(a),limits:after.map(r=>r?.max??null),
      death:{before:deathBefore,after:a.deathSaves??null}};
    a.resourceJournal=[entry,...(a.resourceJournal||[])].slice(0,24);
  }
  return result;
}

function adjustResource(a,type,op,amount,opts){
  const label=type==='soul'?'Alma':resWords(a,type).short;
  return trackResources(a,'Ajuste de '+label,()=>applyRes(a,type,op,amount,opts),true);
}

function canUndoResource(a,entry){
  const undo=entry?.undo;
  if(!undo||a.resourceJournal?.[0]?.id!==entry.id)return false;
  return storedResources(a).every((value,i)=>(value??0)===(undo.after[i]??0))&&
    resourceSnapshot(a).every((r,i)=>(r?.max??null)===undo.limits[i])&&
    JSON.stringify(a.deathSaves??null)===JSON.stringify(undo.death?.after??null);
}

function undoResource(a,id){
  const entry=a.resourceJournal?.[0];
  if(entry?.id!==id||!canUndoResource(a,entry))return false;
  trackResources(a,'Desfeito · '+entry.label,()=>{
    entry.undo.before.forEach((value,i)=>{if(value===null)delete a[journalStored[i]];else a[journalStored[i]]=value});
    if(entry.undo.death?.before)a.deathSaves=entry.undo.death.before;
    else delete a.deathSaves;
  });
  return true;
}

function resourceJournalForm(a){
  const rows=a.resourceJournal||[],latest=rows[0],canUndo=canUndoResource(a,latest);
  openModal('Histórico de recursos','<p class="sectionhint">Veja os ajustes recentes de PV, energia, Estamina e alma. O botão de desfazer vale para o último ajuste manual disponível.</p>'+
    (canUndo?'<div class="resource-journal-tools">'+button('resourceundo','Desfazer último ajuste','btn',latest.id)+'</div>':'')+
    (rows.length?'<ol class="resource-journal">'+rows.map(entry=>{
      const time=new Date(entry.at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
      const value=r=>fmt(r.current)+' / '+fmt(r.max);
      return '<li><div><strong>'+esc(entry.label)+'</strong><time datetime="'+new Date(entry.at).toISOString()+'">'+esc(time)+'</time></div><ul>'+
        entry.changes.map(({unit,before,after})=>{
          const amount=before.current!==after.current||before.max!==after.max?value(before)+' → '+value(after):'';
          const temporary=before.temp!==after.temp?'temporários '+fmt(before.temp)+' → '+fmt(after.temp):'';
          return '<li><b>'+esc(unit)+'</b> '+[amount,temporary].filter(Boolean).join(' · ')+'</li>';
        }).join('')+'</ul>'+(entry.damage?'<p class="mechanics-preview">'+esc(entry.damage)+'</p>':'')+'</li>';
    }).join('')+'</ol>':'<p class="empty">Nenhum ajuste registrado nesta ficha.</p>'));
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'),a=c();if(!b||!a)return;
  if(b.dataset.act==='resourcejournal')resourceJournalForm(a);
  if(b.dataset.act==='resourceundo'){
    if(!undoResource(a,b.dataset.v)){notify('A ficha mudou desde esse ajuste.');resourceJournalForm(a);return}
    save();render();resourceJournalForm(a);notify('Ajuste desfeito.');
  }
});
