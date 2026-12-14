const registryEventCategories={origin:'Origem',training:'Formação',mission:'Missão',combat:'Combate',achievement:'Conquista',
  loss:'Perda',awakening:'Despertar',revelation:'Revelação',personal:'Acontecimento pessoal',other:'Outros'};
const registryEvents=a=>Array.isArray(a.registry?.events)?a.registry.events:[];

function registryTimeline(a,interactive){
  const events=registryEvents(a);
  const entries=events.map((event,index)=>{
    const meta=[event.period,event.session!=null?'Sessão '+event.session:'',registryEventCategories[event.category]].filter(Boolean).map(esc).join(' · ');
    const controls=interactive?'<div class="registry-row-actions">'+button('registryeventedit','Editar','registry-quiet',event.id)+
      (index>0?button('registryeventearlier','Subir','registry-quiet',event.id,'Mover antes · '+event.title):'')+
      (index<events.length-1?button('registryeventlater','Descer','registry-quiet',event.id,'Mover depois · '+event.title):'')+
      button('registryeventremove','Excluir','registry-quiet',event.id)+'</div>':'';
    return '<li class="registry-event"><div class="registry-event-header"><h3>'+esc(event.title)+'</h3>'+(meta?'<p>'+meta+'</p>':'')+'</div>'+
      (registryHasText(event.description)?registryRichText(event.description):'')+controls+'</li>';
  }).join('');
  return '<section class="registry-appendix registry-timeline"><div class="registry-annex-heading"><h2>Cronologia</h2>'+
    (interactive&&events.length<120?button('registryeventedit',icon('plus')+'Adicionar acontecimento','registry-quiet'):'')+'</div>'+
    (entries?'<ol>'+entries+'</ol>':'<p class="registry-empty">Nenhum acontecimento registrado.</p>')+'</section>';
}

function registryOptions(options,selected){
  return Object.entries(options).map(([key,label])=>'<option value="'+esc(key)+'"'+(key===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
}
function registryEventForm(a,id){
  const event=id?registryEvents(a).find(row=>row.id===id):{};if(!event)return;
  openModal(id?'Editar acontecimento':'Adicionar acontecimento','<form id="registryeventform" class="form" data-sheet="'+esc(a.id)+'" data-id="'+esc(id)+'">'+
    field('Título','title',event.title||'','text','required maxlength="120"')+'<div class="fgrid">'+
    field('Data ou período','period',event.period||'','text','maxlength="140" placeholder="Ex.: Durante a infância"')+
    field('Número da sessão','session',event.session??'','number','min="0" max="999999" step="1"')+
    '<label>Categoria<select name="category">'+registryOptions({'':'Sem categoria',...registryEventCategories},event.category||'')+'</select></label></div>'+
    '<label>Descrição<textarea name="description" rows="5" maxlength="6000">'+esc(event.description)+'</textarea></label>'+
    '<div class="entryactions">'+button('close','Cancelar','btn')+'<button class="add" type="submit">Salvar acontecimento</button></div></form>');
}
function saveRegistryEvents(a,events){
  const next={...a.registry};if(events.length)next.events=events;else delete next.events;
  registryCommit(a,next);dialog.close();render();
}
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');if(!control?.dataset.act?.startsWith('registryevent')||characterPage()!=='Registro')return;
  const a=c(),{act,v}=control.dataset;if(!a)return;
  const events=[...registryEvents(a)],index=events.findIndex(row=>row.id===v);
  if(act==='registryeventedit'){registryEventForm(a,v);return}
  if(index<0)return;
  if(act==='registryeventremove'){
    openModal('Excluir acontecimento','<p>Excluir '+esc(events[index].title)+' da cronologia?</p><div class="entryactions">'+button('close','Cancelar','btn')+
      button('registryeventconfirm','Excluir acontecimento','add',v)+'</div>');return;
  }
  if(act==='registryeventconfirm'){events.splice(index,1);saveRegistryEvents(a,events);return}
  const next=index+(act==='registryeventearlier'?-1:1);
  if(!['registryeventearlier','registryeventlater'].includes(act)||next<0||next>=events.length)return;
  [events[index],events[next]]=[events[next],events[index]];
  saveRegistryEvents(a,events);
  const controls=[...document.querySelectorAll('[data-act="registryeventedit"]')];
  controls.find(control=>control.dataset.v===v)?.focus?.({preventScroll:true});
});
document.addEventListener('submit',event=>{
  const form=event.target;if(form.id!=='registryeventform')return;
  event.preventDefault();const a=c();if(a?.id!==form.dataset.sheet||characterPage()!=='Registro')return;
  const data=new FormData(form),events=[...registryEvents(a)],index=events.findIndex(row=>row.id===form.dataset.id);
  const value=name=>String(data.get(name)||'').trim(),title=value('title'),period=value('period'),description=value('description');
  const raw=value('session'),session=Number(raw),category=value('category');
  if(!title||title.length>120||period.length>140||description.length>6000||
    raw&&(!/^\d+$/.test(raw)||!Number.isInteger(session)||session>999999)||category&&!Object.hasOwn(registryEventCategories,category)||
    (form.dataset.id?index<0:events.length>=120))return;
  const entry={id:events[index]?.id||uid(),title,...(period?{period}:{}),...(raw?{session}:{}),...(description?{description}:{}),...(category?{category}:{})};
  if(index<0)events.push(entry);else events[index]=entry;
  saveRegistryEvents(a,events);
});

