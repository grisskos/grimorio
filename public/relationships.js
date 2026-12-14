const relationshipForms=new WeakMap();
const relationshipList=a=>Array.isArray(a.relationships)?a.relationships:[];
const relationshipsEnabled=a=>!sheetCampaign(a)||house(a,'relationships');
const relationshipLevelDescriptions={
  0:'A relação começa sem nível. Os pontos podem ser acumulados para a primeira evolução.',
  1:'Você passa a contar com essa pessoa. Uma vez por sessão, receba +1 em um teste feito em conjunto com ela.',
  2:'Você confia nessa pessoa. Uma vez por sessão, use uma ação especial para agir em conjunto com ela, ajudando-a a passar em um teste ou acertando o ataque caso ela erre.',
  3:'Você confia sua vida a essa pessoa. Uma vez por sessão, receba vantagem em uma ação feita em conjunto com ela. Ao tentar retirá-la de Morrendo, receba +3 no teste.',
  '-1':'Você considera essa pessoa indigna de um vínculo com você. Receba +1 em testes contra ela.',
  '-2':'Você desconfia dessa pessoa e reconhece nela o talento de um rival. Uma vez por sessão, use uma ação especial para atacá-la ou agir contra ela.',
  '-3':'Uma vez por sessão, receba vantagem em uma ação contra essa pessoa. Uma vez por sessão, se ela estiver Morrendo e ao seu alcance, use uma ação especial para tentar finalizá-la.'
};
let relationshipView=null;

function visibleRelationships(a){
  const saved=relationshipList(a),view=currentRelationshipView(a);
  const known=new Set(saved.filter(entry=>entry.kind==='player').map(entry=>entry.target));
  const automatic=(view?.directory?.players||[]).filter(({target})=>!known.has(target)).map(({target,name})=>
    ({id:target,target,name,kind:'player'}));
  return [...saved.filter(entry=>!entry.hidden),...automatic];
}

function storeRelationship(a,relation,changes){
  const list=relationshipList(a),stored=list.find(entry=>entry.id===relation.id);
  if(stored){Object.assign(stored,changes);return stored}
  const added={points:['neutral','neutral','neutral'],...relation,...changes};
  a.relationships=[...list,added];
  return added;
}

function relationshipPointCount(relation){
  return relation.bank??(Array.isArray(relation.points)?
    relation.points.filter(point=>point==='positive'||point==='negative').length:relation.level||0);
}

function relationshipGame(a,relation){
  const view=currentRelationshipView(a);
  if(relation.kind==='npc'){
    const directory=view?.directory,records=directory?.npcPoints||{};
    const session=directory?.assigned?directory.session:'avulsa:'+(a.npcRelationSession||'inicial');
    const points=Object.hasOwn(records,relation.id)?records[relation.id]:null;
    const locked=points?directory.session===session&&points.locked:relation.spentSession===session;
    return {level:relation.rank||0,points:relationshipPointCount(relation),...points,editable:!!directory,
      busy:view?.pending?.has(relation.id),locked,session};
  }
  const peer=view?.players?.get(relation.target);
  return {level:0,points:relationshipPointCount(relation),editable:!!peer,busy:view?.pending?.has(relation.id),
    session:view?.directory?.session,...peer?.bond};
}

const relationshipTone=level=>level>0?'positive':level<0?'negative':'neutral';
const relationshipRankLabel=level=>level?'Nível '+Math.abs(level)+(level>0?' positivo':' negativo'):'Neutra';

function relationshipSlots(game){
  return game.slots||Array.from({length:3},(_,i)=>i<game.points?{color:relationshipTone(game.level),approved:true}:null);
}

function relationshipPips(relation,name,game,slots){
  return '<div class="relationship-pips" role="group" aria-label="'+esc(name)+' · '+game.points+' de 3 pontos">'+
    slots.map((slot,i)=>{
      const color=slot?.color||'neutral',style='relationship-point '+color+(slot?.approved?' filled':slot?' pending':'');
      const dot='<span aria-hidden="true"></span>';
      if(slot?.approved||!game.editable||game.busy||(game.locked&&!slot)||(permitted&&slot))
        return '<span class="'+style+'" aria-hidden="true">'+dot+'</span>';
      const next=game.locked?'Cancelar solicitação':color==='neutral'?'Solicitar ponto verde':
        color==='positive'?'Trocar solicitação para vermelho':'Cancelar solicitação';
      return button('relationshipplay',dot,style,relation.id+'/cycle-point/'+i+'/'+color,next+' · ponto '+(i+1)+' com '+name);
    }).join('')+'</div>';
}

