/* Apresentação do Escudo. Os cartões são reconciliados pela chave da ficha. */
const gmCardParts=new WeakMap(),gmPaintedHtml=new WeakMap();
const gmViewKey='grimorio-master-display';
let gmDisplay='cards',gmSideTab='mesa',gmToolsCollapsed=true;
try{if(localStorage.getItem(gmViewKey)==='list')gmDisplay='list'}catch{}

const gmToolTabs=[['mesa','Mesa'],['ataques','Ataques'],['minhas','Minhas']];
function gmDashboardHtml(){
  return '<div class="master-dash"><div class="gm-command"><div class="gm-command-first"><div class="gm-title">'+
    '<span class="gm-title-icon" aria-hidden="true">'+icon('shield')+'</span><h1>Escudo do Mestre</h1></div>'+
    '<div class="gm-command-actions"><span class="gm-sync" id="gmstatus" role="status"></span>'+
    '<a class="btn gm-arena" href="/mestre/maldicoes/" target="_blank" rel="noopener">'+icon('scroll')+'Grimório das Maldições</a>'+
    '<a class="btn gm-arena" href="/mestre/arena/" target="_blank" rel="noopener">'+icon('swords')+'Arena</a></div></div>'+
    '<div class="gm-command-second"><label class="gm-table-select" for="gmmesas"><span>Mesa</span><select id="gmmesas"></select></label>'+
    '<details class="gm-menu"><summary>Gerenciar mesas</summary><div id="gm-table-menu" class="gm-menu-content"></div></details></div></div>'+
    '<div class="gm-overview" aria-label="Resumo da mesa"><div><small>Personagens vinculados</small><strong id="gm-count-linked">0</strong></div>'+
    '<div><small>Machucados</small><strong id="gm-count-hurt">0</strong></div><div><small>Energia baixa</small><strong id="gm-count-energy">0</strong></div>'+
    '<div><small>Combate</small><strong id="gm-count-combat">Selecione uma mesa</strong></div></div>'+
    '<div class="gm-layout"><div class="gm-session"><section class="panel gm-encounter" id="gmcombat" aria-label="Iniciativa e rodadas" hidden></section>'+
    '<div id="gmrelationshippanel" hidden></div><div class="gm-roster"><h2>Personagens</h2><div class="gm-display" role="group" aria-label="Exibição dos personagens">'+
    button('gmdisplay','Cards','btn small','cards')+button('gmdisplay','Lista compacta','btn small','list')+'</div></div>'+
    '<div class="gmselbar" id="gmselbar" hidden></div><div class="gm-card-grid"><div id="gmgrid"></div></div></div>'+gmSidebarHtml()+'</div></div>';
}

function gmSidebarHtml(){
  return '<aside class="gm-tools" id="roller" aria-label="Ferramentas do mestre" data-collapsed="'+gmToolsCollapsed+'">'+
    '<button type="button" class="gm-tools-toggle" data-act="gmtools" aria-controls="gm-tools-content" aria-expanded="'+!gmToolsCollapsed+'">'+
    icon('dice')+'Dados e ferramentas'+abilityDisclosure+'</button><div id="gm-tools-content">'+
    '<section class="gm-roller-panel"><div id="gm-roller"></div><label class="gm-share">'+
    '<input type="checkbox" id="gm-share-roll" disabled> Compartilhar rolagens na mesa</label></section>'+
    '<section class="gm-toolbox"><div class="gm-tool-tabs" role="tablist" aria-label="Ferramentas da mesa">'+
    gmToolTabs.map(([id,label])=>'<button type="button" role="tab" id="gm-tab-'+id+'" aria-controls="gm-tool-'+id+'" aria-selected="'+
      (gmSideTab===id)+'" tabindex="'+(gmSideTab===id?0:-1)+'" data-act="gmtab" data-v="'+id+'">'+label+'</button>').join('')+
    '</div><div class="gm-tool-body"><div role="tabpanel" id="gm-tool-mesa" aria-labelledby="gm-tab-mesa"'+(gmSideTab==='mesa'?'':' hidden')+'>'+
    globalThis.tableRollFeed.slot()+'</div><div role="tabpanel" id="gm-tool-ataques" aria-labelledby="gm-tab-ataques"'+(gmSideTab==='ataques'?'':' hidden')+'>'+
    '<div class="skilltools"><h2>Ataques do mestre</h2>'+button('gm-attack-new',icon('plus')+'Ataque','add small')+'</div><div id="gm-attacks"></div></div>'+
    '<div role="tabpanel" id="gm-tool-minhas" aria-labelledby="gm-tab-minhas"'+(gmSideTab==='minhas'?'':' hidden')+'><div id="gm-local-rolls" class="roll-history-list"></div></div></div></section></div></aside>';
}