const registryLinks=a=>Array.isArray(a.registry?.links)?a.registry.links:[];
const registryLinkNames=['Amigo','Familiar','Professor','Aluno','Rival','Inimigo','Aliado','Interesse romântico','Conhecido','Mentor'];
const registryLevelNames=['','Colega','Amigo','Irmão'];
const registryLinkScope=row=>row.target?row.kind+'/'+row.target:'';
const registryNeedsDirectory=a=>Boolean(sheetCampaign(a)&&(registryLinks(a).some(row=>row.target)||relationshipsEnabled(a))||
  relationshipsEnabled(a)&&relationshipList(a).some(row=>row.kind==='npc'));

function loadRegistryDirectory(a){
  const view=registryView(a);
  if(view.directory||view.directoryLoading||view.directoryFailed||!authenticated)return view.directoryLoading;
  const editing=typeof gmEdit!=='undefined'?gmEdit:null;
  const active=()=>registryActiveView===view&&c()?.id===a.id;
  view.directoryLoading=readRelationshipDirectory(a,editing,active,true,true).then(directory=>{
    if(active()&&directory)view.directory=directory;
  }).catch(()=>{if(active())view.directoryFailed=true}).finally(()=>{
    view.directoryLoading=null;
    if(!active())return;
    const form=$('#registrylinkform');
    if(dialog.open&&form?.dataset.sheet===a.id)paintRegistryLinkChoices(c(),form);
    else if(view.tab==='links'&&!dialog.open)render();
  });
  return view.directoryLoading;
}