function relationshipApproval(a,relation,game,slots){
  const pending=slots.flatMap((slot,i)=>slot&&!slot.approved?[[slot,i]]:[]);
  if(!pending.length)return '';
  if(!permitted)return '<p class="relationship-notice relationship-approval" role="status">Esperando aprovação do mestre</p>';
  return '<div class="relationship-approval"><p class="relationship-notice">Pontos pendentes de '+esc(a.name)+'</p>'+
    pending.map(([slot,i])=>{
      const ref=relation.id,tail='/'+i+'/'+slot.color;
      const approve=game.editable&&!game.busy&&!game.locked?button('relationshipplay','Aprovar','btn small',ref+'/approve-point'+tail,'Aprovar ponto '+(i+1)):
        '<button type="button" class="btn small" disabled>Aprovar</button>';
      const reject=game.editable&&!game.busy?button('relationshipplay','Recusar','btn small',ref+'/reject-point'+tail,'Recusar ponto '+(i+1)):'';
      return '<div class="relationship-approval-row"><span>Ponto '+(i+1)+' · '+(slot.color==='positive'?'verde':'vermelho')+'</span>'+approve+reject+'</div>';
    }).join('')+(game.locked?'<p class="micro">O ganho de pontos volta na próxima sessão.</p>':'')+'</div>';
}

function relationshipAvatar(relation,view){
  const initials=relation.name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase('pt-BR');
  const thumb=safePortrait(relation.thumb)||view?.thumbs.get(relation.kind+'/'+relation.target);
  return '<span class="relationship-avatar" aria-hidden="true">'+
    esc(initials)+(thumb?'<img src="'+esc(thumb)+'" alt="">':'')+'</span>';
}

function relationshipGroup(a,kind,heading,entries,view){
  const player=kind==='player';
  const cards=entries.filter(relation=>relation.kind===kind).sort((a,b)=>(a.nickname||a.name).localeCompare(b.nickname||b.name,'pt-BR')).map(relation=>{
    const name=relation.nickname||relation.name;
    const game=relationshipGame(a,relation),slots=relationshipSlots(game);
    return '<li class="relationship-entry">'+relationshipAvatar(relation,view)+
      '<div class="relationship-person">'+button('relationshipedit',esc(name),'relationship-name',relation.id,'Editar relação com '+name)+
      (relation.nickname?'<span class="relationship-kind">'+esc(relation.name)+'</span>':'')+
      (relation.title?'<span class="relationship-title">'+esc(relation.title)+'</span>':'')+
      '<span class="relationship-rank '+relationshipTone(game.level)+'">'+
      (kind==='player'&&view?.directory&&!game.editable?'Fora da mesa':relationshipRankLabel(game.level))+'</span>'+
      (game.proposal?.incoming?'<span class="relationship-notice">Proposta recebida</span>':'')+'</div>'+
      relationshipPips(relation,name,game,slots)+relationshipApproval(a,relation,game,slots)+
      (relation.note?'<p class="relationship-note">'+esc(relation.note)+'</p>':'')+'</li>';
  }).join('');
  const actions=player?button('relationshipadd',icon('plus')+' Jogador','btn small','player-directory','Adicionar jogador'):
    button('relationshipadd','Da mesa','btn small','npc-directory','Adicionar NPC da mesa')+
    button('relationshipadd',icon('plus')+' NPC avulso','add small','npc','Adicionar NPC só nesta ficha');
  const empty=player?(view?.directory?.assigned?'Nenhum outro jogador disponível nesta ficha.':'Esta ficha ainda não tem outros jogadores da mesa.'):
    'Nenhum NPC adicionado.';
  const status=player&&(view?.failed?'Não foi possível carregar os jogadores da mesa.':
    authenticated&&!view?.directory?'Carregando jogadores da mesa…':'');
  return '<section class="relationship-group" aria-labelledby="relationship-heading-'+kind+'"><div class="relationships-head">'+
    '<h3 id="relationship-heading-'+kind+'">'+heading+'</h3><div class="relationship-actions">'+actions+'</div></div>'+
    (status?'<p class="relationship-empty" role="status">'+status+'</p>':'')+
    (cards?'<ul class="relationship-grid">'+cards+'</ul>':status?'':'<p class="relationship-empty">'+empty+'</p>')+'</section>';
}