function gmPaintHtml(el,html){
  if(gmPaintedHtml.get(el)===html)return;
  gmPaintedHtml.set(el,html);el.innerHTML=html;
}
function paintGmDisplay(){
  const grid=$('#gmgrid');if(!grid)return;
  grid.dataset.display=gmDisplay;
  document.querySelectorAll('.gm-display button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.v===gmDisplay)));
}
function paintGmTools(collapsed){
  gmToolsCollapsed=collapsed;
  const aside=$('.master-dash .gm-tools');
  if(!aside)return;
  aside.dataset.collapsed=String(collapsed);
  aside.querySelector('.gm-tools-toggle').setAttribute('aria-expanded',String(!collapsed));
}
function selectGmTool(tab){
  if(!gmToolTabs.some(([id])=>id===tab))return;
  gmSideTab=tab;
  for(const [id] of gmToolTabs){
    const button=$('#gm-tab-'+id);if(!button)continue;
    button.setAttribute('aria-selected',String(id===tab));button.tabIndex=id===tab?0:-1;
    $('#gm-tool-'+id).hidden=id!==tab;
  }
}

function gmUsesStamina(s){return s.energyLabel==='Estamina'||s.cls==='Restringido'}
function gmLowEnergy(s){return !gmUsesStamina(s)&&Number(s.pe?.max)>0&&Number(s.pe.value)<=Number(s.pe.max)/4}
function gmOverview(list){
  return {linked:list.filter(s=>gmMesaOf(s.key)).length,
    hurt:list.filter(s=>!s.death&&s.pv&&lifeKey(s.pv.value,s.pv.max)==='machucado').length,energy:list.filter(gmLowEnergy).length};
}
function paintGmCombatStatus(view){
  const spot=$('#gm-count-combat');if(!spot)return;
  const e=view?.combat,label=!view?'Selecione uma mesa':!view.loaded?(view.error?'Indisponível':'Carregando'):
    !e?'Em repouso':e.phase==='initiative'?'Iniciativa':'Rodada '+e.round;
  if(spot.textContent!==label)spot.textContent=label;
  spot.classList.toggle('is-active',Boolean(e));
}
function paintGmToolbar(table,list){
  const counts=new Map();
  for(const s of gmData.sheets){const id=gmMesaOf(s.key);counts.set(id,(counts.get(id)||0)+1)}
  const options=[['all','Todas as mesas',gmData.sheets.length],['none','Sem mesa',counts.get('')||0]];
  const select=$('#gmmesas');
  gmPaintHtml(select,options.map(([id,name,count])=>'<option value="'+id+'">'+name+' ('+count+')</option>').join('')+
    (gmData.mesas.tables.length?'<optgroup label="Campanhas">'+gmData.mesas.tables.map(({id,name})=>
      '<option value="'+esc(id)+'">'+esc(name)+' ('+(counts.get(id)||0)+')</option>').join('')+'</optgroup>':''));
  if(select.value!==gmFilter)select.value=gmFilter;
  gmPaintHtml($('#gm-table-menu'),button('gmmesanew',icon('plus')+'Nova mesa','btn small')+
    (table?button('gmmesarename','Renomear mesa','btn small',table.id)+button('gmhouse','Regras da casa','btn small',table.id)+button('gmnotebook','Caderno da mesa','btn small',table.id)+
      button('gmregistrysign','Registro da campanha','btn small',table.id)+
      (table.house?.relationships?button('gmnpcs','NPCs da mesa','btn small',table.id)+button('gmrelationsession','Nova sessão de relações','btn small',table.id):'')+
      button('gmmesadel','Apagar mesa','btn small quiet',table.id):'')+button('gmrefresh',icon('clock')+'Atualizar','btn small'));
  for(const [key,value] of Object.entries(gmOverview(list))){
    const spot=$('#gm-count-'+key);if(spot.textContent!==String(value))spot.textContent=value;
  }
  const count=gmSelected.size,selection=$('#gmselbar');
  selection.hidden=!count&&!list.length;
  const selectAll=list.some(s=>!gmSelected.has(s.key))?button('gmselall','Selecionar todos nesta vista','btn small'):'';
  gmPaintHtml(selection,count?'<b>'+count+(count===1?' ficha selecionada':' fichas selecionadas')+'</b><label>Mover para <select id="gmbulkmesa">'+
    '<option value="" disabled selected>Escolher mesa</option><option value="@none">Sem mesa</option>'+gmData.mesas.tables.map(t=>
      '<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('')+'</select></label>'+selectAll+
    button('gmbulkdelete','Apagar selecionadas','btn small quiet')+button('gmselclear','Limpar seleção','btn small'):selectAll);
  paintGmDisplay();paintGmSync();
}

function gmCardResources(s,campaign){
  const restricted=gmUsesStamina(s);
  const bars=[[s.pv,'Vida','health'],[s.pe,restricted?'Estamina':'Energia',restricted?'stamina':'energy']];
  if(!restricted&&campaign?.house?.stamina&&s.stamina)bars.push([s.stamina,'Estamina','stamina']);
  bars.push([gmSoulSummary(s,campaign),'Alma','soul']);
  return bars.filter(([resource])=>resource);
}
function gmResourceBar(r,label,cls){
  const ratio=r.max?clamp((Number(r.value)||0)/r.max*100,0,100):0;
  return '<div class="gm-resource '+cls+'"><div class="gm-resource-line"><b>'+label+'</b><span class="number">'+
    esc(r.value)+' <small>/ '+esc(r.max)+'</small>'+(r.temp?'<span class="temp" title="Pontos temporários">+'+esc(r.temp)+'</span>':'')+
    '</span></div><div class="track" aria-hidden="true"><i style="width:'+ratio+'%"></i></div></div>';
}
function gmCardContent(s){
  const campaign=gmCampaign(s.key),bars=gmCardResources(s,campaign),soul=bars.find(([, ,cls])=>cls==='soul')?.[0];
  const alerts=gmTags({...s,soul},gmLowEnergy(s)?[['Energia baixa','low-energy']]:[]);
  const name=esc(gmName(s)),specialization=esc(s.cls);
  return {header:'<div class="gmtop">'+gmThumb(s)+'<div class="gmname"><strong title="'+name+'">'+name+'</strong><small class="gm-name-meta">'+
    (specialization?'<span class="gm-specialization" title="'+specialization+'">'+specialization+'</span>':'')+
    '<span class="gm-level">Nível '+esc(s.level??'—')+'</span></small></div>'+
    '<span class="cabox" aria-label="Classe de Armadura '+esc(s.ca??'')+'">CA <b>'+esc(s.ca??'—')+'</b></span>'+abilityDisclosure+'</div>',
    resources:'<div class="gm-bars">'+bars.map(entry=>gmResourceBar(...entry)).join('')+'</div><div class="gm-card-alerts">'+alerts+'</div>',
    options:'<span class="gm-card-owner">'+[s.kind,s.owner||s.account?ownerLabel(s):''].filter(Boolean).map(esc).join(' · ')+'</span>'+gmMesaSelect(s)+
      (!campaign||campaign.house?.relationships?button('gmrelations','Relações','btn small',s.key,'Editar relações de '+gmName(s)):'')+
      (campaign?.house?.lockedSoul?button('gmsoulmax','Ajustar alma máxima','btn small',s.key):'')+
      button('gmdelete',icon('trash')+'Apagar ficha','btn small quiet',s.key),quick:gmQuickControls(s,campaign),
    rolls:'Últimas rolagens <small>'+(s.history?.length||0)+'</small>'+abilityDisclosure};
}
function gmCard(s,parts=gmCardContent(s)){
  return '<article class="panel gmcard" data-key="'+esc(s.key)+'"><label class="gmcheck" title="Selecionar personagem"><input type="checkbox" data-gmsel="'+
    esc(s.key)+'" aria-label="Selecionar '+esc(gmName(s))+'"'+(gmSelected.has(s.key)?' checked':'')+'></label>'+
    '<details class="gm-character" data-disclosure="character"><summary><div class="gm-card-identity" data-gm-part="header">'+parts.header+
    '</div><div class="gm-brief" data-gm-part="resources">'+parts.resources+'</div></summary><div class="gm-card-body">'+
    '<section class="gm-card-vitals"><h3>Recursos</h3><div data-gm-part="resources">'+parts.resources+'</div></section>'+
    '<form class="gm-quick-form" data-gm-quick="'+esc(s.key)+'"><h3>Controles rápidos</h3><div class="gm-quick-entry">'+
    '<label class="gm-amount">Quantidade<input name="amount" type="number" inputmode="numeric" step="1" min="0" max="99999" placeholder="0"></label>'+
    '<label class="gm-quick-rd"><input type="checkbox" name="applyRd" checked> Aplicar RD ao dano</label></div>'+
    '<div data-gm-part="quick" class="gm-quick-actions">'+parts.quick+'</div><output class="gm-quick-status" role="status"></output></form>'+
    '<div class="gm-card-footer"><div class="gm-character-tools">'+button('gmopen',icon('edit')+'Abrir e editar ficha','btn small',s.key)+
    '<details class="gm-menu gmoptions" data-disclosure="options"><summary>Opções</summary><div class="gm-menu-content" data-gm-part="options">'+parts.options+'</div></details></div>'+
    '<details class="gmrolls" data-disclosure="rolls"><summary data-gm-part="rolls">'+parts.rolls+'</summary><div class="gm-roll-list roll-history-list">'+
    rollHistoryHtml(s.history||[],gmName(s),emptyGmCardRolls)+'</div></details></div></div></details></article>';
}

function paintGmCards(grid,list){
  if(!list.length){
    gmPaintHtml(grid,gmSyncLoaded?'<p class="empty">'+(gmData.sheets.length?'Nenhuma ficha nesta mesa.':'Nenhum personagem cadastrado ainda.')+'</p>':'<p class="empty">Carregando personagens…</p>');
    return;
  }
  gmPaintedHtml.delete(grid);
  const focused=grid.contains(document.activeElement)?document.activeElement:null;
  const old=new Map([...grid.children].map(card=>[card.dataset.key,card]));
  let cursor=grid.firstElementChild;
  for(const sheet of list){
    let card=old.get(sheet.key);
    const previous=card&&gmCardParts.get(card);
    const changed=!previous||previous.mesas!==gmData.mesas||previous.sheet!==sheet&&(!sheet.revision||previous.sheet.revision!==sheet.revision);
    if(changed){
      const parts=gmCardContent(sheet);
      if(!card){
        const template=document.createElement('template');template.innerHTML=gmCard(sheet,parts);
        card=template.content.firstElementChild;
        rememberRollHistory(card.querySelector('.gm-roll-list'),sheet.history||[],gmName(sheet));
      }else{
        for(const [part,html] of Object.entries(parts)){
          if(previous.parts[part]!==html){
            for(const slot of card.querySelectorAll('[data-gm-part="'+part+'"]'))slot.innerHTML=html;
          }
        }
        paintRollHistory(card.querySelector('.gm-roll-list'),sheet.history||[],gmName(sheet),emptyGmCardRolls);
        card.querySelector('[data-gmsel]').setAttribute('aria-label','Selecionar '+gmName(sheet));
      }
      gmCardParts.set(card,{parts,sheet,mesas:gmData.mesas});
    }
    const selected=gmSelected.has(sheet.key);
    card.classList.toggle('selected',selected);
    card.querySelector('[data-gmsel]').checked=selected;
    if(card!==cursor)grid.insertBefore(card,cursor);
    cursor=card.nextElementSibling;
    old.delete(sheet.key);
  }
  for(const card of old.values())card.remove();
  if(focused?.isConnected&&document.activeElement!==focused)focused.focus({preventScroll:true});
}

document.addEventListener('click',e=>{
  if(!gmView)return;
  const control=e.target.closest('[data-act]'),menu=e.target.closest('.gm-menu');
  for(const open of document.querySelectorAll('.master-dash .gm-menu[open]')){
    if(open!==menu||control)open.open=false;
  }
  if(!control)return;
  const {act,v}=control.dataset;
  if(act==='gmdisplay'&&['cards','list'].includes(v)){
    gmDisplay=v;try{localStorage.setItem(gmViewKey,v)}catch{}paintGmDisplay();
  }
  if(act==='gmtab')selectGmTool(v);
  if(act==='gmtools')paintGmTools(!gmToolsCollapsed);
  if(act==='dice')paintGmTools(false);
},true);
document.addEventListener('keydown',e=>{
  if(!gmView)return;
  if(e.key==='Enter'&&e.target.matches?.('.gm-quick-form input[name="amount"]')){e.preventDefault();return}
  if(e.key==='Escape'){
    const menu=e.target.closest?.('.gm-menu[open]');
    if(menu){menu.open=false;menu.querySelector('summary').focus();return}
  }
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!e.target.matches?.('.gm-tool-tabs button'))return;
  e.preventDefault();
  const index=gmToolTabs.findIndex(([id])=>id===gmSideTab);
  const next=e.key==='Home'?0:e.key==='End'?gmToolTabs.length-1:(index+gmToolTabs.length+(e.key==='ArrowLeft'?-1:1))%gmToolTabs.length;
  selectGmTool(gmToolTabs[next][0]);$('#gm-tab-'+gmSideTab)?.focus();
});