function registryLinkChoices(a){
  const directory=registryView(a).directory;
  return new Map([...(directory?.players||[]).map(person=>['player/'+person.target,person]),
    ...(directory?.npcs||[]).map(person=>['npc/'+person.id,person])]);
}
function registryLinkMechanics(a,row){
  if(!relationshipsEnabled(a)||!row.target&&!row.mechanical)return null;
  const directory=registryView(a).directory;
  if(row.kind==='player'){
    const person=directory?.players.find(peer=>peer.target===row.target);
    return person?.bond||(person?{level:0,points:0}:null);
  }
  const relation=row.mechanical||relationshipList(a).find(person=>person.kind==='npc'&&person.target===row.target);
  if(!relation)return null;
  const points=directory?.npcPoints?.[relation.id]?.points??relationshipPointCount(relation);
  return {level:relation.rank||0,points};
}
function registryBondRows(a){
  const links=[...registryLinks(a)],keys=new Set(links.map(registryLinkScope).filter(Boolean));
  if(!relationshipsEnabled(a))return links;
  const saved=relationshipList(a).filter(row=>!row.hidden);
  for(const row of saved){
    const key=registryLinkScope(row);if(key&&keys.has(key))continue;
    if(key)keys.add(key);
    links.push({kind:row.kind,target:row.target,name:row.nickname||row.name,nature:row.title,notes:row.note,thumb:row.thumb,mechanical:row});
  }
  for(const player of registryView(a).directory?.players||[]){
    if((player.bond?.level||player.bond?.points)&&!keys.has('player/'+player.target))links.push({kind:'player',target:player.target});
  }
  return links;
}
function registryBonds(a,interactive){
  const view=registryView(a),choices=registryLinkChoices(a);
  const cards=registryBondRows(a).map(row=>{
    const match=choices.get(registryLinkScope(row)),name=match?.name||row.name||(row.kind==='npc'?'NPC vinculado indisponível':'Ficha vinculada indisponível');
    const thumb=safePortrait(match?.thumb)||safePortrait(row.thumb),mechanics=registryLinkMechanics(a,row);
    const rank=mechanics?.level??row.level,points=mechanics?.points??row.points;
    const labels=[row.kind==='npc'?'NPC':'Jogador',row.nature,
      rank?(mechanics?relationshipRankLabel(rank):'Nível '+rank+' · '+registryLevelNames[rank]):'',
      points!=null?points+' de 3 pontos':''].filter(Boolean).map(esc).join(' · ');
    return '<li class="registry-bond">'+(thumb?'<img src="'+esc(thumb)+'" alt="">':'')+'<div><h3>'+esc(name)+'</h3><p class="registry-link-meta">'+labels+'</p>'+
      (registryHasText(row.description)?'<p class="registry-link-text">'+esc(row.description)+'</p>':'')+
      (registryHasText(row.notes)?'<p class="registry-link-text"><b>Observações</b> '+esc(row.notes)+'</p>':'')+
      (interactive&&row.id?'<div class="registry-row-actions">'+button('registrylinkedit','Editar','registry-quiet',row.id)+
        button('registrylinkremove','Excluir','registry-quiet',row.id)+'</div>':'')+'</div></li>';
  }).join('');
  const pending=interactive&&authenticated&&(view.directoryLoading||(!view.directory&&!view.directoryFailed&&registryNeedsDirectory(a)));
  return '<section class="registry-appendix"><div class="registry-annex-heading"><h2>Vínculos pessoais</h2>'+
    (interactive&&registryLinks(a).length<80?button('registrylinkedit',icon('plus')+'Adicionar vínculo','registry-quiet'):'')+'</div>'+
    (cards?'<ul class="registry-bonds">'+cards+'</ul>':!pending?'<p class="registry-empty">Nenhum vínculo pessoal registrado.</p>':'')+
    (pending?'<p class="registry-empty" role="status">Consultando os vínculos da mesa…</p>':'')+
    (interactive&&view.directoryFailed?'<p class="registry-empty">Não foi possível consultar a mesa. '+button('registrylinkretry','Tentar novamente','registry-quiet')+'</p>':'')+'</section>';
}