function relationshipsBody(a){
  const view=currentRelationshipView(a),entries=visibleRelationships(a);
  const inline=gmEdit?.inlineRelations;
  return '<section class="relationships" aria-labelledby="relationships-heading"><div class="relationships-head">'+
    '<div><h2 id="relationships-heading">'+(inline?'Relações de '+esc(a.name):'Relações')+'</h2>'+
    (inline?'<p id="gmrelationshipstatus" class="micro" role="status">'+esc(gmEdit.status)+'</p>':'')+'</div>'+
    (inline?button('gmexit','Fechar relações','btn small'):'')+'</div>'+
    relationshipGroup(a,'player','Jogadores',entries,view)+relationshipGroup(a,'npc','NPCs',entries,view)+
    (entries.some(entry=>entry.kind==='npc')&&view?.directory&&!view.directory.assigned?
      button('relationshipnpcsession','Iniciar sessão dos NPCs','btn small'):'')+relationshipGuide()+'</section>';
}

function relationshipGuide(){
  const levels=ranks=>'<dl>'+ranks.map(level=>'<div><dt>Nível '+Math.abs(level)+'</dt><dd>'+
    relationshipLevelDescriptions[level]+'</dd></div>').join('')+'</dl>';
  return '<details class="relationship-guide"><summary>Regras de relação</summary><div class="relationship-rules">'+
    '<p>O vínculo começa neutro e pode evoluir por três níveis positivos ou negativos. O nível aparece nas duas fichas de jogador. Cada personagem tem seus próprios pontos. O mestre define o nível dos vínculos com NPCs.</p>'+
    '<p>Clique nas bolinhas para passar de neutro a verde, de verde a vermelho e de vermelho a neutro. Pontos coloridos aguardam aprovação do mestre. Os pontos aprovados podem ser gastos conforme o nível da relação.</p>'+
    '<p>Para evoluir, os dois personagens precisam ter 3 pontos um com o outro e aceitar o próximo nível. A evolução gasta os 3 pontos de cada um. Após gastar pontos com alguém, você só volta a receber pontos com essa pessoa a partir da próxima sessão.</p>'+
    '<section><h3 class="positive">Relações positivas</h3><ul>'+
    '<li><b>1 ponto</b> para ter vantagem em um teste de Medicina ou em outra ação para ajudar essa pessoa.</li>'+
    '<li><b>3 pontos</b> para contar como <b>20 natural</b> em um teste de auxílio ou ataque conjunto com essa pessoa.</li></ul>'+
    levels([1,2,3])+'</section>'+
    '<section><h3 class="negative">Relações negativas</h3><ul>'+
    '<li><b>1 ponto</b> para ter vantagem em um ataque ou em uma ação que cause uma complicação para essa pessoa.</li>'+
    '<li><b>3 pontos</b> para contar como <b>20 natural</b> em um ataque ou em uma ação para prejudicá-la.</li></ul>'+
    levels([-1,-2,-3])+'</section></div></details>';
}

function playerRelationshipLevel(relation,game,selection){
  const levels=game.level?(Math.abs(game.level)<3?[game.level+Math.sign(game.level)]:[]):[1,-1];
  const selectable=game.editable&&!game.busy&&!game.proposal&&levels.length>0;
  const options=levels.map(level=>'<option value="'+level+'"'+(String(level)===selection?' selected':'')+'>'+
    relationshipRankLabel(level)+'</option>').join('');
  const hint=!game.editable?'':game.proposal?'Resolva a proposta atual para escolher outro nível.':
    !levels.length?'A relação chegou ao nível máximo.':
    'Para evoluir, cada jogador precisa ter 3 pontos e aceitar o novo nível.';
  return '<div class="relationship-level-edit"><label>Nível da relação<select name="playerRank"'+(selectable?'':' disabled')+'>'+
    '<option value="">'+relationshipRankLabel(game.level)+' · atual</option>'+options+'</select></label>'+
    (hint?'<p class="micro">'+hint+'</p>':'')+
    (selectable?'<button type="button" class="btn small" data-act="relationshiplevel" data-v="'+esc(relation.id)+'"'+
      (game.points===3&&levels.some(level=>String(level)===selection)?'':' disabled')+'>Propor nível</button>':'')+'</div>';
}

