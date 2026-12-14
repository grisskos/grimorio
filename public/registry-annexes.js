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