function paintRegistryLinkChoices(a,form){
  const select=form.elements.target,selected=select.value||form.dataset.target,options=registryLinkChoices(a);
  const roster=Array.from(options,([key,{name}])=>[key,name+(key.startsWith('npc/')?' · NPC':' · Jogador')]);
  if(selected&&!options.has(selected))roster.unshift([selected,'Vínculo atual']);
  select.innerHTML=registryOptions(Object.fromEntries([['','NPC sem ficha'],...roster]),selected||'');
  registryLinkFields(a,form);
}
function registryLinkFields(a,form){
  const selection=form.elements.target.value,[kind,target]=selection.split('/');
  form.querySelector('[data-registry-manual]').hidden=!!selection;
  form.querySelector('[data-registry-narrative-level]').hidden=!!(target&&registryLinkMechanics(a,{kind,target}));
}
function registryLinkForm(a,id){
  const row=id?registryLinks(a).find(entry=>entry.id===id):{};if(!row)return;
  const target=registryLinkScope(row);
  const ordinal={1:'Nível 1 · Colega',2:'Nível 2 · Amigo',3:'Nível 3 · Irmão'};
  openModal(id?'Editar vínculo':'Adicionar vínculo','<form id="registrylinkform" class="form" data-sheet="'+esc(a.id)+'" data-id="'+esc(id)+'" data-target="'+esc(target)+'">'+
    '<label>Personagem da campanha<select name="target"><option value="">NPC sem ficha</option></select></label><div class="form" data-registry-manual>'+
    field('Nome do NPC','name',row.name||'','text','maxlength="100"')+npcPortraitFields(row.thumb)+'</div>'+
    field('Natureza da relação','nature',row.nature||'','text','maxlength="90" list="registry-natures"')+
    '<datalist id="registry-natures">'+registryLinkNames.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist>'+
    '<div class="fgrid" data-registry-narrative-level><label>Nível narrativo<select name="level">'+registryOptions({'':'Sem nível',...ordinal},String(row.level||''))+'</select></label>'+
    '<label>Pontos narrativos<select name="points">'+registryOptions({'':'Sem pontos registrados',0:'0 pontos',1:'1 ponto',2:'2 pontos',3:'3 pontos'},String(row.points??''))+'</select></label></div>'+
    '<label>Descrição pessoal<textarea name="description" rows="4" maxlength="4000">'+esc(row.description)+'</textarea></label>'+
    '<label>Observações<textarea name="notes" rows="3" maxlength="4000">'+esc(row.notes)+'</textarea></label>'+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+'<button class="add" type="submit">Salvar vínculo</button></div></form>');
  const form=$('#registrylinkform');paintRegistryLinkChoices(a,form);
  if(sheetCampaign(a)&&!registryView(a).directory){registryView(a).directoryFailed=false;void loadRegistryDirectory(a)}
}
function saveRegistryLinks(a,links){
  const next={...a.registry};if(links.length)next.links=links;else delete next.links;
  registryCommit(a,next);dialog.close();render();
}
document.addEventListener('change',event=>{
  const input=event.target;
  if(input.form?.id==='registrylinkform'&&input.name==='target'){
    input.form.dataset.target=input.value;
    registryLinkFields(c(),input.form);
  }
});
document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');if(!control?.dataset.act?.startsWith('registrylink')||characterPage()!=='Registro')return;
  const a=c(),{act,v}=control.dataset;if(!a)return;
  if(act==='registrylinkretry'){registryView(a).directoryFailed=false;render();return}
  if(act==='registrylinkedit'){registryLinkForm(a,v);return}
  const links=registryLinks(a),row=links.find(entry=>entry.id===v);if(!row)return;
  if(act==='registrylinkremove')openModal('Excluir vínculo','<p>Excluir este vínculo pessoal do Registro?</p><div class="entryactions">'+
    button('close','Cancelar','btn')+button('registrylinkconfirm','Excluir vínculo','add',v)+'</div>');
  if(act==='registrylinkconfirm')saveRegistryLinks(a,links.filter(entry=>entry.id!==v));
});
document.addEventListener('submit',async event=>{
  const form=event.target;if(form.id!=='registrylinkform')return;
  event.preventDefault();const a=c();if(a?.id!==form.dataset.sheet||characterPage()!=='Registro'||form.dataset.saving)return;
  const data=new FormData(form),links=[...registryLinks(a)],index=links.findIndex(row=>row.id===form.dataset.id),old=links[index];
  if(form.dataset.id?index<0:links.length>=80)return;
  const val=key=>String(data.get(key)||'').trim(),selection=val('target'),[kind='npc',target]=selection?selection.split('/'):[];
  const fail=msg=>{form.querySelector('[role="alert"]').textContent=msg};
  if(selection&&(selection!==registryLinkScope(old||{})&&!registryLinkChoices(a).has(selection)))return fail('Escolha um personagem disponível na campanha.');
  if(target&&links.some(row=>row!==old&&registryLinkScope(row)===selection))return fail('Este personagem já tem um vínculo no Registro.');
  const name=val('name'),nature=val('nature'),description=val('description'),notes=val('notes');
  if(!target&&(!name||name.length>100))return fail('Informe um nome de até 100 caracteres para o NPC.');
  if(nature.length>90||description.length>4000||notes.length>4000)return fail('Reduza a natureza, descrição ou observações para o limite informado.');
  const entry={id:old?.id||uid(),kind,...(target?{target}:{name}),...(nature?{nature}:{}),...(description?{description}:{}),...(notes?{notes}:{})};
  if(!registryLinkMechanics(a,entry))for(const key of ['level','points'])if(/^[0-3]$/.test(val(key))&&(key==='points'||Number(val(key))))entry[key]=Number(val(key));
  if(!target){
    const upload=data.get('portrait');
    if(upload?.size){
      form.dataset.saving='true';const submit=form.querySelector('[type="submit"]');submit.disabled=true;
      try{entry.thumb=await npcPortraitValue(data,old?.thumb)}
      catch(error){fail(error.message);return}
      finally{delete form.dataset.saving;submit.disabled=false}
      if(!dialog.open||c()!==a||$('#registrylinkform')!==form)return;
    }else if(!data.get('clearPortrait')&&safePortrait(old?.thumb))entry.thumb=old.thumb;
  }
  if(index<0)links.push(entry);else links[index]=entry;
  saveRegistryLinks(a,links);
});