function relationshipActions(a,relation,selection=''){
  const game=relationshipGame(a,relation),isPlayer=relation.kind==='player';
  const act=(action,label,level)=>button('relationshipplay',label,'btn small',relation.id+'/'+action+(level?'/'+level:''));
  let actions='',status='';
  if(game.editable&&!game.busy){
    if(game.level&&game.points)actions+=act('spend-one','Gastar 1 ponto');
    if(game.level&&game.points===3)actions+=act('spend-three','Gastar 3 pontos');
    if(isPlayer&&!gmEdit){
      const proposal=game.proposal;
      if(proposal){
        status=proposal.incoming?'Proposta recebida para ':'Proposta enviada para ';
        status+=relationshipRankLabel(proposal.level)+'.';
        if(proposal.incoming&&game.points===3)actions+=act('accept','Aceitar evolução',proposal.level);
        actions+=act('cancel',proposal.incoming?'Recusar':'Cancelar proposta',proposal.level);
      }
    }
  }
  return '<p class="relationship-bond-rule"><b>'+relationshipRankLabel(game.level)+'</b> · '+game.points+' de 3 pontos</p>'+
    '<p class="micro">'+relationshipLevelDescriptions[game.level]+'</p>'+
    (game.locked?'<p class="relationship-notice">Você volta a receber pontos na próxima sessão.</p>':'')+
    (status?'<p class="relationship-notice">'+status+'</p>':'')+
    (isPlayer&&!game.editable?'<p class="micro">Os pontos e a evolução ficam disponíveis enquanto os dois personagens estiverem na mesma mesa.</p>':'')+
    (isPlayer&&!gmEdit?playerRelationshipLevel(relation,game,selection):'')+
    (actions?'<div class="relationship-actions">'+actions+'</div>':'');
}

function relationshipForm(a,kind,relation){
  const choosing=kind.endsWith('-directory'),npc=kind==='npc'||kind==='npc-directory';
  const rename=npc&&!choosing&&(!relation||(!relation.target&&(relation.personal||permitted||!!gmEdit)));
  const targetInput=choosing?
    '<label>'+(npc?'NPC da mesa':'Jogador da mesa')+'<select name="target" required disabled><option value="">Carregando personagens…</option></select></label><p class="micro" data-relationship-status role="status"></p>':
    rename?field('Nome do NPC','name',relation?.name||'','text','required maxlength="72"'):'';
  const fallback=npc&&relation?.target?currentRelationshipView(a)?.thumbs.get('npc/'+relation.target):null;
  const rankInput=npc&&(permitted||gmEdit)?'<label>Nível da relação<select name="rank">'+
    [0,1,2,3,-1,-2,-3].map(rank=>'<option value="'+rank+'"'+(rank===(relation?.rank||0)?' selected':'')+'>'+relationshipRankLabel(rank)+'</option>').join('')+
    '</select></label>':'';
  openModal(relation?'Relação com '+relation.name:npc?'Adicionar NPC':'Adicionar jogador',
    '<form class="form" id="relationshipform">'+targetInput+
    (relation?'<div data-relationship-play-controls>'+relationshipActions(a,relation)+'</div><p class="micro" data-relationship-play-status role="status"></p>':'')+
    rankInput+
    field('Nome da relação (opcional)','title',relation?.title||'','text','maxlength="60"')+
    field('Apelido','nickname',relation?.nickname||'','text','maxlength="40"')+
    '<label>Anotação<textarea name="note" rows="2" maxlength="240">'+esc(relation?.note)+'</textarea></label>'+
    (npc?npcPortraitFields(relation?.thumb,fallback):'')+
    '<div class="relationship-actions"><button type="submit" class="add" data-relationship-save'+(choosing?' disabled':'')+'>'+
    (relation?'Salvar relação':'Adicionar relação')+'</button>'+
    (relation?button('relationshipremove','Remover relação','btn',relation.id):'')+'</div></form>');
  const form=$('#relationshipform'),editor={a,kind,choosing,npc,rename,relation,account,gmEdit,choices:new Map()};
  relationshipForms.set(form,editor);
  if(choosing)loadRelationshipChoices(form,editor);
}

function activeRelationshipForm(form,editor){
  return relationshipsEnabled(editor.a)&&dialog.open&&$('#relationshipform')===form&&c()===editor.a&&account===editor.account&&gmEdit===editor.gmEdit;
}

async function readRelationshipDirectory(a,edit,isCurrent,portraits=true,registry=false){
  const params=new URLSearchParams(edit?{key:edit.key}:{id:a.id});
  if(portraits)params.set('portraits','1');
  if(registry)params.set('registry','1');
  params.set('bonds','1');
  const directory={players:[],npcs:[],npcPoints:{},assigned:false,session:null};
  do{
    const response=await apiFetch('/api/relationships?'+params,{cache:'no-store'});
    if(!isCurrent())return null;
    if(response.status===404)return directory;
    if(!response.ok)throw Error();
    const page=await response.json();
    if(!isCurrent())return null;
    directory.assigned=page.assigned;
    directory.session=page.session||null;
    directory.players.push(...page.players);
    if(page.npcs)directory.npcs.push(...page.npcs);
    if(page.npcPoints)directory.npcPoints=page.npcPoints;
    if(page.cursor===null)break;
    params.set('cursor',String(page.cursor));
    params.set('revision',page.revision);
  }while(directory.assigned);
  return directory;
}

function currentRelationshipView(a){
  if(relationshipView?.a===a&&relationshipView.account===account&&relationshipView.gmEdit===gmEdit)return relationshipView;
}

function updateRelationshipActions(a){
  const form=$('#relationshipform'),editor=relationshipForms.get(form);
  if(!editor?.relation||editor.a!==a||!activeRelationshipForm(form,editor))return;
  const relation=visibleRelationships(a).find(entry=>entry.id===editor.relation.id);
  if(relation){
    const controls=form.querySelector('[data-relationship-play-controls]'),select=form.elements.playerRank;
    const html=relationshipActions(a,relation,select?.value);
    if(controls.innerHTML!==html){
      const focused=select&&document.activeElement===select;
      controls.innerHTML=html;
      if(focused)form.elements.playerRank?.focus({preventScroll:true});
    }
  }
}

function showRelationshipDirectory(a,directory,portraits=true){
  const view=currentRelationshipView(a);
  if(!view)return;
  view.failed=false;view.directory=directory;
  view.players=new Map(directory.players.map(player=>[player.target,player]));
  if(portraits){
    view.thumbs=new Map();
    for(const player of directory.players){
      const thumb=safePortrait(player.thumb);
      if(thumb)view.thumbs.set('player/'+player.target,thumb);
    }
    for(const npc of directory.npcs){
      const thumb=safePortrait(npc.thumb);
      if(thumb)view.thumbs.set('npc/'+npc.id,thumb);
    }
  }
  if(relationshipsVisible()){
    render();
    updateRelationshipActions(a);
  }
}

function relationshipsVisible(){
  return relationshipsEnabled(c())&&(gmEdit?.inlineRelations?gmView:tab==='Relações'&&!gmView&&!characterPage());
}

function activeRelationshipView(view){
  return currentRelationshipView(view.a)===view&&c()===view.a&&relationshipsVisible();
}

async function refreshRelationshipDirectory(view,portraits){
  if(view.loading||view.pending.size||!activeRelationshipView(view))return;
  const version=view.version,active=()=>activeRelationshipView(view)&&version===view.version;
  view.loading=true;
  try{
    const directory=await readRelationshipDirectory(view.a,view.gmEdit,active,portraits);
    if(directory&&active())showRelationshipDirectory(view.a,directory,portraits);
  }catch{
    if(active()&&!view.directory){view.failed=true;render()}
  }finally{view.loading=false}
}

function trackRelationshipDirectory(a){
  if(!a||!relationshipsVisible()){relationshipView=null;return}
  if(currentRelationshipView(a))return;
  const view={a,account,gmEdit,thumbs:new Map(),pending:new Set(),version:0};
  relationshipView=view;
  if(authenticated)refreshRelationshipDirectory(view,true);
}