const registryPrivateFields={secrets:'Segredos narrativos',potential:'Potencial observado',unknown:'Informações desconhecidas pelo personagem',
  behavior:'Observações comportamentais',hooks:'Ganchos narrativos',future:'Planejamento de acontecimentos futuros',restricted:'Informações restritas da campanha'};
const registryCanReadPrivate=a=>Boolean(a&&canEditRegistryStatus()&&typeof account==='string'&&account);
const registryTabsFor=a=>registryCanReadPrivate(a)?{...registryTabs,private:['Confidencial']}:registryTabs;
dialog.addEventListener('close',()=>{
  if(!dialog.open&&$('#registryprivateform'))$('#dialogbody').replaceChildren();
});
function registryPrivatePath(a){
  const editing=typeof gmEdit!=='undefined'?gmEdit:null;
  const key=editing?.key||'escudo/'+encodeURIComponent(account)+'/'+a.id;
  return '/api/master/registry?key='+encodeURIComponent(key);
}

async function loadPrivateRegistry(a){
  if(!registryCanReadPrivate(a))return;
  const view=registryView(a);
  if(view.privateData||view.privateLoad||view.privateFailed)return;
  const controller=new AbortController();view.privateLoad=controller;
  const active=()=>registryActiveView===view&&registryCanReadPrivate(c());
  try{
    const response=await apiFetch(registryPrivatePath(a),{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error();
    const data=await response.json();if(active())view.privateData=data;
  }catch{if(active()&&!controller.signal.aborted)view.privateFailed=true}
  finally{view.privateLoad=null;if(active()&&view.tab==='private'&&!dialog.open)render()}
}
function registryPrivateContent(notes){
  return Object.entries(registryPrivateFields).filter(([key])=>registryHasText(notes?.[key])).map(([key,label])=>
    '<section class="registry-private-entry"><h3>'+esc(label)+'</h3>'+registryRichText(notes[key])+'</section>').join('');
}
function registryPrivatePanel(a,interactive){
  if(!registryCanReadPrivate(a))return '';
  const view=registryView(a),content=registryPrivateContent(view.privateData?.notes);
  return '<section class="registry-private"><div class="registry-annex-heading"><h2 class="registry-confidential-stamp">'+icon('shield')+'Confidencial</h2>'+
    (interactive&&view.privateData?'<div class="registry-row-actions">'+button('registryprivateedit','Editar anotações','registry-quiet')+
      (content?button('registryprivateprint','Imprimir anexo confidencial','registry-quiet'):'')+'</div>':'')+'</div>'+
    (content||(view.privateData?'<p class="registry-empty">Nenhuma anotação confidencial registrada.</p>':view.privateFailed?
      '<p class="registry-empty">Não foi possível acessar o anexo. '+button('registryprivateretry','Tentar novamente','registry-quiet')+'</p>':
      '<p class="registry-empty" role="status">Carregando o anexo reservado…</p>'))+'</section>';
}
function registryPrivateForm(a){
  const data=registryView(a).privateData;if(!registryCanReadPrivate(a)||!data)return;
  openModal('Anotações confidenciais','<form id="registryprivateform" class="form" data-sheet="'+esc(a.id)+'" data-revision="'+esc(data.revision||'')+'">'+
    Object.entries(registryPrivateFields).map(([key,label])=>'<label>'+esc(label)+'<textarea autocomplete="off" name="'+key+'" rows="3" maxlength="8000">'+esc(data.notes?.[key])+'</textarea></label>').join('')+
    '<p class="attackerror" role="alert"></p><div data-registry-conflict></div><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Salvar anotações</button></div></form>');
}

document.addEventListener('click',event=>{
  const control=event.target.closest('[data-act]');if(!control?.dataset.act?.startsWith('registryprivate'))return;
  const a=c();if(!registryCanReadPrivate(a)||characterPage()!=='Registro'||registryView(a).tab!=='private')return;
  const {act}=control.dataset;
  if(act==='registryprivateretry'){registryView(a).privateFailed=false;render()}
  if(act==='registryprivateedit')registryPrivateForm(a);
  if(act==='registryprivateprint'&&registryView(a).privateData){
    openModal('Imprimir anexo confidencial','<p>Este PDF ou impresso incluirá as anotações reservadas desta ficha.</p><div class="entryactions">'+
      button('close','Cancelar','btn')+button('registryprivateprintconfirm','Imprimir anexo','add')+'</div>');
  }
  if(act==='registryprivateprintconfirm'&&registryView(a).privateData){
    dialog.close();registryPrintHtml(registryPaper(a,'private',false,'registry-print-title-private'));
  }
});

document.addEventListener('submit',async event=>{
  const form=event.target;if(form.id!=='registryprivateform')return;
  event.preventDefault();const a=c();
  if(a?.id!==form.dataset.sheet||!registryCanReadPrivate(a)||form.dataset.saving||registryView(a).tab!=='private')return;
  const data=new FormData(form),view=registryView(a),notes={};
  if(!view.privateData)return;
  const active=()=>registryActiveView===view&&registryCanReadPrivate(c())&&dialog.open&&$('#registryprivateform')===form;
  const error=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]');
  for(const key of Object.keys(registryPrivateFields)){
    const value=String(data.get(key)||'').trim();if(value.length>8000){error.textContent='Limite de 8.000 caracteres por anotação.';return}
    if(value)notes[key]=value;
  }
  if(Object.keys(registryPrivateFields).every(key=>notes[key]===view.privateData.notes?.[key])){dialog.close();return}
  const path=registryPrivatePath(a);
  form.dataset.saving='true';submit.disabled=true;error.textContent='';
  try{
    const response=await apiFetch(path,{method:'PUT',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},
      body:JSON.stringify({revision:form.dataset.revision||null,notes})});
    if(registryActiveView!==view||!registryCanReadPrivate(c()))return;
    if(response.status===409&&active()){
      const fresh=await apiFetch(path,{cache:'no-store'});
      if(!fresh.ok)throw Error();
      const latest=await fresh.json();if(!active())return;
      view.privateData=latest;form.dataset.revision=latest.revision||'';
      form.querySelector('[data-registry-conflict]').innerHTML='<details open><summary>Versão salva em outra sessão</summary>'+
        (registryPrivateContent(latest.notes)||'<p>O anexo foi esvaziado.</p>')+'</details>';
      error.textContent='Seu texto continua no formulário. Revise a versão salva antes de substituir.';
      submit.textContent='Salvar minha versão';return;
    }
    if(!response.ok)throw Error();
    const saved=await response.json();
    if(registryActiveView!==view||!registryCanReadPrivate(c()))return;
    view.privateData=saved;
    if(active()){dialog.close();render();notify('Anotações confidenciais salvas.')}
    else if(!dialog.open&&view.tab==='private')render();
  }catch{if(active())error.textContent='Não foi possível salvar as anotações. O texto continua no formulário.'}
  finally{delete form.dataset.saving;submit.disabled=false}
});