setInterval(()=>{
  if(authenticated&&!document.hidden&&relationshipView&&(!dialog.open||$('#relationshipform')))
    refreshRelationshipDirectory(relationshipView,!relationshipView.directory);
},12000);

async function loadRelationshipChoices(form,editor){
  const select=form.elements.target,status=form.querySelector('[data-relationship-status]');
  const view=currentRelationshipView(editor.a),version=view?.version;
  const active=()=>activeRelationshipForm(form,editor);
  let directory;
  try{
    directory=await readRelationshipDirectory(editor.a,editor.gmEdit,active);
  }catch{
    if(!active())return;
    select.options[0].textContent='Lista indisponível';
    status.textContent='Não foi possível carregar os personagens. Feche a janela e tente novamente.';
    return;
  }
  if(!directory||!active())return;
  if(view?.version===version&&!view?.pending.size){
    if(view)view.version++;
    showRelationshipDirectory(editor.a,directory);
  }
  const linked=new Set(visibleRelationships(editor.a).map(relation=>relation.kind+'/'+relation.target));
  const entries=editor.npc?directory.npcs.map(({id,name})=>({kind:'npc',target:id,name})):
    directory.players.map(({target,name})=>({kind:'player',target,name}));
  const choices=entries.filter(entry=>!linked.has(entry.kind+'/'+entry.target)).sort((x,y)=>x.name.localeCompare(y.name,'pt-BR'));
  if(!choices.length){
    select.options[0].textContent='Nenhum personagem disponível';
    status.textContent=directory.assigned?(editor.npc?'Nenhum NPC da mesa disponível para adicionar.':
      'Os outros jogadores da mesa aparecem automaticamente aqui. Se você remover algum, poderá adicioná-lo de novo por esta lista.'):
      'O mestre precisa vincular esta ficha a uma mesa para listar os personagens.';
    return;
  }
  select.innerHTML='<option value="">Escolha um personagem</option>'+choices.map(entry=>{
    editor.choices.set(entry.target,entry);
    return '<option value="'+esc(entry.target)+'">'+esc(entry.name)+'</option>';
  }).join('');
  select.disabled=false;
  form.querySelector('[data-relationship-save]').disabled=false;
}

function reportRelationshipAction(message){
  const status=$('#relationshipform [data-relationship-play-status]');
  if(dialog.open&&status)status.textContent=message;
  else notify(message);
}

async function playRelationship(a,relation,action,data={}){
  const view=currentRelationshipView(a),game=relationshipGame(a,relation),npc=relation.kind==='npc';
  if(!view||!game.editable||!game.session||game.busy)return;
  view.version++;view.pending.add(relation.id);
  render();updateRelationshipActions(a);
  let refresh=false;
  try{
    if(npc){
      if(view.gmEdit){
        if(!await gmFlush(view.gmEdit)){reportRelationshipAction('Aguarde o salvamento da ficha e tente de novo.');return}
      }else if(drafts.has(a.id)){
        await flush();
        if(drafts.has(a.id)){reportRelationshipAction('Aguarde o salvamento da ficha e tente de novo.');return}
      }
      if(!activeRelationshipView(view))return;
    }
    const source=view.gmEdit?{key:view.gmEdit.key}:{id:a.id};
    const target=npc?{npc:relation.id}:{target:relation.target};
    const r=await apiFetch('/api/relationships',{method:'POST',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},
      body:JSON.stringify({...source,...target,...data,action,session:game.session})});
    const result=await r.json();
    if(!activeRelationshipView(view))return;
    if(!r.ok){refresh=r.status===409;reportRelationshipAction(result.error||'Não foi possível atualizar a relação.');return}
    if(npc){
      view.directory.npcPoints[relation.id]=result.bond;
      view.directory.session=result.session;
    }else view.players.get(relation.target).bond=result.bond;
    if(action==='spend-one'||action==='spend-three')reportRelationshipAction(action==='spend-one'?
      '1 ponto gasto. Aplique a vantagem na ação correspondente.':'3 pontos gastos. A ação correspondente conta como 20 natural.');
    if(action==='approve-point'||action==='reject-point')reportRelationshipAction(action==='approve-point'?'Ponto aprovado.':'Solicitação recusada.');
  }catch{
    if(activeRelationshipView(view)){refresh=true;reportRelationshipAction('Não foi possível confirmar a alteração. Confira os pontos antes de tentar novamente.')}
  }finally{
    view.pending.delete(relation.id);
    if(activeRelationshipView(view)){
      render();updateRelationshipActions(a);
      if(refresh)refreshRelationshipDirectory(view,false);
    }
  }
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'),act=b?.dataset.act;
  if(!['relationshipadd','relationshipedit','relationshipremove','relationshipplay','relationshiplevel','relationshipnpcsession'].includes(act))return;
  const a=c(),v=b.dataset.v;
  if(!a||!relationshipsEnabled(a))return;
  if(act==='relationshipnpcsession'){
    const directory=currentRelationshipView(a)?.directory;
    if(directory&&!directory.assigned){a.npcRelationSession=uid();save();render();notify('Nova sessão dos NPCs iniciada.')}
    return;
  }
  if(act==='relationshipadd'&&['player-directory','npc-directory','npc'].includes(v))return relationshipForm(a,v);
  const [id,action,value,color]=v.split('/');
  const relation=visibleRelationships(a).find(entry=>entry.id===id);
  if(!relation)return;
  if(act==='relationshipplay'){
    if(!action)return;
    const data=action.endsWith('-point')?{index:Number(value),color}:{level:Number(value)||0};
    return playRelationship(a,relation,action,data);
  }
  if(act==='relationshipedit')return relationshipForm(a,relation.kind,relation);
  const form=$('#relationshipform'),editor=relationshipForms.get(form);
  if(!editor||editor.relation?.id!==id||!activeRelationshipForm(form,editor))return;
  if(act==='relationshiplevel'){
    const select=form.elements.playerRank;
    if(relation.kind!=='player'||gmEdit||!select||select.disabled||!select.value)return;
    return playRelationship(a,relation,'propose',{level:Number(select.value)});
  }
  if(relation.kind==='player')storeRelationship(a,relation,{hidden:true});
  else a.relationships=relationshipList(a).filter(entry=>entry.id!==id);
  save();dialog.close();render();notify('Relação removida.');
});

document.addEventListener('change',e=>{
  if(e.target.name==='playerRank'&&e.target.form?.id==='relationshipform')updateRelationshipActions(c());
});

document.addEventListener('submit',async e=>{
  const form=e.target,editor=relationshipForms.get(form);
  if(!editor||editor.saving||!activeRelationshipForm(form,editor))return;
  const {a,npc,rename,choosing,relation,choices}=editor,d=new FormData(form);
  const title=String(d.get('title')||'').trim(),nickname=String(d.get('nickname')||'').trim(),note=String(d.get('note')||'').trim();
  if(title.length>60||nickname.length>40||note.length>240)return;
  const entry=relation?visibleRelationships(a).find(item=>item.id===relation.id):
    choosing?choices.get(d.get('target')):{kind:'npc',personal:true};
  if(!entry)return;
  const name=rename?String(d.get('name')||'').trim():entry.name;
  if(!name||name.length>72)return;
  const changes={name,title,nickname,note};
  if(npc){
    if((permitted||gmEdit)&&d.has('rank')){
      const rank=Number(d.get('rank'));
      if(!Number.isInteger(rank)||Math.abs(rank)>3)return;
      changes.rank=rank;
    }
    const submit=form.querySelector('[data-relationship-save]'),error=form.querySelector('[data-npc-photo-error]');
    editor.saving=true;submit.disabled=true;error.textContent='';
    try{changes.thumb=await npcPortraitValue(d,entry.thumb)}
    catch(err){error.textContent=err.message||'Não foi possível usar este retrato.';return}
    finally{editor.saving=false;submit.disabled=false}
    if(!activeRelationshipForm(form,editor))return;
  }
  const linked=!relation&&entry.target&&relationshipList(a).find(item=>item.kind===entry.kind&&item.target===entry.target);
  if(linked){
    if(!linked.hidden)return;
    storeRelationship(a,linked,{...changes,hidden:false,title:title||linked.title,nickname:nickname||linked.nickname,note:note||linked.note});
  }else{
    storeRelationship(a,relation?entry:{id:uid(),...entry},changes);
  }
  save();dialog.close();render();notify('Relação salva.');
});
